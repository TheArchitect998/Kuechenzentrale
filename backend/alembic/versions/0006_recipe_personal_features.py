"""Add recipe images, favorites and last cooked timestamps.

Revision ID: 0006_recipe_personal_features
Revises: 0005_recipe_rating
"""

from collections.abc import Sequence

import sqlalchemy as sa

from alembic import op

revision: str = "0006_recipe_personal_features"
down_revision: str | None = "0005_recipe_rating"
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None


def upgrade() -> None:
    with op.batch_alter_table("recipes") as batch:
        batch.add_column(
            sa.Column("is_favorite", sa.Boolean(), nullable=False, server_default=sa.false())
        )
        batch.add_column(sa.Column("last_cooked_at", sa.DateTime(timezone=True), nullable=True))
        batch.add_column(sa.Column("image_content_type", sa.String(20), nullable=True))
        batch.add_column(sa.Column("image_data", sa.LargeBinary(), nullable=True))


def downgrade() -> None:
    with op.batch_alter_table("recipes") as batch:
        batch.drop_column("image_data")
        batch.drop_column("image_content_type")
        batch.drop_column("last_cooked_at")
        batch.drop_column("is_favorite")
