"""Add an optional recipe rating.

Revision ID: 0005_recipe_rating
Revises: 0004_meal_courses
"""

from collections.abc import Sequence

import sqlalchemy as sa

from alembic import op

revision: str = "0005_recipe_rating"
down_revision: str | None = "0004_meal_courses"
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None


def upgrade() -> None:
    with op.batch_alter_table("recipes") as batch:
        batch.add_column(sa.Column("rating", sa.Integer(), nullable=True))
        batch.create_check_constraint(
            "ck_recipes_rating",
            "rating IS NULL OR rating BETWEEN 1 AND 5",
        )


def downgrade() -> None:
    with op.batch_alter_table("recipes") as batch:
        batch.drop_constraint("ck_recipes_rating", type_="check")
        batch.drop_column("rating")
