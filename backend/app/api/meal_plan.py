from datetime import date, timedelta

from fastapi import APIRouter, Depends, HTTPException, Query, Response, status
from sqlalchemy import case, select
from sqlalchemy.orm import Session, selectinload

from app.auth import require_household
from app.db.session import get_db
from app.models import MealPlanEntry, Recipe, RecipeIngredient
from app.schemas.recipe import (
    MealPlanEntryInput,
    MealPlanEntryOutput,
    MealPlanWeek,
    RecipeIngredientOutput,
)
from app.services.meal_planning import scale_amount

router = APIRouter(prefix="/api/meal-plan", tags=["meal planning"])


def entry_options():
    return (
        selectinload(MealPlanEntry.recipe)
        .selectinload(Recipe.ingredients)
        .selectinload(RecipeIngredient.ingredient),
    )


def get_entry(db: Session, entry_id: int, household_id: int) -> MealPlanEntry:
    entry = db.scalar(
        select(MealPlanEntry)
        .options(*entry_options())
        .where(MealPlanEntry.id == entry_id, MealPlanEntry.household_id == household_id)
    )
    if entry is None:
        raise HTTPException(status_code=404, detail="Planeintrag nicht gefunden")
    return entry


def to_output(entry: MealPlanEntry) -> MealPlanEntryOutput:
    recipe = entry.recipe
    return MealPlanEntryOutput(
        id=entry.id,
        recipe_id=recipe.id,
        recipe_title=recipe.title,
        recipe_base_servings=recipe.base_servings,
        recipe_is_archived=recipe.is_archived,
        planned_date=entry.planned_date,
        meal_type=entry.meal_type,
        course=entry.course,
        planned_servings=entry.planned_servings,
        notes=entry.notes,
        ingredients=[
            RecipeIngredientOutput(
                name=item.ingredient.name,
                amount=(
                    scale_amount(
                        item.amount,
                        entry.planned_servings,
                        recipe.base_servings,
                    )
                    if item.amount is not None
                    else None
                ),
                amount_text=item.amount_text,
                unit=item.unit,
                note=item.note,
                position=item.position,
            )
            for item in recipe.ingredients
        ],
    )


def get_recipe(db: Session, recipe_id: int) -> Recipe:
    recipe = db.get(Recipe, recipe_id)
    if recipe is None:
        raise HTTPException(status_code=404, detail="Rezept nicht gefunden")
    return recipe


def ensure_active_recipe(recipe: Recipe, existing_recipe_id: int | None = None) -> None:
    if recipe.is_archived and recipe.id != existing_recipe_id:
        raise HTTPException(
            status_code=409,
            detail="Archivierte Rezepte können nicht neu eingeplant werden.",
        )


@router.get("", response_model=MealPlanWeek)
def read_week(
    week_start: date = Query(),
    household_id: int = Depends(require_household),
    db: Session = Depends(get_db),
) -> MealPlanWeek:
    if week_start.weekday() != 0:
        raise HTTPException(status_code=422, detail="Der Wochenbeginn muss ein Montag sein.")

    week_end = week_start + timedelta(days=6)
    entries = db.scalars(
        select(MealPlanEntry)
        .options(*entry_options())
        .where(
            MealPlanEntry.household_id == household_id,
            MealPlanEntry.planned_date.between(week_start, week_end),
        )
        .order_by(
            MealPlanEntry.planned_date,
            case(
                (MealPlanEntry.meal_type == "breakfast", 0),
                (MealPlanEntry.meal_type == "lunch", 1),
                (MealPlanEntry.meal_type == "afternoon", 2),
                else_=3,
            ),
            case(
                (MealPlanEntry.course == "starter", 0),
                (MealPlanEntry.course == "main", 1),
                (MealPlanEntry.course == "side", 2),
                (MealPlanEntry.course == "dessert", 3),
                else_=4,
            ),
            MealPlanEntry.id,
        )
    ).all()
    return MealPlanWeek(
        week_start=week_start,
        week_end=week_end,
        entries=[to_output(entry) for entry in entries],
    )


@router.post("", response_model=MealPlanEntryOutput, status_code=status.HTTP_201_CREATED)
def create_entry(
    data: MealPlanEntryInput,
    household_id: int = Depends(require_household),
    db: Session = Depends(get_db),
) -> MealPlanEntryOutput:
    recipe = get_recipe(db, data.recipe_id)
    ensure_active_recipe(recipe)
    entry = MealPlanEntry(**data.model_dump(), household_id=household_id)
    db.add(entry)
    db.commit()
    return to_output(get_entry(db, entry.id, household_id))


@router.put("/{entry_id}", response_model=MealPlanEntryOutput)
def update_entry(
    entry_id: int,
    data: MealPlanEntryInput,
    household_id: int = Depends(require_household),
    db: Session = Depends(get_db),
) -> MealPlanEntryOutput:
    entry = get_entry(db, entry_id, household_id)
    recipe = get_recipe(db, data.recipe_id)
    ensure_active_recipe(recipe, entry.recipe_id)
    for field, value in data.model_dump().items():
        setattr(entry, field, value)
    db.commit()
    return to_output(get_entry(db, entry.id, household_id))


@router.delete("/{entry_id}", status_code=status.HTTP_204_NO_CONTENT)
def delete_entry(
    entry_id: int, household_id: int = Depends(require_household), db: Session = Depends(get_db)
) -> Response:
    entry = get_entry(db, entry_id, household_id)
    db.delete(entry)
    db.commit()
    return Response(status_code=status.HTTP_204_NO_CONTENT)
