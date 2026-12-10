# Design: Funktionsfehler beheben und Oberfläche aufpolieren

## Ziel und Grund
Die Turnier-App (`dart-turnier.jsx`) soll besser und schöner werden, und alle
Funktionen sollen korrekt laufen.

**Nicht-Ziele:** neue Funktionen, neuer Aufbau, neue Farbwelt oder Schriften,
Umbau der Engine, Aufräumen ungenutzter Dateien.

**Gescheitert wäre es,** wenn die App hübscher ist, aber ein Spiel falsch zählt,
oder wenn der Scorer mehr Klicks braucht als vorher.

## Rahmen
- `.impeccable.md` gilt: Scorer ist ein Werkzeug, TV ist eine Bühne.
- Gespeicherte Turnierstände (`dart-turnier-v3`) bleiben ladbar.
- Keine neuen Abhängigkeiten in der App.

## Wege
- **A, aufpolieren (gewählt):** Aufbau und Farbwelt bleiben, Details werden
  sauber. Kleinstes Risiko.
- B, neu einkleiden: neue Farben, Schriften, Bedienelemente. Sichtbarer, mehr Risiko.
- C, neu gestalten: auch neuer Aufbau. Größter Aufwand und Fehlerrisiko.

## Schritt 1: Funktionen (zuerst, eigene Commits)
Im Browser je ein Turnier durchspielen: 8 Teams (Gruppen, Halbfinale, Finale,
Platz 3) und eine Teamzahl mit Freilos. Dabei prüfen: Bust, Checkout,
Zurücknehmen (Dart, Aufnahme, Leg), Anwurf, 301/501, TV-Fenster, Neuladen,
Stats, Sounds, Zurücksetzen, Hell/Dunkel.

Schon bekannt (aus dem Code gelesen, noch nicht im Browser bestätigt):
1. Leg-Marker fest auf 2, das Best-of-5-Finale braucht 3.
2. TV-Karte schreibt "Sätze" statt "Legs".
3. Regel-Dialog beschreibt nur K.-o., nicht die Gruppenphase.
4. Hilfe nennt `↩L`, der Button heißt `Leg ↩`.

Weitere Funde werden mitbehoben. Wo ein Fehler in testbarer Logik steckt,
kommt ein Test dazu. Ändert ein Fund das Turnierformat oder die Regeln,
wird vorher gefragt.

## Schritt 2: Optik
- Emoji werden einfache Linien-Icons (inline SVG).
- Keine gesperrten Großbuchstaben, Schrift mindestens 11px, Gewicht höchstens 700.
- Farbe nur für Spielzustand: grün aktiv/Sieg, orange Checkout/Double Out,
  rot Bust. Blau entfällt.
- Abstände im 4px-Raster, ein gemeinsamer Button-Stil.
- "Legende"-Kasten entfällt.
- TV: Restpunktzahl und Checkout größer und klarer, Sieger-Moment stärker.
- Leg-Marker überall gleich und in richtiger Anzahl.

## Abnahme
`npm test` grün, `vite build` grün, kompletter Durchlauf im Browser,
Screenshots vorher/nachher.

## Dem Umsetzer überlassen
Genaue Größen, Icon-Formen, Animationsdetails.
