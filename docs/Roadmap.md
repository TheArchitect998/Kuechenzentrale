# Produkt-Roadmap

## Zielbild

Die Küchenzentrale soll folgende Betriebsarten unterstützen:

1. **Server:** verwaltet Rezepte, Wochenplan und Einkaufsliste und speichert
   alle Daten zentral. Er kann auf einem Raspberry Pi, einem Linux-Rechner
   oder vorerst mit Docker Desktop unter Windows laufen.
2. **Standalone-Desktop-Apps:** vollständige Programme für Windows, Linux Mint
   und Fedora, die Backend und eigene SQLite-Datenbank lokal mitbringen und
   keinen separaten Küchenzentrale-Server benötigen.
3. **Desktop-Clients:** installierbare Programme für Windows, Linux Mint und
   Fedora, die sich mit einem vom Nutzer ausgewählten Server im Heimnetz
   verbinden. Sie zeigen die Serverdaten an und führen keine zweite,
   unabhängig änderbare Datenbank.
4. **Mobile Clients:** Android- und später optional iOS-Apps, die ausschließlich
   als Clients mit einem Küchenzentrale-Server arbeiten. Smartphones und Tablets
   hosten keine eigene Serverinstanz.

Der bestehende Browserzugriff bleibt zunächst erhalten. Eine installierbare
Desktop- oder Mobil-App soll sich wie ein eigenständiges Programm öffnen und
keinen externen Browser benötigen. Der Unterschied zwischen einer eingebetteten
Web-Oberfläche und einer unabhängig implementierten App-Oberfläche muss vor der
Frameworkwahl ausdrücklich entschieden werden.

## Bereits eingeplant

- **Host-Port 8181:** Compose veröffentlicht die Anwendung standardmäßig unter
  `http://localhost:8181`; der Container-Port ist ebenfalls 8181. `APP_PORT`
  überschreibt den Host-Port weiterhin.
- **Restore mit laufendem Dienst:** Das Ziel ist, den Restore-Befehl starten zu
  können, während die Anwendung läuft. Der sichere erste Schritt ist ein
  orchestrierter Restore mit kurzer Wartungsunterbrechung: Sicherung anlegen,
  Dienst anhalten, Datei prüfen und ersetzen, Dienst starten und Healthcheck
  abwarten. Bei Fehlern muss die vorherige Datenbank wiederhergestellt werden.
  Das ist machbar, aber kein unterbrechungsfreier Restore. Eine SQLite-Datei
  sollte nicht ersetzt werden, während aktive Verbindungen weiter darauf
  schreiben.

## Etappen

### A. Etappe 4: Hardwaretests nachweisen

Die bisherige Dokumentation meldet erfolgreiche Tests auf einem Raspberry Pi;
unabhängig nachprüfbare Testnachweise liegen im Repository nicht vor.

- [ ] ARM64-Image auf echter Raspberry-Pi-Hardware testen oder Test belegen.
- [ ] Manuelles Backup und Restore über die SQLite-Backup-API im Container
  auf dem Raspberry Pi testen oder Test belegen.
- [ ] Updates und Neustarts dort mit echten Nutzdaten testen oder Test belegen.
- [ ] Responsive- und Barrierefreiheitstest durchführen oder Test belegen.

### Komfortfunktionen: aktueller Stand

- [x] Rezepte aus Text- und gescannten PDFs mit lokaler OCR und bearbeitbarer
  Vorschau importieren.
- [x] Rezepte mit einem bis fünf Sternen bewerten sowie nach Bewertung filtern
  und sortieren.
- [x] Rezeptbilder, Favoriten und Anzeige zuletzt gekochter Rezepte.
- [x] Rezepte und Einkaufslisten als JSON austauschen und Rezepte drucken.
- [x] Optionale Anmeldung und getrennte Haushaltsdaten für VPN-Nutzung.
- [x] Offene Einkaufspositionen der gewählten Tage drucken oder als PDF teilen;
  ohne unterstützte Teilen-Funktion wird die Datei heruntergeladen.
- [x] „Immer da“-Zutaten je Haushalt verwalten; bei „fast leer“ erscheinen sie
  in der Einkaufsliste.
- [ ] Automatische Backups umsetzen.
- [ ] Wochenvorlagen speichern und später wiederverwenden; die Umsetzung ist
  ausdrücklich auf einen späteren Zeitpunkt verschoben.
- [ ] Weitere optionale Funktionen gemäß [Ideen.md](Ideen.md) prüfen; dazu
  gehören unter anderem URL-Import und Offline-Einkaufsliste.

### B. Bedienbarer Restore

- Bereits vorhanden: Datenbank-Backup bei laufendem Dienst sowie ein Restore
  mit Integritätsprüfung und Sicherheitskopie bei zuvor gestopptem Dienst.
- `scripts/database.py restore` darf bei laufendem Dienst künftig selbst den
  Wartungsablauf orchestrieren; der Nutzer muss den Dienst nicht vorher
  manuell stoppen.
- Vor jeder Wiederherstellung wird ein geprüftes Sicherheitsbackup erstellt.
- Der Dienst wird für den Dateiaustausch kontrolliert gestoppt. Nach dem Restore
  werden Datenbankintegrität und Health-Endpunkt geprüft.
- Falls Start oder Healthcheck fehlschlagen, wird die vor dem Restore
  angelegte Datenbank zurückgespielt und der Fehler sichtbar ausgegeben.
- Tests decken gültige und beschädigte Sicherungen, Rollback und fehlgeschlagene
  Neustarts ab.
- Unterbrechungsfreier Restore bleibt ein getrenntes, optionales Ziel. Er
  erfordert Wartungsmodus und abgestimmte Datenbankverbindungen oder später
  einen Server-Datenbankdienst statt direktem Austausch der SQLite-Datei.

### C. Client- und API-Entscheidung

- Ein Client konfiguriert die Basisadresse des Servers und prüft beim Verbinden
  `/api/health`.
- Serverauswahl erfolgt zunächst manuell; QR-Code oder automatische
  Netzwerkerkennung sind mögliche spätere Komfortfunktionen.
- API-Versionierung und aussagekräftige Verbindungsfehler werden festgelegt,
  bevor mehrere installierte Clients unabhängig veröffentlicht werden.
- Zugriff ist für das Heimnetz oder über VPN vorgesehen. Eine öffentliche
  Freigabe über HTTPS bleibt ein späteres Vorhaben; offene Portweiterleitung
  ins Internet ist kein unterstützter Standardbetrieb.
- Frameworkentscheidung vor der Implementierung anhand eines kleinen
  Prototyps:
  - **Flutter:** eigenständige App-Oberfläche für Windows, Linux, Android und
    iOS aus einer gemeinsamen Codebasis; dafür muss die bestehende
    React-Oberfläche neu umgesetzt werden.
  - **Tauri:** kann bestehende React-Oberflächen in installierbare Programme
    verpacken und reduziert doppelte UI-Arbeit; die Oberfläche läuft jedoch in
    einer eingebetteten WebView und ist keine unabhängig implementierte native
    Oberfläche.
- Für den Standalone-Modus muss zusätzlich das lokale FastAPI-Backend
  mitgeliefert und von der Desktop-App gestartet werden. Die SQLite-Datei wird
  in einem beschreibbaren Benutzer-Datenverzeichnis gespeichert, nicht im
  Installationsordner.
- Der Client-Modus verbindet sich dagegen mit einer konfigurierten
  Serveradresse. Eine lokale Cache-Datenbank ist zunächst optional und darf
  nicht automatisch zu einer zweiten, konkurrierenden Datenquelle werden.
- Vor der Umsetzung entscheiden, ob Standalone und Client als zwei getrennte
  Installationen oder als zwei wählbare Betriebsarten derselben Desktop-App
  ausgeliefert werden.
- Wenn „keine Web-UI“ bedeutet, dass auch eine eingebettete WebView
  ausgeschlossen ist, ist Flutter der passendere Prototyp. Falls eine
  WebView in einem eigenständigen App-Fenster akzeptabel ist, sollte Tauri
  gegen Entwicklungsaufwand und Wartbarkeit verglichen werden.

### D. Windows- und Linux-Desktop

- Für Windows, Linux Mint und Fedora beide Betriebsarten bereitstellen:
  - **Standalone:** vollständige lokale App mit Backend, eigener Datenbank,
    Migrationen und Backup; kein Docker oder Heimserver erforderlich.
  - **Client:** App verbindet sich mit einer vom Nutzer konfigurierten
    Serveradresse und zeigt den Verbindungsstatus an.
- Daten und Einstellungen der Standalone-App in einem beschreibbaren
  Benutzer-Datenverzeichnis je Betriebssystem speichern.
- Paketierung und Updates je Zielsystem testen. Für Linux Mint sind Debian-
  basierte Pakete naheliegend; für Fedora RPM-Pakete. Zusätzliche Formate wie
  Flatpak können später folgen.
- Windows zunächst als signierter Installer ausliefern; ein MSIX-Paket und
  eine Veröffentlichung im Microsoft Store sind nachgelagerte Release-Optionen.
- Docker Desktop kann bereits jetzt den bestehenden Server unter Windows
  ausführen. Das ist von einem nativen Windows-Server ohne Docker zu
  unterscheiden; ein solcher Servermodus benötigt einen eigenen Plan für
  Dienste, Datenpfade, Updates und Backups.

### E. Android und später iOS

- Smartphones und Tablets erhalten ausschließlich den **Client-Modus**; sie
  hosten weder das Küchenzentrale-Backend noch eine eigene maßgebliche Datenbank.
- Android-Client zuerst: Serveradresse eintragen oder per QR-Code übernehmen,
  Verbindung im Heimnetz testen, wichtige Ansichten und Einkauf per Touch
  bereitstellen.
- iOS erst nach dem validierten Client- und API-Konzept prüfen. Dafür werden
  Apple-Build- und Signiermöglichkeiten sowie ein geeigneter
  App-Store-Veröffentlichungsprozess benötigt.
- Mobile Clients bleiben zunächst Online-Clients des Heimservers. Ein
  flüchtiger oder begrenzter Cache kann später ergänzt werden; Offline-
  Bearbeitung und Synchronisierung sind eigenständige Anforderungen.

## Aktuelle technische Voraussetzungen und Referenzen

- Docker Compose unterstützt den Serverbetrieb auf Linux Mint, Fedora und
  Windows mit Docker Desktop; die installierbaren Clients sind ein separates
  Produktziel.
- Tauri dokumentiert plattformspezifische Installer und Distributionswege für
  Windows, Linux, Android und iOS, einschließlich Microsoft Store und
  Linux-Paketformaten: <https://v2.tauri.app/distribute/>.
- Flutter dokumentiert unterstützte Deployment-Plattformen für Windows, Linux,
  Android und iOS: <https://docs.flutter.dev/reference/supported-platforms>.
- Keiner dieser Einträge bedeutet bereits, dass ein Client implementiert oder
  für Stores freigabefertig ist. Store-Veröffentlichungen benötigen zusätzlich
  Signierung, Tests und die jeweilige Anbieterprüfung.
