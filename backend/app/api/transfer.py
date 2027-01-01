import base64
import binascii
from datetime import UTC, date
from typing import Annotated

from fastapi import APIRouter, Depends, File, Form, HTTPException, Query, Response, UploadFile
from pydantic import TypeAdapter, ValidationError
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.api.recipes import editable_state, recipe_options, save_or_conflict, to_detail
from app.api.shopping import validate_category, validate_week_start
from app.auth import require_household
from app.db.session import get_db
from app.models import Recipe
from app.schemas.transfer import (
    RecipeArchive,
    ShoppingArchive,
    TransferRecipe,
    TransferShoppingItem,
)
from app.services.images import image_content_type
from app.services.recipes import normalize_name, set_recipe_fields
from app.services.shopping import build_shopping_list, create_manual_state, get_week_selection

router = APIRouter(prefix="/api/transfer", tags=["import and export"])
MAX_TRANSFER_BYTES = 50 * 1024 * 1024


async def read_archive(file: UploadFile, model: type[RecipeArchive] | type[ShoppingArchive]):
    data = await file.read(MAX_TRANSFER_BYTES + 1)
    if len(data) > MAX_TRANSFER_BYTES:
        raise HTTPException(status_code=413, detail="Die Datei darf höchstens 50 MB groß sein.")
    try:
        return model.model_validate_json(data)
    except ValidationError as exc:
        raise HTTPException(
            status_code=422, detail="Ungültige oder nicht unterstützte JSON-Datei."
        ) from exc


def decode_image(value: str | None) -> tuple[bytes | None, str | None]:
    if value is None:
        return None, None
    try:
        data = base64.b64decode(value, validate=True)
        return data, image_content_type(data)
    except (binascii.Error, ValueError) as exc:
        raise HTTPException(
            status_code=422, detail="Ungültiges Rezeptbild in der JSON-Datei."
        ) from exc


def download_json(content: str, filename: str) -> Response:
    data = content.encode("utf-8")
    if len(data) > MAX_TRANSFER_BYTES:
        raise HTTPException(
            status_code=413, detail="Export über 50 MB; bitte einzelne Rezepte exportieren."
        )
    return Response(
        data,
        media_type="application/json",
        headers={"Content-Disposition": f'attachment; filename="{filename}"'},
    )


@router.get("/recipes")
def export_recipes(
    recipe_id: int | None = Query(default=None, ge=1),
    household_id: int = Depends(require_household),
    db: Session = Depends(get_db),
):
    statement = select(Recipe).options(*recipe_options()).order_by(Recipe.id)
    if recipe_id is not None:
        statement = statement.where(Recipe.id == recipe_id)
    recipes = db.scalars(statement).all()
    if recipe_id is not None and not recipes:
        raise HTTPException(status_code=404, detail="Rezept nicht gefunden.")
    if len(recipes) > 10000:
        raise HTTPException(
            status_code=413, detail="Zu viele Rezepte; bitte einzelne Rezepte exportieren."
        )
    entries = []
    for recipe in recipes:
        detail = to_detail(recipe, household_id).model_dump()
        detail["image_base64"] = (
            base64.b64encode(recipe.image_data).decode("ascii") if recipe.image_data else None
        )
        entries.append(TransferRecipe.model_validate(detail))
    archive = RecipeArchive(format="kuechenzentrale-recipes", version=1, recipes=entries)
    return download_json(archive.model_dump_json(), "rezepte.json")


@router.post("/recipes/preview")
async def preview_recipes(file: UploadFile = File(...), db: Session = Depends(get_db)):
    archive = await read_archive(file, RecipeArchive)
    for recipe in archive.recipes:
        decode_image(recipe.image_base64)
    existing = {normalize_name(title) for title in db.scalars(select(Recipe.title)).all()}
    items = []
    for index, recipe in enumerate(archive.recipes):
        normalized = normalize_name(recipe.title)
        items.append(
            {
                "index": index,
                "title": recipe.title,
                "description": recipe.description,
                "ingredient_count": len(recipe.ingredients),
                "duplicate": normalized in existing,
            }
        )
        existing.add(normalized)
    return {"items": items}


@router.post("/recipes/import")
async def import_recipes(
    file: UploadFile = File(...),
    selected: str = Form(...),
    household_id: int = Depends(require_household),
    db: Session = Depends(get_db),
):
    archive = await read_archive(file, RecipeArchive)
    try:
        indexes = TypeAdapter(list[int]).validate_json(selected, strict=True)
    except ValidationError as exc:
        raise HTTPException(status_code=422, detail="Ungültige Rezeptauswahl.") from exc
    if (
        not indexes
        or len(indexes) != len(set(indexes))
        or any(index < 0 or index >= len(archive.recipes) for index in indexes)
    ):
        raise HTTPException(status_code=422, detail="Ungültige Rezeptauswahl.")
    decoded = [decode_image(archive.recipes[index].image_base64) for index in indexes]
    for index, (data, content_type) in zip(indexes, decoded, strict=True):
        source = archive.recipes[index]
        cooked_at = source.last_cooked_at
        if cooked_at is not None and cooked_at.utcoffset() is not None:
            cooked_at = cooked_at.astimezone(UTC).replace(tzinfo=None)
        recipe = Recipe(
            title=source.title,
            base_servings=source.base_servings,
            is_archived=source.is_archived,
            image_data=data,
            image_content_type=content_type,
        )
        set_recipe_fields(db, recipe, source)
        state = editable_state(recipe, household_id)
        state.rating = source.rating
        state.is_favorite = source.is_favorite
        state.last_cooked_at = cooked_at
        db.add(recipe)
    save_or_conflict(db)
    return {"imported": len(indexes)}


@router.get("/shopping/{week_start}")
def export_shopping(
    week_start: date, household_id: int = Depends(require_household), db: Session = Depends(get_db)
):
    validate_week_start(week_start)
    _, items, _ = build_shopping_list(
        db, household_id, week_start, get_week_selection(db, household_id, week_start)
    )
    archive = ShoppingArchive(
        format="kuechenzentrale-shopping",
        version=1,
        items=[
            TransferShoppingItem(
                name=item.name,
                amount=item.amount,
                amount_text=item.amount_text,
                unit=item.unit,
                category_override=item.category,
                checked=item.checked,
            )
            for item in items
        ],
    )
    return download_json(archive.model_dump_json(), f"einkauf-{week_start}.json")


@router.post("/shopping/{week_start}")
async def import_shopping(
    week_start: date,
    file: Annotated[UploadFile, File()],
    household_id: int = Depends(require_household),
    db: Session = Depends(get_db),
):
    validate_week_start(week_start)
    archive = await read_archive(file, ShoppingArchive)
    for item in archive.items:
        validate_category(item.category_override)
    for item in archive.items:
        state = create_manual_state(
            db,
            household_id,
            week_start,
            item.name,
            item.amount,
            item.amount_text,
            item.unit,
            item.category_override,
        )
        state.checked = item.checked
    db.commit()
    return {"imported": len(archive.items)}
