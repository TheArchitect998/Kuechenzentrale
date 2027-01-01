import json
from collections.abc import Iterator
from datetime import date
from decimal import Decimal
from io import BytesIO

import pytest
from fastapi.testclient import TestClient
from PIL import Image
from sqlalchemy import create_engine, event
from sqlalchemy.orm import sessionmaker

from app.db.base import Base
from app.db.session import get_db
from app.main import app
from app.models import Household
from app.services.meal_planning import scale_amount, week_bounds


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
    with test_session() as db:
        db.add(Household(id=1, name="Standardhaushalt"))
        db.commit()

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
    archived = client.get(f"/api/recipes/{recipe_id}").json()
    assert archived["is_archived"] is True
    assert client.get("/api/recipes").json()["total"] == 0
    assert client.get("/api/recipes", params={"archived": True}).json()["total"] == 1
    restored = client.post(f"/api/recipes/{recipe_id}/restore")
    assert restored.status_code == 200
    assert restored.json()["is_archived"] is False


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


def test_recipe_rating_can_be_set_cleared_filtered_and_sorted(client: TestClient) -> None:
    five = client.post("/api/recipes", json=recipe_data("Five stars")).json()
    three = client.post("/api/recipes", json=recipe_data("Three stars")).json()
    client.post("/api/recipes", json=recipe_data("Unrated"))
    assert five["rating"] is None

    rated_five = client.put(f"/api/recipes/{five['id']}/rating", json={"rating": 5})
    rated_three = client.put(f"/api/recipes/{three['id']}/rating", json={"rating": 3})
    assert rated_five.status_code == 200
    assert rated_five.json()["rating"] == 5
    assert rated_three.json()["rating"] == 3

    recently_changed = client.get("/api/recipes").json()["items"]
    assert recently_changed[-1]["title"] == "Unrated"
    descending = client.get(
        "/api/recipes", params={"sort_by": "rating", "sort_order": "desc"}
    ).json()["items"]
    assert [(recipe["title"], recipe["rating"]) for recipe in descending] == [
        ("Five stars", 5),
        ("Three stars", 3),
        ("Unrated", None),
    ]
    ascending = client.get(
        "/api/recipes", params={"sort_by": "rating", "sort_order": "asc"}
    ).json()["items"]
    assert [(recipe["title"], recipe["rating"]) for recipe in ascending] == [
        ("Three stars", 3),
        ("Five stars", 5),
        ("Unrated", None),
    ]
    assert client.get("/api/recipes", params={"rating": 3}).json()["items"][0]["id"] == three["id"]
    unrated_items = client.get("/api/recipes", params={"unrated": True}).json()["items"]
    assert [(recipe["title"], recipe["rating"]) for recipe in unrated_items] == [("Unrated", None)]

    cleared = client.put(f"/api/recipes/{five['id']}/rating", json={"rating": None})
    assert cleared.status_code == 200
    assert cleared.json()["rating"] is None
    assert client.put(f"/api/recipes/{three['id']}/rating", json={"rating": 0}).status_code == 422
    assert client.put(f"/api/recipes/{three['id']}/rating", json={"rating": 6}).status_code == 422


def test_favorites_and_last_cooked_are_persistent_and_filterable(client: TestClient) -> None:
    first = client.post("/api/recipes", json=recipe_data("Erstes")).json()
    second = client.post("/api/recipes", json=recipe_data("Zweites")).json()
    assert first["is_favorite"] is False
    assert first["last_cooked_at"] is None
    assert client.put(f"/api/recipes/{first['id']}/favorite", json={"is_favorite": True}).json()[
        "is_favorite"
    ]
    assert client.post(f"/api/recipes/{second['id']}/cooked").json()["last_cooked_at"]
    assert client.post(f"/api/recipes/{first['id']}/cooked").json()["last_cooked_at"]
    favorites = client.get("/api/recipes", params={"favorite": True}).json()
    assert favorites["total"] == 1
    assert favorites["items"][0]["id"] == first["id"]
    recent = client.get("/api/recipes", params={"sort_by": "last_cooked"}).json()["items"]
    assert [item["id"] for item in recent] == [first["id"], second["id"]]
    assert not client.put(
        f"/api/recipes/{first['id']}/favorite", json={"is_favorite": False}
    ).json()["is_favorite"]


def test_recipe_image_upload_replacement_validation_and_removal(client: TestClient) -> None:
    recipe_id = client.post("/api/recipes", json=recipe_data()).json()["id"]
    url = f"/api/recipes/{recipe_id}/image"
    assert client.get(url).status_code == 404
    buffer = BytesIO()
    Image.new("RGB", (2, 2), "red").save(buffer, format="PNG")
    image = buffer.getvalue()
    uploaded = client.put(url, files={"file": ("image.png", image, "image/png")})
    assert uploaded.status_code == 200
    assert uploaded.json()["has_image"]
    assert client.get(url).content == image
    assert client.get(url).headers["content-type"] == "image/png"
    assert client.put(url, files={"file": ("bad.png", b"bad", "image/png")}).status_code == 422
    assert (
        client.put(
            url, files={"file": ("large.png", b"x" * (5 * 1024 * 1024 + 1), "image/png")}
        ).status_code
        == 413
    )
    assert client.get(url).content == image
    replacement = BytesIO()
    Image.new("RGB", (2, 2), "blue").save(replacement, format="JPEG")
    assert (
        client.put(
            url, files={"file": ("image.jpg", replacement.getvalue(), "image/jpeg")}
        ).status_code
        == 200
    )
    assert client.get(url).content == replacement.getvalue()
    assert client.get(url).headers["content-type"] == "image/jpeg"
    assert not client.delete(url).json()["has_image"]
    assert client.get(url).status_code == 404


def test_recipe_json_round_trip_preview_and_invalid_import(client: TestClient) -> None:
    recipe = client.post("/api/recipes", json=recipe_data()).json()
    recipe_id = recipe["id"]
    client.put(f"/api/recipes/{recipe_id}/favorite", json={"is_favorite": True})
    client.put(f"/api/recipes/{recipe_id}/rating", json={"rating": 4})
    buffer = BytesIO()
    Image.new("RGB", (2, 2), "red").save(buffer, format="PNG")
    client.put(f"/api/recipes/{recipe_id}/image", files={"file": ("bild.png", buffer.getvalue())})

    exported = client.get("/api/transfer/recipes")
    assert exported.status_code == 200
    assert exported.json()["format"] == "kuechenzentrale-recipes"
    files = {"file": ("rezepte.json", exported.content, "application/json")}
    preview = client.post("/api/transfer/recipes/preview", files=files)
    assert preview.status_code == 200
    assert preview.json()["items"][0]["duplicate"] is True
    imported = client.post("/api/transfer/recipes/import", files=files, data={"selected": "[0]"})
    assert imported.json() == {"imported": 1}
    recipes = client.get("/api/recipes").json()["items"]
    assert len(recipes) == 2
    clone = next(item for item in recipes if item["id"] != recipe_id)
    assert clone["is_favorite"] and clone["rating"] == 4 and clone["has_image"]
    assert client.get(f"/api/recipes/{clone['id']}/image").content == buffer.getvalue()
    archive = exported.json()
    archive["recipes"][0]["image_base64"] = "not valid!"
    invalid = {"file": ("bad.json", json.dumps(archive), "application/json")}
    assert client.post("/api/transfer/recipes/preview", files=invalid).status_code == 422
    assert (
        client.post(
            "/api/transfer/recipes/import", files=invalid, data={"selected": "[0]"}
        ).status_code
        == 422
    )
    assert client.get("/api/recipes").json()["total"] == 2


def test_existing_recipe_json_export_remains_importable(client: TestClient) -> None:
    archive = {
        "format": "rezeptplaner-recipes",
        "version": 1,
        "recipes": [recipe_data("Rezept aus vorhandenem Export")],
    }
    files = {
        "file": (
            "rezepte.json",
            json.dumps(archive),
            "application/json",
        )
    }

    preview = client.post("/api/transfer/recipes/preview", files=files)
    assert preview.status_code == 200
    assert preview.json()["items"][0]["title"] == "Rezept aus vorhandenem Export"

    imported = client.post(
        "/api/transfer/recipes/import",
        files=files,
        data={"selected": "[0]"},
    )
    assert imported.status_code == 200
    assert imported.json() == {"imported": 1}


def test_stale_recipe_version_returns_conflict(client: TestClient) -> None:
    recipe = client.post("/api/recipes", json=recipe_data()).json()
    update = recipe_data("Neue Suppe")
    update["version"] = recipe["version"]

    first_update = client.put(f"/api/recipes/{recipe['id']}", json=update)
    stale_update = client.put(f"/api/recipes/{recipe['id']}", json=update)

    assert first_update.status_code == 200
    assert stale_update.status_code == 409


def test_week_bounds_and_portion_scaling() -> None:
    start, end = week_bounds(date(2026, 12, 10))

    assert start == date(2026, 12, 7)
    assert end == date(2026, 12, 13)
    assert scale_amount(Decimal("2"), 1, 3) == Decimal("0.667")


def test_meal_plan_crud_scales_ingredients_and_switches_weeks(client: TestClient) -> None:
    recipe = client.post("/api/recipes", json=recipe_data()).json()
    entry_data = {
        "recipe_id": recipe["id"],
        "planned_date": "2026-12-09",
        "meal_type": "dinner",
        "planned_servings": 2,
        "notes": "  Mit Brot servieren  ",
    }

    created = client.post("/api/meal-plan", json=entry_data)
    assert created.status_code == 201
    entry = created.json()
    assert entry["recipe_title"] == "Gemüsesuppe"
    assert entry["planned_servings"] == 2
    assert entry["notes"] == "Mit Brot servieren"
    assert entry["ingredients"][0]["amount"] == "125.250"

    this_week = client.get("/api/meal-plan", params={"week_start": "2026-12-07"})
    assert this_week.status_code == 200
    assert this_week.json()["week_end"] == "2026-12-13"
    assert len(this_week.json()["entries"]) == 1
    next_week = client.get("/api/meal-plan", params={"week_start": "2026-12-14"})
    assert next_week.json()["entries"] == []

    entry_data.update(
        planned_date="2026-12-10",
        planned_servings=3,
        notes=None,
    )
    updated = client.put(f"/api/meal-plan/{entry['id']}", json=entry_data)
    assert updated.status_code == 200
    assert updated.json()["ingredients"][0]["amount"] == "187.875"

    assert client.delete(f"/api/meal-plan/{entry['id']}").status_code == 204
    assert client.get("/api/meal-plan", params={"week_start": "2026-12-07"}).json()["entries"] == []


def test_week_plan_requires_monday(client: TestClient) -> None:
    response = client.get("/api/meal-plan", params={"week_start": "2026-12-08"})

    assert response.status_code == 422
    assert response.json()["detail"] == "Der Wochenbeginn muss ein Montag sein."


def test_meal_plan_orders_meals_and_courses_and_allows_course_changes(client: TestClient) -> None:
    recipe = client.post("/api/recipes", json=recipe_data()).json()
    base = {
        "recipe_id": recipe["id"],
        "planned_date": "2026-12-09",
        "planned_servings": 2,
    }
    inputs = [
        ("dinner", None),
        ("lunch", None),
        ("lunch", "dessert"),
        ("afternoon", None),
        ("lunch", "side"),
        ("lunch", "main"),
        ("breakfast", None),
        ("lunch", "starter"),
    ]
    ids = {}
    for meal, course in inputs:
        response = client.post("/api/meal-plan", json={**base, "meal_type": meal, "course": course})
        assert response.status_code == 201
        ids[meal, course] = response.json()["id"]

    entries = client.get("/api/meal-plan", params={"week_start": "2026-12-07"}).json()["entries"]
    assert [(entry["meal_type"], entry["course"]) for entry in entries] == [
        ("breakfast", None),
        ("lunch", "starter"),
        ("lunch", "main"),
        ("lunch", "side"),
        ("lunch", "dessert"),
        ("lunch", None),
        ("afternoon", None),
        ("dinner", None),
    ]
    changed = client.put(
        f"/api/meal-plan/{ids['lunch', None]}",
        json={**base, "meal_type": "lunch", "course": "starter"},
    )
    assert changed.status_code == 200
    assert changed.json()["course"] == "starter"
    cleared = client.put(
        f"/api/meal-plan/{ids['lunch', None]}",
        json={**base, "meal_type": "lunch", "course": None},
    )
    assert cleared.status_code == 200
    assert cleared.json()["course"] is None
    assert (
        client.post(
            "/api/meal-plan", json={**base, "meal_type": "lunch", "course": "invalid"}
        ).status_code
        == 422
    )


def test_archive_requires_confirmation_and_keeps_planned_recipe(client: TestClient) -> None:
    recipe = client.post("/api/recipes", json=recipe_data()).json()
    entry = client.post(
        "/api/meal-plan",
        json={
            "recipe_id": recipe["id"],
            "planned_date": "2026-12-09",
            "meal_type": "dinner",
            "planned_servings": 4,
        },
    ).json()

    confirmation = client.delete(f"/api/recipes/{recipe['id']}")
    assert confirmation.status_code == 409
    assert "Wochenplänen" in confirmation.json()["detail"]

    archived_entry = client.delete(f"/api/recipes/{recipe['id']}", params={"confirm_planned": True})
    assert archived_entry.status_code == 204
    week = client.get("/api/meal-plan", params={"week_start": "2026-12-07"}).json()
    assert week["entries"][0]["recipe_is_archived"] is True

    cannot_add = client.post(
        "/api/meal-plan",
        json={
            "recipe_id": recipe["id"],
            "planned_date": "2026-12-10",
            "meal_type": "lunch",
            "planned_servings": 2,
        },
    )
    assert cannot_add.status_code == 409

    assert client.delete(f"/api/meal-plan/{entry['id']}").status_code == 204
    restored = client.post(f"/api/recipes/{recipe['id']}/restore")
    assert restored.status_code == 200
    assert restored.json()["is_archived"] is False
