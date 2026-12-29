# Installation und Betrieb

Die Anwendung ist für Docker Compose v2 auf `linux/amd64` und `linux/arm64`
ausgelegt. Die SQLite-Datenbank liegt im persistenten Docker-Volume
`recipe_data`; ein Container-Neustart oder ein Image-Update löscht sie nicht.
Die Anwendung ist für ein privates Netzwerk vorgesehen und sollte nicht direkt
ins Internet freigegeben werden.

## Voraussetzungen

- Docker Engine mit Docker Compose v2 oder Docker Desktop
- Git, um das Repository für Installation und Updates abzurufen
- Auf einem Raspberry Pi: ein 64-Bit-Betriebssystem und Docker-Unterstützung
  für ARM64

Installiere Docker Engine und das Compose-v2-Plugin nach der Anleitung für dein
Betriebssystem. Prüfe anschließend die Installation:

```sh
docker --version
docker compose version
```

## Erstinstallation

Repository klonen und die Anwendung starten:

```sh
git clone https://github.com/TheArchitect998/Rezeptplaner.git
cd Rezeptplaner
docker compose up --build -d
```

Compose baut das Image passend zur Architektur des Geräts. Die Anwendung ist
anschließend unter `http://localhost:8180` erreichbar. Auf einem Raspberry Pi
ersetze `localhost` durch den Hostnamen oder die lokale IP-Adresse des Pi.

Optional kann der Host-Port angepasst werden. Lege `.env` ausgehend von
`.env.example` an und setze zum Beispiel `APP_PORT=8090`; die Anwendung ist
dann auf Port 8090 erreichbar.

Prüfe Start und Datenbankverbindung:

```sh
docker compose ps
docker compose logs --tail=100 app
curl --fail http://localhost:8180/api/health
```

Der Health-Endpunkt gibt `{"status":"ok"}` zurück, wenn die Datenbank erreichbar
ist. Bei einer neuen Installation werden ausstehende Alembic-Migrationen vor
dem Start des Webservers angewendet. Schlägt eine Migration fehl, prüfe die
Containerlogs und lösche das Datenvolume nicht.

## Backup

Erstelle Backups regelmäßig sowie immer vor einem Update. Das Skript benötigt
einen laufenden App-Container und überprüft die SQLite-Integrität. Ohne
`--output` wird das Backup im Ordner `Rezeptplaner-Backups` im Home-Verzeichnis
des aktuellen Benutzers abgelegt:

```sh
python scripts/database.py backup
```

Ein Ziel kann explizit angegeben werden:

```sh
python scripts/database.py backup --output ./backup.db
```

Bewahre mindestens eine Kopie außerhalb des Raspberry Pi bzw. des Docker-Hosts
auf. Das Docker-Volume schützt nicht vor Geräteausfall oder Verlust des Hosts.

## Wiederherstellung

Die Wiederherstellung ersetzt die aktive Datenbank. Das Skript prüft zuerst die
Sicherung und verlangt, dass der App-Dienst gestoppt ist. Eine bestätigte
Wiederherstellung legt im Volume eine zusätzliche Sicherheitskopie der
bisherigen Datenbank an:

```sh
docker compose stop app
python scripts/database.py restore ./backup.db
docker compose up -d app
docker compose ps
curl --fail http://localhost:8180/api/health
```

Bei nicht-interaktiver Ausführung muss die Ersetzung ausdrücklich bestätigt
werden:

```sh
python scripts/database.py restore --yes ./backup.db
```

Starte den App-Dienst nach erfolgreichem Restore wieder. Der Container wendet
beim Start gegebenenfalls nötige Migrationen an. Behalte das externe Backup,
bis Rezepte und Wochenplan in der Anwendung geprüft wurden.

## Updates

Vor dem Bauen und Starten eines neuen Containers muss ein erfolgreiches Backup
vorliegen: Beim Containerstart werden Migrationen automatisch ausgeführt.
Teste eine Migration bei Bedarf zunächst an einer Kopie der Sicherung, niemals
an der Originaldatenbank. Die Wochenplanmigration erhält bestehende Einträge
und setzt ihren Gang auf leer. Ein Downgrade wird verweigert, solange Einträge
für Kaffee & Kuchen oder mit Gang vorhanden sind; eine Rückkehr kann stattdessen
über die Wiederherstellung der Sicherung erfolgen.

Sichere zuerst die Datenbank und aktualisiere danach den Quellcode sowie das
Image:

```sh
python scripts/database.py backup
git pull --ff-only
docker compose up --build -d
docker compose ps
curl --fail http://localhost:8180/api/health
```

Die Migrationen laufen beim Start des neuen Containers automatisch. Bei
Problemen liefern die Logs Details:

```sh
docker compose logs --tail=200 app
```

Lösche `recipe_data` nicht, um einen fehlgeschlagenen Start oder ein Update zu
beheben. Stelle stattdessen die letzte Sicherung wieder her und untersuche
zuerst den gemeldeten Fehler.

## Lokale Entwicklung

Die Frontend- und Backend-Testbefehle sowie Build-Prüfungen stehen im
[Projekt-README](../README.md#entwicklung-und-tests). Um die beiden
Container-Architekturen zu bauen:

```sh
docker buildx build --platform linux/amd64,linux/arm64 -f docker/Dockerfile .
```

Ein Build unter Emulation bestätigt nicht den Betrieb auf echter Hardware.
Insbesondere den ARM64-Start und die Kernabläufe auf einem Raspberry Pi separat
prüfen.
