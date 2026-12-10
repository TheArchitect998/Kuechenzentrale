"""Add persistent weekly shopping list state.

Revision ID: 0003_shopping_list
Revises: 0002_meal_plan_and_archive
Create Date: 2026-12-10
"""

from collections.abc import Sequence

import sqlalchemy as sa

from alembic import op

revision: str = "0003_shopping_list"
down_revision: str | None = "0002_meal_plan_and_archive"
branch_labels: str | Sequence[str] | None = None
depends_on: str | None = None


def upgrade() -> None:
    op.add_column(
        "ingredients",
        sa.Column("shopping_category_override", sa.String(length=100), nullable=True),
    )
    op.create_table(
        "shopping_item_states",
        sa.Column("id", sa.Integer(), nullable=False),
        sa.Column("week_start", sa.Date(), nullable=False),
        sa.Column("item_key", sa.String(length=300), nullable=False),
        sa.Column("ingredient_id", sa.Integer(), nullable=True),
        sa.Column("manual_name", sa.String(length=200), nullable=True),
        sa.Column("manual", sa.Boolean(), server_default=sa.false(), nullable=False),
        sa.Column("checked", sa.Boolean(), server_default=sa.false(), nullable=False),
        sa.Column("amount_override", sa.Numeric(precision=12, scale=6), nullable=True),
        sa.Column("amount_text_override", sa.String(length=100), nullable=True),
        sa.Column("unit_override", sa.String(length=40), nullable=True),
        sa.Column("category_override", sa.String(length=100), nullable=True),
        sa.Column("position", sa.Integer(), server_default="0", nullable=False),
        sa.CheckConstraint(
            "(manual = 1 AND manual_name IS NOT NULL AND ingredient_id IS NULL) OR "
            "(manual = 0 AND manual_name IS NULL AND ingredient_id IS NOT NULL)",
            name="ck_shopping_item_state_source",
        ),
        sa.ForeignKeyConstraint(["ingredient_id"], ["ingredients.id"], ondelete="CASCADE"),
        sa.PrimaryKeyConstraint("id"),
        sa.UniqueConstraint("week_start", "item_key", name="uq_shopping_item_week_key"),
    )
    op.create_index(
        "ix_shopping_item_states_week_start",
        "shopping_item_states",
        ["week_start"],
        unique=False,
    )
    op.create_table(
        "shopping_week_selections",
        sa.Column("week_start", sa.Date(), nullable=False),
        sa.Column("selected_dates", sa.JSON(), nullable=False),
        sa.PrimaryKeyConstraint("week_start"),
    )


def downgrade() -> None:
    op.drop_table("shopping_week_selections")
    op.drop_index("ix_shopping_item_states_week_start", table_name="shopping_item_states")
    op.drop_table("shopping_item_states")
    op.drop_column("ingredients", "shopping_category_override")
