# Küchenzentrale

<img src="docs/screenshots/startseite-desktop.png" alt="Startseite der Küchenzentrale mit Tagesplan, Einkauf und Vorrat" width="720">

Rezepte, Wochenplan, Einkauf und Vorrat

Küchenzentrale ist eine selbst gehostete Webanwendung zum Verwalten von
Rezepten, Planen von Mahlzeiten und Erstellen von Einkaufslisten. Rezepte
können auch aus PDF-Dateien importiert werden; die Texterkennung läuft lokal.

Das Projekt ist für Docker auf `linux/amd64` und `linux/arm64` sowie für ein
privates Netzwerk gedacht. Optional schützt ein Login getrennte Haushalte.
Für Zugriff von außerhalb ist ein VPN vorgesehen, keine direkte
Internetfreigabe.

## Entstehung

Dieses Projekt wurde mit Unterstützung von KI-Werkzeugen entwickelt.
Anforderungen, Entscheidungen, Tests auf eigener Hardware und der Betrieb
liegen bei mir. Der Code kann trotzdem Fehler enthalten; Nutzung auf eigene
Verantwortung.

## Mit Docker Compose starten

Voraussetzungen: Git und Docker Engine oder Docker Desktop mit Docker Compose
v2. Ein fertiges Image wird nicht bereitgestellt; Compose baut es lokal aus
dem Quellcode:

```sh
git clone https://github.com/TheArchitect998/Rezeptplaner.git
cd Rezeptplaner
docker compose up --build -d
```

Der Compose-Projektname `rezeptplaner` bleibt unverändert und ist der
technische Name; der App-Name lautet Küchenzentrale.

Danach ist die Anwendung unter <http://localhost:8180> erreichbar. Der
Host-Port ist standardmäßig 8180, der Container-Port 8080. Für einen anderen
Host-Port eine `.env`-Datei auf Basis von [.env.example](.env.example) anlegen
und `APP_PORT` setzen. Das benannte Volume `recipe_data` enthält die
persistente Datenbank.

**Die Anmeldung ist standardmäßig deaktiviert.** Wer den Dienst erreichen kann,
hat damit Zugriff auf den Standardhaushalt. Zur Aktivierung siehe
[Optionale Anmeldung und Haushalte](docs/installation.md#optionale-anmeldung-und-haushalte).
Vor Updates bestehender Installationen ein erfolgreiches
[Datenbank-Backup](docs/installation.md#backup) erstellen; Migrationen laufen
beim Start automatisch.

Rezepte können unter **Rezepte → PDF importieren** aus Text-PDFs oder
gescannten Bild-PDFs eingelesen werden. Die OCR-Verarbeitung läuft lokal im
Container mit Tesseract und überträgt die Datei nicht an externe Dienste. Der
Import erzeugt zunächst eine bearbeitbare Vorschau; erst nach einer
Bestätigung wird das Rezept gespeichert. Unterstützt werden bis zu 30 Seiten
und 15 MB pro Datei. Zutatenüberschriften können auch eine Mengenangabe wie
„Zutaten für 4 Personen“ enthalten; erkannte Angaben bitte in der Vorschau prüfen.

Eine vollständige Installations-, Update- und Datenbank-Backup-Anleitung,
einschließlich Raspberry-Pi-Betrieb, steht in
[docs/installation.md](docs/installation.md).
Für die Bereitstellung mit Dockhand oder Portainer siehe
[docs/bereitstellung.md](docs/bereitstellung.md).
Die längerfristige Roadmap für automatisierte Wiederherstellung sowie
Desktop- und Mobil-Clients steht in [docs/Roadmap.md](docs/Roadmap.md).

Status prüfen:

```sh
docker compose ps
docker compose logs -f app
```

## Screenshots

### Rezepte

<img src="docs/screenshots/rezepte-desktop.png" alt="Rezeptübersicht mit Suche, Filtern und Bewertungen" width="720">

### Wochenplan

<img src="docs/screenshots/wochenplan-desktop.png" alt="Wochenplan mit geplanten Mahlzeiten und Zutaten" width="720">

### Einkauf

<img src="docs/screenshots/einkauf-desktop.png" alt="Wocheneinkauf mit Tagesauswahl und Einkaufsliste" width="720">

### Vorrat

<img src="docs/screenshots/vorrat-desktop.png" alt="Vorratsübersicht mit vorhandenen und fast leeren Zutaten" width="720">

### Mobil

<img src="docs/screenshots/startseite-mobil.png" alt="Mobile Startseite mit Tagesplan, Einkauf und fast leeren Vorräten" width="180"> <img src="docs/screenshots/einkauf-mobil.png" alt="Mobiler Wocheneinkauf mit Tagesauswahl und Einkaufsliste" width="180">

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

Backend (Python 3.13 oder neuer):

```sh
cd backend
python -m pip install -e ".[dev]"
ruff check .
ruff format --check .
pytest
```

Für lokale PDF-Imports außerhalb des Containers muss Tesseract OCR mit dem
deutschen Sprachpaket installiert sein (`tesseract` und
`tesseract-langpack-deu` unter Fedora). Im Docker-Container ist beides bereits
enthalten.

Das Backend stellt `GET /api/health`, Rezeptendpunkte unter `/api/recipes` und
Wochenplanendpunkte unter `/api/meal-plan` bereit. Die Datenbankmigrationen
laufen beim Containerstart automatisch. Der Health-Endpunkt prüft auch die
Datenbankverbindung und antwortet bei einem Datenbankfehler mit HTTP 503.
Docker Buildx baut beide Plattformen mit `docker buildx build --platform
linux/amd64,linux/arm64 -f docker/Dockerfile .`. In CI werden beide Plattformen
bei jedem Push und Pull Request gebaut.

## Weitere Funktionen

Rezepte lassen sich suchen, ansehen, anlegen, bearbeiten und archivieren.
Archivierte Rezepte können wiederhergestellt werden; bestehende Planeinträge
bleiben erhalten und werden als archiviert gekennzeichnet. Der Wochenplan
unterstützt Frühstück, Mittagessen, Kaffee & Kuchen (16 Uhr) und Abendessen
sowie mehrere Rezepte pro Mahlzeit. Pro Eintrag lassen sich Portionen und
optional Vorspeise, Hauptgang, Beilage oder Nachtisch einstellen. Die Gänge
werden in dieser Reihenfolge angezeigt, Einträge ohne Gang zuletzt.
Wochenwechsel und Portionsanpassungen mit neu berechneten Zutatenmengen sind
ebenfalls möglich. Der Wocheneinkauf
fasst Zutaten samt Mengen aus geplanten Rezepten zusammen, rechnet gängige
Masse- und Volumeneinheiten um und zeigt die Herkunft der Positionen. Tage
können gefiltert, Einträge abgehakt oder angepasst und manuelle Positionen
ergänzt werden. Einkaufskategorien werden automatisch vorgeschlagen und lassen
sich pro Zutat überschreiben. Automatische Vorschläge nutzen vollständige
Zutatennamen und bekannte Wortendungen; Zusätze wie „TK“ oder „aus dem Glas“
werden berücksichtigt, häufige vorangestellte Adjektive ignoriert. Gewürze
bilden eine eigene Einkaufskategorie.
Manuelle Kategorien haben stets Vorrang.
Die Einkaufsliste lässt sich nach Kategorien drucken oder lokal als PDF
erzeugen und teilen; ohne unterstützte Web Share API wird die PDF-Datei
heruntergeladen.
Im haushaltsbezogenen Vorrat lassen sich Immer-da-Zutaten suchen, nach
Kategorien verwalten und direkt ohne Rezept hinzufügen. „Fast leer“ bringt sie
zur Einkaufsliste zurück; Mengenverwaltung ist noch nicht enthalten.
Rezepte können mit einem bis fünf Sternen bewertet werden. Bewertungen lassen
sich ändern oder entfernen; Rezepte können danach gefiltert und sortiert
werden, unbewertete Rezepte bleiben bei der Bewertungssortierung zuletzt.
In der Rezeptansicht lassen sich Bilder (JPEG, PNG oder WebP, höchstens 5 MB
und 20 Megapixel)
hinzufügen, ersetzen und entfernen. Bilder liegen in der Datenbank und sind im
Datenbank-Backup enthalten. Rezepte können als Favorit und ausdrücklich als
gekocht markiert werden; die Übersicht bietet einen Favoritenfilter und eine
Sortierung nach dem letzten Kochzeitpunkt.

Rezepte können einzeln oder gesammelt als versionierte JSON-Datei inklusive
Bild, Bewertung, Favorit und letztem Kochzeitpunkt exportiert werden. Beim
Import zeigt eine Vorschau gleichnamige Rezepte; diese sind zunächst
abgewählt und vorhandene Rezepte werden nicht überschrieben. Ein Export oder
Import ist auf 50 MB begrenzt; größere Sammlungen können einzeln exportiert
werden. Die aktuelle Einkaufsliste der ausgewählten Tage kann ebenfalls als
JSON exportiert und einer gewählten Woche als manuelle Positionen hinzugefügt
werden. Der Import erhält Mengen, Kategorien und Abhakstatus, aber keine
Verknüpfung zum ursprünglichen Wochenplan. Wiederholter Import erzeugt
weitere Positionen. Rezepte lassen sich über ihre Detailansicht drucken.

## Sicherheit und Lizenz

Sicherheitslücken bitte vertraulich gemäß [SECURITY.md](SECURITY.md) melden,
nicht über ein öffentliches Issue. Der Projektcode steht unter der
[MIT-Lizenz](LICENSE); Hinweise zu direkten Abhängigkeiten stehen in
[THIRD_PARTY_NOTICES.md](THIRD_PARTY_NOTICES.md).
