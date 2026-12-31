from datetime import date, datetime
from decimal import Decimal

from sqlalchemy import (
    JSON,
    Boolean,
    CheckConstraint,
    Column,
    Date,
    DateTime,
    ForeignKey,
    Index,
    Integer,
    LargeBinary,
    Numeric,
    String,
    Table,
    Text,
    UniqueConstraint,
    func,
)
from sqlalchemy.orm import Mapped, mapped_column, relationship

from app.db.base import Base

recipe_categories = Table(
    "recipe_categories",
    Base.metadata,
    Column("recipe_id", ForeignKey("recipes.id", ondelete="CASCADE"), primary_key=True),
    Column("category_id", ForeignKey("categories.id", ondelete="CASCADE"), primary_key=True),
)

recipe_tags = Table(
    "recipe_tags",
    Base.metadata,
    Column("recipe_id", ForeignKey("recipes.id", ondelete="CASCADE"), primary_key=True),
    Column("tag_id", ForeignKey("tags.id", ondelete="CASCADE"), primary_key=True),
)


class Household(Base):
    __tablename__ = "households"

    id: Mapped[int] = mapped_column(primary_key=True)
    name: Mapped[str] = mapped_column(String(100), nullable=False, unique=True)


class Account(Base):
    __tablename__ = "accounts"

    id: Mapped[int] = mapped_column(primary_key=True)
    username: Mapped[str] = mapped_column(String(100), nullable=False, unique=True)
    password_hash: Mapped[str] = mapped_column(String(512), nullable=False)
    is_admin: Mapped[bool] = mapped_column(Boolean, nullable=False, default=False)
    household_id: Mapped[int | None] = mapped_column(
        ForeignKey("households.id", ondelete="CASCADE"), unique=True
    )
    __table_args__ = (
        CheckConstraint(
            "(is_admin = 1 AND household_id IS NULL) OR "
            "(is_admin = 0 AND household_id IS NOT NULL)",
            name="ck_account_role",
        ),
    )


class LoginSession(Base):
    __tablename__ = "login_sessions"

    token_hash: Mapped[str] = mapped_column(String(64), primary_key=True)
    account_id: Mapped[int] = mapped_column(
        ForeignKey("accounts.id", ondelete="CASCADE"), nullable=False, index=True
    )
    expires_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), nullable=False)


class LoginThrottle(Base):
    __tablename__ = "login_throttles"

    client: Mapped[str] = mapped_column(String(100), primary_key=True)
    failures: Mapped[int] = mapped_column(Integer, nullable=False, default=0)
    blocked_until: Mapped[datetime | None] = mapped_column(DateTime(timezone=True))


class Recipe(Base):
    __tablename__ = "recipes"
    __table_args__ = (
        CheckConstraint(
            "rating IS NULL OR rating BETWEEN 1 AND 5",
            name="ck_recipes_rating",
        ),
        Index("ix_recipes_title", "title"),
    )

    id: Mapped[int] = mapped_column(primary_key=True)
    title: Mapped[str] = mapped_column(String(200), nullable=False)
    description: Mapped[str | None] = mapped_column(Text)
    source_url: Mapped[str | None] = mapped_column(String(2048))
    base_servings: Mapped[int] = mapped_column(Integer, nullable=False)
    preparation_minutes: Mapped[int | None] = mapped_column(Integer)
    cooking_minutes: Mapped[int | None] = mapped_column(Integer)
    rating: Mapped[int | None] = mapped_column(Integer)
    is_favorite: Mapped[bool] = mapped_column(Boolean, nullable=False, default=False)
    last_cooked_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True))
    image_content_type: Mapped[str | None] = mapped_column(String(20))
    image_data: Mapped[bytes | None] = mapped_column(LargeBinary, deferred=True)
    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), nullable=False, server_default=func.current_timestamp()
    )
    updated_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True),
        nullable=False,
        server_default=func.current_timestamp(),
        onupdate=func.current_timestamp(),
    )
    version: Mapped[int] = mapped_column(Integer, nullable=False, default=1)
    is_archived: Mapped[bool] = mapped_column(Boolean, nullable=False, default=False)
    __mapper_args__ = {"version_id_col": version}

    ingredients: Mapped[list["RecipeIngredient"]] = relationship(
        back_populates="recipe", cascade="all, delete-orphan", order_by="RecipeIngredient.position"
    )
    steps: Mapped[list["RecipeStep"]] = relationship(
        back_populates="recipe", cascade="all, delete-orphan", order_by="RecipeStep.position"
    )
    categories: Mapped[list["Category"]] = relationship(
        secondary=recipe_categories, back_populates="recipes", order_by="Category.name"
    )
    tags: Mapped[list["Tag"]] = relationship(
        secondary=recipe_tags, back_populates="recipes", order_by="Tag.name"
    )
    meal_plan_entries: Mapped[list["MealPlanEntry"]] = relationship(back_populates="recipe")
    household_states: Mapped[list["RecipeHouseholdState"]] = relationship(
        cascade="all, delete-orphan", lazy="selectin"
    )


class RecipeHouseholdState(Base):
    __tablename__ = "recipe_household_states"
    __table_args__ = (
        CheckConstraint("rating IS NULL OR rating BETWEEN 1 AND 5", name="ck_household_rating"),
    )

    household_id: Mapped[int] = mapped_column(
        ForeignKey("households.id", ondelete="CASCADE"), primary_key=True
    )
    recipe_id: Mapped[int] = mapped_column(
        ForeignKey("recipes.id", ondelete="CASCADE"), primary_key=True
    )
    rating: Mapped[int | None] = mapped_column(Integer)
    is_favorite: Mapped[bool] = mapped_column(Boolean, nullable=False, default=False)
    last_cooked_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True))


class MealPlanEntry(Base):
    __tablename__ = "meal_plan_entries"
    __table_args__ = (
        CheckConstraint(
            "meal_type IN ('breakfast', 'lunch', 'afternoon', 'dinner')",
            name="ck_meal_plan_entry_meal_type",
        ),
        CheckConstraint(
            "course IS NULL OR course IN ('starter', 'main', 'side', 'dessert')",
            name="ck_meal_plan_entry_course",
        ),
        CheckConstraint(
            "planned_servings BETWEEN 1 AND 100",
            name="ck_meal_plan_entry_planned_servings",
        ),
        Index("ix_meal_plan_entries_planned_date", "planned_date"),
        Index("ix_meal_plan_entries_recipe_id", "recipe_id"),
    )

    id: Mapped[int] = mapped_column(primary_key=True)
    household_id: Mapped[int] = mapped_column(
        ForeignKey("households.id", ondelete="CASCADE"), nullable=False, default=1
    )
    recipe_id: Mapped[int] = mapped_column(
        ForeignKey("recipes.id", ondelete="RESTRICT"), nullable=False
    )
    planned_date: Mapped[date] = mapped_column(Date, nullable=False)
    meal_type: Mapped[str] = mapped_column(String(20), nullable=False)
    course: Mapped[str | None] = mapped_column(String(20))
    planned_servings: Mapped[int] = mapped_column(Integer, nullable=False)
    notes: Mapped[str | None] = mapped_column(String(1000))

    recipe: Mapped[Recipe] = relationship(back_populates="meal_plan_entries")


class Ingredient(Base):
    __tablename__ = "ingredients"
    __table_args__ = (Index("ix_ingredients_normalized_name", "normalized_name", unique=True),)

    id: Mapped[int] = mapped_column(primary_key=True)
    name: Mapped[str] = mapped_column(String(200), nullable=False)
    normalized_name: Mapped[str] = mapped_column(String(200), nullable=False)
    shopping_category_override: Mapped[str | None] = mapped_column(String(100))
    recipe_ingredients: Mapped[list["RecipeIngredient"]] = relationship(back_populates="ingredient")


class HouseholdIngredientCategory(Base):
    __tablename__ = "household_ingredient_categories"

    household_id: Mapped[int] = mapped_column(
        ForeignKey("households.id", ondelete="CASCADE"), primary_key=True
    )
    ingredient_id: Mapped[int] = mapped_column(
        ForeignKey("ingredients.id", ondelete="CASCADE"), primary_key=True
    )
    category: Mapped[str] = mapped_column(String(100), nullable=False)


class HouseholdAlwaysAvailableIngredient(Base):
    __tablename__ = "household_always_available_ingredients"

    household_id: Mapped[int] = mapped_column(
        ForeignKey("households.id", ondelete="CASCADE"), primary_key=True
    )
    ingredient_id: Mapped[int] = mapped_column(
        ForeignKey("ingredients.id", ondelete="CASCADE"), primary_key=True
    )
    is_low: Mapped[bool] = mapped_column(Boolean, nullable=False, default=False)


class RecipeIngredient(Base):
    __tablename__ = "recipe_ingredients"

    id: Mapped[int] = mapped_column(primary_key=True)
    recipe_id: Mapped[int] = mapped_column(
        ForeignKey("recipes.id", ondelete="CASCADE"), nullable=False
    )
    ingredient_id: Mapped[int] = mapped_column(ForeignKey("ingredients.id"), nullable=False)
    amount: Mapped[Decimal | None] = mapped_column(Numeric(12, 3))
    amount_text: Mapped[str | None] = mapped_column(String(100))
    unit: Mapped[str | None] = mapped_column(String(40))
    position: Mapped[int] = mapped_column(Integer, nullable=False)
    note: Mapped[str | None] = mapped_column(String(300))

    recipe: Mapped[Recipe] = relationship(back_populates="ingredients")
    ingredient: Mapped[Ingredient] = relationship(back_populates="recipe_ingredients")


class RecipeStep(Base):
    __tablename__ = "recipe_steps"

    id: Mapped[int] = mapped_column(primary_key=True)
    recipe_id: Mapped[int] = mapped_column(
        ForeignKey("recipes.id", ondelete="CASCADE"), nullable=False
    )
    position: Mapped[int] = mapped_column(Integer, nullable=False)
    instruction: Mapped[str] = mapped_column(Text, nullable=False)

    recipe: Mapped[Recipe] = relationship(back_populates="steps")


class Category(Base):
    __tablename__ = "categories"
    __table_args__ = (Index("ix_categories_normalized_name", "normalized_name", unique=True),)

    id: Mapped[int] = mapped_column(primary_key=True)
    name: Mapped[str] = mapped_column(String(100), nullable=False)
    normalized_name: Mapped[str] = mapped_column(String(100), nullable=False)
    recipes: Mapped[list[Recipe]] = relationship(
        secondary=recipe_categories, back_populates="categories"
    )


class Tag(Base):
    __tablename__ = "tags"
    __table_args__ = (Index("ix_tags_normalized_name", "normalized_name", unique=True),)

    id: Mapped[int] = mapped_column(primary_key=True)
    name: Mapped[str] = mapped_column(String(100), nullable=False)
    normalized_name: Mapped[str] = mapped_column(String(100), nullable=False)
    recipes: Mapped[list[Recipe]] = relationship(secondary=recipe_tags, back_populates="tags")


class ShoppingItemState(Base):
    __tablename__ = "shopping_item_states"
    __table_args__ = (
        UniqueConstraint(
            "household_id", "week_start", "item_key", name="uq_shopping_household_week_key"
        ),
        CheckConstraint(
            "(manual = 1 AND manual_name IS NOT NULL AND ingredient_id IS NULL) OR "
            "(manual = 0 AND manual_name IS NULL AND ingredient_id IS NOT NULL)",
            name="ck_shopping_item_state_source",
        ),
        Index("ix_shopping_item_states_week_start", "week_start"),
    )

    id: Mapped[int] = mapped_column(primary_key=True)
    household_id: Mapped[int] = mapped_column(
        ForeignKey("households.id", ondelete="CASCADE"), nullable=False, default=1
    )
    week_start: Mapped[date] = mapped_column(Date, nullable=False)
    item_key: Mapped[str] = mapped_column(String(300), nullable=False)
    ingredient_id: Mapped[int | None] = mapped_column(
        ForeignKey("ingredients.id", ondelete="CASCADE")
    )
    manual_name: Mapped[str | None] = mapped_column(String(200))
    manual: Mapped[bool] = mapped_column(Boolean, nullable=False, default=False)
    checked: Mapped[bool] = mapped_column(Boolean, nullable=False, default=False)
    amount_override: Mapped[Decimal | None] = mapped_column(Numeric(12, 6))
    amount_text_override: Mapped[str | None] = mapped_column(String(100))
    unit_override: Mapped[str | None] = mapped_column(String(40))
    category_override: Mapped[str | None] = mapped_column(String(100))
    position: Mapped[int] = mapped_column(Integer, nullable=False, default=0)

    ingredient: Mapped[Ingredient | None] = relationship()


class ShoppingWeekSelection(Base):
    __tablename__ = "household_shopping_week_selections"

    household_id: Mapped[int] = mapped_column(
        ForeignKey("households.id", ondelete="CASCADE"), primary_key=True, default=1
    )
    week_start: Mapped[date] = mapped_column(Date, primary_key=True)
    selected_dates: Mapped[list[str]] = mapped_column(JSON, nullable=False)
