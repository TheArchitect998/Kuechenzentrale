"""Separate household data and add accounts.

Revision ID: 0007_households
Revises: 0006_recipe_personal_features
"""

from collections.abc import Sequence

import sqlalchemy as sa

from alembic import op

revision: str = "0007_households"
down_revision: str | None = "0006_recipe_personal_features"
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None


def upgrade() -> None:
    op.create_table(
        "households",
        sa.Column("id", sa.Integer(), primary_key=True),
        sa.Column("name", sa.String(100), nullable=False, unique=True),
    )
    op.execute("INSERT INTO households (id, name) VALUES (1, 'Standardhaushalt')")
    op.create_table(
        "accounts",
        sa.Column("id", sa.Integer(), primary_key=True),
        sa.Column("username", sa.String(100), nullable=False, unique=True),
        sa.Column("password_hash", sa.String(512), nullable=False),
        sa.Column("is_admin", sa.Boolean(), nullable=False),
        sa.Column(
            "household_id",
            sa.Integer(),
            sa.ForeignKey("households.id", ondelete="CASCADE"),
            unique=True,
        ),
        sa.CheckConstraint(
            "(is_admin = 1 AND household_id IS NULL) OR "
            "(is_admin = 0 AND household_id IS NOT NULL)",
            name="ck_account_role",
        ),
    )
    op.create_table(
        "login_sessions",
        sa.Column("token_hash", sa.String(64), primary_key=True),
        sa.Column(
            "account_id",
            sa.Integer(),
            sa.ForeignKey("accounts.id", ondelete="CASCADE"),
            nullable=False,
        ),
        sa.Column("expires_at", sa.DateTime(timezone=True), nullable=False),
    )
    op.create_index("ix_login_sessions_account_id", "login_sessions", ["account_id"])
    op.create_table(
        "login_throttles",
        sa.Column("client", sa.String(100), primary_key=True),
        sa.Column("failures", sa.Integer(), nullable=False),
        sa.Column("blocked_until", sa.DateTime(timezone=True), nullable=True),
    )
    op.create_table(
        "recipe_household_states",
        sa.Column(
            "household_id",
            sa.Integer(),
            sa.ForeignKey("households.id", ondelete="CASCADE"),
            primary_key=True,
        ),
        sa.Column(
            "recipe_id",
            sa.Integer(),
            sa.ForeignKey("recipes.id", ondelete="CASCADE"),
            primary_key=True,
        ),
        sa.Column("rating", sa.Integer()),
        sa.Column("is_favorite", sa.Boolean(), nullable=False, server_default=sa.false()),
        sa.Column("last_cooked_at", sa.DateTime(timezone=True)),
        sa.CheckConstraint("rating IS NULL OR rating BETWEEN 1 AND 5", name="ck_household_rating"),
    )
    op.execute(
        "INSERT INTO recipe_household_states "
        "(household_id, recipe_id, rating, is_favorite, last_cooked_at) "
        "SELECT 1, id, rating, is_favorite, last_cooked_at FROM recipes "
        "WHERE rating IS NOT NULL OR is_favorite = 1 OR last_cooked_at IS NOT NULL"
    )
    op.execute("UPDATE recipes SET rating = NULL, is_favorite = 0, last_cooked_at = NULL")
    op.create_table(
        "household_ingredient_categories",
        sa.Column(
            "household_id",
            sa.Integer(),
            sa.ForeignKey("households.id", ondelete="CASCADE"),
            primary_key=True,
        ),
        sa.Column(
            "ingredient_id",
            sa.Integer(),
            sa.ForeignKey("ingredients.id", ondelete="CASCADE"),
            primary_key=True,
        ),
        sa.Column("category", sa.String(100), nullable=False),
    )
    op.execute(
        "INSERT INTO household_ingredient_categories (household_id, ingredient_id, category) "
        "SELECT 1, id, shopping_category_override FROM ingredients "
        "WHERE shopping_category_override IS NOT NULL"
    )
    op.execute("UPDATE ingredients SET shopping_category_override = NULL")
    with op.batch_alter_table("meal_plan_entries") as batch:
        batch.add_column(
            sa.Column("household_id", sa.Integer(), nullable=False, server_default="1")
        )
        batch.create_foreign_key(
            "fk_meal_plan_household", "households", ["household_id"], ["id"], ondelete="CASCADE"
        )
    with op.batch_alter_table("shopping_item_states") as batch:
        batch.add_column(
            sa.Column("household_id", sa.Integer(), nullable=False, server_default="1")
        )
        batch.drop_constraint("uq_shopping_item_week_key", type_="unique")
        batch.create_unique_constraint(
            "uq_shopping_household_week_key", ["household_id", "week_start", "item_key"]
        )
        batch.create_foreign_key(
            "fk_shopping_state_household",
            "households",
            ["household_id"],
            ["id"],
            ondelete="CASCADE",
        )
    op.create_table(
        "household_shopping_week_selections",
        sa.Column(
            "household_id",
            sa.Integer(),
            sa.ForeignKey("households.id", ondelete="CASCADE"),
            primary_key=True,
        ),
        sa.Column("week_start", sa.Date(), primary_key=True),
        sa.Column("selected_dates", sa.JSON(), nullable=False),
    )
    op.execute(
        "INSERT INTO household_shopping_week_selections (household_id, week_start, selected_dates) "
        "SELECT 1, week_start, selected_dates FROM shopping_week_selections"
    )
    op.execute("DELETE FROM shopping_week_selections")


def downgrade() -> None:
    connection = op.get_bind()
    if connection.execute(sa.text("SELECT COUNT(*) FROM households WHERE id != 1")).scalar():
        raise RuntimeError("Downgrade nicht möglich: Weitere Haushalte vorhanden.")
    if connection.execute(sa.text("SELECT COUNT(*) FROM accounts")).scalar():
        raise RuntimeError("Downgrade nicht möglich: Konten vorhanden.")
    op.execute(
        "UPDATE recipes SET rating = (SELECT rating FROM recipe_household_states "
        "WHERE household_id=1 AND recipe_id=recipes.id), "
        "is_favorite = COALESCE((SELECT is_favorite FROM recipe_household_states "
        "WHERE household_id=1 AND recipe_id=recipes.id), 0), "
        "last_cooked_at = (SELECT last_cooked_at FROM recipe_household_states "
        "WHERE household_id=1 AND recipe_id=recipes.id)"
    )
    op.execute(
        "UPDATE ingredients SET shopping_category_override = "
        "(SELECT category FROM household_ingredient_categories "
        "WHERE household_id=1 AND ingredient_id=ingredients.id)"
    )
    op.execute("DELETE FROM shopping_week_selections")
    op.execute(
        "INSERT INTO shopping_week_selections (week_start, selected_dates) "
        "SELECT week_start, selected_dates FROM household_shopping_week_selections "
        "WHERE household_id=1"
    )
    op.drop_table("household_shopping_week_selections")
    with op.batch_alter_table("shopping_item_states") as batch:
        batch.drop_constraint("fk_shopping_state_household", type_="foreignkey")
        batch.drop_constraint("uq_shopping_household_week_key", type_="unique")
        batch.create_unique_constraint("uq_shopping_item_week_key", ["week_start", "item_key"])
        batch.drop_column("household_id")
    with op.batch_alter_table("meal_plan_entries") as batch:
        batch.drop_constraint("fk_meal_plan_household", type_="foreignkey")
        batch.drop_column("household_id")
    op.drop_table("household_ingredient_categories")
    op.drop_table("recipe_household_states")
    op.drop_table("login_throttles")
    op.drop_index("ix_login_sessions_account_id", table_name="login_sessions")
    op.drop_table("login_sessions")
    op.drop_table("accounts")
    op.drop_table("households")
