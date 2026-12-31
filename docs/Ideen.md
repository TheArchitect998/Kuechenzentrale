# Ideen für weitere Funktionen

Sammlung optionaler Erweiterungen, die in Etappe 5 von
[Planung.md](Planung.md) eingeordnet sind. Abgehakte Einträge sind umgesetzt;
Reihenfolge und Umfang der offenen Einträge bleiben offen.

## Zuerst angehen

- [ ] **Automatisches Backup:** nächtlich sichern, die letzten Stände behalten
      und eine Kopie auf ein anderes Gerät legen. Restore gelegentlich testen.
- [x] **„Immer da“-Zutaten:** je Haushalt auf einer eigenen Vorrat-Seite
      markieren und eingeklappt anzeigen. „Fast leer“ erscheint in Einkaufsliste,
      Druck, PDF und JSON-Export; Abhaken markiert sie wieder als aufgefüllt.

## Einkaufen

- [x] **Drucken und als PDF teilen:** Einkaufsliste kompakt nach Kategorien
      mit Kästchen zum Abhaken, Woche und Anzahl im Kopf, ohne Bedienelemente.
      Nur offene Artikel der gewählten Tage, inklusive manueller Einträge.
      „Teilen“ übergibt das PDF an Mail oder Messenger (im Browser HTTPS nötig),
      sonst wird es heruntergeladen.
- [ ] **Offline-Einkaufsliste (PWA):** auch ohne Verbindung zum Heimnetz lesen
      und abhaken, später synchronisieren. Benötigt HTTPS.
- [ ] **Ladenreihenfolge:** Kategorien passend zum Weg durch den Supermarkt
      sortieren.

## Vorrat und Vorschläge

- [ ] **Bestandsregister:** aktuelle Bestände führen, getrennt nach „immer da“
      (nur vorhanden/fast leer) und sonstigem Vorhandenen (optional mit Menge).
      Die Einkaufsliste berücksichtigt den Bestand.
- [ ] **Kochvorschläge:** aus Bestand und gespeicherten Rezepten zeigen, was
      sofort machbar ist und wo nur wenig fehlt. Fehlendes direkt auf die
      Einkaufsliste setzen. Zuerst mit einfachen Regeln, ohne externe Dienste.

## Rezepte

- [x] **PDF-Import:** Text-PDFs und gescannte PDFs lokal einlesen und eine
      bearbeitbare Vorschau vor dem Speichern anzeigen.
- [x] **Sternebewertung:** 1 bis 5 Sterne je Rezept, änderbar und entfernbar,
      „nicht bewertet“ als Standard. Nach Bewertung filtern und sortieren;
      unbewertete Rezepte bleiben zuletzt.
- [x] **Rezeptbilder:** Bilder zu Rezepten speichern und anzeigen; Sicherung
      und Wiederherstellung der Bilder berücksichtigen.
- [ ] **Import per URL:** strukturierte Daten der Seite auslesen
      (schema.org/Recipe), Vorschau vor dem Speichern wie beim PDF-Import.
- [ ] **Kochmodus:** ein Schritt pro Ansicht, große Schrift, Timer, Display
      bleibt an (benötigt HTTPS).
- [x] **Zuletzt gekocht:** letzten Kochzeitpunkt anzeigen und danach sortieren.
- [ ] **Lange nicht gekocht:** älteste Kochzeitpunkte zuerst anzeigen.

## Wochenplan

- [ ] **Wochenvorlagen:** eine gute Woche speichern und wiederverwenden.

## Hinweise zur Umsetzung

- Der Import per URL und die Offline-Liste sind die größeren Vorhaben.
- Beim URL-Import ruft der Server fremde Adressen ab: nur `http`/`https`
  erlauben, interne Netzadressen sperren (auch nach Weiterleitungen) sowie
  Größe und Laufzeit begrenzen.
