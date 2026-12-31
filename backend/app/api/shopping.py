from datetime import date, timedelta

from fastapi import APIRouter, Depends, HTTPException, Query, Response, status
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.auth import require_household
from app.db.session import get_db
from app.models import (
    HouseholdAlwaysAvailableIngredient,
    HouseholdIngredientCategory,
    Ingredient,
    ShoppingItemState,
)
from app.schemas.shopping import (
    AlwaysAvailableIngredientUpdate,
    ManualShoppingItemCreate,
    ManualShoppingItemUpdate,
    PantryIngredientCreate,
    PantryIngredientOutput,
    ShoppingItemUpdate,
    ShoppingListItem,
    ShoppingListOutput,
    ShoppingSelectionUpdate,
)
from app.services.recipes import resolve_ingredient
from app.services.shopping import (
    SHOPPING_CATEGORIES,
    build_shopping_list,
    create_manual_state,
    get_or_create_state,
    get_week_selection,
    save_week_selection,
    suggest_category,
)

router = APIRouter(prefix="/api", tags=["shopping list"])


def validate_week_start(week_start: date) -> None:
    if week_start.weekday() != 0:
        raise HTTPException(status_code=422, detail="Der Wochenbeginn muss ein Montag sein.")


def validate_category(category: str | None) -> None:
    if category is not None and category not in SHOPPING_CATEGORIES:
        raise HTTPException(status_code=422, detail="Unbekannte Einkaufskategorie.")


def get_item_state(
    db: Session,
    household_id: int,
    week_start: date,
    state_id: int,
) -> ShoppingItemState:
    state = db.scalar(
        select(ShoppingItemState).where(
            ShoppingItemState.id == state_id,
            ShoppingItemState.household_id == household_id,
            ShoppingItemState.week_start == week_start,
            ShoppingItemState.manual.is_(True),
        )
    )
    if state is None:
        raise HTTPException(status_code=404, detail="Manueller Einkaufseintrag nicht gefunden.")
    return state


def read_manual_item(
    db: Session, household_id: int, week_start: date, state_id: int
) -> ShoppingListItem:
    _, items, _ = build_shopping_list(db, household_id, week_start)
    item = next((candidate for candidate in items if candidate.id == f"manual:{state_id}"), None)
    if item is None:
        raise HTTPException(status_code=404, detail="Manueller Einkaufseintrag nicht gefunden.")
    return item


def pantry_ingredient_output(
    db: Session,
    household_id: int,
    ingredient: Ingredient,
    is_low: bool,
    already_present: bool = False,
) -> PantryIngredientOutput:
    category = db.get(HouseholdIngredientCategory, (household_id, ingredient.id))
    return PantryIngredientOutput(
        ingredient_id=ingredient.id,
        name=ingredient.name,
        category=category.category if category is not None else suggest_category(ingredient.name),
        is_low=is_low,
        already_present=already_present,
    )


@router.get("/ingredients/always-available", response_model=list[PantryIngredientOutput])
def list_always_available_ingredients(
    household_id: int = Depends(require_household),
    db: Session = Depends(get_db),
) -> list[PantryIngredientOutput]:
    records = db.execute(
        select(Ingredient, HouseholdAlwaysAvailableIngredient)
        .join(
            HouseholdAlwaysAvailableIngredient,
            HouseholdAlwaysAvailableIngredient.ingredient_id == Ingredient.id,
        )
        .where(HouseholdAlwaysAvailableIngredient.household_id == household_id)
        .order_by(Ingredient.name)
    ).all()
    categories = {
        row.ingredient_id: row.category
        for row in db.scalars(
            select(HouseholdIngredientCategory).where(
                HouseholdIngredientCategory.household_id == household_id
            )
        )
    }
    items = [
        PantryIngredientOutput(
            ingredient_id=ingredient.id,
            name=ingredient.name,
            category=categories.get(ingredient.id) or suggest_category(ingredient.name),
            is_low=state.is_low,
        )
        for ingredient, state in records
    ]
    return sorted(items, key=lambda item: (item.category.casefold(), item.name.casefold()))


@router.post(
    "/ingredients/always-available",
    response_model=PantryIngredientOutput,
)
def add_always_available_ingredient(
    data: PantryIngredientCreate,
    household_id: int = Depends(require_household),
    db: Session = Depends(get_db),
) -> PantryIngredientOutput:
    ingredient = resolve_ingredient(db, data.name)
    db.flush()
    state = db.get(HouseholdAlwaysAvailableIngredient, (household_id, ingredient.id))
    if state is not None:
        return pantry_ingredient_output(
            db, household_id, ingredient, state.is_low, already_present=True
        )

    state = HouseholdAlwaysAvailableIngredient(
        household_id=household_id,
        ingredient_id=ingredient.id,
        is_low=False,
    )
    db.add(state)
    db.commit()
    return pantry_ingredient_output(db, household_id, ingredient, state.is_low)


@router.get("/shopping-categories", response_model=list[str])
def list_shopping_categories() -> list[str]:
    return list(SHOPPING_CATEGORIES)


@router.get("/shopping-lists/{week_start}", response_model=ShoppingListOutput)
def read_shopping_list(
    week_start: date,
    dates: list[date] | None = Query(default=None),
    household_id: int = Depends(require_household),
    db: Session = Depends(get_db),
) -> ShoppingListOutput:
    validate_week_start(week_start)
    start = week_start
    end = start + timedelta(days=6)
    if dates is not None and (not dates or any(day < start or day > end for day in dates)):
        raise HTTPException(
            status_code=422,
            detail="Die ausgewählten Tage müssen innerhalb der angegebenen Woche liegen.",
        )
    try:
        selected_dates = (
            dates if dates is not None else get_week_selection(db, household_id, week_start)
        )
        selected_dates, items, always_available = build_shopping_list(
            db, household_id, week_start, selected_dates
        )
    except ValueError as exc:
        raise HTTPException(status_code=422, detail=str(exc)) from exc
    return ShoppingListOutput(
        week_start=week_start,
        selected_dates=selected_dates,
        categories=list(SHOPPING_CATEGORIES),
        items=items,
        always_available=always_available,
    )


@router.put("/shopping-lists/{week_start}/selection", response_model=list[date])
def update_shopping_selection(
    week_start: date,
    data: ShoppingSelectionUpdate,
    household_id: int = Depends(require_household),
    db: Session = Depends(get_db),
) -> list[date]:
    validate_week_start(week_start)
    start = week_start
    end = start + timedelta(days=6)
    if any(day < start or day > end for day in data.selected_dates):
        raise HTTPException(
            status_code=422,
            detail="Die ausgewählten Tage müssen innerhalb der angegebenen Woche liegen.",
        )
    try:
        return save_week_selection(db, household_id, week_start, data.selected_dates)
    except ValueError as exc:
        raise HTTPException(status_code=422, detail=str(exc)) from exc


@router.put("/shopping-lists/{week_start}/items", response_model=ShoppingListItem)
def update_shopping_item(
    week_start: date,
    data: ShoppingItemUpdate,
    household_id: int = Depends(require_household),
    db: Session = Depends(get_db),
) -> ShoppingListItem:
    validate_week_start(week_start)
    if not data.model_fields_set - {"item_key"}:
        raise HTTPException(status_code=422, detail="Mindestens ein Feld muss geändert werden.")
    validate_category(data.category_override)

    _, items, _ = build_shopping_list(db, household_id, week_start)
    item = next((candidate for candidate in items if candidate.item_key == data.item_key), None)
    if item is None or item.ingredient_id is None:
        raise HTTPException(status_code=404, detail="Einkaufseintrag nicht gefunden.")

    state = get_or_create_state(db, household_id, week_start, data.item_key, item.ingredient_id)
    fields = data.model_fields_set
    if "checked" in fields and data.checked is not None:
        state.checked = data.checked
        always_available = db.get(
            HouseholdAlwaysAvailableIngredient, (household_id, item.ingredient_id)
        )
        if always_available is not None:
            always_available.is_low = not data.checked
    if "amount_override" in fields:
        state.amount_override = data.amount_override
        if data.amount_override is not None:
            state.amount_text_override = None
    if "amount_text_override" in fields:
        state.amount_text_override = data.amount_text_override
        if data.amount_text_override is not None:
            state.amount_override = None
    if "unit_override" in fields:
        state.unit_override = data.unit_override
    if "category_override" in fields:
        category = db.get(HouseholdIngredientCategory, (household_id, item.ingredient_id))
        if data.category_override is None:
            if category is not None:
                db.delete(category)
        elif category is None:
            db.add(
                HouseholdIngredientCategory(
                    household_id=household_id,
                    ingredient_id=item.ingredient_id,
                    category=data.category_override,
                )
            )
        else:
            category.category = data.category_override

    db.commit()
    _, updated_items, _ = build_shopping_list(db, household_id, week_start)
    updated_item = next(
        (candidate for candidate in updated_items if candidate.item_key == data.item_key),
        None,
    )
    if updated_item is None:
        raise HTTPException(status_code=404, detail="Einkaufseintrag nicht gefunden.")
    return updated_item


@router.put(
    "/ingredients/{ingredient_id}/always-available",
    response_model=AlwaysAvailableIngredientUpdate,
)
def set_always_available_ingredient(
    ingredient_id: int,
    data: AlwaysAvailableIngredientUpdate,
    household_id: int = Depends(require_household),
    db: Session = Depends(get_db),
) -> AlwaysAvailableIngredientUpdate:
    ingredient = db.get(Ingredient, ingredient_id)
    if ingredient is None:
        raise HTTPException(status_code=404, detail="Zutat nicht gefunden.")
    state = db.get(HouseholdAlwaysAvailableIngredient, (household_id, ingredient_id))
    if state is None:
        state = HouseholdAlwaysAvailableIngredient(
            household_id=household_id,
            ingredient_id=ingredient_id,
            is_low=data.is_low,
        )
        db.add(state)
    else:
        state.is_low = data.is_low
    db.commit()
    return data


@router.delete(
    "/ingredients/{ingredient_id}/always-available",
    status_code=status.HTTP_204_NO_CONTENT,
)
def remove_always_available_ingredient(
    ingredient_id: int,
    household_id: int = Depends(require_household),
    db: Session = Depends(get_db),
) -> Response:
    state = db.get(HouseholdAlwaysAvailableIngredient, (household_id, ingredient_id))
    if state is None:
        raise HTTPException(status_code=404, detail="Immer-da-Zutat nicht gefunden.")
    db.delete(state)
    db.commit()
    return Response(status_code=status.HTTP_204_NO_CONTENT)


@router.post(
    "/shopping-lists/{week_start}/manual",
    response_model=ShoppingListItem,
    status_code=status.HTTP_201_CREATED,
)
def create_manual_item(
    week_start: date,
    data: ManualShoppingItemCreate,
    household_id: int = Depends(require_household),
    db: Session = Depends(get_db),
) -> ShoppingListItem:
    validate_week_start(week_start)
    validate_category(data.category_override)
    state = create_manual_state(
        db,
        household_id,
        week_start,
        data.name,
        data.amount,
        data.amount_text,
        data.unit,
        data.category_override,
    )
    db.commit()
    return read_manual_item(db, household_id, week_start, state.id)


@router.put(
    "/shopping-lists/{week_start}/manual/{state_id}",
    response_model=ShoppingListItem,
)
def update_manual_item(
    week_start: date,
    state_id: int,
    data: ManualShoppingItemUpdate,
    household_id: int = Depends(require_household),
    db: Session = Depends(get_db),
) -> ShoppingListItem:
    validate_week_start(week_start)
    validate_category(data.category_override)
    if not data.model_fields_set:
        raise HTTPException(status_code=422, detail="Mindestens ein Feld muss geändert werden.")

    state = get_item_state(db, household_id, week_start, state_id)
    fields = data.model_fields_set
    if "name" in fields and data.name is not None:
        state.manual_name = data.name
    if "checked" in fields and data.checked is not None:
        state.checked = data.checked
    if "amount_override" in fields:
        state.amount_override = data.amount_override
        if data.amount_override is not None:
            state.amount_text_override = None
    if "amount_text_override" in fields:
        state.amount_text_override = data.amount_text_override
        if data.amount_text_override is not None:
            state.amount_override = None
    if "unit_override" in fields:
        state.unit_override = data.unit_override
    if "category_override" in fields:
        state.category_override = data.category_override

    db.commit()
    return read_manual_item(db, household_id, week_start, state_id)


@router.delete(
    "/shopping-lists/{week_start}/manual/{state_id}",
    status_code=status.HTTP_204_NO_CONTENT,
)
def delete_manual_item(
    week_start: date,
    state_id: int,
    household_id: int = Depends(require_household),
    db: Session = Depends(get_db),
) -> Response:
    validate_week_start(week_start)
    state = get_item_state(db, household_id, week_start, state_id)
    db.delete(state)
    db.commit()
    return Response(status_code=status.HTTP_204_NO_CONTENT)
