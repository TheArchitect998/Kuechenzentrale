# Projektplan: Rezept- und Wochenplaner

## 1. Ziel

Eine selbst betriebene Webanwendung, mit der Rezepte gespeichert und gelesen
werden können. Gerichte lassen sich einem Wochenplan zuordnen. Aus dem Plan
wird automatisch eine zusammengefasste Einkaufsliste für die gesamte Woche
erstellt.

Die Anwendung soll sich auf Smartphone, Tablet und Desktop gut bedienen lassen
und als Docker-Container auf einem Raspberry Pi mit ARM64 laufen. Die Daten
bleiben auf dem eigenen Gerät.

## 2. Empfohlener Technologiestack

Empfehlung: Python 3.13 mit FastAPI im Backend und TypeScript mit React im
Frontend.

### Backend

- Python 3.13
- FastAPI für die HTTP-API
- SQLAlchemy für den Datenbankzugriff
- Alembic für Datenbankmigrationen
- Pydantic für die Prüfung von Eingaben und Ausgaben
- SQLite als einfache, serverlose Datenbank
- pytest für automatisierte Tests

### Frontend

- TypeScript
- React
- Vite als Entwicklungs- und Build-Werkzeug
- React Router für die einzelnen Seiten
- React Hook Form und Zod für Formulare und deren Prüfung
- Responsive CSS; wahlweise mit einer kleinen Komponentenbibliothek
- Progressive Web App als spätere Erweiterung für Installation auf Mobilgeräten

### Betrieb

- Docker und Docker Compose
- Multi-Arch-Image für arm64 und amd64
- Nginx, Caddy oder ein eingebauter statischer Dateidienst als Webserver
- Benanntes Docker-Volume für die SQLite-Datenbank und hochgeladene Rezeptbilder

### Warum Python?

- Gut lesbarer und produktiver Code
- Große Auswahl an stabilen Bibliotheken
- Guter Support auf Raspberry-Pi-ARM64
- FastAPI passt gut zu einer klar getrennten Web-API
- SQLite reicht für eine private Anwendung ohne zusätzlichen Datenbankserver
- Die Datenhaltung kann später bei Bedarf auf PostgreSQL umgestellt werden

### Warum React und TypeScript?

- Sehr gute Unterstützung für mobil bedienbare Benutzeroberflächen
- Klare Struktur auch bei Formularen, Wochenansicht und Einkaufsliste
- TypeScript reduziert typische Fehler bei Rezept- und Mengendaten

### Alternative für geringere Komplexität

Für eine rein private, kleine Anwendung kann das Frontend zunächst aus
serverseitig gerenderten FastAPI/Jinja-Seiten mit HTMX bestehen. Dadurch fällt
die gesamte JavaScript-Build-Kette weg. React bleibt vorzuziehen, wenn die
Benutzeroberfläche langfristig umfangreicher und app-ähnlicher werden soll.

## 3. Nutzerablauf

1. Der Nutzer legt ein Rezept mit Name, optionalem Bild, Personenzahl,
   Zubereitungszeit, Zutaten, Kategorien und Zubereitungsschritten an.
2. Die Rezepte werden in einer durchsuchbaren und filterbaren Übersicht gezeigt.
3. Ein Klick auf ein Rezept öffnet Zutaten und Beschreibung.
4. Im Wochenplan werden Rezepte per Auswahlmenü oder Drag-and-drop einem Tag
   und einer Mahlzeit zugeordnet.
5. Für jede geplante Mahlzeit können eine andere Personenzahl und weitere
   Notizen hinterlegt werden.
6. Die Anwendung berechnet aus allen geplanten Mahlzeiten den Wocheneinkauf.
7. Die Einkaufsliste gruppiert gleiche Zutaten, addiert kompatible Mengen und
   sortiert nach Kategorien wie Gemüse, Kühlung oder Vorrat.
8. Zutaten können im Laden abgehakt und der Einkauf kann optional geteilt oder
   als Text/PDF exportiert werden.

## 4. Umfang der ersten nutzbaren Version (MVP)

Dieser Abschnitt beschreibt den geplanten Umfang; der Umsetzungsstand und
offene Ergänzungen stehen in Abschnitt 11.

### Rezepte

- Erstellen, ansehen, bearbeiten und löschen
- Name, Beschreibung, Quelle/URL
- Anzahl der Portionen als Basiswert
- Zubereitungszeit und optional Kochzeit
- Zutaten mit Menge, Einheit und optionaler Angabe wie "nach Geschmack"
- Zubereitungsschritte in definierter Reihenfolge
- Tags und Kategorien
- Suche nach Rezeptnamen und Zutatennamen

### Wochenplan

- Wochenansicht mit Montag bis Sonntag
- Je Tag Frühstück, Mittagessen, Kaffee & Kuchen (16 Uhr) und Abendessen;
  Mahlzeiten können leer bleiben oder mehrere Rezepte enthalten
- Jedem Eintrag optional Vorspeise, Hauptgang, Beilage oder Nachtisch zuweisen
- Geplante Personenzahl speichern
- Eintrag bearbeiten, entfernen oder an einen anderen Tag verschieben
- Zwischen Kalenderwochen wechseln
- Rezeptportionen automatisch anhand der geplanten Personenzahl umrechnen

### Wocheneinkauf

- Zutaten aus allen Einträgen der gewählten Woche sammeln
- Gleiche Zutaten zusammenfassen
- Mengen innerhalb derselben Einheit addieren
- Gängige kompatible Einheiten umrechnen, zum Beispiel g und kg
- Nach Einkaufskategorie gruppieren
- Zutaten abhaken
- Manuelle zusätzliche Einkaufspositionen erlauben
- Eine funktionierende responsive Darstellung für Smartphone und Tablet
- Einkaufsliste möglichkeit bieten, nur für gewählte tage einkauf zu berechnen, nicht strikt ganze woche

### Technik

- Persistente Speicherung in einem Docker-Volume
- Datenbankschema mit Migrationen
- Manuell ausgelöste Sicherung der Datenbank über ein Skript; zeitgesteuerte
  Sicherungen sind noch offen
- Wiederherstellungsanleitung
- Start über Docker Compose
- Installationsanleitung für Raspberry Pi und lokales Entwicklungsgerät
- Gesundheitsstatus unter einem technischen Endpunkt

### Nicht Teil des MVP

- Mehrere Benutzer und komplexe Rollen
- Gemeinsame Bearbeitung in Echtzeit
- KI-Funktionen und Rezeptimport per URL (PDF-Import ist inzwischen umgesetzt)
- Nährwertberechnung
- Native Android- oder iOS-App
- Internetzugriff über eine fremde Cloud

## 5. Spätere Erweiterungen

### Priorität 2

- Rezeptbilder sind umgesetzt; Bildoptimierung bleibt offen
- Favoriten und Anzeige des letzten Kochzeitpunkts sind umgesetzt
- Wiederverwendbare Wochenvorlagen
- Druckansicht für Rezepte und Einkaufsliste ist umgesetzt
- Import und Export von Rezepten und Einkaufslisten als JSON ist umgesetzt
- PWA-Unterstützung für Installation auf dem Startbildschirm
- Immer-da-Vorrat ist umgesetzt; ein allgemeines Bestandsregister bleibt offen
- Einheitenlexikon und steuerbare Zuordnung von Zutatensynonymen

### Priorität 3

- Optionaler Benutzerlogin und getrennte Haushaltsdaten sind umgesetzt
- Familienfreigabe
- Rezepte über URL importieren
- Automatische Erkennung von Zutaten aus Rezepttext
- Offlinefähige Einkaufsliste
- Kalenderexport
- Nährwertdaten
- REST oder CalDAV nur bei konkretem Bedarf

## 6. Seiten und Komponenten der Weboberfläche

### App-Rahmen

- Navigation: Rezepte, Wochenplan, Wocheneinkauf
- Suchfeld und prominent platzierter Button zum Erstellen
- Mobil: kompaktes Menü oder untere Navigationsleiste

### Rezepte

- Rezeptliste mit Kartenansicht oder Tabellenansicht
- Filter nach Kategorie und Tags
- Sortierung und Volltextsuche
- Rezeptdetail mit Portionenanzeige und umgerechneten Mengen
- Mehrstufiges Formular oder klar gegliederte Abschnitte
- Wiederholbare Zutaten- und Schrittfelder

### Wochenplan

- Desktop: Sieben Spalten für die Wochentage
- Tablet: horizontal scrollbare oder reduzierte Wochenansicht
- Smartphone: Ein Tag pro Abschnitt mit schnell erreichbarer Tagesauswahl
- Rezeptauswahl mit Suche
- Direktes Ändern der Personenzahl
- Visuelle Rückmeldung für leere und belegte Mahlzeiten

### Wocheneinkauf

- Große, gut antippbare Checkboxen
- Gruppierung und Zusammenfassung
- Anzeige, aus welchen geplanten Gerichten eine Zutat stammt
- Filter für "offen" und "abgehakt"
- Manuell hinzugefügte Einträge optisch kennzeichnen
- Optionales Zurücksetzen der Häkchen für einen neuen Einkauf

### Barrierefreiheit und Bedienung

- Gute Kontraste und sichtbare Tastaturfokusse
- Formulare mit eindeutigen Beschriftungen
- Bedienung ohne Drag-and-drop muss immer möglich sein
- Touch-Ziele mindestens etwa 44 mal 44 Pixel
- Bestätigungsdialog nur bei wirklich zerstörenden Aktionen

## 7. Datenmodell

Der folgende Entwurf beschreibt das geplante Modell, nicht das vollständige
aktuelle Datenbankschema. Rezeptbilder liegen inzwischen als BLOBs in SQLite;
Bewertungen, Favoriten und Kochzeiten werden je Haushalt verwaltet.

```text
recipe
- id
- title
- description
- source_url
- base_servings
- preparation_minutes
- cooking_minutes
- image_path
- created_at
- updated_at

recipe_ingredient
- id
- recipe_id
- ingredient_id
- amount
- amount_text (für Angaben wie "1 Prise" oder "nach Geschmack")
- unit
- position
- note

ingredient
- id
- name
- normalized_name
- default_shopping_category_id
- default_unit

recipe_step
- id
- recipe_id
- position
- instruction

category
- id
- name

recipe_category
- recipe_id
- category_id

tag
- id
- name

recipe_tag
- recipe_id
- tag_id

meal_plan_entry
- id
- week_start (immer Montag)
- day_index (0 bis 6)
- meal_type
- course (optional)
- recipe_id
- servings
- note

shopping_item_state
- id
- week_start
- ingredient_id
- checked
- manual
- amount_override (optional)
- unit_override (optional)
- position

optionale spätere Tabelle:
unit_conversion
- from_unit
- to_unit
- factor
- dimension, zum Beispiel Masse oder Volumen
```

### Wichtige Regeln

- Mengen werden mit geeigneter Dezimalgenauigkeit gespeichert, nicht als
  Binär-Fließkommazahl im Frontend verarbeitet und zurückgeschrieben.
- "g" und "kg" können verrechnet werden; Gewicht und Volumen dürfen nicht
  automatisch vermischt werden.
- Angaben ohne genaue Menge bleiben textuell separat erhalten.
- Synonyme wie "Tomate" und "Tomaten" dürfen erst nach bestätigter Normalisierung
  zusammengeführt werden.
- Änderungen am Wochenplan werden unabhängig vom Rezept gespeichert.

## 8. API

### Vorgeschlagene REST-Endpunkte

```text
GET    /api/recipes
POST   /api/recipes
GET    /api/recipes/{id}
PUT    /api/recipes/{id}
DELETE /api/recipes/{id}

GET    /api/ingredients
GET    /api/categories
GET    /api/tags

GET    /api/weeks/{monday}/plan
PUT    /api/weeks/{monday}/plan
POST   /api/weeks/{monday}/meals
PUT    /api/meals/{id}
DELETE /api/meals/{id}

GET    /api/weeks/{monday}/shopping-list
PUT    /api/weeks/{monday}/shopping-items/{ingredient-id}
POST   /api/weeks/{monday}/shopping-items
DELETE /api/weeks/{monday}/shopping-items/{id}

GET    /api/health
```

### Erwartetes Verhalten

- Alle Schreibzugriffe validieren Eingaben auf dem Server.
- Fehler werden mit HTTP-Status und strukturiertem Fehlerkörper zurückgegeben.
- Listenendpunkte unterstützen Suche, Filter und Seitennummerierung.
- Gleichzeitige Änderungen bekommen eine klare Konfliktbehandlung oder werden
  zumindest nicht stillschweigend überschrieben.
- Rechenlogik für Portionen und Einkaufslisten liegt im Backend und wird getestet.

## 9. Einkaufslistenberechnung

### Für jeden Planeintrag

```text
portions_factor = planned_servings / recipe.base_servings
```

Für jede Rezeptzutat wird die Menge mit dem Faktor multipliziert. Anschließend
werden Zutaten anhand einer stabilen Zutat-ID zusammengefasst. Die Berechnung
berücksichtigt:

1. Normale Zutaten-ID
2. Dimension der Einheit: Masse, Volumen oder Stück
3. Bekannte Einheitenumrechnungen
4. Nicht umrechenbare oder textliche Angaben als separate Position
5. Manuell in der Einkaufsliste geänderte Mengen
6. Abhakstatus und Sortierung aus der gespeicherten Wochenansicht

### Beispiel

- 250 g Mehl aus Gericht A
- 0,5 kg Mehl aus Gericht B
- Ergebnis: 750 g Mehl

Uneindeutige Angaben wie "1 Dose Tomaten" und "300 g Tomaten" werden vorerst
nicht automatisch vermischt. Damit bleibt die Einkaufsliste korrekt und
verständlich.

## 10. Projektstruktur

Der folgende Entwurf zeigt die ursprünglich vorgesehene Struktur; tatsächlich
werden Frontend und Backend mit `docker/Dockerfile` in einem Image gebaut.

```text
rezept-planer/
  backend/
    app/
      api/
      core/
      db/
      models/
      schemas/
      services/
      tests/
    alembic/
    pyproject.toml
  frontend/
    src/
      api/
      components/
      features/
      pages/
      types/
    package.json
  docker/
    Dockerfile.backend
    Dockerfile.frontend
  compose.yaml
  .env.example
  README.md
```

Die Rezept-, Plan- und Einkaufslistenlogik wird jeweils in eigene Services
aufgeteilt. React-Seiten sollen diese Logik nicht nachimplementieren. Datenbank-
modelle, API-Schemata und Frontend-Modelle bleiben klar voneinander getrennt.

## 11. Umsetzung in Etappen

### Etappe 0: Fundament

- [x] Repositorystruktur und Entwicklungsumgebung
- [x] Docker- und Docker-Compose-Grundgerüst
- [x] Backend startet und liefert /api/health
- [x] Frontend startet und zeigt die Navigation
- [x] CI prüft Backendtests, Frontend-Build, Linting und Formatierung

Ergebnis [x]: Leere Anwendung kann auf amd64 und ARM64 gebaut werden.

### Etappe 1: Rezeptverwaltung

- [x] Datenbankmodell und Migrationen
- [x] Rezept-CRUD-API
- [x] Zutaten- und Schrittspeicherung
- [x] Rezeptliste, Suche, Detailansicht und Editor
- [x] Tests für API und grundlegende Formulare

Ergebnis [x]: Rezepte können angelegt, geöffnet, geändert und archiviert werden.

### Etappe 2: Wochenplan

- [x] Planeinträge und Wochenlogik
- [x] Kalenderansicht für Desktop und mobile Darstellung
- [x] Portionsumrechnung
- [x] Wechsel zwischen Wochen
- [x] Tests für Datums- und Portionsberechnung
- [x] Rezeptarchiv mit Bestätigung bei Planeinträgen und Wiederherstellung

Ergebnis [x]: Eine vollständige Woche kann geplant werden.

### Etappe 3: Wocheneinkauf

- [x] Zusammenfassungsservice
- [x] Einheitenumrechnung
- [x] Einkaufskategorien
- [x] Abhak- und manuelle Eingabefunktionen
- [x] Tests für Addition, Umrechnung und uneindeutige Einheiten

Ergebnis [x]: Der Wochenplan erzeugt eine nutzbare Einkaufsliste.

### Etappe 4: Betrieb und Härtung

- [x] ARM64-Build
- [ ] Test auf Raspberry Pi unabhängig belegen
- [x] Persistentes Volume und automatische Datenbankmigration
- [x] Backup- und Wiederherstellungsskript
- [ ] Manuelles Backup und Restore auf Raspberry Pi unabhängig belegen
- [x] Verbesserte Fehlermeldungen
- [ ] Responsive- und Barrierefreiheitstest unabhängig belegen
- [x] Installations- und Updateanleitung
- [x] Konfliktärmerer Host-Port 8181 als Compose-Standard
- [ ] Updates und Neustarts mit echten Nutzdaten auf dem Raspberry Pi
      unabhängig belegen

Ergebnis [ ]: Der ARM64-Build ist eingerichtet. Frühere Dokumentation meldet
erfolgreiche Raspberry-Pi-Tests; unabhängig nachprüfbare Testnachweise liegen
im Repository nicht vor.

### Etappe 5: Komfortfunktionen

Optionale Erweiterungen aus [Ideen.md](Ideen.md); Reihenfolge und Umfang der
offenen Punkte sind noch nicht festgelegt.

- [x] PDF-Import für Text- und gescannte PDFs mit lokaler OCR und bearbeitbarer
  Vorschau vor dem Speichern
- [x] Sternebewertung von Rezepten mit Filter und Sortierung
- [x] Einkaufsliste für ausgewählte Tage drucken oder als PDF teilen
- [ ] Automatisches nächtliches Backup mit Aufbewahrung mehrerer Stände, einer Kopie
  auf einem anderen Gerät und regelmäßig getesteter Wiederherstellung
- [x] "Immer da"-Zutaten je Haushalt markieren; bei "fast leer" erscheinen sie
  wieder in der Einkaufsliste
- [x] Rezeptbilder, Favoriten und Anzeige zuletzt gekochter Rezepte
- [ ] Wochenvorlagen speichern und wiederverwenden
- [ ] Rezepte per URL importieren: strukturierte `schema.org/Recipe`-Daten auslesen,
  eine Vorschau vor dem Speichern anzeigen
- [ ] URL-Import auf `http` und `https` begrenzen, interne Netzadressen auch nach
  Weiterleitungen sperren sowie Antwortgröße und Laufzeit begrenzen
- [ ] Kochmodus mit einem Schritt pro Ansicht, großer Schrift, Timern und
  eingeschaltetem Display (HTTPS erforderlich)
- [ ] Ladenreihenfolge für Einkaufskategorien passend zum Weg durch den Supermarkt
- [x] JSON-Import/Export für Rezepte und Einkaufsliste sowie Druckansicht für Rezepte
- [ ] Optional PWA für eine offline lesbare und abhakbare Einkaufsliste mit späterer
  Synchronisierung (HTTPS erforderlich)
- [x] Optionaler Login und getrennte Haushaltsdaten für privates Netz oder VPN

### Etappe 6: Bedienbarer Restore

- [x] Bei gestopptem Dienst Restore validieren und geprüfte Sicherheitskopie
  der bisherigen Datenbank erstellen
- [ ] Restore auslösen können, während der App-Dienst zunächst läuft
- [ ] Dienst kontrolliert stoppen und nach dem Restore wieder starten
- [ ] Fehlerpfad mit Rollback und anschließender Health-Prüfung absichern
- [ ] Kurze Wartungsunterbrechung klar anzeigen; unterbrechungsfreier Restore
  ist ein separates Ziel

### Etappe 7: Plattform- und Client-Architektur

- Zielarchitektur Server plus installierbare Clients festlegen
- Frameworkentscheidung anhand der Roadmap treffen: UI-Wiederverwendung oder vollständig eigenständige App-Oberfläche
- Serveradresse konfigurieren, Verbindung und API-Version prüfen
- LAN-Zugriff, Authentifizierung und verschlüsselte Verbindungen vor Zugriff außerhalb des Hosts klären

### Etappe 8: Desktop-Clients

- Windows- und Linux-Apps jeweils in zwei Modi bereitstellen: Standalone oder Client
- Standalone enthält Backend und eigene Datenbank; kein Docker oder Server erforderlich
- Client verbindet sich mit einem gewählten Küchenzentrale-Server und hält keine konkurrierende Datenbank
- Linux-Clients für Linux Mint und Fedora paketieren und auf beiden Distributionen testen
- Standalone-Datenbanken in beschreibbaren Benutzer-Datenverzeichnissen speichern
- Windows- und Linux-Updates, Signierung und Fehlerberichte definieren
- Microsoft-Store-Paket als nachgelagerten Release-Kanal prüfen

### Etappe 9: Android-Client

- Smartphones und Tablets erhalten ausschließlich den Client-Modus
- Android-App verbindet sich mit dem Küchenzentrale-Server im Heimnetz
- Serverauswahl, Verbindungsstatus und mobile Bedienung umsetzen
- Paket signieren und auf mehreren Android-Geräten testen

### Etappe 10: iOS-Client (optional)

- Smartphones und Tablets erhalten ausschließlich den Client-Modus
- Aufwand, Apple-Entwicklungsumgebung und App-Store-Veröffentlichung prüfen
- Erst nach validiertem Android- und Desktop-Client umsetzen

## 12. Tests

### Backend-Unit-Tests

- Portionsfaktor und Rundung
- Umrechnung g/kg und ml/l
- Keine Vermischung von Gewicht und Volumen
- Zusammenfassung gleicher Zutat
- Umgang mit Mengenangaben ohne Zahl
- Wochenbeginn immer Montag

### Backend-Integrationstests

- Rezept anlegen, bearbeiten und löschen
- Wochenplan einer kompletten Woche
- Rezept löschen, das noch im Plan steht, mit definierter Reaktion
- Einkaufsliste aus mehreren Gerichten berechnen

### Frontendtests

- Rezeptformular mit Pflichtfeldern
- Zutaten und Schritte hinzufügen/entfernen
- Planeintrag hinzufügen und bearbeiten
- Einkaufseintrag abhaken
- Responsive Kernansicht

### Manuelle Abnahmetests auf Raspberry Pi

- Container-Neustart erhält Rezepte
- Zugriff von Smartphone und iPad
- Datenbanksicherung wiederherstellen
- Mehrere Einträge im Wochenplan bilden die richtige Summe
- Bedienung über Touch

## 13. Docker- und Deployment-Plan

Der bevorzugte Aufbau ist ein Docker-Compose-Dienst mit:

- einem Web-/Backend-Container
- optional separatem Frontend-Build während der Erstellung
- einem persistenten Datenvolume
- einer konfigurierbaren Portweiterleitung, standardmäßig 8181:8181
- einer Healthcheck-Anweisung

### Produktionsdaten

- SQLite-Datei unter /app/data/app.db im persistenten Volume
- Rezeptbilder liegen als BLOBs in derselben SQLite-Datenbank und sind im
  Datenbank-Backup enthalten
- Niemals Daten direkt in das Container-Image schreiben

### Beispiel für den Betrieb

1. Repository auf dem Raspberry Pi mit `git pull` aktualisieren.
2. Mit `docker compose up --build -d` neu bauen und starten.
3. Status mit `docker compose ps` prüfen.
4. Im Browser `http://raspberrypi:8181` aufrufen.

Alternativ den Stack in Dockhand neu bereitstellen und dabei das Image bauen.

### Für verlässliche ARM64-Images

- Im Buildprozess Docker Buildx verwenden
- Sowohl linux/amd64 als auch linux/arm64 bauen
- Nur Base-Images verwenden, die beide Plattformen unterstützen
- Das ARM64-Image wirklich auf einem Raspberry Pi oder in Emulation testen

### Updates

1. Daten sichern
2. Repository mit `git pull` aktualisieren und mit `docker compose up --build -d`
   neu bereitstellen; alternativ den Stack in Dockhand neu bereitstellen
3. Migrationen automatisch und mit Fehlermeldung beim Start ausführen
4. Gesundheitsprüfung verifizieren

## 14. Sicherheit und Datenschutz

### Für den ersten Hausgebrauch

- Dienst nur im privaten Netzwerk bereitstellen
- Keine direkte Portweiterleitung am Internetrouter
- Keine Standardpasswörter oder Geheimnisse im Repository
- Uploads auf erlaubte Bildtypen und sinnvolle Dateigröße begrenzen
- Datenbank nur per Container-Volume, nicht über eine API, zugänglich machen
- Abhängigkeiten regelmäßig auf bekannte Sicherheitslücken prüfen

Falls Zugriff über das Internet gewünscht ist:

- HTTPS zwingend verwenden
- Authentifizierung einbauen
- Sichere Passworthashes verwenden
- Sitzungen oder Tokens passend absichern
- Rate Limiting und Brute-Force-Schutz ergänzen
- Bevorzugt VPN oder authentifizierten Reverse Proxy statt offener Anwendung

### Regelmäßige Sicherung

- Tägliche Kopie der SQLite-Datenbank einschließlich der gespeicherten Bilder
- Sicherung vor Updates
- Eine Kopie außerhalb des Raspberry Pi
- Wiederherstellung regelmäßig testen

## 15. Entscheidungen vor Implementierungsstart

### Folgende Festlegungen genügen für den MVP

- Eine Instanz für einen Haushalt; keine Benutzerverwaltung
- Deutsch als erste Oberfläche
- Montag als Beginn der Woche
- Frühstück, Mittagessen, Kaffee & Kuchen und Abendessen
- SQLite als Datenbank
- Ein Zugriff im lokalen Netzwerk
- Automatische Mengenaggregation nur bei eindeutig kompatiblen Einheiten
- Kategorien und Einheiten zunächst als pflegbare Stammdaten

## 16. Definition of Done für Version 1

### Version 1 gilt als fertig, wenn

- Rezepte vollständig angelegt, geändert, gesucht, gelesen und gelöscht werden
  können
- Eine Woche mit Gerichten und Personenzahlen planbar ist
- Aus der Wochenplanung eine korrekt addierte Einkaufsliste entsteht
- Die wichtigsten Einheitenkonvertierungen getestet sind
- Die Anwendung auf Smartphone, iPad und Desktop bedienbar ist
- Container-Neustarts die Daten erhalten
- Eine neue Installation über Docker Compose reproduzierbar ist
- Eine Datensicherung erfolgreich wiederhergestellt werden kann
- Das arm64-Image auf dem Raspberry Pi startet und die Kernabläufe funktionieren

## 17. Empfohlene nächste Schritte

Die folgenden ursprünglichen Schritte bleiben als Projektverlauf erhalten:

1. [x] Diesen Plan als Basis für das leere Projekt bestätigen.
2. [x] Repository mit Backend-, Frontend- und Docker-Struktur anlegen.
3. [x] API-Verträge und Datenmodell für Rezepte festschreiben.
4. [x] Etappe 0 und anschließend Etappe 1 umsetzen und testen.
5. [ ] Nach Etappe 1 die Bedienung auf Smartphone und Tablet mit echten
   Beispieldaten prüfen, bevor Wochenplan und Einkaufsliste gebaut werden.
   Nicht belegt, dass diese Prüfung vor Etappe 2 und 3 erfolgt ist.
6. [ ] Tests auf Docker Desktop amd64 durchführen, danach erst arm64.
   Die CI prüft amd64/arm64-Builds und Tests, belegt aber keinen Test mit Docker
   Desktop auf amd64.
7. [ ] Den frühen Raspberry-Pi-Test unabhängig belegen; die bisherige
   Dokumentation meldet einen erfolgreichen ARM64-Test.

Aktuelle offene Vorhaben stehen in Etappe 5 und 6 sowie in
[Roadmap.md](Roadmap.md) und [Ideen.md](Ideen.md).
