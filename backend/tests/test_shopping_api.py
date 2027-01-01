import json
from collections.abc import Iterator
from datetime import date
from decimal import Decimal

import pytest
from fastapi.testclient import TestClient
from sqlalchemy import create_engine, event
from sqlalchemy.orm import sessionmaker

from app.db.base import Base
from app.db.session import get_db
from app.main import app
from app.models import Household
from app.services.shopping import suggest_category


@pytest.fixture
def client(tmp_path) -> Iterator[TestClient]:
    engine = create_engine(
        f"sqlite:///{tmp_path / 'shopping.db'}", connect_args={"check_same_thread": False}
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


def create_recipe(client: TestClient, title: str, ingredients: list[dict]) -> int:
    response = client.post(
        "/api/recipes",
        json={
            "title": title,
            "description": None,
            "source_url": None,
            "base_servings": 2,
            "preparation_minutes": None,
            "cooking_minutes": None,
            "ingredients": ingredients,
            "steps": ["Alles vorbereiten."],
            "categories": [],
            "tags": [],
        },
    )
    assert response.status_code == 201
    return response.json()["id"]


def plan_recipe(
    client: TestClient,
    recipe_id: int,
    planned_date: str,
    servings: int = 2,
) -> None:
    response = client.post(
        "/api/meal-plan",
        json={
            "recipe_id": recipe_id,
            "planned_date": planned_date,
            "meal_type": "dinner",
            "planned_servings": servings,
        },
    )
    assert response.status_code == 201


def test_shopping_json_export_and_append_import(client: TestClient) -> None:
    week = "2026-12-07"
    original = client.post(
        f"/api/shopping-lists/{week}/manual",
        json={"name": "Milch", "amount": "2", "unit": "l", "category_override": "Kühlung"},
    ).json()
    state_id = original["id"].split(":")[1]
    client.put(f"/api/shopping-lists/{week}/manual/{state_id}", json={"checked": True})
    exported = client.get(f"/api/transfer/shopping/{week}")
    assert exported.status_code == 200
    assert exported.json()["format"] == "kuechenzentrale-shopping"
    target_week = "2026-12-14"
    client.post(f"/api/shopping-lists/{target_week}/manual", json={"name": "Brot"})
    result = client.post(
        f"/api/transfer/shopping/{target_week}",
        files={"file": ("einkauf.json", exported.content, "application/json")},
    )
    assert result.json() == {"imported": 1}
    items = client.get(f"/api/shopping-lists/{target_week}").json()["items"]
    assert {item["name"] for item in items} == {"Brot", "Milch"}
    milk = next(item for item in items if item["name"] == "Milch")
    assert milk["manual"] and milk["checked"] and milk["category"] == "Kühlung"
    assert milk["amount"] == "2.000000" and milk["unit"] == "l"
    assert (
        client.post(
            f"/api/transfer/shopping/{target_week}",
            files={"file": ("bad.json", b"{}", "application/json")},
        ).status_code
        == 422
    )
    assert len(client.get(f"/api/shopping-lists/{target_week}").json()["items"]) == 2


def test_existing_shopping_json_export_remains_importable(client: TestClient) -> None:
    archive = {
        "format": "rezeptplaner-shopping",
        "version": 1,
        "items": [{"name": "Milch", "checked": True}],
    }
    week = "2026-12-14"
    result = client.post(
        f"/api/transfer/shopping/{week}",
        files={"file": ("einkauf.json", json.dumps(archive), "application/json")},
    )
    assert result.status_code == 200
    assert result.json() == {"imported": 1}
    item = client.get(f"/api/shopping-lists/{week}").json()["items"][0]
    assert item["name"] == "Milch" and item["checked"]


def test_shopping_list_sums_compatible_units_and_keeps_text_quantities_separate(
    client: TestClient,
) -> None:
    first_recipe = create_recipe(
        client,
        "Suppe",
        [
            {"name": "Karotten", "amount": "250", "unit": "g"},
            {"name": "Wasser", "amount": "500", "unit": "ml"},
            {"name": "Tomaten", "amount": "300", "unit": "g"},
            {"name": "Tomaten", "amount_text": "1 Dose"},
        ],
    )
    second_recipe = create_recipe(
        client,
        "Eintopf",
        [
            {"name": "Karotten", "amount": "0.5", "unit": "kg"},
            {"name": "Wasser", "amount": "1", "unit": "l"},
            {"name": "Wasser", "amount": "100", "unit": "g"},
            {"name": "Tomaten", "amount": "200", "unit": "g"},
        ],
    )
    plan_recipe(client, first_recipe, "2026-12-07")
    plan_recipe(client, second_recipe, "2026-12-08")

    response = client.get("/api/shopping-lists/2026-12-07")

    assert response.status_code == 200
    items = response.json()["items"]
    carrots = next(item for item in items if item["name"] == "Karotten")
    water_items = [item for item in items if item["name"] == "Wasser"]
    tomato_items = [item for item in items if item["name"] == "Tomaten"]
    assert carrots["amount"] == "750.000"
    assert carrots["unit"] == "g"
    assert carrots["category"] == "Obst & Gemüse"
    assert len(carrots["sources"]) == 2
    assert len(water_items) == 2
    assert sorted((item["amount"], item["unit"]) for item in water_items) == [
        ("100.000", "g"),
        ("1500.000", "ml"),
    ]
    assert len(tomato_items) == 2
    assert sorted(item["amount"] or item["amount_text"] for item in tomato_items) == [
        "1 Dose",
        "500.000",
    ]


def test_shopping_list_includes_all_courses_and_afternoon_entries(client: TestClient) -> None:
    first = create_recipe(client, "Suppe", [{"name": "Mehl", "amount": "100", "unit": "g"}])
    second = create_recipe(client, "Kuchen", [{"name": "Mehl", "amount": "200", "unit": "g"}])
    for recipe_id, meal, course, servings in [
        (first, "lunch", "starter", 1),
        (second, "lunch", "main", 4),
        (first, "lunch", None, 2),
        (second, "afternoon", "dessert", 1),
    ]:
        response = client.post(
            "/api/meal-plan",
            json={
                "recipe_id": recipe_id,
                "planned_date": "2026-12-07",
                "meal_type": meal,
                "course": course,
                "planned_servings": servings,
            },
        )
        assert response.status_code == 201

    response = client.get("/api/shopping-lists/2026-12-07")
    assert response.status_code == 200
    flour = next(item for item in response.json()["items"] if item["name"] == "Mehl")
    assert flour["amount"] == "650.000"
    assert flour["unit"] == "g"


def test_shopping_list_filters_days_and_persists_item_and_manual_state(
    client: TestClient,
) -> None:
    recipe_id = create_recipe(
        client,
        "Brot",
        [{"name": "Mehl", "amount": "400", "unit": "g"}],
    )
    plan_recipe(client, recipe_id, "2026-12-07")
    plan_recipe(client, recipe_id, "2026-12-08")

    filtered = client.get(
        "/api/shopping-lists/2026-12-07",
        params=[("dates", "2026-12-07")],
    )
    assert filtered.status_code == 200
    assert filtered.json()["selected_dates"] == ["2026-12-07"]
    item = filtered.json()["items"][0]
    assert item["amount"] == "400.000"

    updated = client.put(
        "/api/shopping-lists/2026-12-07/items",
        json={"item_key": item["item_key"], "checked": True, "amount_override": "0.4"},
    )
    assert updated.status_code == 200
    assert updated.json()["checked"] is True
    assert Decimal(updated.json()["amount"]) == Decimal("0.4")
    item_key = item["item_key"]

    manual = client.post(
        "/api/shopping-lists/2026-12-07/manual",
        json={"name": "Küchenrolle", "amount_text": "2 Packungen"},
    )
    assert manual.status_code == 201
    manual_item = manual.json()
    assert manual_item["manual"] is True
    assert manual_item["amount_text"] == "2 Packungen"
    state_id = manual_item["id"].split(":")[1]
    manual_update = client.put(
        f"/api/shopping-lists/2026-12-07/manual/{state_id}",
        json={
            "name": "Haushaltspapier",
            "checked": True,
            "amount_override": "3",
            "unit_override": "Rollen",
            "category_override": "Vorrat",
        },
    )
    assert manual_update.status_code == 200
    assert manual_update.json()["name"] == "Haushaltspapier"
    assert manual_update.json()["checked"] is True
    assert manual_update.json()["amount"] == "3"
    assert manual_update.json()["unit"] == "Rollen"

    reloaded = client.get("/api/shopping-lists/2026-12-07").json()["items"]
    assert next(entry for entry in reloaded if entry["item_key"] == item_key)["checked"]
    persisted_manual = next(item for item in reloaded if item["manual"])
    deleted = client.delete(f"/api/shopping-lists/2026-12-07/manual/{state_id}")
    assert deleted.status_code == 204
    assert all(
        entry["id"] != manual_item["id"]
        for entry in client.get("/api/shopping-lists/2026-12-07").json()["items"]
    )
    assert persisted_manual["name"] == "Haushaltspapier"


def test_always_available_ingredient_low_check_and_week_change(client: TestClient) -> None:
    recipe_id = create_recipe(
        client,
        "Würzige Suppe",
        [
            {"name": "Salz", "amount": "1", "unit": "TL"},
            {"name": "Salz", "amount": "2", "unit": "g"},
        ],
    )
    plan_recipe(client, recipe_id, "2026-12-07")
    week = "2026-12-07"
    initial = client.get(f"/api/shopping-lists/{week}").json()
    ingredient_id = initial["items"][0]["ingredient_id"]

    marked = client.put(
        f"/api/ingredients/{ingredient_id}/always-available",
        json={"is_low": False},
    )
    assert marked.status_code == 200
    hidden = client.get(f"/api/shopping-lists/{week}").json()
    assert hidden["items"] == []
    assert [item["name"] for item in hidden["always_available"]] == ["Salz"]

    assert (
        client.put(
            f"/api/ingredients/{ingredient_id}/always-available",
            json={"is_low": True},
        ).status_code
        == 200
    )
    low = client.get(f"/api/shopping-lists/{week}").json()
    assert len(low["items"]) == 1
    assert low["items"][0]["name"] == "Salz"
    assert low["items"][0]["amount"] is None
    assert low["items"][0]["amount_text"] is None
    assert low["always_available"] == []

    item = low["items"][0]
    checked = client.put(
        f"/api/shopping-lists/{week}/items",
        json={"item_key": item["item_key"], "checked": True},
    )
    assert checked.status_code == 200
    assert checked.json()["checked"] is True
    current = client.get(f"/api/shopping-lists/{week}").json()
    assert len(current["items"]) == 1
    assert current["items"][0]["checked"] is True
    assert current["always_available"] == []

    unchecked = client.put(
        f"/api/shopping-lists/{week}/items",
        json={"item_key": item["item_key"], "checked": False},
    )
    assert unchecked.status_code == 200
    assert unchecked.json()["checked"] is False
    assert client.get(f"/api/shopping-lists/{week}").json()["items"][0]["checked"] is False

    client.put(
        f"/api/shopping-lists/{week}/items",
        json={"item_key": item["item_key"], "checked": True},
    )
    next_week = client.get("/api/shopping-lists/2026-12-14").json()
    assert next_week["items"] == []
    assert [entry["name"] for entry in next_week["always_available"]] == ["Salz"]
    removed = client.delete(f"/api/ingredients/{ingredient_id}/always-available")
    assert removed.status_code == 204
    unmarked = client.get("/api/shopping-lists/2026-12-14").json()
    assert unmarked["items"] == []
    assert unmarked["always_available"] == []


def test_low_always_available_item_without_recipe_has_no_quantity(client: TestClient) -> None:
    recipe_id = create_recipe(
        client,
        "Nicht eingeplant",
        [{"name": "Pfeffer", "amount": "1", "unit": "TL"}],
    )
    entry = client.post(
        "/api/meal-plan",
        json={
            "recipe_id": recipe_id,
            "planned_date": "2026-12-07",
            "meal_type": "dinner",
            "planned_servings": 2,
        },
    ).json()
    ingredient_id = client.get("/api/shopping-lists/2026-12-07").json()["items"][0]["ingredient_id"]
    assert (
        client.put(
            f"/api/ingredients/{ingredient_id}/always-available",
            json={"is_low": True},
        ).status_code
        == 200
    )
    assert client.delete(f"/api/meal-plan/{entry['id']}").status_code == 204

    items = client.get("/api/shopping-lists/2026-12-07").json()["items"]

    assert len(items) == 1
    assert items[0]["name"] == "Pfeffer"
    assert items[0]["amount"] is None
    assert items[0]["amount_text"] is None
    assert items[0]["unit"] is None
    assert items[0]["sources"] == []


def test_shopping_json_export_respects_always_available_status(client: TestClient) -> None:
    recipe_id = create_recipe(
        client,
        "Brot",
        [{"name": "Salz", "amount": "1", "unit": "TL"}],
    )
    plan_recipe(client, recipe_id, "2026-12-07")
    week = "2026-12-07"
    item = client.get(f"/api/shopping-lists/{week}").json()["items"][0]
    ingredient_id = item["ingredient_id"]
    client.put(
        f"/api/ingredients/{ingredient_id}/always-available",
        json={"is_low": False},
    )

    hidden_export = client.get(f"/api/transfer/shopping/{week}").json()
    assert hidden_export["items"] == []

    client.put(
        f"/api/ingredients/{ingredient_id}/always-available",
        json={"is_low": True},
    )
    low_export = client.get(f"/api/transfer/shopping/{week}").json()
    assert [entry["name"] for entry in low_export["items"]] == ["Salz"]


def test_pantry_add_preserves_existing_status_and_remove_keeps_ingredient(
    client: TestClient,
) -> None:
    create_recipe(
        client,
        "Pfefferbrot",
        [{"name": "Pfeffer", "amount": "1", "unit": "TL"}],
    )
    existing = client.get("/api/ingredients", params={"search": "Pfeffer"}).json()["items"][0]
    added = client.post(
        "/api/ingredients/always-available",
        json={"name": "  Pfeffer  "},
    )
    assert added.status_code == 200
    assert added.json()["ingredient_id"] == existing["id"]
    assert added.json()["is_low"] is False
    assert added.json()["already_present"] is False

    client.put(
        f"/api/ingredients/{existing['id']}/always-available",
        json={"is_low": True},
    )
    repeated = client.post(
        "/api/ingredients/always-available",
        json={"name": "PFEFFER"},
    )
    assert repeated.status_code == 200
    assert repeated.json()["already_present"] is True
    assert repeated.json()["is_low"] is True

    standalone = client.post(
        "/api/ingredients/always-available",
        json={"name": "Salz"},
    )
    assert standalone.status_code == 200
    assert standalone.json()["is_low"] is False
    assert standalone.json()["name"] == "Salz"

    pantry = client.get("/api/ingredients/always-available").json()
    assert {item["name"] for item in pantry} == {"Pfeffer", "Salz"}
    assert next(item for item in pantry if item["name"] == "Pfeffer")["is_low"] is True

    removed = client.delete(f"/api/ingredients/{existing['id']}/always-available")
    assert removed.status_code == 204
    assert (
        client.get("/api/ingredients", params={"search": "Pfeffer"}).json()["items"][0]["id"]
        == existing["id"]
    )
    assert {item["name"] for item in client.get("/api/ingredients/always-available").json()} == {
        "Salz"
    }


def test_marking_checked_shopping_item_as_always_available_keeps_it_checked(
    client: TestClient,
) -> None:
    recipe_id = create_recipe(
        client,
        "Brot",
        [{"name": "Salz", "amount": "1", "unit": "TL"}],
    )
    plan_recipe(client, recipe_id, "2026-12-07")
    item = client.get("/api/shopping-lists/2026-12-07").json()["items"][0]
    client.put(
        "/api/shopping-lists/2026-12-07/items",
        json={"item_key": item["item_key"], "checked": True},
    )

    marked = client.put(
        f"/api/ingredients/{item['ingredient_id']}/always-available",
        json={"is_low": False},
    )
    assert marked.status_code == 200
    result = client.get("/api/shopping-lists/2026-12-07").json()
    checked_item = next(entry for entry in result["items"] if entry["name"] == "Salz")
    assert checked_item["checked"] is True
    assert checked_item["is_always_available"] is True


def test_shopping_list_rejects_non_monday_and_dates_outside_week(client: TestClient) -> None:
    assert client.get("/api/shopping-lists/2026-12-08").status_code == 422
    outside_week = client.get(
        "/api/shopping-lists/2026-12-07",
        params=[("dates", date(2026, 12, 14).isoformat())],
    )
    assert outside_week.status_code == 422


def test_weekday_selection_is_saved_and_restored(client: TestClient) -> None:
    initial = client.get("/api/shopping-lists/2026-12-07").json()
    assert len(initial["selected_dates"]) == 7

    updated = client.put(
        "/api/shopping-lists/2026-12-07/selection",
        json={"selected_dates": ["2026-12-08", "2026-12-07"]},
    )
    assert updated.status_code == 200
    assert updated.json() == ["2026-12-07", "2026-12-08"]

    restored = client.get("/api/shopping-lists/2026-12-07")
    assert restored.status_code == 200
    assert restored.json()["selected_dates"] == ["2026-12-07", "2026-12-08"]

    invalid = client.put(
        "/api/shopping-lists/2026-12-07/selection",
        json={"selected_dates": ["2026-12-14"]},
    )
    assert invalid.status_code == 422
    assert (
        client.put(
            "/api/shopping-lists/2026-12-07/selection",
            json={"selected_dates": []},
        ).status_code
        == 422
    )


def test_category_override_is_persisted_and_category_is_validated(client: TestClient) -> None:
    recipe_id = create_recipe(
        client,
        "Salat",
        [{"name": "Mehl", "amount": "100", "unit": "g"}],
    )
    plan_recipe(client, recipe_id, "2026-12-07")
    item = client.get("/api/shopping-lists/2026-12-07").json()["items"][0]

    invalid = client.put(
        "/api/shopping-lists/2026-12-07/items",
        json={"item_key": item["item_key"], "category_override": "Ungültig"},
    )
    assert invalid.status_code == 422
    updated = client.put(
        "/api/shopping-lists/2026-12-07/items",
        json={"item_key": item["item_key"], "category_override": "Kühlung"},
    )
    assert updated.status_code == 200
    assert updated.json()["category"] == "Kühlung"


@pytest.mark.parametrize(
    ("name", "category"),
    [
        ("Schmand", "Kühlung"),
        ("Magerquark", "Kühlung"),
        ("griechischer Joghurt", "Kühlung"),
        ("griechischen Joghurt", "Kühlung"),
        ("körniger Frischkäse", "Kühlung"),
        ("weiche Butter", "Kühlung"),
        ("frische Tomaten", "Obst & Gemüse"),
        ("frische grüne Bohnen", "Obst & Gemüse"),
        ("Ketchup", "Vorrat"),
        ("Mango-Chutney", "Vorrat"),
        ("Cognac", "Vorrat"),
        ("Knoblauchzehe", "Obst & Gemüse"),
        ("Agavensaft", "Vorrat"),
        ("Backkakao", "Vorrat"),
        ("gemahlene Mandeln", "Vorrat"),
        ("gestiftete Mandeln", "Vorrat"),
        ("Light Muscovado Zucker", "Vorrat"),
        ("Mayonnaise", "Vorrat"),
        ("Tafelmeerrettich", "Vorrat"),
        ("Zartbitterschokolade", "Vorrat"),
        ("Zitronensaft", "Vorrat"),
        ("Crème fraîche", "Kühlung"),
        ("Cre\u0300me frai\u0302che", "Kühlung"),
        ("Paprikapulver", "Gewürze"),
        ("Pfeffer", "Gewürze"),
        ("Currypulver", "Gewürze"),
        ("Currypulver, mild", "Gewürze"),
        ("Paprikapulver edelsüß", "Gewürze"),
        ("Knoblauchpulver", "Gewürze"),
        ("Pfeffer frisch gemahlen", "Gewürze"),
        ("frisch gemahlener Pfeffer", "Gewürze"),
        ("Senf, mittelscharf", "Vorrat"),
        ("Backpulver", "Vorrat"),
        ("Kakaopulver", "Vorrat"),
        ("Schnittlauch", "Obst & Gemüse"),
        ("Pfefferminze", "Obst & Gemüse"),
        ("Preiselbeeren aus dem Glas", "Vorrat"),
        ("Tomaten, aus der Dose", "Vorrat"),
        ("Tomaten (getrocknet)", "Vorrat"),
        ("TK Erbsen", "Tiefkühl"),
        ("Erbsen (TK)", "Tiefkühl"),
        ("frische Erbsen (TK)", "Tiefkühl"),
        ("frische getrocknete Tomaten", "Vorrat"),
        ("Erbse", "Obst & Gemüse"),
        ("Erbsen", "Obst & Gemüse"),
        ("Paprikapulverersatz", "Sonstiges"),
        ("Pfefferminzbonbon", "Sonstiges"),
        ("griechischerjoghurt", "Sonstiges"),
        ("körniger Frischkäseersatz", "Sonstiges"),
        ("Unbekannte Zutat", "Sonstiges"),
    ],
)
def test_suggest_category_uses_exact_names_suffixes_and_modifiers(name: str, category: str) -> None:
    assert suggest_category(name) == category


def test_categories_recalculate_without_changing_manual_overrides(
    client: TestClient, monkeypatch: pytest.MonkeyPatch
) -> None:
    recipe_id = create_recipe(
        client,
        "Beispiel",
        [
            {"name": "Schmand", "amount": "1"},
            {"name": "Magerquark", "amount": "1"},
            {"name": "Currypulver, mild", "amount": "1"},
            {"name": "Preiselbeeren aus dem Glas", "amount": "1"},
        ],
    )
    plan_recipe(client, recipe_id, "2026-12-07")
    with monkeypatch.context() as old_rules:
        old_rules.setattr("app.services.shopping.suggest_category", lambda _: "Sonstiges")
        previous = client.get("/api/shopping-lists/2026-12-07").json()["items"]
        items = {item["name"]: item for item in previous}
        assert items["Magerquark"]["category"] == "Sonstiges"
        updated = client.put(
            "/api/shopping-lists/2026-12-07/items",
            json={"item_key": items["Schmand"]["item_key"], "category_override": "Vorrat"},
        )
        assert updated.status_code == 200
        manual = client.post(
            "/api/shopping-lists/2026-12-07/manual",
            json={"name": "Paprikapulver edelsüß", "category_override": "Kühlung"},
        )
        assert manual.status_code == 201
        automatic_manual = client.post(
            "/api/shopping-lists/2026-12-07/manual",
            json={"name": "Pfeffer frisch gemahlen"},
        )
        assert automatic_manual.status_code == 201

    response = client.get("/api/shopping-lists/2026-12-07")
    assert response.status_code == 200
    result = response.json()
    assert "Gewürze" in result["categories"]
    items = {item["name"]: item for item in result["items"]}
    assert items["Magerquark"]["category"] == "Kühlung"
    assert items["Currypulver, mild"]["category"] == "Gewürze"
    assert items["Preiselbeeren aus dem Glas"]["category"] == "Vorrat"
    assert (items["Schmand"]["category"], items["Schmand"]["category_override"]) == (
        "Vorrat",
        "Vorrat",
    )
    assert (
        items["Paprikapulver edelsüß"]["category"],
        items["Paprikapulver edelsüß"]["category_override"],
    ) == ("Kühlung", "Kühlung")
    assert items["Pfeffer frisch gemahlen"]["category"] == "Gewürze"
