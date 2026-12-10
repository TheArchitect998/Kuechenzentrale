from collections.abc import Iterator

import pytest
from fastapi.testclient import TestClient
from sqlalchemy import create_engine, event
from sqlalchemy.orm import sessionmaker

from app.db.base import Base
from app.db.session import get_db
from app.main import app


@pytest.fixture
def client(tmp_path) -> Iterator[TestClient]:
    engine = create_engine(
        f"sqlite:///{tmp_path / 'recipes.db'}", connect_args={"check_same_thread": False}
    )

    @event.listens_for(engine, "connect")
    def enable_foreign_keys(connection, _record) -> None:
        cursor = connection.cursor()
        cursor.execute("PRAGMA foreign_keys=ON")
        cursor.close()

    Base.metadata.create_all(engine)
    test_session = sessionmaker(bind=engine, autoflush=False, expire_on_commit=False)

    def override_get_db():
        db = test_session()
        try:
            yield db
        finally:
            db.close()

    app.dependency_overrides[get_db] = override_get_db
    with TestClient(app) as test_client:
        yield test_client
    app.dependency_overrides.pop(get_db, None)
    engine.dispose()


def recipe_data(title: str = "Gemüsesuppe") -> dict:
    return {
        "title": title,
        "description": "Ein einfaches Mittagessen",
        "source_url": "https://example.com/suppe",
        "base_servings": 4,
        "preparation_minutes": 15,
        "cooking_minutes": 30,
        "ingredients": [
            {"name": "Karotten", "amount": "250.5", "unit": "g"},
            {"name": "Salz", "amount_text": "nach Geschmack"},
        ],
        "steps": ["Karotten schneiden.", "Alles garen."],
        "categories": ["Mittagessen"],
        "tags": ["vegetarisch"],
    }


def test_recipe_can_be_created_listed_searched_updated_and_deleted(client: TestClient) -> None:
    created = client.post("/api/recipes", json=recipe_data())

    assert created.status_code == 201
    recipe = created.json()
    recipe_id = recipe["id"]
    assert recipe["ingredients"][0] == {
        "name": "Karotten",
        "amount": "250.500",
        "amount_text": None,
        "unit": "g",
        "note": None,
        "position": 0,
    }
    assert recipe["steps"] == ["Karotten schneiden.", "Alles garen."]

    by_ingredient = client.get("/api/recipes", params={"search": "karott"})
    assert by_ingredient.status_code == 200
    assert by_ingredient.json()["total"] == 1
    assert by_ingredient.json()["items"][0]["id"] == recipe_id

    by_category = client.get("/api/recipes", params={"category": "MITTAGESSEN"})
    assert by_category.json()["total"] == 1
    assert client.get("/api/categories").json()["items"][0]["name"] == "Mittagessen"
    assert client.get("/api/tags").json()["items"][0]["name"] == "vegetarisch"

    update = recipe_data("Suppe mit Kartoffeln")
    update["ingredients"] = [{"name": "Kartoffeln", "amount": "300", "unit": "g"}]
    update["steps"] = ["Kartoffeln würfeln.", "Garen."]
    update["version"] = recipe["version"]
    updated = client.put(f"/api/recipes/{recipe_id}", json=update)

    assert updated.status_code == 200
    assert updated.json()["title"] == "Suppe mit Kartoffeln"
    assert updated.json()["version"] == recipe["version"] + 1
    assert updated.json()["ingredients"][0]["name"] == "Kartoffeln"

    assert client.get(f"/api/recipes/{recipe_id}").status_code == 200
    assert client.delete(f"/api/recipes/{recipe_id}").status_code == 204
    assert client.get(f"/api/recipes/{recipe_id}").status_code == 404


def test_recipe_validation_rejects_invalid_servings_and_ambiguous_amount(
    client: TestClient,
) -> None:
    invalid_servings = recipe_data()
    invalid_servings["base_servings"] = 0
    assert client.post("/api/recipes", json=invalid_servings).status_code == 422

    ambiguous_amount = recipe_data()
    ambiguous_amount["ingredients"] = [
        {"name": "Mehl", "amount": "100", "amount_text": "eine Tasse"}
    ]
    assert client.post("/api/recipes", json=ambiguous_amount).status_code == 422


def test_stale_recipe_version_returns_conflict(client: TestClient) -> None:
    recipe = client.post("/api/recipes", json=recipe_data()).json()
    update = recipe_data("Neue Suppe")
    update["version"] = recipe["version"]

    first_update = client.put(f"/api/recipes/{recipe['id']}", json=update)
    stale_update = client.put(f"/api/recipes/{recipe['id']}", json=update)

    assert first_update.status_code == 200
    assert stale_update.status_code == 409
