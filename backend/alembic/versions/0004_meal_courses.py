"""Add an afternoon meal and optional courses.

Revision ID: 0004_meal_courses
Revises: 0003_shopping_list
"""

from collections.abc import Sequence

import sqlalchemy as sa

from alembic import op

revision: str = "0004_meal_courses"
down_revision: str | None = "0003_shopping_list"
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None


def upgrade() -> None:
    with op.batch_alter_table("meal_plan_entries") as batch:
        batch.drop_constraint("ck_meal_plan_entry_meal_type", type_="check")
        batch.add_column(sa.Column("course", sa.String(length=20), nullable=True))
        batch.create_check_constraint(
            "ck_meal_plan_entry_meal_type",
            "meal_type IN ('breakfast', 'lunch', 'afternoon', 'dinner')",
        )
        batch.create_check_constraint(
            "ck_meal_plan_entry_course",
            "course IS NULL OR course IN ('starter', 'main', 'side', 'dessert')",
        )


def downgrade() -> None:
    incompatible = (
        op.get_bind()
        .execute(
            sa.text(
                "SELECT EXISTS (SELECT 1 FROM meal_plan_entries "
                "WHERE meal_type = 'afternoon' OR course IS NOT NULL)"
            )
        )
        .scalar()
    )
    if incompatible:
        raise RuntimeError(
            "Downgrade nicht möglich: Planeinträge mit Kaffee & Kuchen oder Gang vorhanden."
        )
    with op.batch_alter_table("meal_plan_entries") as batch:
        batch.drop_constraint("ck_meal_plan_entry_course", type_="check")
        batch.drop_constraint("ck_meal_plan_entry_meal_type", type_="check")
        batch.drop_column("course")
        batch.create_check_constraint(
            "ck_meal_plan_entry_meal_type", "meal_type IN ('breakfast', 'lunch', 'dinner')"
        )
