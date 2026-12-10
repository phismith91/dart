# Funktionsfixes und Politur Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Alle Funktionen der Turnier-App laufen korrekt, danach sieht sie sauberer aus.

**Architecture:** Alle Änderungen in `dart-turnier.jsx`. Ein Playwright-Skript spielt die App durch und dient als Regressionstest. Erst Fehler, dann Optik.

**Tech Stack:** React 18, Vite 6 (`_preview/`), Playwright 1.57 (nur devDependency von `_preview/`), Node-Testrunner in `tests/`.

**Spec:** `docs/superpowers/specs/2026-12-10-polish-und-fixes-design.md`

## Global Constraints

- Keine neuen Abhängigkeiten in der App. Icons als inline SVG.
- Gespeicherte Stände unter Key `dart-turnier-v3` bleiben ladbar, kein Schema-Wechsel.
- Aufbau, Farbwelt und Schriften (Figtree, Funnel Display) bleiben.
- Schrift mindestens 11px, Gewicht höchstens 700, keine gesperrten Großbuchstaben.
- Der Scorer braucht nicht mehr Klicks als vorher.
- Ändert ein Fund Turnierformat oder Regeln: stoppen und fragen.
- Die `aria-label`-Texte der Buttons bleiben unverändert (das E2E-Skript nutzt sie).

## Review Focus

- Neuladen mitten im Leg: Reste, Legs und Wer-ist-dran sind unverändert.
- TV-Fenster offen, bevor das Turnier startet: es wechselt selbst in die Übersicht.
- Teamnamen mit 30+ Zeichen: abgeschnitten, kein horizontales Scrollen bei 390px.
- Leg-Rücknahme nach Matchende: Sieger verschwindet auch aus der nächsten K.-o.-Runde.
- 12 Teams (Freilose): Bracket ist bis zum Sieger durchspielbar.

---

### Task 1: E2E-Durchlauf, Ausgangszustand

**Files:**
- Create: `_preview/e2e.mjs`
- Modify: `_preview/package.json` (devDependency `playwright@~1.57.0`, Script `"e2e": "vite build --outDir dist && node e2e.mjs"`)

**Interfaces:**
- Produces: `npm run e2e` in `_preview/`, lädt `dist/index.html` per `file://`, Exit-Code 1 bei Fehlschlag, Ausgabe `N passed, M failed`. Screenshots nach `process.env.SHOTS` (Ordner), falls gesetzt: Setup, Gruppen, Scoring (390px), Bracket, TV-Match, TV-Übersicht (1920px), Stats.

- [ ] **Step 1:** Skript schreiben. Checks, je mit Namen:
  - `8-teams-durchlauf`: Gruppen, Halbfinale, Finale, Platz 3, Turniersieger sichtbar
  - `12-teams-durchlauf`: bis Turniersieger
  - `bust`: Rest unverändert, Gegner dran
  - `undo-dart`, `undo-aufnahme`, `undo-leg` (auch nach Matchende)
  - `anwurf`, `301-501`, `reload`, `tv-folgt-scorer`, `tv-vor-start`, `stats`, `sounds-speichern`, `reset`, `theme`
  - `lange-namen`: `scrollWidth <= clientWidth` bei 390px
  - Keine `pageerror`/`console.error` über den ganzen Lauf
- [ ] **Step 2:** `SHOTS=<scratchpad>/vorher npm run e2e` ausführen. Jeden Fehlschlag als App-Fehler oder Skript-Fehler einordnen, Skript-Fehler beheben.
- [ ] **Step 3:** Gefundene App-Fehler unter "Funde" am Ende dieses Plans eintragen.
- [ ] **Step 4:** Commit `test: E2E-Durchlauf für die Turnier-App`

### Task 2: Bekannte Fehler beheben

**Files:**
- Modify: `dart-turnier.jsx` (Leg-Marker TV und Scorer, `TvMatchCard`, `RulesModal`, `HelpModal`)
- Test: `_preview/e2e.mjs`

**Interfaces:**
- Produces: `function LegDots({won, total, size}: {won:number, total:number, size:number})`, rendert `total` Elemente mit `data-testid="leg-dot"` und `aria-label` `"{won} von {total} Legs"` am Container. `total` = `match.game.config.legsToWin`.

- [ ] **Step 1:** Checks ergänzen:
  - `leg-dots-finale`: im Finale je Seite 3 `leg-dot`, in der Gruppe 2 (Scorer und TV)
  - `keine-saetze`: Text der TV-Übersicht enthält nicht `Sätze`, enthält `Legs`
  - `regeln-gruppen`: Regel-Dialog während der Gruppenphase enthält `Gruppenphase` und `Halbfinale`
  - `hilfe`: Hilfe enthält `Wurf ↩` und `Leg ↩`, nicht `↩L`
- [ ] **Step 2:** `npm run e2e`, Expected: genau diese vier FAIL (plus Funde aus Task 1)
- [ ] **Step 3:** Beheben. `RulesModal` bekommt `hasGroups: boolean`; bei `true` Abschnitt "Turnier": 2 Gruppen à 4, jeder gegen jeden, Reihung nach Siegen, Legdifferenz, direktem Vergleich; die ersten zwei über Kreuz ins Halbfinale.
- [ ] **Step 4:** `npm run e2e` und `npm test`, Expected: alle vier PASS
- [ ] **Step 5:** Commit `fix: Leg-Marker, Legs-Beschriftung, Regel- und Hilfetext`

### Task 3: Funde aus Task 1 beheben

**Files:** `dart-turnier.jsx`, bei Logikfehlern `groups.js` oder `src/*.js` plus `tests/*.test.js`

- [ ] **Step 1:** Je Fund: zuerst fehlschlagender Check (Logik: `tests/`, Oberfläche: `e2e.mjs`), Ursache beheben (superpowers:systematic-debugging), Check grün, ein Commit `fix: …`.
- [ ] **Step 2:** `npm test` und `npm run e2e`, Expected: `0 failed`. Ohne Funde entfällt der Task.

### Task 4: Politur Scorer und Verwaltung

**Files:**
- Modify: `dart-turnier.jsx` (alle Ansichten außer TV, `GLOBAL_STYLES_CSS`)

**Interfaces:**
- Produces: `function Icon({name, size=16})`, Namen `target|trophy|tv|rules|dice|sun|moon|back|close|undo|play`, 24er viewBox, `stroke="currentColor"`, Strichstärke 1.5, `aria-hidden`. CSS-Klassen `.btn`, `.btn-primary`, `.btn-danger` ersetzen die kopierten Button-Inline-Styles.

- [ ] **Step 1:** Check `kein-emoji` ergänzen: kein `\p{Extended_Pictographic}` im sichtbaren Text jeder Ansicht (`↩ ▶ ✓ ✕` zählen mit und werden Icons; der Text `Wurf`, `Leg`, `Dart` bleibt). Check `schrift-min`: keine berechnete `font-size` unter 11px. Dazu den `hilfe`-Check auf `Wurf` und `Leg` ohne Pfeil anpassen.
- [ ] **Step 2:** `npm run e2e`, Expected: beide neuen FAIL
- [ ] **Step 3:** Umsetzen laut Global Constraints und Spec Schritt 2: Icons, Buttonklassen, Abstände im 4px-Raster, `--col-blue*` und alle Verwendungen entfernen (neutral), "Legende"-Kasten samt `aside`-Spalte entfernen (Turniersieger wandert über das Bracket), `!` aus "gewinnt!" und "Unmöglich!".
- [ ] **Step 4:** `npm run e2e`, Expected: `0 failed`
- [ ] **Step 5:** Commit `style: Scorer und Verwaltung aufpoliert`

### Task 5: Politur TV und Abnahme

**Files:**
- Modify: `dart-turnier.jsx` (`isTV`-Zweig, `TvMatchCard`, `TvOverview`, `TvGroupOverview`, `TvAuto`)

**Interfaces:**
- Consumes: `LegDots`, `Icon`, `.btn`

- [ ] **Step 1:** Check `tv-passt` ergänzen: TV-Match und TV-Übersicht bei 1920x1080 und 1280x720 ohne Scrollbalken. Bei 12 Spielen in der Gruppenphase wird dafür die Spielliste kompakter.
- [ ] **Step 2:** Umsetzen: Restpunktzahl größter Wert auf dem Schirm, Checkout deutlich größer, Sieger-Einblendung mit Legstand, Bust-Overlay bleibt. Animationen nur `opacity`/`transform`, `prefers-reduced-motion` bleibt.
- [ ] **Step 3:** `SHOTS=<scratchpad>/nachher npm run e2e` und `npm test`, Expected: `0 failed`. Screenshots vorher/nachher ansehen, Mängel beheben.
- [ ] **Step 4:** Commit `style: TV-Ansicht aufpoliert`

## Funde
1. Stats zeigen nach der Gruppenphase nur die vier K.-o.-Teams, Gruppenspiele fehlen.
2. Wird ein laufendes Spiel neu geöffnet, ist der falsche Spieler als dran markiert.
3. "Popup blockiert" erscheint immer, auch wenn das TV-Fenster aufgeht (`noopener` liefert stets `null`).
4. Browser-Zurück nach dem Zurücksetzen stürzt ab (weißer Bildschirm).
