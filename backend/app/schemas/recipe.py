from datetime import date, datetime
from decimal import Decimal
from typing import Annotated, Literal

from pydantic import (
    BaseModel,
    ConfigDict,
    Field,
    HttpUrl,
    field_validator,
    model_validator,
)

ShortName = Annotated[str, Field(min_length=1, max_length=100)]


class RecipeIngredientInput(BaseModel):
    name: Annotated[str, Field(min_length=1, max_length=200)]
    amount: Decimal | None = Field(default=None, gt=0, max_digits=12, decimal_places=3)
    amount_text: str | None = Field(default=None, max_length=100)
    unit: str | None = Field(default=None, max_length=40)
    note: str | None = Field(default=None, max_length=300)

    @field_validator("name", "amount_text", "unit", "note", mode="before")
    @classmethod
    def strip_optional_text(cls, value):
        return value.strip() if isinstance(value, str) else value

    @model_validator(mode="after")
    def amount_is_unambiguous(self):
        if self.amount is not None and self.amount_text:
            raise ValueError("amount and amount_text cannot both be set")
        return self


class RecipeFields(BaseModel):
    title: Annotated[str, Field(min_length=1, max_length=200)]
    description: str | None = Field(default=None, max_length=10000)
    source_url: HttpUrl | None = None
    base_servings: int = Field(ge=1, le=100)
    preparation_minutes: int | None = Field(default=None, ge=0, le=1440)
    cooking_minutes: int | None = Field(default=None, ge=0, le=1440)
    ingredients: list[RecipeIngredientInput] = Field(min_length=1, max_length=200)
    steps: list[Annotated[str, Field(min_length=1, max_length=5000)]] = Field(
        min_length=1, max_length=200
    )
    categories: list[ShortName] = Field(default_factory=list, max_length=50)
    tags: list[ShortName] = Field(default_factory=list, max_length=50)

    @field_validator("title", mode="before")
    @classmethod
    def strip_title(cls, value):
        return value.strip() if isinstance(value, str) else value

    @field_validator("description", mode="before")
    @classmethod
    def strip_description(cls, value):
        return value.strip() or None if isinstance(value, str) else value

    @field_validator("steps", mode="before")
    @classmethod
    def strip_steps(cls, value):
        if not isinstance(value, list):
            return value
        return [step.strip() if isinstance(step, str) else step for step in value]

    @field_validator("categories", "tags", mode="before")
    @classmethod
    def clean_names(cls, values):
        if not isinstance(values, list):
            return values
        cleaned = []
        seen = set()
        for value in values:
            if not isinstance(value, str):
                cleaned.append(value)
                continue
            name = value.strip()
            normalized = " ".join(name.casefold().split())
            if normalized and normalized not in seen:
                cleaned.append(name)
                seen.add(normalized)
            elif not normalized:
                cleaned.append(name)
        return cleaned


class RecipeCreate(RecipeFields):
    pass


class RecipeUpdate(RecipeFields):
    version: int = Field(ge=1)


class RecipeRatingUpdate(BaseModel):
    rating: int | None = Field(ge=1, le=5)


class RecipeFavoriteUpdate(BaseModel):
    is_favorite: bool


class RecipeIngredientOutput(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    name: str
    amount: Decimal | None
    amount_text: str | None
    unit: str | None
    note: str | None
    position: int


class RecipeSummary(BaseModel):
    id: int
    title: str
    description: str | None
    base_servings: int
    preparation_minutes: int | None
    cooking_minutes: int | None
    rating: int | None
    is_favorite: bool
    last_cooked_at: datetime | None
    has_image: bool
    categories: list[str]
    tags: list[str]
    ingredient_names: list[str]
    is_archived: bool
    version: int
    updated_at: datetime


class RecipeDetail(RecipeSummary):
    source_url: str | None
    ingredients: list[RecipeIngredientOutput]
    steps: list[str]
    created_at: datetime


class MealPlanEntryInput(BaseModel):
    recipe_id: int = Field(ge=1)
    planned_date: date
    meal_type: Literal["breakfast", "lunch", "afternoon", "dinner"]
    course: Literal["starter", "main", "side", "dessert"] | None = None
    planned_servings: int = Field(ge=1, le=100)
    notes: str | None = Field(default=None, max_length=1000)

    @field_validator("notes", mode="before")
    @classmethod
    def strip_notes(cls, value):
        return value.strip() or None if isinstance(value, str) else value


class MealPlanEntryOutput(BaseModel):
    id: int
    recipe_id: int
    recipe_title: str
    recipe_base_servings: int
    recipe_is_archived: bool
    planned_date: date
    meal_type: Literal["breakfast", "lunch", "afternoon", "dinner"]
    course: Literal["starter", "main", "side", "dessert"] | None
    planned_servings: int
    notes: str | None
    ingredients: list[RecipeIngredientOutput]


class MealPlanWeek(BaseModel):
    week_start: date
    week_end: date
    entries: list[MealPlanEntryOutput]


class RecipePage(BaseModel):
    items: list[RecipeSummary]
    total: int
    page: int
    page_size: int


class NameOption(BaseModel):
    id: int
    name: str


class NamePage(BaseModel):
    items: list[NameOption]
    total: int
    page: int
    page_size: int


class IngredientOption(NameOption):
    pass
