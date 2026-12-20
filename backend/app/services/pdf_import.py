import re
from dataclasses import dataclass
from decimal import Decimal, InvalidOperation
from io import BytesIO

import pypdfium2 as pdfium
import pytesseract
from fastapi import UploadFile
from pypdf import PdfReader
from pypdf.errors import PdfReadError

MAX_PDF_PAGES = 30
MAX_PDF_SIZE = 15 * 1024 * 1024

_INGREDIENT_HEADINGS = re.compile(
    r"^(?:zutaten|zutat)(?:\s+(?:für|fuer)\s+[^:]+)?\s*:?\s*$"
    r"|^(?:das brauchst du|was du brauchst)\s*:?\s*$",
    re.IGNORECASE,
)
_STEP_HEADINGS = re.compile(
    r"^(zubereitung|zubereiten|anleitung|zubereitungsschritte|schritte)\s*:?\s*$",
    re.IGNORECASE,
)
_IGNORE_HEADINGS = re.compile(
    r"^(?:hinweise?|tipps?|nährwerte?|kommentare?|quelle)"
    r"(?:\s+pro\s+\w+)?\s*(?::.*)?$",
    re.IGNORECASE,
)
_SERVINGS = re.compile(
    r"(?:für|fuer|ergibt|portionen|personen)\s*[:=]?\s*(\d{1,3})(?:\s+(?:personen|portionen))?",
    re.IGNORECASE,
)
_PREPARATION_TIME = re.compile(
    r"(?:vorbereitungszeit|arbeitszeit)\s*[:=]?\s*(\d{1,4})\s*min(?:uten)?",
    re.IGNORECASE,
)
_COOKING_TIME = re.compile(
    r"(?:kochzeit|backzeit|garzeit)\s*[:=]?\s*(\d{1,4})\s*min(?:uten)?",
    re.IGNORECASE,
)
_GENERIC_TIME = re.compile(
    r"(?:zubereitungszeit|gesamtzeit)\s*[:=]?\s*(\d{1,4})\s*min(?:uten)?",
    re.IGNORECASE,
)
_BULLET = re.compile(r"^[\s•·●▪◦*+\-–—]+")
_FRACTIONS = {
    "¼": "0.25",
    "½": "0.5",
    "¾": "0.75",
    "⅛": "0.125",
    "⅜": "0.375",
    "⅝": "0.625",
    "⅞": "0.875",
}
_NUMBER = r"(?:\d+(?:[.,]\d+)?|[¼½¾⅛⅜⅝⅞])"
_KNOWN_UNITS = {
    "mg",
    "g",
    "kg",
    "ml",
    "cl",
    "l",
    "el",
    "tl",
    "tasse",
    "tassen",
    "prise",
    "prisen",
    "stück",
    "stueck",
    "stk",
    "packung",
    "packungen",
    "dose",
    "dosen",
    "bund",
    "bunde",
}


@dataclass(frozen=True)
class ParsedIngredient:
    name: str
    amount: str | None
    amount_text: str | None
    unit: str | None
    note: str | None


@dataclass(frozen=True)
class ParsedRecipe:
    title: str
    description: str | None
    base_servings: int
    preparation_minutes: int | None
    cooking_minutes: int | None
    ingredients: list[ParsedIngredient]
    steps: list[str]
    used_ocr: bool
    page_count: int


def _clean_lines(text: str) -> list[str]:
    lines = []
    for raw_line in text.replace("\r", "\n").splitlines():
        line = " ".join(raw_line.split()).strip()
        if line:
            lines.append(line)
    return lines


def _parse_amount_token(value: str) -> str | None:
    try:
        amount = Decimal(_FRACTIONS.get(value, value.replace(",", ".")))
    except InvalidOperation:
        return None
    if amount <= 0:
        return None
    formatted = format(amount, "f")
    return formatted.rstrip("0").rstrip(".") if "." in formatted else formatted


def parse_ingredient(line: str) -> ParsedIngredient:
    cleaned = _BULLET.sub("", line).strip()
    text_amount_match = re.match(
        r"^(?P<name>.+?)\s+(?P<amount_text>nach Geschmack|nach Belieben)$",
        cleaned,
        re.IGNORECASE,
    )
    if text_amount_match:
        return ParsedIngredient(
            name=text_amount_match.group("name").strip(),
            amount=None,
            amount_text=text_amount_match.group("amount_text"),
            unit=None,
            note=None,
        )

    match = re.match(
        rf"^(?P<amount>{_NUMBER})\s*(?P<unit>[A-Za-zÄÖÜäöüß.]+)?\s+(?P<name>.+)$",
        cleaned,
        re.IGNORECASE,
    )
    if match:
        amount = _parse_amount_token(match.group("amount"))
        raw_unit = (match.group("unit") or "").rstrip(".")
        if amount and (not raw_unit or raw_unit.casefold() in _KNOWN_UNITS):
            return ParsedIngredient(
                name=match.group("name").strip(),
                amount=amount,
                amount_text=None,
                unit=raw_unit or None,
                note=None,
            )

    match = re.match(
        rf"^(?P<name>.+?)\s+(?P<amount>{_NUMBER})\s*(?P<unit>[A-Za-zÄÖÜäöüß.]+)$",
        cleaned,
        re.IGNORECASE,
    )
    if match and match.group("unit").rstrip(".").casefold() in _KNOWN_UNITS:
        return ParsedIngredient(
            name=match.group("name").strip(),
            amount=_parse_amount_token(match.group("amount")),
            amount_text=None,
            unit=match.group("unit").rstrip("."),
            note=None,
        )

    return ParsedIngredient(
        name=cleaned,
        amount=None,
        amount_text=None,
        unit=None,
        note=None,
    )


def parse_recipe_text(text: str, *, used_ocr: bool, page_count: int) -> ParsedRecipe:
    lines = _clean_lines(text)
    ingredient_start: int | None = None
    step_start: int | None = None

    for index, line in enumerate(lines):
        if ingredient_start is None and _INGREDIENT_HEADINGS.match(line):
            ingredient_start = index + 1
        elif step_start is None and _STEP_HEADINGS.match(line):
            step_start = index + 1
            break

    first_section = (
        min(value for value in (ingredient_start, step_start) if value is not None)
        if ingredient_start is not None or step_start is not None
        else len(lines)
    )
    title = next(
        (
            line
            for line in lines[:first_section]
            if not _SERVINGS.search(line)
            and not _PREPARATION_TIME.search(line)
            and not _COOKING_TIME.search(line)
            and not _GENERIC_TIME.search(line)
            and len(line) <= 200
        ),
        "Importiertes Rezept",
    )

    ingredient_lines: list[str] = []
    if ingredient_start is not None:
        end = step_start - 1 if step_start is not None else len(lines)
        for line in lines[ingredient_start:end]:
            if _IGNORE_HEADINGS.match(line):
                break
            ingredient_lines.append(line)

    step_lines: list[str] = []
    if step_start is not None:
        for line in lines[step_start:]:
            if _IGNORE_HEADINGS.match(line):
                break
            step_lines.append(line)
    steps: list[str] = []
    for line in step_lines:
        starts_new_step = bool(re.match(r"^\s*(?:\d+[.)]|[•·●▪◦*+\-–—])\s*", line))
        cleaned = re.sub(r"^\d+[.)]\s*", "", _BULLET.sub("", line)).strip()
        if not cleaned:
            continue
        if steps and not starts_new_step and not steps[-1].endswith((".", "!", "?")):
            steps[-1] = f"{steps[-1]} {cleaned}"
            continue
        steps.append(cleaned)

    combined = "\n".join(lines)
    servings = _SERVINGS.search(combined)
    preparation = _PREPARATION_TIME.search(combined)
    cooking = _COOKING_TIME.search(combined)
    generic = _GENERIC_TIME.search(combined)
    ingredients = [
        parse_ingredient(line) for line in ingredient_lines if parse_ingredient(line).name
    ][:200]

    if not ingredients:
        raise ValueError("Im PDF wurde kein Zutatenabschnitt mit erkennbaren Zeilen gefunden.")
    if not steps:
        steps = ["Zubereitung aus dem PDF prüfen und hier ergänzen."]

    return ParsedRecipe(
        title=title.removesuffix(":").strip(),
        description="Aus PDF importiert. Angaben vor dem Speichern prüfen.",
        base_servings=min(int(servings.group(1)), 100) if servings else 2,
        preparation_minutes=min(int(preparation.group(1)), 1440) if preparation else None,
        cooking_minutes=min(int(cooking.group(1) if cooking else generic.group(1)), 1440)
        if cooking or generic
        else None,
        ingredients=ingredients,
        steps=steps[:200],
        used_ocr=used_ocr,
        page_count=page_count,
    )


def _ocr_pdf(content: bytes) -> tuple[str, int]:
    document = pdfium.PdfDocument(content)
    page_text = []
    try:
        for page_number in range(min(len(document), MAX_PDF_PAGES)):
            page = document[page_number]
            bitmap = page.render(scale=2)
            image = bitmap.to_pil().convert("RGB")
            page_text.append(pytesseract.image_to_string(image, lang="deu+eng"))
            page.close()
            bitmap.close()
        return "\n".join(page_text), len(document)
    finally:
        document.close()


def parse_pdf(content: bytes) -> ParsedRecipe:
    try:
        reader = PdfReader(BytesIO(content))
    except PdfReadError as exc:
        raise ValueError("Die Datei ist keine lesbare PDF-Datei.") from exc

    if len(reader.pages) > MAX_PDF_PAGES:
        raise ValueError(f"PDF-Dateien dürfen höchstens {MAX_PDF_PAGES} Seiten haben.")

    embedded_text = "\n".join(page.extract_text() or "" for page in reader.pages)
    used_ocr = len("".join(embedded_text.split())) < 80
    if used_ocr:
        try:
            text, _ = _ocr_pdf(content)
        except (pdfium.PdfiumError, pytesseract.TesseractError, OSError) as exc:
            raise ValueError(
                "Das PDF enthält keinen lesbaren Text und konnte nicht per OCR verarbeitet werden."
            ) from exc
    else:
        text = embedded_text

    return parse_recipe_text(text, used_ocr=used_ocr, page_count=len(reader.pages))


async def parse_pdf_upload(upload: UploadFile) -> ParsedRecipe:
    if upload.content_type not in {"application/pdf", "application/octet-stream"}:
        raise ValueError("Bitte wähle eine PDF-Datei aus.")
    content = await upload.read(MAX_PDF_SIZE + 1)
    if len(content) > MAX_PDF_SIZE:
        raise ValueError("Die PDF-Datei darf höchstens 15 MB groß sein.")
    if not content.startswith(b"%PDF"):
        raise ValueError("Die Datei ist keine PDF-Datei.")
    return parse_pdf(content)
