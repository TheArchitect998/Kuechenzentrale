import asyncio
from collections.abc import Iterator
from io import BytesIO

import pytest
from fastapi import UploadFile
from fastapi.testclient import TestClient
from sqlalchemy import create_engine
from sqlalchemy.orm import sessionmaker
from starlette.datastructures import Headers

from app.api import recipes
from app.db.base import Base
from app.db.session import get_db
from app.main import app
from app.services.pdf_import import (
    MAX_PDF_SIZE,
    ParsedIngredient,
    ParsedRecipe,
    parse_pdf_upload,
    parse_recipe_text,
)


@pytest.fixture
def client(tmp_path) -> Iterator[TestClient]:
    engine = create_engine(
        f"sqlite:///{tmp_path / 'pdf-import.db'}",
        connect_args={"check_same_thread": False},
    )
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


def test_parse_recipe_text_extracts_structured_fields() -> None:
    parsed = parse_recipe_text(
        """
        Gemüsesuppe
        Für 4 Personen
        Vorbereitungszeit: 15 Minuten
        Kochzeit: 30 Minuten

        Zutaten
        250,5 g Karotten
        1 EL Öl
        Salz nach Geschmack

        Zubereitung
        1. Karotten schneiden.
        2. Alles garen.
        """,
        used_ocr=False,
        page_count=1,
    )

    assert parsed.title == "Gemüsesuppe"
    assert parsed.base_servings == 4
    assert parsed.preparation_minutes == 15
    assert parsed.cooking_minutes == 30
    assert parsed.ingredients == [
        ParsedIngredient("Karotten", "250.5", None, "g", None),
        ParsedIngredient("Öl", "1", None, "EL", None),
        ParsedIngredient("Salz", None, "nach Geschmack", None, None),
    ]
    assert parsed.steps == ["Karotten schneiden.", "Alles garen."]

    assert (
        parse_recipe_text(
            "Suppe\nFuer 3 Personen\nZutaten\n400 g Kartoffeln\nZubereitung\nKochen.",
            used_ocr=True,
            page_count=1,
        )
        .ingredients[0]
        .amount
        == "400"
    )


def test_parse_recipe_text_requires_an_ingredient_section() -> None:
    with pytest.raises(ValueError, match="Zutatenabschnitt"):
        parse_recipe_text("Nur ein Titel", used_ocr=False, page_count=1)


def test_parse_recipe_text_handles_qualified_heading_and_nutrition_footer() -> None:
    parsed = parse_recipe_text(
        """
        Apfelkuchen
        Zutaten für 2 Formen
        200 g Mehl
        ½ Apfel
        1 Prise Zimt
        Zubereitung:
        1. Äpfel schneiden und
        mit den Zutaten mischen.
        2. Den Teig backen.
        Nährwerte pro Portion: 150 kcal
        Powered by example
        """,
        used_ocr=False,
        page_count=1,
    )

    assert parsed.title == "Apfelkuchen"
    assert parsed.ingredients == [
        ParsedIngredient("Mehl", "200", None, "g", None),
        ParsedIngredient("Apfel", "0.5", None, None, None),
        ParsedIngredient("Zimt", "1", None, "Prise", None),
    ]
    assert parsed.steps == [
        "Äpfel schneiden und mit den Zutaten mischen.",
        "Den Teig backen.",
    ]


def test_qualified_ingredient_heading_does_not_consume_other_sections() -> None:
    parsed = parse_recipe_text(
        "Brot\nZutaten für 4 Personen:\n1 kg Mehl\nTipps:\nWarm genießen.",
        used_ocr=False,
        page_count=1,
    )

    assert parsed.ingredients == [ParsedIngredient("Mehl", "1", None, "kg", None)]


def test_parse_pdf_upload_rejects_non_pdf_file() -> None:
    upload = UploadFile(
        filename="rezept.pdf",
        file=BytesIO(b"text"),
        headers=Headers({"content-type": "application/pdf"}),
    )

    with pytest.raises(ValueError, match="keine PDF-Datei"):
        asyncio.run(parse_pdf_upload(upload))


def test_parse_pdf_upload_rejects_oversized_file() -> None:
    upload = UploadFile(
        filename="rezept.pdf",
        file=BytesIO(b"%PDF" + b"x" * MAX_PDF_SIZE),
        headers=Headers({"content-type": "application/pdf"}),
    )

    with pytest.raises(ValueError, match="15 MB"):
        asyncio.run(parse_pdf_upload(upload))


def test_pdf_import_api_returns_preview_without_saving(client, monkeypatch) -> None:
    async def fake_parse(_upload):
        return ParsedRecipe(
            title="PDF-Suppe",
            description="Aus PDF importiert.",
            base_servings=3,
            preparation_minutes=10,
            cooking_minutes=20,
            ingredients=[ParsedIngredient("Wasser", "500", None, "ml", None)],
            steps=["Wasser erhitzen."],
            used_ocr=True,
            page_count=2,
        )

    monkeypatch.setattr(recipes, "parse_pdf_upload", fake_parse)
    response = client.post(
        "/api/recipes/import-pdf",
        files={"file": ("rezept.pdf", b"%PDF-test", "application/pdf")},
    )

    assert response.status_code == 200
    assert response.json()["title"] == "PDF-Suppe"
    assert response.json()["used_ocr"] is True
    assert client.get("/api/recipes").json()["total"] == 0
