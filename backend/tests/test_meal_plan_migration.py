import sqlite3
from pathlib import Path

import pytest
from alembic.config import Config

from alembic import command


def migration_config(database: Path) -> Config:
    backend = Path(__file__).resolve().parents[1]
    config = Config(str(backend / "alembic.ini"))
    config.set_main_option("script_location", str(backend / "alembic"))
    config.set_main_option("sqlalchemy.url", f"sqlite:///{database.as_posix()}")
    return config


def test_migration_preserves_existing_entries_on_database_copy(tmp_path, monkeypatch) -> None:
    monkeypatch.delenv("DATABASE_URL", raising=False)
    original = tmp_path / "original.db"
    backup = tmp_path / "backup.db"
    old_config = migration_config(original)
    command.upgrade(old_config, "0003_shopping_list")
    with sqlite3.connect(original) as source:
        source.execute(
            "INSERT INTO recipes (id, title, base_servings, version, is_archived) "
            "VALUES (7, 'Suppe', 4, 1, 0)"
        )
        source.execute(
            "INSERT INTO meal_plan_entries "
            "(id, recipe_id, planned_date, meal_type, planned_servings, notes) "
            "VALUES (13, 7, '2026-12-09', 'lunch', 3, 'Notiz')"
        )
        source.commit()
        with sqlite3.connect(backup) as target:
            source.backup(target)
            assert target.execute("PRAGMA integrity_check").fetchone() == ("ok",)

    config = migration_config(backup)
    command.upgrade(config, "head")
    with sqlite3.connect(backup) as connection:
        connection.execute("PRAGMA foreign_keys = ON")
        assert connection.execute(
            "SELECT id, recipe_id, planned_date, meal_type, planned_servings, notes, course "
            "FROM meal_plan_entries"
        ).fetchone() == (13, 7, "2026-12-09", "lunch", 3, "Notiz", None)
        assert connection.execute("PRAGMA foreign_key_check").fetchall() == []
        assert connection.execute("PRAGMA integrity_check").fetchone() == ("ok",)
        assert {
            "ix_meal_plan_entries_planned_date",
            "ix_meal_plan_entries_recipe_id",
        } <= {index[1] for index in connection.execute("PRAGMA index_list(meal_plan_entries)")}
        with pytest.raises(sqlite3.IntegrityError):
            connection.execute("UPDATE meal_plan_entries SET recipe_id = 999")
        connection.execute(
            "UPDATE meal_plan_entries SET meal_type = 'afternoon', course = 'dessert'"
        )
        with pytest.raises(sqlite3.IntegrityError):
            connection.execute("UPDATE meal_plan_entries SET course = 'invalid'")
        connection.commit()

    with pytest.raises(RuntimeError, match="Downgrade nicht möglich"):
        command.downgrade(config, "0003_shopping_list")
    with sqlite3.connect(backup) as connection:
        connection.execute("UPDATE meal_plan_entries SET meal_type = 'lunch'")
        connection.commit()
    with pytest.raises(RuntimeError, match="Downgrade nicht möglich"):
        command.downgrade(config, "0003_shopping_list")
    with sqlite3.connect(backup) as connection:
        connection.execute("UPDATE meal_plan_entries SET meal_type = 'afternoon', course = NULL")
        connection.commit()
    with pytest.raises(RuntimeError, match="Downgrade nicht möglich"):
        command.downgrade(config, "0003_shopping_list")
    with sqlite3.connect(backup) as connection:
        connection.execute("UPDATE meal_plan_entries SET meal_type = 'lunch', course = NULL")
        connection.commit()
    command.downgrade(config, "0003_shopping_list")
    with sqlite3.connect(backup) as connection:
        assert connection.execute("SELECT id, notes FROM meal_plan_entries").fetchone() == (
            13,
            "Notiz",
        )
    with sqlite3.connect(original) as connection:
        assert connection.execute("SELECT version_num FROM alembic_version").fetchone() == (
            "0003_shopping_list",
        )
        assert "course" not in {
            column[1] for column in connection.execute("PRAGMA table_info(meal_plan_entries)")
        }
