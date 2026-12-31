import re
import unicodedata
from dataclasses import dataclass, field
from datetime import date, timedelta
from decimal import Decimal

from sqlalchemy import select
from sqlalchemy.orm import Session, selectinload

from app.models import (
    HouseholdAlwaysAvailableIngredient,
    HouseholdIngredientCategory,
    Ingredient,
    MealPlanEntry,
    Recipe,
    RecipeIngredient,
    ShoppingItemState,
    ShoppingWeekSelection,
)
from app.schemas.shopping import (
    AlwaysAvailableIngredient,
    ShoppingItemSource,
    ShoppingListItem,
)
from app.services.meal_planning import scale_amount, week_bounds
from app.services.recipes import normalize_name

SHOPPING_CATEGORIES = (
    "Obst & Gemüse",
    "Kühlung",
    "Fleisch & Fisch",
    "Backwaren",
    "Getränke",
    "Gewürze",
    "Tiefkühl",
    "Vorrat",
    "Sonstiges",
)

_CATEGORY_NAMES: dict[str, set[str]] = {
    "Obst & Gemüse": {
        "apfel",
        "äpfel",
        "birne",
        "birnen",
        "banane",
        "bananen",
        "erdbeere",
        "erdbeeren",
        "preiselbeere",
        "preiselbeeren",
        "kartoffel",
        "kartoffeln",
        "karotte",
        "karotten",
        "möhre",
        "möhren",
        "zwiebel",
        "zwiebeln",
        "tomate",
        "tomaten",
        "gurke",
        "gurken",
        "paprika",
        "salat",
        "zucchini",
        "brokkoli",
        "blumenkohl",
        "knoblauch",
        "knoblauchzehe",
        "knoblauchzehen",
        "ingwer",
        "zitrone",
        "zitronen",
        "limette",
        "limetten",
        "spinat",
        "pilz",
        "pilze",
        "gemüse",
        "gemuese",
        "obst",
        "avocado",
        "avocados",
        "sellerie",
        "lauch",
        "kohl",
        "bohne",
        "bohnen",
        "erbse",
        "erbsen",
        "mais",
        "champignon",
        "champignons",
        "schnittlauch",
        "petersilie",
        "basilikum",
        "minze",
        "pfefferminze",
        "dill",
    },
    "Kühlung": {
        "milch",
        "sahne",
        "schlagsahne",
        "butter",
        "käse",
        "kaese",
        "joghurt",
        "quark",
        "magerquark",
        "speisequark",
        "schmand",
        "saure sahne",
        "crème fraîche",
        "crème fraiche",
        "creme fraîche",
        "creme fraiche",
        "ei",
        "eier",
        "frischkäse",
        "frischkaese",
        "mascarpone",
        "mozzarella",
        "skyr",
        "tofu",
        "buttermilch",
        "feta",
        "gouda",
        "parmesan",
        "sauerrahm",
    },
    "Fleisch & Fisch": {
        "fleisch",
        "hähnchen",
        "haehnchen",
        "hähnchenbrust",
        "huhn",
        "rind",
        "rindfleisch",
        "schwein",
        "schweinefleisch",
        "hack",
        "hackfleisch",
        "speck",
        "wurst",
        "würstchen",
        "wuerstchen",
        "lachs",
        "fisch",
        "garnele",
        "garnelen",
        "thunfisch",
    },
    "Backwaren": {
        "brot",
        "brote",
        "brötchen",
        "broetchen",
        "toast",
        "croissant",
        "croissants",
        "baguette",
        "baguettes",
    },
    "Getränke": {
        "wasser",
        "saft",
        "säfte",
        "saefte",
        "kaffee",
        "tee",
        "wein",
        "bier",
        "limonade",
        "limonaden",
        "mineralwasser",
        "orangensaft",
        "apfelsaft",
    },
    "Gewürze": {
        "pfeffer",
        "salz",
        "gewürz",
        "gewürze",
        "gewuerz",
        "gewuerze",
        "curry",
        "paprikapulver",
        "currypulver",
        "zimt",
        "muskat",
        "muskatnuss",
        "kreuzkümmel",
        "kreuzkuemmel",
        "kümmel",
        "kuemmel",
        "chili",
        "chilipulver",
        "kurkuma",
        "oregano",
        "thymian",
        "rosmarin",
        "lorbeerblatt",
        "lorbeerblätter",
        "nelke",
        "nelken",
    },
    "Tiefkühl": {"tiefkühlkost", "tiefkuehlkost"},
    "Vorrat": {
        "mehl",
        "zucker",
        "nudel",
        "nudeln",
        "pasta",
        "reis",
        "öl",
        "oel",
        "olivenöl",
        "olivenoel",
        "sonnenblumenöl",
        "sonnenblumenoel",
        "linse",
        "linsen",
        "tomatenmark",
        "essig",
        "honig",
        "kakao",
        "backpulver",
        "haferflocke",
        "haferflocken",
        "senf",
        "sauce",
        "soße",
        "sosse",
        "marmelade",
        "konfitüre",
        "konfituere",
        "kichererbse",
        "kichererbsen",
        "konserve",
        "konserven",
        "dosentomaten",
        "brühe",
        "bruehe",
        "vanillezucker",
        "kakaopulver",
        "milchpulver",
        "puddingpulver",
        "ketchup",
        "mango-chutney",
        "cognac",
        "agavensaft",
        "backkakao",
        "mandel",
        "mandeln",
        "light muscovado zucker",
        "mayonnaise",
        "tafelmeerrettich",
        "zartbitterschokolade",
        "zitronensaft",
    },
}

_CATEGORY_BY_NAME = {
    unicodedata.normalize("NFC", normalize_name(name)): category
    for category, names in _CATEGORY_NAMES.items()
    for name in names
}
_CATEGORY_MODIFIERS = (
    (re.compile(r"(?<!\w)(?:tk|tiefkühl(?:kost)?|tiefkuehl(?:kost)?)(?!\w)"), "Tiefkühl"),
    (
        re.compile(r"(?<!\w)(?:aus (?:dem|der) (?:glas|dose)|getrocknet(?:e[rmns]?)?)(?!\w)"),
        "Vorrat",
    ),
)
_DESCRIPTORS = re.compile(
    r"(?<!\w)(?:frisch\s+gemahlen|frisch|gemahlen|mild|mittelscharf|scharf|edelsüss|edelsuess)(?!\w)"
)
_LEADING_ADJECTIVES = re.compile(
    r"^(?:(?:griechisch|körnig|koernig|frisch|reif|weich|gemahlen|gehackt|gestiftet|"
    r"geschnitten|gehobelt|mild|scharf|grob|fein|"
    r"rot|grün|gruen|gelb|weiss|schwarz|braun)(?:e|er|es|en|em)?\s+)+"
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
    normalized = unicodedata.normalize("NFC", normalize_name(name))
    if normalized in _CATEGORY_BY_NAME:
        return _CATEGORY_BY_NAME[normalized]
    for modifier, category in _CATEGORY_MODIFIERS:
        if modifier.search(normalized):
            return category
    cleaned = re.sub(r"\([^)]*\)", " ", normalized).split(",", 1)[0]
    cleaned = normalize_name(_DESCRIPTORS.sub(" ", cleaned))
    cleaned = _LEADING_ADJECTIVES.sub("", cleaned)
    if cleaned in _CATEGORY_BY_NAME:
        return _CATEGORY_BY_NAME[cleaned]
    if cleaned.endswith("pulver"):
        return "Gewürze"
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
    household_id: int,
    week_start: date,
    item_key: str,
    ingredient_id: int,
) -> ShoppingItemState:
    state = db.scalar(
        select(ShoppingItemState).where(
            ShoppingItemState.household_id == household_id,
            ShoppingItemState.week_start == week_start,
            ShoppingItemState.item_key == item_key,
        )
    )
    if state is None:
        state = ShoppingItemState(
            household_id=household_id,
            week_start=week_start,
            item_key=item_key,
            ingredient_id=ingredient_id,
            manual=False,
        )
        db.add(state)
    return state


def get_week_selection(db: Session, household_id: int, week_start: date) -> list[date]:
    selection = db.get(ShoppingWeekSelection, (household_id, week_start))
    if selection is None:
        return _week_dates(week_start, None)
    try:
        stored_dates = [date.fromisoformat(value) for value in selection.selected_dates]
        return _week_dates(week_start, stored_dates)
    except (TypeError, ValueError) as exc:
        raise ValueError("Stored shopping day selection is invalid.") from exc


def save_week_selection(
    db: Session,
    household_id: int,
    week_start: date,
    selected_dates: list[date],
) -> list[date]:
    dates = _week_dates(week_start, selected_dates)
    selection = db.get(ShoppingWeekSelection, (household_id, week_start))
    if selection is None:
        selection = ShoppingWeekSelection(
            household_id=household_id, week_start=week_start, selected_dates=[]
        )
        db.add(selection)
    selection.selected_dates = [day.isoformat() for day in dates]
    db.commit()
    return dates


def build_shopping_list(
    db: Session,
    household_id: int,
    week_start: date,
    selected_dates: list[date] | None = None,
) -> tuple[list[date], list[ShoppingListItem], list[AlwaysAvailableIngredient]]:
    dates = _week_dates(week_start, selected_dates)
    entries = db.scalars(
        select(MealPlanEntry)
        .options(
            selectinload(MealPlanEntry.recipe)
            .selectinload(Recipe.ingredients)
            .selectinload(RecipeIngredient.ingredient)
        )
        .where(MealPlanEntry.household_id == household_id, MealPlanEntry.planned_date.in_(dates))
        .order_by(MealPlanEntry.planned_date, MealPlanEntry.id)
    ).all()
    aggregates: dict[str, _Aggregate] = {}
    categories = {
        row.ingredient_id: row.category
        for row in db.scalars(
            select(HouseholdIngredientCategory).where(
                HouseholdIngredientCategory.household_id == household_id
            )
        )
    }
    always_available_states = db.scalars(
        select(HouseholdAlwaysAvailableIngredient).where(
            HouseholdAlwaysAvailableIngredient.household_id == household_id
        )
    ).all()
    always_available_by_id = {state.ingredient_id: state for state in always_available_states}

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
                    category=categories.get(ingredient.id) or suggest_category(ingredient.name),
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
        select(ShoppingItemState).where(
            ShoppingItemState.household_id == household_id,
            ShoppingItemState.week_start == week_start,
        )
    ).all()
    state_by_key = {state.item_key: state for state in states}
    items: list[ShoppingListItem] = []
    low_aggregates: dict[int, list[_Aggregate]] = {}

    for aggregate in aggregates.values():
        state = state_by_key.get(aggregate.item_key)
        always_state = always_available_by_id.get(aggregate.ingredient.id)
        if always_state is not None and not always_state.is_low:
            if state is None or not state.checked:
                continue
        elif always_state is not None:
            low_aggregates.setdefault(aggregate.ingredient.id, []).append(aggregate)
            continue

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
                category_override=categories.get(aggregate.ingredient.id),
                checked=state.checked if state is not None else False,
                manual=False,
                is_always_available=always_state is not None,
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

    for ingredient_id, ingredient_aggregates in low_aggregates.items():
        aggregate = ingredient_aggregates[0]
        state = state_by_key.get(aggregate.item_key)
        compatible_quantities = len(ingredient_aggregates) > 1 and all(
            candidate.unit == aggregate.unit
            and candidate.amount is not None
            and candidate.amount_text is None
            for candidate in ingredient_aggregates
        )
        amount = (
            sum(
                (candidate.amount or Decimal("0") for candidate in ingredient_aggregates),
                Decimal("0"),
            )
            if compatible_quantities
            else aggregate.amount
            if len(ingredient_aggregates) == 1
            else None
        )
        amount_text = aggregate.amount_text if len(ingredient_aggregates) == 1 else None
        unit = aggregate.unit if len(ingredient_aggregates) == 1 or compatible_quantities else None
        sources: list[ShoppingItemSource] = []
        for candidate in ingredient_aggregates:
            for source in candidate.sources:
                if source not in sources:
                    sources.append(source)
        items.append(
            ShoppingListItem(
                id=aggregate.item_key,
                item_key=aggregate.item_key,
                ingredient_id=ingredient_id,
                name=aggregate.ingredient.name,
                amount=state.amount_override
                if state is not None and state.amount_override is not None
                else amount,
                amount_text=(
                    state.amount_text_override
                    if state is not None and state.amount_text_override is not None
                    else amount_text
                ),
                unit=(
                    state.unit_override
                    if state is not None and state.unit_override is not None
                    else unit
                ),
                category=aggregate.category,
                category_override=categories.get(ingredient_id),
                checked=state.checked if state is not None else False,
                manual=False,
                is_always_available=True,
                has_override=bool(
                    state
                    and (
                        state.amount_override is not None
                        or state.amount_text_override is not None
                        or state.unit_override is not None
                    )
                ),
                position=state.position if state is not None else 0,
                sources=sources,
            )
        )

    aggregate_ingredient_ids = {aggregate.ingredient.id for aggregate in aggregates.values()}
    pantry_ingredients = (
        {
            ingredient.id: ingredient
            for ingredient in db.scalars(
                select(Ingredient).where(Ingredient.id.in_(always_available_by_id))
            )
        }
        if always_available_by_id
        else {}
    )
    checked_ingredient_ids = {
        state.ingredient_id for state in states if state.ingredient_id is not None and state.checked
    }
    for ingredient_id, always_state in always_available_by_id.items():
        item_key = f"always:{ingredient_id}"
        state = state_by_key.get(item_key)
        if ingredient_id in aggregate_ingredient_ids or (
            not always_state.is_low and (state is None or not state.checked)
        ):
            continue
        ingredient = pantry_ingredients[ingredient_id]
        items.append(
            ShoppingListItem(
                id=item_key,
                item_key=item_key,
                ingredient_id=ingredient_id,
                name=ingredient.name,
                amount=state.amount_override if state is not None else None,
                amount_text=state.amount_text_override if state is not None else None,
                unit=state.unit_override if state is not None else None,
                category=categories.get(ingredient_id) or suggest_category(ingredient.name),
                category_override=categories.get(ingredient_id),
                checked=state.checked if state is not None else False,
                manual=False,
                is_always_available=True,
                has_override=bool(
                    state
                    and (
                        state.amount_override is not None
                        or state.amount_text_override is not None
                        or state.unit_override is not None
                    )
                ),
                position=state.position if state is not None else 0,
                sources=[],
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
    always_available = [
        AlwaysAvailableIngredient(
            ingredient_id=ingredient.id,
            name=ingredient.name,
            category=categories.get(ingredient.id) or suggest_category(ingredient.name),
        )
        for ingredient in pantry_ingredients.values()
        if not always_available_by_id[ingredient.id].is_low
        and ingredient.id not in checked_ingredient_ids
    ]
    included_always_ids = {item.ingredient_id for item in always_available}
    for aggregate in aggregates.values():
        always_state = always_available_by_id.get(aggregate.ingredient.id)
        if (
            always_state is not None
            and not always_state.is_low
            and aggregate.ingredient.id not in checked_ingredient_ids
            and aggregate.ingredient.id not in included_always_ids
        ):
            always_available.append(
                AlwaysAvailableIngredient(
                    ingredient_id=aggregate.ingredient.id,
                    name=aggregate.ingredient.name,
                    category=aggregate.category,
                )
            )
            included_always_ids.add(aggregate.ingredient.id)
    always_available.sort(key=lambda item: (item.category.casefold(), item.name.casefold()))
    return dates, items, always_available


def create_manual_state(
    db: Session,
    household_id: int,
    week_start: date,
    name: str,
    amount: Decimal | None,
    amount_text: str | None,
    unit: str | None,
    category_override: str | None,
) -> ShoppingItemState:
    last_position = db.scalar(
        select(ShoppingItemState.position)
        .where(
            ShoppingItemState.household_id == household_id,
            ShoppingItemState.week_start == week_start,
            ShoppingItemState.manual.is_(True),
        )
        .order_by(ShoppingItemState.position.desc())
        .limit(1)
    )
    state = ShoppingItemState(
        household_id=household_id,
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
