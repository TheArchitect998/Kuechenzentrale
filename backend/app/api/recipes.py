from datetime import UTC, datetime
from typing import Literal

from fastapi import APIRouter, Depends, File, HTTPException, Query, Response, UploadFile, status
from sqlalchemy import and_, func, or_, select
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session, selectinload
from sqlalchemy.orm.exc import StaleDataError

from app.auth import require_household
from app.db.session import get_db
from app.models import (
    Category,
    Ingredient,
    MealPlanEntry,
    Recipe,
    RecipeHouseholdState,
    RecipeIngredient,
    Tag,
)
from app.schemas.pdf_import import RecipeImportPreview
from app.schemas.recipe import (
    IngredientOption,
    NameOption,
    NamePage,
    RecipeCreate,
    RecipeDetail,
    RecipeFavoriteUpdate,
    RecipeIngredientOutput,
    RecipePage,
    RecipeRatingUpdate,
    RecipeSummary,
    RecipeUpdate,
)
from app.services.images import MAX_IMAGE_BYTES, image_content_type
from app.services.pdf_import import parse_pdf_upload
from app.services.recipes import normalize_name, set_recipe_fields

router = APIRouter(prefix="/api", tags=["recipes"])


@router.post("/recipes/import-pdf", response_model=RecipeImportPreview)
async def import_recipe_pdf(file: UploadFile = File(...)) -> RecipeImportPreview:
    try:
        parsed = await parse_pdf_upload(file)
    except ValueError as exc:
        raise HTTPException(status_code=422, detail=str(exc)) from exc
    return RecipeImportPreview.model_validate(parsed, from_attributes=True)


def recipe_options():
    return (
        selectinload(Recipe.ingredients).selectinload(RecipeIngredient.ingredient),
        selectinload(Recipe.steps),
        selectinload(Recipe.categories),
        selectinload(Recipe.tags),
    )


def recipe_state(recipe: Recipe, household_id: int) -> RecipeHouseholdState | None:
    return next(
        (state for state in recipe.household_states if state.household_id == household_id), None
    )


def editable_state(recipe: Recipe, household_id: int) -> RecipeHouseholdState:
    state = recipe_state(recipe, household_id)
    if state is None:
        state = RecipeHouseholdState(household_id=household_id, is_favorite=False)
        recipe.household_states.append(state)
    return state


def to_summary(recipe: Recipe, household_id: int) -> RecipeSummary:
    state = recipe_state(recipe, household_id)
    return RecipeSummary(
        id=recipe.id,
        title=recipe.title,
        description=recipe.description,
        base_servings=recipe.base_servings,
        preparation_minutes=recipe.preparation_minutes,
        cooking_minutes=recipe.cooking_minutes,
        rating=state.rating if state else None,
        is_favorite=state.is_favorite if state else False,
        last_cooked_at=state.last_cooked_at if state else None,
        has_image=recipe.image_content_type is not None,
        categories=[category.name for category in recipe.categories],
        tags=[tag.name for tag in recipe.tags],
        ingredient_names=[item.ingredient.name for item in recipe.ingredients],
        is_archived=recipe.is_archived,
        version=recipe.version,
        updated_at=recipe.updated_at,
    )


def to_detail(recipe: Recipe, household_id: int) -> RecipeDetail:
    summary = to_summary(recipe, household_id)
    return RecipeDetail(
        **summary.model_dump(),
        source_url=recipe.source_url,
        ingredients=[
            RecipeIngredientOutput(
                name=item.ingredient.name,
                amount=item.amount,
                amount_text=item.amount_text,
                unit=item.unit,
                note=item.note,
                position=item.position,
            )
            for item in recipe.ingredients
        ],
        steps=[step.instruction for step in recipe.steps],
        created_at=recipe.created_at,
    )


def get_recipe(db: Session, recipe_id: int) -> Recipe:
    recipe = db.scalar(select(Recipe).options(*recipe_options()).where(Recipe.id == recipe_id))
    if recipe is None:
        raise HTTPException(status_code=404, detail="Rezept nicht gefunden")
    return recipe


def save_or_conflict(db: Session) -> None:
    try:
        db.commit()
    except StaleDataError as exc:
        db.rollback()
        raise HTTPException(
            status_code=409, detail="Das Rezept wurde gleichzeitig geändert. Bitte neu laden."
        ) from exc
    except IntegrityError as exc:
        db.rollback()
        if "UNIQUE constraint failed" in str(exc.orig):
            raise HTTPException(
                status_code=409,
                detail="Eine Änderung wurde gleichzeitig gespeichert. Bitte erneut versuchen.",
            ) from exc
        raise


@router.get("/recipes", response_model=RecipePage)
def list_recipes(
    search: str | None = Query(default=None, max_length=200),
    category: str | None = Query(default=None, max_length=100),
    tag: str | None = Query(default=None, max_length=100),
    rating: int | None = Query(default=None, ge=1, le=5),
    unrated: bool = Query(default=False),
    favorite: bool = Query(default=False),
    sort_by: Literal["updated", "rating", "last_cooked"] = Query(default="updated"),
    sort_order: Literal["asc", "desc"] = Query(default="desc"),
    archived: bool = Query(default=False),
    page: int = Query(default=1, ge=1),
    page_size: int = Query(default=24, ge=1, le=100),
    household_id: int = Depends(require_household),
    db: Session = Depends(get_db),
) -> RecipePage:
    match_state = and_(
        RecipeHouseholdState.recipe_id == Recipe.id,
        RecipeHouseholdState.household_id == household_id,
    )
    statement = (
        select(Recipe)
        .outerjoin(RecipeHouseholdState, match_state)
        .where(Recipe.is_archived.is_(archived))
    )
    count_statement = (
        select(func.count(func.distinct(Recipe.id)))
        .select_from(Recipe)
        .outerjoin(RecipeHouseholdState, match_state)
        .where(Recipe.is_archived.is_(archived))
    )

    if search and search.strip():
        pattern = f"%{search.strip()}%"
        statement = statement.outerjoin(Recipe.ingredients).outerjoin(RecipeIngredient.ingredient)
        count_statement = count_statement.outerjoin(Recipe.ingredients).outerjoin(
            RecipeIngredient.ingredient
        )
        match = or_(Recipe.title.ilike(pattern), Ingredient.name.ilike(pattern))
        statement = statement.where(match)
        count_statement = count_statement.where(match)

    if category and category.strip():
        normalized = normalize_name(category)
        statement = statement.where(Recipe.categories.any(Category.normalized_name == normalized))
        count_statement = count_statement.where(
            Recipe.categories.any(Category.normalized_name == normalized)
        )

    if tag and tag.strip():
        normalized = normalize_name(tag)
        statement = statement.where(Recipe.tags.any(Tag.normalized_name == normalized))
        count_statement = count_statement.where(Recipe.tags.any(Tag.normalized_name == normalized))

    if rating is not None:
        statement = statement.where(RecipeHouseholdState.rating == rating)
        count_statement = count_statement.where(RecipeHouseholdState.rating == rating)
    if unrated:
        statement = statement.where(RecipeHouseholdState.rating.is_(None))
        count_statement = count_statement.where(RecipeHouseholdState.rating.is_(None))

    if favorite:
        statement = statement.where(RecipeHouseholdState.is_favorite.is_(True))
        count_statement = count_statement.where(RecipeHouseholdState.is_favorite.is_(True))

    total = db.scalar(count_statement) or 0
    ordering = []
    if sort_by == "rating":
        ordering.append(RecipeHouseholdState.rating.is_(None).asc())
        ordering.append(
            RecipeHouseholdState.rating.desc()
            if sort_order == "desc"
            else RecipeHouseholdState.rating.asc()
        )
    elif sort_by == "last_cooked":
        ordering.append(RecipeHouseholdState.last_cooked_at.is_(None).asc())
        ordering.append(
            RecipeHouseholdState.last_cooked_at.desc()
            if sort_order == "desc"
            else RecipeHouseholdState.last_cooked_at.asc()
        )
    else:
        ordering.append(RecipeHouseholdState.rating.is_(None).asc())
    ordering.extend((Recipe.updated_at.desc(), Recipe.id.desc()))
    recipes = db.scalars(
        statement.distinct()
        .options(*recipe_options())
        .order_by(*ordering)
        .offset((page - 1) * page_size)
        .limit(page_size)
    ).all()
    return RecipePage(
        items=[to_summary(recipe, household_id) for recipe in recipes],
        total=total,
        page=page,
        page_size=page_size,
    )


@router.post("/recipes", response_model=RecipeDetail, status_code=status.HTTP_201_CREATED)
def create_recipe(
    data: RecipeCreate,
    household_id: int = Depends(require_household),
    db: Session = Depends(get_db),
) -> RecipeDetail:
    recipe = Recipe(title=data.title, base_servings=data.base_servings)
    set_recipe_fields(db, recipe, data)
    db.add(recipe)
    save_or_conflict(db)
    db.refresh(recipe)
    return to_detail(recipe, household_id)


@router.get("/recipes/{recipe_id}", response_model=RecipeDetail)
def read_recipe(
    recipe_id: int, household_id: int = Depends(require_household), db: Session = Depends(get_db)
) -> RecipeDetail:
    return to_detail(get_recipe(db, recipe_id), household_id)


@router.put("/recipes/{recipe_id}/favorite", response_model=RecipeDetail)
def update_favorite(
    recipe_id: int,
    data: RecipeFavoriteUpdate,
    household_id: int = Depends(require_household),
    db: Session = Depends(get_db),
) -> RecipeDetail:
    recipe = get_recipe(db, recipe_id)
    editable_state(recipe, household_id).is_favorite = data.is_favorite
    save_or_conflict(db)
    return to_detail(get_recipe(db, recipe_id), household_id)


@router.post("/recipes/{recipe_id}/cooked", response_model=RecipeDetail)
def mark_cooked(
    recipe_id: int, household_id: int = Depends(require_household), db: Session = Depends(get_db)
) -> RecipeDetail:
    recipe = get_recipe(db, recipe_id)
    editable_state(recipe, household_id).last_cooked_at = datetime.now(UTC)
    save_or_conflict(db)
    return to_detail(get_recipe(db, recipe_id), household_id)


@router.get("/recipes/{recipe_id}/image")
def read_recipe_image(recipe_id: int, db: Session = Depends(get_db)) -> Response:
    recipe = get_recipe(db, recipe_id)
    if recipe.image_data is None or recipe.image_content_type is None:
        raise HTTPException(status_code=404, detail="Rezeptbild nicht gefunden.")
    return Response(
        content=recipe.image_data,
        media_type=recipe.image_content_type,
        headers={"Cache-Control": "no-cache", "X-Content-Type-Options": "nosniff"},
    )


@router.put("/recipes/{recipe_id}/image", response_model=RecipeDetail)
async def upload_recipe_image(
    recipe_id: int,
    file: UploadFile = File(...),
    household_id: int = Depends(require_household),
    db: Session = Depends(get_db),
) -> RecipeDetail:
    recipe = get_recipe(db, recipe_id)
    data = await file.read(MAX_IMAGE_BYTES + 1)
    if len(data) > MAX_IMAGE_BYTES:
        raise HTTPException(status_code=413, detail="Das Bild darf höchstens 5 MB groß sein.")
    try:
        content_type = image_content_type(data)
    except ValueError as exc:
        raise HTTPException(status_code=422, detail=str(exc)) from exc
    recipe.image_data = data
    recipe.image_content_type = content_type
    save_or_conflict(db)
    return to_detail(get_recipe(db, recipe_id), household_id)


@router.delete("/recipes/{recipe_id}/image", response_model=RecipeDetail)
def delete_recipe_image(
    recipe_id: int, household_id: int = Depends(require_household), db: Session = Depends(get_db)
) -> RecipeDetail:
    recipe = get_recipe(db, recipe_id)
    recipe.image_data = None
    recipe.image_content_type = None
    save_or_conflict(db)
    return to_detail(get_recipe(db, recipe_id), household_id)


@router.put("/recipes/{recipe_id}/rating", response_model=RecipeDetail)
def update_recipe_rating(
    recipe_id: int,
    data: RecipeRatingUpdate,
    household_id: int = Depends(require_household),
    db: Session = Depends(get_db),
) -> RecipeDetail:
    recipe = get_recipe(db, recipe_id)
    editable_state(recipe, household_id).rating = data.rating
    save_or_conflict(db)
    return to_detail(get_recipe(db, recipe_id), household_id)


@router.put("/recipes/{recipe_id}", response_model=RecipeDetail)
def update_recipe(
    recipe_id: int,
    data: RecipeUpdate,
    household_id: int = Depends(require_household),
    db: Session = Depends(get_db),
) -> RecipeDetail:
    recipe = get_recipe(db, recipe_id)
    if recipe.is_archived:
        raise HTTPException(
            status_code=409,
            detail="Archivierte Rezepte müssen vor der Bearbeitung reaktiviert werden.",
        )
    if data.version != recipe.version:
        raise HTTPException(
            status_code=409, detail="Das Rezept wurde zwischenzeitlich geändert. Bitte neu laden."
        )

    set_recipe_fields(db, recipe, data)
    save_or_conflict(db)
    db.refresh(recipe)
    return to_detail(get_recipe(db, recipe.id), household_id)


@router.delete("/recipes/{recipe_id}", status_code=status.HTTP_204_NO_CONTENT)
def archive_recipe(
    recipe_id: int,
    confirm_planned: bool = Query(default=False),
    db: Session = Depends(get_db),
) -> Response:
    recipe = get_recipe(db, recipe_id)
    if recipe.is_archived:
        return Response(status_code=status.HTTP_204_NO_CONTENT)

    planned_count = (
        db.scalar(select(func.count(MealPlanEntry.id)).where(MealPlanEntry.recipe_id == recipe_id))
        or 0
    )
    if planned_count and not confirm_planned:
        raise HTTPException(
            status_code=409,
            detail=(
                "Dieses Rezept ist in Wochenplänen hinterlegt. Möchtest du es trotzdem archivieren?"
            ),
        )

    recipe.is_archived = True
    save_or_conflict(db)
    return Response(status_code=status.HTTP_204_NO_CONTENT)


@router.post("/recipes/{recipe_id}/restore", response_model=RecipeDetail)
def restore_recipe(
    recipe_id: int, household_id: int = Depends(require_household), db: Session = Depends(get_db)
) -> RecipeDetail:
    recipe = get_recipe(db, recipe_id)
    if recipe.is_archived:
        recipe.is_archived = False
        save_or_conflict(db)
    return to_detail(get_recipe(db, recipe_id), household_id)


def list_named_records(
    db: Session, model: type[Category] | type[Tag], page: int, page_size: int
) -> NamePage:
    records = db.scalars(
        select(model).order_by(model.name).offset((page - 1) * page_size).limit(page_size)
    ).all()
    total = db.scalar(select(func.count()).select_from(model)) or 0
    return NamePage(
        items=[NameOption(id=record.id, name=record.name) for record in records],
        total=total,
        page=page,
        page_size=page_size,
    )


@router.get("/ingredients", response_model=NamePage)
def list_ingredients(
    search: str | None = Query(default=None, max_length=200),
    page: int = Query(default=1, ge=1),
    page_size: int = Query(default=100, ge=1, le=200),
    db: Session = Depends(get_db),
) -> NamePage:
    statement = select(Ingredient)
    count_statement = select(func.count(Ingredient.id))
    if search and search.strip():
        pattern = f"%{search.strip()}%"
        statement = statement.where(Ingredient.name.ilike(pattern))
        count_statement = count_statement.where(Ingredient.name.ilike(pattern))
    ingredients = db.scalars(
        statement.order_by(Ingredient.name).offset((page - 1) * page_size).limit(page_size)
    ).all()
    return NamePage(
        items=[IngredientOption(id=item.id, name=item.name) for item in ingredients],
        total=db.scalar(count_statement) or 0,
        page=page,
        page_size=page_size,
    )


@router.get("/categories", response_model=NamePage)
def list_categories(
    page: int = Query(default=1, ge=1),
    page_size: int = Query(default=100, ge=1, le=200),
    db: Session = Depends(get_db),
) -> NamePage:
    return list_named_records(db, Category, page, page_size)


@router.get("/tags", response_model=NamePage)
def list_tags(
    page: int = Query(default=1, ge=1),
    page_size: int = Query(default=100, ge=1, le=200),
    db: Session = Depends(get_db),
) -> NamePage:
    return list_named_records(db, Tag, page, page_size)
