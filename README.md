# Rezeptplaner

Selbst gehosteter Rezept- und Wochenplaner. Das Projekt ist auf Docker unter
`linux/amd64` und `linux/arm64` ausgelegt und für ein privates Netzwerk gedacht.

## Mit Docker Compose starten

Voraussetzung: Docker mit Docker Compose v2.

```sh
docker compose up --build -d
```

Danach ist die Anwendung unter <http://localhost:8080> erreichbar. Für einen
anderen Port eine `.env`-Datei auf Basis von `.env.example` anlegen und
`APP_PORT` setzen. Das benannte Volume `recipe_data` ist für persistente
Anwendungsdaten vorgesehen.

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

Das Backend stellt `GET /api/health` und Rezeptendpunkte unter `/api/recipes`
bereit. Die Datenbankmigrationen laufen beim Containerstart automatisch.
Docker Buildx baut beide Plattformen mit `docker buildx build --platform
linux/amd64,linux/arm64 -f docker/Dockerfile .`. In CI werden beide Plattformen
bei jedem Push und Pull Request gebaut.

Rezepte lassen sich suchen, ansehen, anlegen, bearbeiten und löschen. Die
Wochenplanung und Einkaufslistenberechnung folgen in den nächsten
Umsetzungsetappen.
