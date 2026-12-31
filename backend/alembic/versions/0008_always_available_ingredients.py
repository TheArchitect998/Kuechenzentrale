"""Track always-available ingredients per household.

Revision ID: 0008_always_available_ingredients
Revises: 0007_households
"""

from collections.abc import Sequence

import sqlalchemy as sa

from alembic import op

revision: str = "0008_always_available_ingredients"
down_revision: str | None = "0007_households"
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None


def upgrade() -> None:
    op.create_table(
        "household_always_available_ingredients",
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
        sa.Column("is_low", sa.Boolean(), nullable=False, server_default=sa.false()),
    )


def downgrade() -> None:
    op.drop_table("household_always_available_ingredients")
