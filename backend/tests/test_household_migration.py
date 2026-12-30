import sqlite3
from pathlib import Path

from alembic.config import Config

from alembic import command


def test_existing_data_moves_to_default_household_and_downgrade_restores_it(
    tmp_path: Path, monkeypatch
) -> None:
    monkeypatch.delenv("DATABASE_URL", raising=False)
    backend = Path(__file__).resolve().parents[1]
    database = tmp_path / "old.db"
    config = Config(str(backend / "alembic.ini"))
    config.set_main_option("script_location", str(backend / "alembic"))
    config.set_main_option("sqlalchemy.url", f"sqlite:///{database.as_posix()}")
    command.upgrade(config, "0006_recipe_personal_features")
    with sqlite3.connect(database) as db:
        db.execute(
            "INSERT INTO recipes (id, title, base_servings, version, is_archived, rating, "
            "is_favorite, last_cooked_at) VALUES (7, 'Suppe', 2, 1, 0, 4, 1, '2026-12-10')"
        )
        db.execute(
            "INSERT INTO ingredients (id, name, normalized_name, shopping_category_override) "
            "VALUES (8, 'Milch', 'milch', 'Vorrat')"
        )
        db.execute(
            "INSERT INTO meal_plan_entries "
            "(id, recipe_id, planned_date, meal_type, planned_servings) "
            "VALUES (3, 7, '2026-12-07', 'lunch', 2)"
        )
        db.execute(
            "INSERT INTO shopping_week_selections (week_start, selected_dates) "
            "VALUES ('2026-12-07', '[\"2026-12-07\"]')"
        )
        db.execute(
            "INSERT INTO shopping_item_states "
            "(id, week_start, item_key, manual_name, manual, checked, position) "
            "VALUES (4, '2026-12-07', 'manual:4', 'Brot', 1, 1, 0)"
        )
        db.commit()
    command.upgrade(config, "head")
    with sqlite3.connect(database) as db:
        assert db.execute(
            "SELECT household_id, recipe_id, rating, is_favorite, last_cooked_at "
            "FROM recipe_household_states"
        ).fetchone() == (1, 7, 4, 1, "2026-12-10")
        assert db.execute("SELECT household_id FROM meal_plan_entries").fetchone() == (1,)
        assert db.execute("SELECT household_id, checked FROM shopping_item_states").fetchone() == (
            1,
            1,
        )
        assert db.execute(
            "SELECT household_id, selected_dates FROM household_shopping_week_selections"
        ).fetchone() == (
            1,
            '["2026-12-07"]',
        )
        assert db.execute(
            "SELECT household_id, ingredient_id, category FROM household_ingredient_categories"
        ).fetchone() == (
            1,
            8,
            "Vorrat",
        )
        assert db.execute("PRAGMA foreign_key_check").fetchall() == []
    command.downgrade(config, "0006_recipe_personal_features")
    with sqlite3.connect(database) as db:
        assert db.execute("SELECT rating, is_favorite, last_cooked_at FROM recipes").fetchone() == (
            4,
            1,
            "2026-12-10",
        )
        assert db.execute("SELECT shopping_category_override FROM ingredients").fetchone() == (
            "Vorrat",
        )
        assert db.execute("SELECT selected_dates FROM shopping_week_selections").fetchone() == (
            '["2026-12-07"]',
        )
