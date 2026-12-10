import re
from dataclasses import dataclass, field
from datetime import date, timedelta
from decimal import Decimal

from sqlalchemy import select
from sqlalchemy.orm import Session, selectinload

from app.models import (
    Ingredient,
    MealPlanEntry,
    Recipe,
    RecipeIngredient,
    ShoppingItemState,
    ShoppingWeekSelection,
)
from app.schemas.shopping import ShoppingItemSource, ShoppingListItem
from app.services.meal_planning import scale_amount, week_bounds
from app.services.recipes import normalize_name

SHOPPING_CATEGORIES = (
    "Obst & Gemüse",
    "Kühlung",
    "Fleisch & Fisch",
    "Backwaren",
    "Getränke",
    "Tiefkühl",
    "Vorrat",
    "Sonstiges",
)

_CATEGORY_KEYWORDS = (
    (
        "Obst & Gemüse",
        (
            "apfel",
            "birne",
            "kartoffel",
            "karott",
            "möhre",
            "zwiebel",
            "tomat",
            "gurk",
            "paprik",
            "salat",
            "zucchini",
            "brokkol",
            "blumenkohl",
            "knoblauch",
            "ingwer",
            "zitrone",
            "limette",
            "spinat",
            "pilz",
            "gemüse",
            "gemuese",
            "obst",
            "avocado",
            "sellerie",
            "lauch",
            "kohl",
            "bohne",
            "erbse",
            "mais",
            "champignon",
        ),
    ),
    (
        "Kühlung",
        (
            "milch",
            "sahne",
            "butter",
            "käse",
            "kaese",
            "joghurt",
            "quark",
            "ei",
            "frischkäse",
            "frischkaese",
            "creme",
            "mascarpone",
            "mozzarella",
            "skyr",
            "tofu",
        ),
    ),
    (
        "Fleisch & Fisch",
        (
            "fleisch",
            "hähnchen",
            "haehnchen",
            "huhn",
            "rind",
            "schwein",
            "hack",
            "speck",
            "wurst",
            "lachs",
            "fisch",
            "garnele",
            "thunfisch",
        ),
    ),
    ("Backwaren", ("brot", "bröt", "broet", "toast", "croissant")),
    ("Getränke", ("wasser", "saft", "kaffee", "tee", "wein", "bier", "limonade")),
    ("Tiefkühl", ("tiefkühl", "tiefkuehl", "tk")),
    (
        "Vorrat",
        (
            "mehl",
            "zucker",
            "nudel",
            "pasta",
            "reis",
            "öl",
            "oel",
            "salz",
            "pfeffer",
            "gewürz",
            "gewuerz",
            "linse",
            "dose",
            "tomatenmark",
            "essig",
            "honig",
            "kakao",
            "backpulver",
            "haferflock",
            "senf",
            "sauce",
            "soße",
            "sosse",
            "konserv",
        ),
    ),
)

_UNIT_ALIASES: dict[str, tuple[str, Decimal, str]] = {}
for _alias, _factor, _canonical in (
    ("mg", Decimal("0.001"), "g"),
    ("milligramm", Decimal("0.001"), "g"),
    ("g", Decimal("1"), "g"),
    ("gramm", Decimal("1"), "g"),
    ("gram", Decimal("1"), "g"),
    ("gr", Decimal("1"), "g"),
    ("kg", Decimal("1000"), "g"),
    ("kilogramm", Decimal("1000"), "g"),
    ("kilogram", Decimal("1000"), "g"),
):
    _UNIT_ALIASES[_alias] = ("mass", _factor, _canonical)
for _alias, _factor, _canonical in (
    ("ml", Decimal("1"), "ml"),
    ("milliliter", Decimal("1"), "ml"),
    ("millilitre", Decimal("1"), "ml"),
    ("cl", Decimal("10"), "ml"),
    ("l", Decimal("1000"), "ml"),
    ("liter", Decimal("1000"), "ml"),
    ("litre", Decimal("1000"), "ml"),
):
    _UNIT_ALIASES[_alias] = ("volume", _factor, _canonical)
for _alias in ("stück", "stueck", "stuck", "stk"):
    _UNIT_ALIASES[_alias] = ("count", Decimal("1"), "Stück")


@dataclass
class _Aggregate:
    item_key: str
    ingredient: Ingredient
    amount: Decimal | None
    amount_text: str | None
    unit: str | None
    category: str
    sources: list[ShoppingItemSource] = field(default_factory=list)


def suggest_category(name: str) -> str:
    words = re.findall(r"[\w]+", name.casefold())
    for category, keywords in _CATEGORY_KEYWORDS:
        if any(word.startswith(keyword) for word in words for keyword in keywords):
            return category
    return "Sonstiges"


def _unit_profile(unit: str | None) -> tuple[str, Decimal, str | None, str]:
    if not unit:
        return "unitless", Decimal("1"), None, ""
    cleaned = unit.strip()
    normalized = normalize_name(cleaned.rstrip("."))
    known = _UNIT_ALIASES.get(normalized)
    if known:
        dimension, factor, display_unit = known
        return dimension, factor, display_unit, display_unit.casefold()
    return f"unit:{normalized}", Decimal("1"), cleaned, normalized


def _item_key(
    ingredient_id: int,
    kind: str,
    dimension: str,
    unit_key: str,
    amount_text: str | None = None,
) -> str:
    text_key = normalize_name(amount_text) if amount_text else ""
    return f"ingredient:{ingredient_id}:{kind}:{dimension}:{unit_key}:{text_key}"


def _week_dates(week_start: date, selected_dates: list[date] | None) -> list[date]:
    start, end = week_bounds(week_start)
    if start != week_start:
        raise ValueError("The week start must be a Monday.")
    dates = (
        selected_dates
        if selected_dates is not None
        else [start + timedelta(days=n) for n in range(7)]
    )
    if not dates or any(day < start or day > end for day in dates):
        raise ValueError("Selected dates must belong to the requested week.")
    return sorted(set(dates))


def get_or_create_state(
    db: Session,
    week_start: date,
    item_key: str,
    ingredient_id: int,
) -> ShoppingItemState:
    state = db.scalar(
        select(ShoppingItemState).where(
            ShoppingItemState.week_start == week_start,
            ShoppingItemState.item_key == item_key,
        )
    )
    if state is None:
        state = ShoppingItemState(
            week_start=week_start,
            item_key=item_key,
            ingredient_id=ingredient_id,
            manual=False,
        )
        db.add(state)
    return state


def get_week_selection(db: Session, week_start: date) -> list[date]:
    selection = db.get(ShoppingWeekSelection, week_start)
    if selection is None:
        return _week_dates(week_start, None)
    try:
        stored_dates = [date.fromisoformat(value) for value in selection.selected_dates]
        return _week_dates(week_start, stored_dates)
    except (TypeError, ValueError) as exc:
        raise ValueError("Stored shopping day selection is invalid.") from exc


def save_week_selection(
    db: Session,
    week_start: date,
    selected_dates: list[date],
) -> list[date]:
    dates = _week_dates(week_start, selected_dates)
    selection = db.get(ShoppingWeekSelection, week_start)
    if selection is None:
        selection = ShoppingWeekSelection(week_start=week_start, selected_dates=[])
        db.add(selection)
    selection.selected_dates = [day.isoformat() for day in dates]
    db.commit()
    return dates


def build_shopping_list(
    db: Session,
    week_start: date,
    selected_dates: list[date] | None = None,
) -> tuple[list[date], list[ShoppingListItem]]:
    dates = _week_dates(week_start, selected_dates)
    entries = db.scalars(
        select(MealPlanEntry)
        .options(
            selectinload(MealPlanEntry.recipe)
            .selectinload(Recipe.ingredients)
            .selectinload(RecipeIngredient.ingredient)
        )
        .where(MealPlanEntry.planned_date.in_(dates))
        .order_by(MealPlanEntry.planned_date, MealPlanEntry.id)
    ).all()
    aggregates: dict[str, _Aggregate] = {}

    for entry in entries:
        recipe = entry.recipe
        for recipe_ingredient in recipe.ingredients:
            ingredient = recipe_ingredient.ingredient
            dimension, conversion_factor, display_unit, unit_key = _unit_profile(
                recipe_ingredient.unit
            )
            if recipe_ingredient.amount is not None:
                kind = "numeric"
                item_key = _item_key(ingredient.id, kind, dimension, unit_key)
            elif recipe_ingredient.amount_text:
                kind = "text"
                item_key = _item_key(
                    ingredient.id,
                    kind,
                    dimension,
                    unit_key,
                    recipe_ingredient.amount_text,
                )
            else:
                kind = "unspecified"
                item_key = _item_key(ingredient.id, kind, dimension, unit_key)

            aggregate = aggregates.get(item_key)
            if aggregate is None:
                aggregate = _Aggregate(
                    item_key=item_key,
                    ingredient=ingredient,
                    amount=Decimal("0") if kind == "numeric" else None,
                    amount_text=recipe_ingredient.amount_text if kind == "text" else None,
                    unit=display_unit,
                    category=ingredient.shopping_category_override
                    or suggest_category(ingredient.name),
                )
                aggregates[item_key] = aggregate

            if kind == "numeric":
                assert recipe_ingredient.amount is not None
                scaled = scale_amount(
                    recipe_ingredient.amount,
                    entry.planned_servings,
                    recipe.base_servings,
                )
                aggregate.amount = (aggregate.amount or Decimal("0")) + (scaled * conversion_factor)

            source = ShoppingItemSource(
                recipe_id=recipe.id,
                recipe_title=recipe.title,
                planned_date=entry.planned_date,
                note=recipe_ingredient.note,
            )
            if source not in aggregate.sources:
                aggregate.sources.append(source)

    states = db.scalars(
        select(ShoppingItemState).where(ShoppingItemState.week_start == week_start)
    ).all()
    state_by_key = {state.item_key: state for state in states}
    items: list[ShoppingListItem] = []

    for aggregate in aggregates.values():
        state = state_by_key.get(aggregate.item_key)
        amount = (
            state.amount_override
            if state is not None and state.amount_override is not None
            else aggregate.amount
        )
        amount_text = (
            state.amount_text_override
            if state is not None and state.amount_text_override is not None
            else aggregate.amount_text
        )
        if state is not None and state.amount_override is not None:
            amount_text = None
        items.append(
            ShoppingListItem(
                id=aggregate.item_key,
                item_key=aggregate.item_key,
                ingredient_id=aggregate.ingredient.id,
                name=aggregate.ingredient.name,
                amount=amount,
                amount_text=amount_text,
                unit=(
                    state.unit_override
                    if state is not None and state.unit_override is not None
                    else aggregate.unit
                ),
                category=aggregate.category,
                category_override=aggregate.ingredient.shopping_category_override,
                checked=state.checked if state is not None else False,
                manual=False,
                has_override=bool(
                    state
                    and (
                        state.amount_override is not None
                        or state.amount_text_override is not None
                        or state.unit_override is not None
                    )
                ),
                position=state.position if state is not None else 0,
                sources=aggregate.sources,
            )
        )

    for state in states:
        if not state.manual or not state.manual_name:
            continue
        category = state.category_override or suggest_category(state.manual_name)
        items.append(
            ShoppingListItem(
                id=f"manual:{state.id}",
                item_key=state.item_key,
                ingredient_id=None,
                name=state.manual_name,
                amount=state.amount_override,
                amount_text=state.amount_text_override,
                unit=state.unit_override,
                category=category,
                category_override=state.category_override,
                checked=state.checked,
                manual=True,
                has_override=False,
                position=state.position,
                sources=[],
            )
        )

    items.sort(key=lambda item: (item.category.casefold(), item.name.casefold(), item.position))
    return dates, items


def create_manual_state(
    db: Session,
    week_start: date,
    name: str,
    amount: Decimal | None,
    amount_text: str | None,
    unit: str | None,
    category_override: str | None,
) -> ShoppingItemState:
    last_position = db.scalar(
        select(ShoppingItemState.position)
        .where(ShoppingItemState.week_start == week_start, ShoppingItemState.manual.is_(True))
        .order_by(ShoppingItemState.position.desc())
        .limit(1)
    )
    state = ShoppingItemState(
        week_start=week_start,
        item_key="manual:pending",
        manual=True,
        manual_name=name,
        amount_override=amount,
        amount_text_override=amount_text,
        unit_override=unit,
        category_override=category_override,
        position=(last_position or 0) + 1,
    )
    db.add(state)
    db.flush()
    state.item_key = f"manual:{state.id}"
    return state
