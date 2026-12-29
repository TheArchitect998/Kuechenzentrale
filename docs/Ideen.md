# Ideen für weitere Funktionen

Sammlung optionaler Erweiterungen, die in Etappe 5 von
[Planung.md](Planung.md) eingeordnet sind. Sie sind noch nicht umgesetzt;
Reihenfolge und Umfang bleiben offen.

## Zuerst angehen

- [ ] **Automatisches Backup:** nächtlich sichern, die letzten Stände behalten
  und eine Kopie auf ein anderes Gerät legen. Restore gelegentlich testen.
- [ ] **„Immer da“-Zutaten:** Salz, Pfeffer und Ähnliches markieren, damit sie
  die Einkaufsliste nicht füllen. Einfache Vorstufe zur Vorratsliste.

## Einkaufen

- [ ] **Offline-Einkaufsliste (PWA):** auch ohne Verbindung zum Heimnetz lesen
  und abhaken, später synchronisieren. Benötigt HTTPS.
- [ ] **Ladenreihenfolge:** Kategorien passend zum Weg durch den Supermarkt
  sortieren.

## Rezepte

- [ ] **Import per URL:** strukturierte Daten der Seite auslesen
  (schema.org/Recipe), Vorschau vor dem Speichern wie beim PDF-Import.
- [ ] **Kochmodus:** ein Schritt pro Ansicht, große Schrift, Timer, Display
  bleibt an (benötigt HTTPS).
- [ ] **Zuletzt gekocht:** zeigen, was lange nicht auf dem Tisch war.

## Wochenplan

- [ ] **Wochenvorlagen:** eine gute Woche speichern und wiederverwenden.

## Hinweise zur Umsetzung

- Der Import per URL und die Offline-Liste sind die größeren Vorhaben.
- Beim URL-Import ruft der Server fremde Adressen ab: nur `http`/`https`
  erlauben, interne Netzadressen sperren (auch nach Weiterleitungen) sowie
  Größe und Laufzeit begrenzen.
