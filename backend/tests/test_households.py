from collections.abc import Iterator

import pytest
from fastapi.testclient import TestClient
from sqlalchemy import create_engine, event
from sqlalchemy.orm import sessionmaker

from app.auth import password_hash
from app.db.base import Base
from app.db.session import get_db
from app.main import app
from app.models import Account, Household


@pytest.fixture
def clients(tmp_path, monkeypatch) -> Iterator[tuple[TestClient, TestClient, TestClient]]:
    monkeypatch.setenv("AUTH_ENABLED", "true")
    engine = create_engine(
        f"sqlite:///{tmp_path / 'households.db'}", connect_args={"check_same_thread": False}
    )

    @event.listens_for(engine, "connect")
    def enable_foreign_keys(connection, _record):
        connection.execute("PRAGMA foreign_keys=ON")

    Base.metadata.create_all(engine)
    test_session = sessionmaker(bind=engine, autoflush=False, expire_on_commit=False)
    with test_session() as db:
        db.add_all([Household(id=1, name="Eins"), Household(id=2, name="Zwei")])
        db.flush()
        db.add_all(
            [
                Account(
                    username="admin",
                    password_hash=password_hash("admin-password-123"),
                    is_admin=True,
                ),
                Account(
                    username="eins",
                    password_hash=password_hash("eins-password-123"),
                    is_admin=False,
                    household_id=1,
                ),
                Account(
                    username="zwei",
                    password_hash=password_hash("zwei-password-123"),
                    is_admin=False,
                    household_id=2,
                ),
            ]
        )
        db.commit()

    def override_get_db():
        with test_session() as db:
            yield db

    app.dependency_overrides[get_db] = override_get_db
    with TestClient(app) as admin, TestClient(app) as first, TestClient(app) as second:
        yield admin, first, second
    app.dependency_overrides.pop(get_db, None)
    engine.dispose()


def login(client: TestClient, username: str, password: str):
    client.headers["X-Kuechenzentrale"] = "1"
    response = client.post("/api/auth/login", json={"username": username, "password": password})
    assert response.status_code == 200
    assert "kuechenzentrale_session=" in response.headers["set-cookie"]
    assert "httponly" in response.headers["set-cookie"].lower()


def test_login_admin_authorization_csrf_and_session_revocation(clients) -> None:
    admin, first, second = clients
    assert first.get("/api/recipes").status_code == 401
    assert (
        first.post(
            "/api/auth/login", json={"username": "eins", "password": "eins-password-123"}
        ).status_code
        == 403
    )
    assert (
        first.post(
            "/api/auth/login",
            headers={"X-Rezeptplaner": "1"},
            json={"username": "eins", "password": "eins-password-123"},
        ).status_code
        == 403
    )
    login(admin, "admin", "admin-password-123")
    login(first, "eins", "eins-password-123")
    assert admin.get("/api/recipes").status_code == 403
    assert first.get("/api/auth/households").status_code == 403
    assert admin.get("/api/auth/households").status_code == 200
    assert admin.get("/api/auth/households").headers["cache-control"] == "no-store"
    created = admin.post(
        "/api/auth/households",
        json={
            "name": "Drei",
            "username": "drei",
            "password": "drei-password-123",
        },
    )
    assert created.status_code == 201
    login(second, "drei", "drei-password-123")
    assert second.get("/api/recipes").status_code == 200
    updated = admin.put(
        f"/api/auth/households/{created.json()['id']}/account",
        json={
            "username": "drei",
            "password": "new-password-123",
        },
    )
    assert updated.status_code == 200
    assert second.get("/api/recipes").status_code == 401
    assert first.post("/api/auth/logout").status_code == 204
    assert first.get("/api/recipes").status_code == 401


def test_household_plan_shopping_and_preferences_are_isolated(clients) -> None:
    _, first, second = clients
    login(first, "eins", "eins-password-123")
    login(second, "zwei", "zwei-password-123")
    recipe = first.post(
        "/api/recipes",
        json={
            "title": "Suppe",
            "base_servings": 2,
            "ingredients": [{"name": "Milch", "amount": "2", "unit": "l"}],
            "steps": ["Kochen"],
            "categories": [],
            "tags": [],
        },
    ).json()
    recipe_id = recipe["id"]
    first.put(f"/api/recipes/{recipe_id}/favorite", json={"is_favorite": True})
    first.put(f"/api/recipes/{recipe_id}/rating", json={"rating": 4})
    first.post(f"/api/recipes/{recipe_id}/cooked")
    other_recipe = second.get(f"/api/recipes/{recipe_id}").json()
    assert other_recipe["rating"] is None
    assert other_recipe["is_favorite"] is False
    assert other_recipe["last_cooked_at"] is None
    assert second.get("/api/recipes", params={"favorite": True}).json()["total"] == 0
    assert second.get("/api/transfer/recipes").json()["recipes"][0]["is_favorite"] is False

    planned = {
        "recipe_id": recipe_id,
        "planned_date": "2026-12-07",
        "meal_type": "lunch",
        "planned_servings": 2,
    }
    entry = first.post("/api/meal-plan", json=planned).json()
    assert second.get("/api/meal-plan", params={"week_start": "2026-12-07"}).json()["entries"] == []
    assert second.put(f"/api/meal-plan/{entry['id']}", json=planned).status_code == 404
    assert second.delete(f"/api/meal-plan/{entry['id']}").status_code == 404
    second.post("/api/meal-plan", json=planned)
    week = "2026-12-07"
    first.put(f"/api/shopping-lists/{week}/selection", json={"selected_dates": ["2026-12-07"]})
    assert len(second.get(f"/api/shopping-lists/{week}").json()["selected_dates"]) == 7
    first_list = first.get(f"/api/shopping-lists/{week}").json()["items"]
    first.put(
        f"/api/shopping-lists/{week}/items",
        json={
            "item_key": first_list[0]["item_key"],
            "checked": True,
            "category_override": "Vorrat",
        },
    )
    first.put(
        f"/api/shopping-lists/{week}/items",
        json={"item_key": first_list[0]["item_key"], "checked": False},
    )
    manual = first.post(f"/api/shopping-lists/{week}/manual", json={"name": "Geheim"}).json()
    manual_id = manual["id"].split(":")[1]
    assert second.delete(f"/api/shopping-lists/{week}/manual/{manual_id}").status_code == 404
    other_items = second.get(f"/api/shopping-lists/{week}").json()["items"]
    assert [item["name"] for item in other_items] == ["Milch"]
    assert other_items[0]["checked"] is False
    assert other_items[0]["category"] == "Kühlung"
    assert second.get(f"/api/transfer/shopping/{week}").json()["items"][0]["checked"] is False

    ingredient_id = first_list[0]["ingredient_id"]
    assert (
        first.put(
            f"/api/ingredients/{ingredient_id}/always-available",
            json={"is_low": False},
        ).status_code
        == 200
    )
    first_list = first.get(f"/api/shopping-lists/{week}").json()
    second_list = second.get(f"/api/shopping-lists/{week}").json()
    assert [item["name"] for item in first_list["items"]] == ["Geheim"]
    assert [item["name"] for item in first_list["always_available"]] == ["Milch"]
    assert [item["name"] for item in second_list["items"]] == ["Milch"]
    assert second_list["always_available"] == []

    first.put(
        f"/api/ingredients/{ingredient_id}/always-available",
        json={"is_low": True},
    )
    repeated = first.post(
        "/api/ingredients/always-available",
        json={"name": " MILCH "},
    )
    assert repeated.json()["already_present"] is True
    assert repeated.json()["is_low"] is True
    assert second.get("/api/ingredients/always-available").json() == []


def test_session_names_only_the_own_household(clients) -> None:
    admin, first, second = clients
    anonymous = first.get("/api/auth/session").json()
    assert anonymous["household_name"] is None
    assert anonymous["expires_in"] is None
    assert admin.get("/api/auth/households").status_code == 401

    login(admin, "admin", "admin-password-123")
    login(first, "eins", "eins-password-123")
    login(second, "zwei", "zwei-password-123")

    assert admin.get("/api/auth/session").json()["household_name"] is None
    assert first.get("/api/auth/session").json()["household_name"] == "Eins"
    assert second.get("/api/auth/session").json()["household_name"] == "Zwei"
    assert 0 < first.get("/api/auth/session").json()["expires_in"] <= 12 * 3600


def test_session_hides_household_name_when_login_is_disabled(clients, monkeypatch) -> None:
    _, first, _ = clients
    login(first, "eins", "eins-password-123")
    monkeypatch.setenv("AUTH_ENABLED", "false")

    assert first.get("/api/auth/session").json()["household_name"] is None


def test_login_rate_limit_blocks_repeated_attempts(clients) -> None:
    _, first, _ = clients
    first.headers["X-Kuechenzentrale"] = "1"
    for _ in range(5):
        response = first.post(
            "/api/auth/login", json={"username": "eins", "password": "wrong-password"}
        )
        assert response.status_code == 401
    assert (
        first.post(
            "/api/auth/login", json={"username": "eins", "password": "eins-password-123"}
        ).status_code
        == 429
    )
