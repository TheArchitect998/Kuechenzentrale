from sqlalchemy import select
from sqlalchemy.orm import Session

from app.models import Category, Ingredient, Recipe, RecipeIngredient, RecipeStep, Tag
from app.schemas.recipe import RecipeCreate, RecipeIngredientInput, RecipeUpdate


def normalize_name(value: str) -> str:
    return " ".join(value.casefold().split())


def resolve_names(db: Session, names: list[str], model: type[Category] | type[Tag]):
    records = []
    seen = set()
    for name in names:
        normalized = normalize_name(name)
        if normalized in seen:
            continue
        seen.add(normalized)
        record = next(
            (
                pending
                for pending in db.new
                if isinstance(pending, model) and pending.normalized_name == normalized
            ),
            None,
        )
        if record is None:
            record = db.scalar(select(model).where(model.normalized_name == normalized))
        if record is None:
            record = model(name=name, normalized_name=normalized)
            db.add(record)
        records.append(record)
    return records


def resolve_ingredient(db: Session, name: str) -> Ingredient:
    normalized = normalize_name(name)
    ingredient = next(
        (
            pending
            for pending in db.new
            if isinstance(pending, Ingredient) and pending.normalized_name == normalized
        ),
        None,
    )
    if ingredient is None:
        ingredient = db.scalar(select(Ingredient).where(Ingredient.normalized_name == normalized))
    if ingredient is None:
        ingredient = Ingredient(name=name, normalized_name=normalized)
        db.add(ingredient)
    return ingredient


def recipe_ingredient(
    db: Session, ingredient_input: RecipeIngredientInput, position: int
) -> RecipeIngredient:
    return RecipeIngredient(
        ingredient=resolve_ingredient(db, ingredient_input.name),
        amount=ingredient_input.amount,
        amount_text=ingredient_input.amount_text or None,
        unit=ingredient_input.unit or None,
        note=ingredient_input.note or None,
        position=position,
    )


def set_recipe_fields(db: Session, recipe: Recipe, data: RecipeCreate | RecipeUpdate) -> None:
    recipe.title = data.title
    recipe.description = data.description
    recipe.source_url = str(data.source_url) if data.source_url else None
    recipe.base_servings = data.base_servings
    recipe.preparation_minutes = data.preparation_minutes
    recipe.cooking_minutes = data.cooking_minutes
    recipe.ingredients = [
        recipe_ingredient(db, ingredient, position)
        for position, ingredient in enumerate(data.ingredients)
    ]
    recipe.steps = [
        RecipeStep(position=position, instruction=instruction)
        for position, instruction in enumerate(data.steps)
    ]
    recipe.categories = resolve_names(db, data.categories, Category)
    recipe.tags = resolve_names(db, data.tags, Tag)
