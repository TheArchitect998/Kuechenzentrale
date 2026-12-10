# Rezeptplaner

Selbst gehosteter Rezept- und Wochenplaner. Das Projekt ist auf Docker unter
`linux/amd64` und `linux/arm64` ausgelegt und für ein privates Netzwerk gedacht.

## Mit Docker Compose starten

Voraussetzung: Docker Engine oder Docker Desktop mit Docker Compose v2.

```sh
docker compose up --build -d
```

Danach ist die Anwendung unter <http://localhost:8180> erreichbar. Der Host-
Port 8180 ist der Standard; der Container verwendet intern weiterhin Port
8080. Für einen anderen Host-Port eine `.env`-Datei auf Basis von `.env.example`
anlegen und `APP_PORT` setzen. Das benannte Volume `recipe_data` ist für
persistente Anwendungsdaten vorgesehen.

Eine vollständige Installations-, Update- und Datenbank-Backup-Anleitung,
einschließlich Raspberry-Pi-Betrieb, steht in
[docs/installation.md](docs/installation.md).
Die längerfristige Roadmap für automatisierte Wiederherstellung sowie
Desktop- und Mobil-Clients steht in [Roadmap.md](Roadmap.md).

Status prüfen:

```sh
docker compose ps
docker compose logs -f app
```

## Entwicklung und Tests

Frontend:

```sh
cd frontend
npm ci
npm run lint
npm run format:check
npm test
npm run build
```

Backend (Python 3.13):

```sh
cd backend
python -m pip install -e ".[dev]"
ruff check .
ruff format --check .
pytest
```

Das Backend stellt `GET /api/health`, Rezeptendpunkte unter `/api/recipes` und
Wochenplanendpunkte unter `/api/meal-plan` bereit. Die Datenbankmigrationen
laufen beim Containerstart automatisch. Der Health-Endpunkt prüft auch die
Datenbankverbindung und antwortet bei einem Datenbankfehler mit HTTP 503.
Docker Buildx baut beide Plattformen mit `docker buildx build --platform
linux/amd64,linux/arm64 -f docker/Dockerfile .`. In CI werden beide Plattformen
bei jedem Push und Pull Request gebaut.

Rezepte lassen sich suchen, ansehen, anlegen, bearbeiten und archivieren.
Archivierte Rezepte können wiederhergestellt werden; bestehende Planeinträge
bleiben erhalten und werden als archiviert gekennzeichnet. Der Wochenplan
unterstützt Frühstück, Mittagessen und Abendessen, Wochenwechsel sowie
Portionsanpassungen mit neu berechneten Zutatenmengen. Der Wocheneinkauf
fasst Zutaten samt Mengen aus geplanten Rezepten zusammen, rechnet gängige
Masse- und Volumeneinheiten um und zeigt die Herkunft der Positionen. Tage
können gefiltert, Einträge abgehakt oder angepasst und manuelle Positionen
ergänzt werden. Einkaufskategorien werden automatisch vorgeschlagen und lassen
sich pro Zutat überschreiben.
