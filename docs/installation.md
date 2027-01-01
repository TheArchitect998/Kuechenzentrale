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
git clone https://github.com/TheArchitect998/Kuechenzentrale.git
cd Kuechenzentrale
docker compose up --build -d
```

Ist das Repository privat, benötigt Dockhand für den Clone entweder einen
Deploy Key mit Lesezugriff oder ein Token mit ausreichendem Lesezugriff.
Zugangsdaten nicht in die Repository-URL oder eingecheckte Konfiguration
schreiben.

Compose baut das Image passend zur Architektur des Geräts. Die Anwendung ist
anschließend unter `http://localhost:8181` erreichbar. Auf einem Raspberry Pi
ersetze `localhost` durch den Hostnamen oder die lokale IP-Adresse des Pi.

Optional kann der Host-Port angepasst werden. Lege `.env` ausgehend von
`.env.example` an und setze zum Beispiel `APP_PORT=8090`; die Anwendung ist
dann auf Port 8090 erreichbar.

Prüfe Start und Datenbankverbindung:

```sh
docker compose ps
docker compose logs --tail=100 app
curl --fail http://localhost:8181/api/health
```

Der Health-Endpunkt gibt `{"status":"ok"}` zurück, wenn die Datenbank erreichbar
ist. Bei einer neuen Installation werden ausstehende Alembic-Migrationen vor
dem Start des Webservers angewendet. Schlägt eine Migration fehl, prüfe die
Containerlogs und lösche das Datenvolume nicht.

## Installation mit Dockhand und Admin-Konto

Für eine bestehende Installation zuerst ein
[Datenbank-Backup](#dockhand-ohne-lokalen-clone) erstellen. Den vorhandenen
Stack weiterverwenden und dessen Volume nicht löschen: Ein neuer Stackname
kann ein neues, leeres Compose-Volume erzeugen.

1. Stelle sicher, dass die gewünschte Version im Git-Repository und Branch
   verfügbar ist. Lokale Commits müssen zuerst auf den verwendeten Remote-Branch
   übertragen werden; Dockhand kann nicht auf nicht veröffentlichte lokale
   Commits zugreifen.
2. In Dockhand den vorhandenen Stack bearbeiten oder für eine Neuinstallation
   einen Git-Stack anlegen:
   - Repository: `https://github.com/TheArchitect998/Kuechenzentrale.git`
   - Branch: `main` beziehungsweise der verwendete Branch
   - Compose-Datei: `compose.yaml`
   - **„Images beim Bereitstellen bauen“** aktivieren.
3. In den Stack-Umgebungsvariablen die Anmeldung aktivieren:

   ```text
   AUTH_ENABLED=true
   AUTH_SECURE_COOKIE=false
   APP_PORT=8181
   ```

   Bei einem bestehenden Stack den bisher verwendeten `APP_PORT` beibehalten,
   falls er abweicht. `AUTH_SECURE_COOKIE=false` gilt für HTTP im
   vertrauenswürdigen Netz beziehungsweise VPN.
4. Den Stack bereitstellen und warten, bis der App-Container läuft. Beim Start
   werden ausstehende Migrationen angewendet. Prüfe bei Fehlern die
   Containerlogs und lösche das Datenvolume nicht.
5. In Dockhand das interaktive Terminal des Küchenzentrale-App-Containers öffnen
   und das Administratorkonto anlegen:

   ```sh
   python -m app.manage create-admin
   ```

   Alternativ auf dem Docker-Host per SSH den Containernamen mit `docker ps`
   ermitteln und einsetzen:

   ```sh
   docker exec -it <containername> python -m app.manage create-admin
   ```

   Benutzername und Passwort werden interaktiv abgefragt. Das Passwort muss
   mindestens 12 Zeichen lang sein und wird nicht in die Befehlszeile
   geschrieben. Wenn bereits ein Administratorkonto existiert, dieses
   verwenden; der Befehl legt kein zweites an.
6. Im Browser `http://<server-ip>:8181` aufrufen; bei geändertem `APP_PORT`
   den entsprechenden Port verwenden. Als Administrator anmelden, für den
   **Standardhaushalt** einen Zugang einrichten und bei Bedarf weitere
   Haushalte anlegen. Danach als Admin abmelden und mit einem Haushaltszugang
   anmelden.

Die Anmeldung ist hier bereits bei der ersten Bereitstellung aktiviert. Bis
das Administratorkonto eingerichtet ist, kann sich niemand anmelden. Das
Admin-Konto dient ausschließlich der Haushaltsverwaltung. Bei einem privaten
Git-Repository benötigt Dockhand einen Deploy Key oder ein Token mit
Lesezugriff; Zugangsdaten gehören nicht in die Repository-URL.

Auch mit Anmeldung darf der Dienst nicht direkt ins Internet freigegeben
werden. Für den Zugriff von unterwegs ist ein VPN vorgesehen; auch die
Verbindung vom VPN-Endpunkt zum Server muss vertrauenswürdig sein. Weitere
Hinweise zu bestehenden Daten und den Betriebsarten stehen unter
[Optionale Anmeldung und Haushalte](#optionale-anmeldung-und-haushalte).

## Optionale Anmeldung und Haushalte

Standardmäßig ist die Anmeldung deaktiviert. In diesem Modus ist der
Standardhaushalt für jeden erreichbar, der auf den Dienst zugreifen kann;
andere Haushalte bleiben über die API unzugänglich. Nutze diesen Modus nur in
einem vertrauenswürdigen privaten Netz. Auch mit Anmeldung ist der Dienst
derzeit nicht für eine direkte öffentliche Internetfreigabe vorgesehen.
Zugriff von unterwegs erfolgt über ein VPN; die Verbindung vom VPN-Endpunkt
zum Server muss ebenfalls vertrauenswürdig sein. Eine öffentliche Freigabe mit
HTTPS ist ein späteres Vorhaben.

Vor der Aktivierung ein erfolgreiches Backup erstellen und den aktualisierten
Container mit angewendeten Migrationen starten. Anschließend auf dem
Docker-Host das Administratorkonto interaktiv anlegen:

```sh
docker compose exec -it app python -m app.manage create-admin
```

Benutzername und Passwort werden interaktiv abgefragt; das Passwort erscheint
nicht in der Befehlszeile. Es muss mindestens 12 Zeichen lang sein.
Danach in `.env` `AUTH_ENABLED=true` setzen und den Container mit
`docker compose up -d` neu erstellen. Anschließend als Administrator anmelden,
für den bereits vorhandenen Standardhaushalt einen Zugang einrichten und
bei Bedarf weitere Haushalte anlegen. Das Administratorkonto dient nur der
Verwaltung; für Rezepte und Wochenplanung ist ein separater Haushaltszugang
erforderlich.

Bestehende Wochenpläne, Einkaufslisten, Favoriten, Kochzeiten, Bewertungen und
manuelle Einkaufskategorien gehören nach der Migration zum Standardhaushalt.
Rezepte und ihre Bilder sind für alle Haushalte gemeinsam; Änderungen und
Archivierung an ihnen wirken sich auf alle aus. Wochenpläne, Einkaufslisten,
Favoriten, Kochzeiten, Bewertungen und manuelle Einkaufskategorien sind je
Haushalt getrennt. Beim Zurücksetzen eines Haushaltszugangs werden dessen
bestehende Sitzungen beendet.

Nach dem Anmelden öffnet sich immer die Startseite, auch wenn zuvor eine andere
Adresse aufgerufen wurde. Beim Abmelden und beim Ablauf der Sitzung (nach
12 Stunden) verschwinden die Haushaltsdaten von der Seite, auch in anderen
offenen Tabs desselben Browsers.

Die Anmeldung verwendet zeitlich begrenzte Cookies. `AUTH_SECURE_COOKIE=true`
ist nur bei durchgehendem HTTPS-Zugriff zu setzen; bei reinem HTTP im VPN
würde die Anmeldung sonst nicht funktionieren. Zum Deaktivieren
`AUTH_ENABLED=false` setzen und den Container neu erstellen. Dadurch wird der
Standardhaushalt wieder ohne Anmeldung erreichbar; dies nicht auf einem
öffentlich erreichbaren Server tun.
Nach fünf fehlgeschlagenen Anmeldungen ist die zugreifende Adresse für
15 Minuten gesperrt. Hinter einem gemeinsamen VPN-Gateway können mehrere
Geräte dieselbe Adresse verwenden.

## Backup

Rezeptbilder werden als BLOBs in der SQLite-Datenbank gespeichert und sind
damit in jedem Datenbank-Backup enthalten. Eine separate Bildsicherung ist
nicht erforderlich.

Erstelle Backups regelmäßig sowie immer vor einem Update. Das Skript benötigt
einen laufenden App-Container und überprüft die SQLite-Integrität. Ohne
`--output` wird das Backup im Ordner `Kuechenzentrale-Backups` im Home-Verzeichnis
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
curl --fail http://localhost:8181/api/health
```

Bei nicht-interaktiver Ausführung muss die Ersetzung ausdrücklich bestätigt
werden:

```sh
python scripts/database.py restore --yes ./backup.db
```

Starte den App-Dienst nach erfolgreichem Restore wieder. Der Container wendet
beim Start gegebenenfalls nötige Migrationen an. Behalte das externe Backup,
bis Rezepte und Wochenplan in der Anwendung geprüft wurden.

## Dockhand ohne lokalen Clone

Wenn die Anwendung über Dockhand bereitgestellt wurde und kein lokaler
Repository-Clone vorhanden ist, kann die Datenbank direkt im Container mit
Pythons SQLite-Backup-API gesichert und wiederhergestellt werden. Die folgenden
Befehle auf dem Docker-Host ausführen. Ersetze `<container>` durch den Namen
des App-Containers aus Dockhand oder `docker ps`; eine Container-ID ist nicht
erforderlich.

Zuerst den Containernamen setzen und einen konsistenten Backup-Snapshot im
persistenten Datenverzeichnis erstellen. Der Snapshot wird anschließend auf
den Docker-Host kopiert und aus dem Volume entfernt:

```sh
CONTAINER="<container>"
BACKUP="$PWD/kuechenzentrale-$(date +%Y%m%d-%H%M%S).db"
BACKUP_NAME="${BACKUP##*/}"

docker exec "$CONTAINER" python -c '
from contextlib import closing
from pathlib import Path
import sqlite3
import sys

database = Path("/app/data/app.db")
if not database.is_file():
    raise FileNotFoundError(f"Application database does not exist: {database}")
target_path = Path("/app/data") / sys.argv[1]
with closing(sqlite3.connect(database)) as source:
    with closing(sqlite3.connect(target_path)) as target:
        source.backup(target)
        result = target.execute("PRAGMA integrity_check").fetchone()
        if result is None or result[0] != "ok":
            raise RuntimeError(f"Backup integrity check failed: {result}")
' "$BACKUP_NAME" &&
  docker cp "$CONTAINER:/app/data/$BACKUP_NAME" "$BACKUP" &&
  docker exec "$CONTAINER" rm "/app/data/$BACKUP_NAME"
```

Bewahre die kopierte Datei außerhalb des Raspberry Pi bzw. Docker-Hosts auf.
Für die Wiederherstellung zuerst den App-Container stoppen. Der folgende
temporäre Hilfscontainer verwendet dasselbe Image und Volume, prüft die
Sicherung, erstellt im Volume eine Sicherheitskopie der aktuellen Datenbank
und stellt die Sicherung über die SQLite-Backup-API wieder her:

```sh
CONTAINER="<container>"
BACKUP="$PWD/kuechenzentrale-YYYYMMDD-HHMMSS.db"
IMAGE=$(docker inspect --format '{{.Config.Image}}' "$CONTAINER")
SAFETY="app.db.before-restore-$(date +%Y%m%d-%H%M%S).db"

test -f "$BACKUP" &&
docker stop "$CONTAINER" &&
docker run --rm --volumes-from "$CONTAINER" \
  -v "$BACKUP:/restore.db:ro" \
  --entrypoint python "$IMAGE" -c '
from contextlib import closing
import sqlite3
import sys

def verify(connection, label):
    result = connection.execute("PRAGMA integrity_check").fetchone()
    if result is None or result[0] != "ok":
        raise RuntimeError(f"{label} integrity check failed: {result}")

with closing(sqlite3.connect("file:/restore.db?mode=ro", uri=True)) as source:
    verify(source, "Restore source")
    with closing(sqlite3.connect("/app/data/app.db")) as current:
        with closing(sqlite3.connect(f"/app/data/{sys.argv[1]}")) as safety:
            current.backup(safety)
            verify(safety, "Pre-restore safety copy")
        source.backup(current)
        verify(current, "Restored database")
print(f"Pre-restore safety copy: /app/data/{sys.argv[1]}")
' "$SAFETY" &&
  docker start "$CONTAINER"
```

Bei erfolgreichem Restore den Health-Endpunkt prüfen, bei Bedarf den Host-Port
anpassen:

```sh
curl --fail http://localhost:8181/api/health
```

Schlägt der Restore fehl, bleibt der App-Container gestoppt. Erst den Fehler
beheben und die Datenbank prüfen, bevor der Container gestartet wird. Die
Sicherheitskopie liegt unter dem ausgegebenen Pfad im persistenten Volume.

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

Für Dockhand-Installationen ohne lokalen Clone erstelle das Backup wie im
Abschnitt [Dockhand ohne lokalen Clone](#dockhand-ohne-lokalen-clone)
beschrieben. Stelle die Anwendung anschließend in Dockhand erneut bereit und
aktiviere dabei **„Images beim Bereitstellen bauen“**.

```sh
python scripts/database.py backup
git pull --ff-only
docker compose up --build -d
docker compose ps
curl --fail http://localhost:8181/api/health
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
