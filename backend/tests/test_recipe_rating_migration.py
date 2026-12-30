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


def test_recipe_rating_migration_preserves_existing_recipes(tmp_path, monkeypatch) -> None:
    monkeypatch.delenv("DATABASE_URL", raising=False)
    database = tmp_path / "recipes.db"
    config = migration_config(database)
    command.upgrade(config, "0004_meal_courses")

    with sqlite3.connect(database) as connection:
        connection.executemany(
            "INSERT INTO recipes (id, title, base_servings, version, is_archived) "
            "VALUES (?, ?, 4, 1, 0)",
            [(7, "Suppe"), (8, "Salat")],
        )
        connection.commit()

    command.upgrade(config, "head")

    with sqlite3.connect(database) as connection:
        assert connection.execute(
            "SELECT id, is_favorite, last_cooked_at, image_content_type, image_data "
            "FROM recipes ORDER BY id"
        ).fetchall() == [(7, 0, None, None, None), (8, 0, None, None, None)]
        assert connection.execute(
            "SELECT id, title, rating FROM recipes ORDER BY id"
        ).fetchall() == [(7, "Suppe", None), (8, "Salat", None)]
        assert connection.execute("PRAGMA integrity_check").fetchone() == ("ok",)
        with pytest.raises(sqlite3.IntegrityError):
            connection.execute("UPDATE recipes SET rating = 6 WHERE id = 7")
        connection.execute("UPDATE recipes SET rating = 1 WHERE id = 7")
        assert connection.execute("SELECT id, rating FROM recipes WHERE id = 7").fetchone() == (
            7,
            1,
        )
