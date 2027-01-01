from datetime import datetime
from typing import Literal

from pydantic import BaseModel, Field

from app.schemas.recipe import RecipeCreate
from app.schemas.shopping import ManualShoppingItemCreate


class TransferRecipe(RecipeCreate):
    rating: int | None = Field(default=None, ge=1, le=5)
    is_favorite: bool = False
    last_cooked_at: datetime | None = None
    is_archived: bool = False
    image_base64: str | None = Field(default=None, max_length=7_000_000)


class RecipeArchive(BaseModel):
    format: Literal["kuechenzentrale-recipes", "rezeptplaner-recipes"]
    version: Literal[1]
    recipes: list[TransferRecipe] = Field(max_length=10000)


class TransferShoppingItem(ManualShoppingItemCreate):
    checked: bool = False


class ShoppingArchive(BaseModel):
    format: Literal["kuechenzentrale-shopping", "rezeptplaner-shopping"]
    version: Literal[1]
    items: list[TransferShoppingItem] = Field(max_length=10000)
