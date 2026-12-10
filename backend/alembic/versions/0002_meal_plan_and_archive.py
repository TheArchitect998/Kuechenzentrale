"""Add weekly meal planning and recipe archiving.

Revision ID: 0002_meal_plan_and_archive
Revises: 0001_recipe_catalog
Create Date: 2026-12-10
"""

from collections.abc import Sequence

import sqlalchemy as sa

from alembic import op

revision: str = "0002_meal_plan_and_archive"
down_revision: str | None = "0001_recipe_catalog"
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None


def upgrade() -> None:
    op.add_column(
        "recipes",
        sa.Column("is_archived", sa.Boolean(), server_default=sa.false(), nullable=False),
    )
    op.create_table(
        "meal_plan_entries",
        sa.Column("id", sa.Integer(), nullable=False),
        sa.Column("recipe_id", sa.Integer(), nullable=False),
        sa.Column("planned_date", sa.Date(), nullable=False),
        sa.Column("meal_type", sa.String(length=20), nullable=False),
        sa.Column("planned_servings", sa.Integer(), nullable=False),
        sa.Column("notes", sa.String(length=1000), nullable=True),
        sa.CheckConstraint(
            "meal_type IN ('breakfast', 'lunch', 'dinner')",
            name="ck_meal_plan_entry_meal_type",
        ),
        sa.CheckConstraint(
            "planned_servings BETWEEN 1 AND 100",
            name="ck_meal_plan_entry_planned_servings",
        ),
        sa.ForeignKeyConstraint(["recipe_id"], ["recipes.id"], ondelete="RESTRICT"),
        sa.PrimaryKeyConstraint("id"),
    )
    op.create_index(
        "ix_meal_plan_entries_planned_date", "meal_plan_entries", ["planned_date"], unique=False
    )
    op.create_index(
        "ix_meal_plan_entries_recipe_id", "meal_plan_entries", ["recipe_id"], unique=False
    )


def downgrade() -> None:
    op.drop_index("ix_meal_plan_entries_recipe_id", table_name="meal_plan_entries")
    op.drop_index("ix_meal_plan_entries_planned_date", table_name="meal_plan_entries")
    op.drop_table("meal_plan_entries")
    op.drop_column("recipes", "is_archived")
