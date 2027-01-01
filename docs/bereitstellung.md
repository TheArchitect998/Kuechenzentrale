# Bereitstellung mit Dockhand oder Portainer

Es gibt **kein fertiges Image** auf Docker Hub. Das Image wird beim
Bereitstellen auf deinem eigenen Gerät aus dem Quellcode gebaut.

## Voraussetzungen

- 64-Bit-Linux (`amd64` oder `arm64`) mit Docker und Compose v2
- Dockhand oder Portainer
- Internetzugang während des Builds
- Auf kleinen Geräten (z. B. Raspberry Pi mit 2 GB) dauert der Build länger

## Einstellungen

| Feld | Wert |
|---|---|
| Repository | `https://github.com/TheArchitect998/Rezeptplaner.git` |
| Branch | `main` |
| Compose-Datei | `compose.yaml` |
| Stack-Name | `rezeptplaner` bei Neuinstallation; sonst den bisherigen Namen |

`rezeptplaner` bleibt der technische Compose-Projektname; der App-Name ist
Küchenzentrale.

Empfohlene Umgebungsvariablen für den Betrieb mit Anmeldung:

```text
AUTH_ENABLED=true
AUTH_SECURE_COOKIE=false
APP_PORT=8180
```

Ohne diese Einstellungen sind Anmeldung und Secure-Cookie laut `compose.yaml`
und `.env.example` standardmäßig deaktiviert; der Host-Port ist 8180.
`AUTH_SECURE_COOKIE=true` nur setzen, wenn die App ausschließlich über HTTPS
aufgerufen wird. Bei einem privaten Repository ist zusätzlich ein Deploy Key
oder Token mit Lesezugriff nötig. Zugangsdaten nicht in die Repository-URL
oder eingecheckte Konfiguration schreiben.

Vor der Bereitstellung einer bestehenden Installation zuerst ein
[Datenbank-Backup](installation.md#backup) beziehungsweise ein
[Backup ohne lokalen Clone](installation.md#dockhand-ohne-lokalen-clone)
erstellen und den bestehenden Stack mit seinem Volume weiterverwenden.

## Dockhand

1. Stack **aus Git** anlegen und die Werte oben eintragen.
2. **Images beim Bereitstellen bauen** aktivieren.
3. **Jetzt bereitstellen** aktivieren und den Stack erstellen.

## Portainer

1. **Stacks → Add stack → Repository** wählen.
2. Repository-URL, Referenz `refs/heads/main` und Compose-Pfad eintragen.
3. Umgebungsvariablen hinzufügen und sicherstellen, dass das Image beim
   Bereitstellen aus dem Repository gebaut wird. **Deploy the stack** wählen.

Hinweis: Dieser Weg ist mit diesem Projekt noch **nicht getestet**; insbesondere
der Git-Clone und der Image-Build müssen mit der verwendeten Portainer-Version
funktionieren. Das Repository nutzt SHA-256-Objekt-IDs. Schlägt das Klonen
fehl, nutze einen Git-Client mit SHA-256-Unterstützung auf der Kommandozeile.

## Alternative: Kommandozeile

```sh
git clone https://github.com/TheArchitect998/Rezeptplaner.git
cd Rezeptplaner
cp .env.example .env   # Für Anmeldung AUTH_ENABLED=true setzen
docker compose -p rezeptplaner up --build -d
```

Bei einer bestehenden Installation statt `rezeptplaner` den bisherigen
Compose-Projektnamen verwenden, damit das bisherige Volume erhalten bleibt.

## Nach dem ersten Start

Wenn `AUTH_ENABLED=true` gesetzt wurde, das Administratorkonto im Terminal des
App-Containers anlegen:

```sh
python -m app.manage create-admin
```

Danach `http://<server-ip>:8180` aufrufen, als Admin anmelden und für den
Standardhaushalt einen Haushaltszugang einrichten. Bei geändertem `APP_PORT`
den entsprechenden Port verwenden. Das Admin-Konto dient nur der Verwaltung;
für Rezepte und Wochenplanung ist ein Haushaltszugang erforderlich.

Bei deaktivierter Anmeldung ist der Standardhaushalt ohne Login für alle
erreichbar, die auf den Dienst zugreifen können. Weitere Informationen stehen
unter [Optionale Anmeldung und Haushalte](installation.md#optionale-anmeldung-und-haushalte).

## Aktualisieren

1. Datenbank sichern, siehe [Backup](installation.md#backup) beziehungsweise
   [Backup ohne lokalen Clone](installation.md#dockhand-ohne-lokalen-clone).
   Migrationen laufen beim Start automatisch.
2. Stack neu bereitstellen und dabei das Image neu bauen.
3. Stack-Name beibehalten und das Volume nicht löschen, sonst startet die App
   mit leeren Daten.

Die App ist für ein privates Netz oder VPN gedacht. **Nicht direkt ins
Internet freigeben.**
