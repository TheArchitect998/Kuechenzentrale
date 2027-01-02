# Changelog

## [1.0.0] - 2027-01-02

### Added

- Selbst gehostete Rezeptverwaltung mit PDF-Import, lokaler OCR und
  JSON-Transfer sowie Bildern, Bewertungen, Favoriten und Kochverlauf.
- Wochenplanung mit mehreren Mahlzeiten und Gängen; Einkaufslisten mit
  Kategorien, PDF-Ausgabe und JSON-Transfer.
- Haushaltsbezogene Vorratsverwaltung für Immer-da-Zutaten und fast leere
  Vorräte.
- Optionale Anmeldung mit getrennten Haushalten und Administratorkonto.
- Docker-Installation mit persistenter SQLite-Datenbank und Anleitungen für
  Backup und Wiederherstellung.

### Hinweise zum Update

- Vor einem Update ein erfolgreiches
  [Datenbank-Backup](docs/installation.md#backup) erstellen und extern
  aufbewahren. Rezeptbilder sind darin enthalten.
- Ausstehende Migrationen laufen beim Containerstart automatisch. Bei Fehlern
  die Logs prüfen und das Datenvolume nicht löschen. Einzelheiten zur
  Wochenplanmigration und Wiederherstellung stehen in der
  [Update-Anleitung](docs/installation.md#updates).
