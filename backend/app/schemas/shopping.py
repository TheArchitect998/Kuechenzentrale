from datetime import date
from decimal import Decimal
from typing import Annotated

from pydantic import BaseModel, Field, field_validator, model_validator


class ShoppingItemSource(BaseModel):
    recipe_id: int
    recipe_title: str
    planned_date: date
    note: str | None


class ShoppingListItem(BaseModel):
    id: str
    item_key: str
    ingredient_id: int | None
    name: str
    amount: Decimal | None
    amount_text: str | None
    unit: str | None
    category: str
    category_override: str | None
    checked: bool
    manual: bool
    is_always_available: bool = False
    has_override: bool
    position: int
    sources: list[ShoppingItemSource]


class AlwaysAvailableIngredient(BaseModel):
    ingredient_id: int
    name: str
    category: str


class PantryIngredientOutput(AlwaysAvailableIngredient):
    is_low: bool
    already_present: bool = False


class PantryIngredientCreate(BaseModel):
    name: Annotated[str, Field(min_length=1, max_length=200)]

    @field_validator("name", mode="before")
    @classmethod
    def strip_name(cls, value):
        return value.strip() if isinstance(value, str) else value


class ShoppingListOutput(BaseModel):
    week_start: date
    selected_dates: list[date]
    categories: list[str]
    items: list[ShoppingListItem]
    always_available: list[AlwaysAvailableIngredient]


class AlwaysAvailableIngredientUpdate(BaseModel):
    is_low: bool = False


class ShoppingSelectionUpdate(BaseModel):
    selected_dates: Annotated[list[date], Field(min_length=1, max_length=7)]


class ShoppingItemUpdate(BaseModel):
    item_key: Annotated[str, Field(min_length=1, max_length=300)]
    checked: bool | None = None
    amount_override: Decimal | None = Field(default=None, gt=0, max_digits=12, decimal_places=6)
    amount_text_override: str | None = Field(default=None, max_length=100)
    unit_override: str | None = Field(default=None, max_length=40)
    category_override: str | None = Field(default=None, max_length=100)

    @field_validator("amount_text_override", "unit_override", "category_override", mode="before")
    @classmethod
    def strip_optional_text(cls, value):
        return value.strip() or None if isinstance(value, str) else value

    @model_validator(mode="after")
    def quantity_overrides_are_unambiguous(self):
        if self.amount_override is not None and self.amount_text_override:
            raise ValueError("amount_override and amount_text_override cannot both be set")
        return self


class ManualShoppingItemCreate(BaseModel):
    name: Annotated[str, Field(min_length=1, max_length=200)]
    amount: Decimal | None = Field(default=None, gt=0, max_digits=12, decimal_places=6)
    amount_text: str | None = Field(default=None, max_length=100)
    unit: str | None = Field(default=None, max_length=40)
    category_override: str | None = Field(default=None, max_length=100)

    @field_validator("name", "amount_text", "unit", "category_override", mode="before")
    @classmethod
    def strip_text(cls, value):
        return value.strip() or None if isinstance(value, str) else value

    @model_validator(mode="after")
    def quantity_is_unambiguous(self):
        if self.amount is not None and self.amount_text:
            raise ValueError("amount and amount_text cannot both be set")
        return self


class ManualShoppingItemUpdate(BaseModel):
    name: Annotated[str, Field(min_length=1, max_length=200)] | None = None
    checked: bool | None = None
    amount_override: Decimal | None = Field(default=None, gt=0, max_digits=12, decimal_places=6)
    amount_text_override: str | None = Field(default=None, max_length=100)
    unit_override: str | None = Field(default=None, max_length=40)
    category_override: str | None = Field(default=None, max_length=100)

    @field_validator("name", mode="before")
    @classmethod
    def strip_name(cls, value):
        if value is None or (isinstance(value, str) and not value.strip()):
            raise ValueError("name must not be blank")
        return value.strip() if isinstance(value, str) else value

    @field_validator("amount_text_override", "unit_override", "category_override", mode="before")
    @classmethod
    def strip_optional_text(cls, value):
        return value.strip() or None if isinstance(value, str) else value

    @model_validator(mode="after")
    def quantity_overrides_are_unambiguous(self):
        if self.amount_override is not None and self.amount_text_override:
            raise ValueError("amount_override and amount_text_override cannot both be set")
        return self
