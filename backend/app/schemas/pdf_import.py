from pydantic import BaseModel


class ImportedIngredient(BaseModel):
    name: str
    amount: str | None
    amount_text: str | None
    unit: str | None
    note: str | None


class RecipeImportPreview(BaseModel):
    title: str
    description: str | None
    base_servings: int
    preparation_minutes: int | None
    cooking_minutes: int | None
    ingredients: list[ImportedIngredient]
    steps: list[str]
    used_ocr: bool
    page_count: int
