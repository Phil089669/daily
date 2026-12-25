# Prüfbericht Runde 39 – Oberstufe für Klasse 11 bis 13 in Dayclear

**Prüfdatum:** 25.12.2026 · **Gegenstand:** Übungsbestand und Prüfungstrainer in Dayclear (`app/src/uebungen.js`, `app/src/pruefung.js`, `app/src/PublicExamSim.jsx`, `src/data/uebungen/*.json`, lokaler Build `http://127.0.0.1:4175/daily/app/`, live `https://phil089669.github.io/daily/app/`) · **Auftrag:** Übungen für Klasse 11, 12 und 13 in allen sechs Fächern, Klassenwahl 5 bis 13 ohne leere Seite, Zähler/Fortschritt/„sitzt / fast / noch üben“/Fachsumme mit den neuen Aufgaben, Prüfungstrainer trennt Abschlussprüfung (Klasse 10) und Oberstufe, Klasse 10 bleibt genauso gut, Tests, Browser, Kontrast, Tablet, Druck, Offline, Live-Probe, Screenshots, Bericht und Deployment wie Runde 38.

## 1. Was neu ist

- **192 neue Aufgaben, Bestand 512 → 704:** 144 Aufgaben für die Oberstufe (Klasse 11, 12 und 13 je Fach 8 Aufgaben, also 24 je Fach in sechs Fächern) und 48 Aufgaben für Physik, Biologie und Geschichte in Klasse 5 bis 8 (je 4 Aufgaben pro Klasse und Fach). Die bisherigen 512 Aufgaben sind inhaltlich unangetastet.
- **Oberstufenthemen vollständig abgedeckt:** Mathematik mit Ableitungen, Integralrechnung, Vektoren, Stochastik und Analysis; Deutsch mit Erörterung, Analyse von Sachtexten und Literatur sowie Sprachwandel; Englisch mit Reading, Mediation und Textproduktion auf B2; Physik mit Mechanik, Elektrizität und Feldern; Biologie mit Genetik, Evolution, Zellbiologie und Neurobiologie; Geschichte mit Weimarer Republik, Nationalsozialismus, Kalter Krieg und deutscher Teilung.
- **Jede neue Aufgabe ist vollständig:** Aufgabenstellung, vier eindeutige Antwortmöglichkeiten, richtige Lösung, kurze Erklärung, Fach, Klasse, Thema und Schwierigkeit. Mathematik-Aufgaben nennen Rechenweg und Probe. Keine Aufgabe doppelt, keine erfundenen Quellen. Schwierigkeiten der 192 neuen Aufgaben: 51 leicht, 110 mittel, 31 schwer. Die richtige Antwort liegt gleichmäßig verteilt auf A, B, C und D: 48-mal je Position (in Klasse 11–13 je Fach 2-mal pro Position, in Klasse 5–8 je Fach 1-mal pro Position). Physik-Rechenaufgaben nennen Rechenweg, Probe und Einheit; die 8 Konzeptaufgaben in Klasse 5/6 erklären ohne erzwungene Rechenschritte.
- **Klassenwahl 5 bis 13 ohne leere Seite:** Alle 54 Kombinationen aus Klasse (5–13) und Fach (6) haben jetzt Aufgaben; die kleinste Kombination sind 4 Aufgaben (Physik, Biologie, Geschichte in Klasse 5–8), die Oberstufe hat je 8 Aufgaben pro Klasse und Fach.
- **Stufen im Prüfungstrainer:** `EXERCISE_STAGES` und `exerciseStageForClass` in `app/src/uebungen.js`, `examStageForClass` und der stufenbasierte `examPool` in `app/src/pruefung.js`. Klasse 10 ist `abschluss` mit „Abschlussprüfung (Klasse 10)“, Klasse 11–13 sind gemeinsam `oberstufe` mit „Oberstufe (Klassen 11–13)“, Klasse 5–9 bleiben `Klasse N`. Der Prüfungstrainer zeigt die Zeile „Prüfungsniveau: …“ (`data-exam-stage`) und im Ergebnis den passenden Hinweis „Prüfungen in der Oberstufe.“ bzw. weiter „Abschlussprüfung.“.
- **Oberstufenpool:** Klasse 11, 12 und 13 teilen sich je Fach einen Pool aus allen 24 Oberstufen-Aufgaben. 20 Minuten nutzen 10, 45 Minuten 20, 90 Minuten alle 24 Aufgaben. Klasse 5–10 bleiben exakt klassengebunden; Sitzungen mit Aufgaben aus einer falschen Stufe werden verworfen.
- **Zähler, Fortschritt, Prüfungsreife und Fachsumme:** Filter, Runden, Lernplan, Fortschritt, Fachsumme und die Themenbewertung „sitzt / fast / noch üben“ rechnen die neuen Aufgaben mit ein. Die Klassen 11–13 erscheinen im Übungsbestand mit ihren zwei Oberstufenthemen je Klasse.

## 2. Aufgabenanzahl je Fach und Klasse

**Nachher (R39):**

| Fach | Klasse 5 | 6 | 7 | 8 | 9 | 10 | 11 | 12 | 13 | Gesamt | Vorher (R38) |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| Mathematik | 20 | 20 | 20 | 20 | 36 | 36 | 8 | 8 | 8 | **176** | 152 |
| Deutsch | 16 | 20 | 16 | 16 | 32 | 34 | 8 | 8 | 8 | **158** | 134 |
| Englisch | 16 | 16 | 16 | 16 | 28 | 38 | 8 | 8 | 8 | **154** | 130 |
| Physik | 4 | 4 | 4 | 4 | 16 | 16 | 8 | 8 | 8 | **72** | 32 |
| Biologie | 4 | 4 | 4 | 4 | 16 | 16 | 8 | 8 | 8 | **72** | 32 |
| Geschichte | 4 | 4 | 4 | 4 | 16 | 16 | 8 | 8 | 8 | **72** | 32 |
| **Summe** | **64** | **68** | **64** | **64** | **144** | **156** | **48** | **48** | **48** | **704** | **512** |

- **Vorher je Klasse:** 5: 52, 6: 56, 7: 52, 8: 52, 9: 144, 10: 156, 11–13: 0 (Summe 512). **Nachher je Klasse:** 64 / 68 / 64 / 64 / 144 / 156 / 48 / 48 / 48 (Summe 704).
- **Klasse 10 bleibt bei 156 Aufgaben** (Mathematik 36, Deutsch 34, Englisch 38, Physik 16, Biologie 16, Geschichte 16) – dieselben Aufgaben wie vor R39.
- **Validierung:** `validateExerciseBank(raw)` meldet 704 Aufgaben, `ok: true`, 0 Fehler; der R39-Test prüft zusätzlich eindeutige IDs/Fragen, vier eindeutige Antworten, gültige Lösung und Erklärung bei allen neuen Aufgaben.

## 3. Neue Themen je Fach und Klasse

Je Oberstufenthema gibt es 4 Aufgaben; die beiden Themen einer Klasse ergeben 8 Aufgaben.

| Fach | Klasse 11 | Klasse 12 | Klasse 13 |
| --- | --- | --- | --- |
| Mathematik | Ableitungen · Analysis: Kurven und Extremstellen | Integralrechnung · Stochastik | Vektoren · Analysis: Exponentialfunktionen |
| Deutsch | Erörterung · Sprachwandel | Analyse von Sachtexten · Analyse von Literatur | Analyse von Literatur · Erörterung |
| Englisch | Reading (B2) · Mediation (B2) | Textproduktion (B2) · Reading (B2) | Mediation (B2) · Textproduktion (B2) |
| Physik | Mechanik · Elektrizität | Felder · Mechanik | Elektrizität · Felder |
| Biologie | Genetik · Zellbiologie | Evolution · Neurobiologie | Genetik · Neurobiologie |
| Geschichte | Weimarer Republik · Nationalsozialismus | Kalter Krieg · Deutsche Teilung | Deutsche Teilung · Kalter Krieg |

**Zusätzlich für Klasse 5 bis 8 (je 4 Aufgaben pro Klasse und Fach):**

| Fach | Klasse 5 | Klasse 6 | Klasse 7 | Klasse 8 |
| --- | --- | --- | --- | --- |
| Physik | Magnetismus | Stromkreise | Kräfte und Geschwindigkeit | Energie und Leistung |
| Biologie | Lebensräume und Anpassung | Pflanzen: Fotosynthese und Aufbau | Körper: Bewegung und Gelenke | Immunsystem und Gesundheit |
| Geschichte | Steinzeit und erste Siedlungen | Antikes Griechenland | Mittelalter und Städte | Entdeckungen und Frühe Neuzeit |

## 4. Prüfungstrainer: Abschlussprüfung und Oberstufe getrennt

- **Klasse 10 (Abschlussprüfung):** Poolgrößen unverändert Mathematik 36, Deutsch 34, Englisch 38, Physik 16, Biologie 16, Geschichte 16. Es werden ausschließlich Aufgaben der Klasse 10 gezogen (`ma10-…`, `de10-…`, `en10-…`, `ph10-…`, `bi10-…`, `ge10-…`); keine Aufgabe aus Klasse 11–13 gelangt in eine Klasse-10-Sitzung.
- **Klasse 11–13 (Oberstufe):** Je Fach ein gemeinsamer Pool aus 24 Aufgaben (8 je Klasse 11, 12, 13). Die Auswahl nutzt bei 20 Minuten 10, bei 45 Minuten 20 und bei 90 Minuten 24 Aufgaben. Die Stufenanzeige lautet „Prüfungsniveau: Oberstufe (Klassen 11–13) · Aufgaben aus den Klassen 11 bis 13“; der Ergebnis-Hinweis sagt „Prüfungen in der Oberstufe.“
- **Klasse 5–9:** weiter exakt klassengebunden. Für die neuen Fächer in Klasse 5–8 zieht der Trainer die jeweiligen 4 Aufgaben (z. B. Physik Klasse 8: 4 verfügbar, 4 genutzt bei 20 Minuten). Die Stufentexte für Formular und Ergebnis liegen zentral in `EXERCISE_STAGES` (`honesty` und `result`): Klasse 10 „deine Abschlussprüfung“ / „Abschlussprüfung.“, Oberstufe „deine Prüfungen in der Oberstufe“ / „Prüfungen in der Oberstufe.“, Klasse 5–9 „deine nächste Prüfung“ / „nächste Prüfung.“
- **Sitzungsschutz:** `normalizeExamSession` prüft die Stufe der Sitzung statt einer festen Klasse; eine nachträglich eingeschobene Aufgabe aus Klasse 10 in einer Oberstufensitzung oder eine Oberstufenaufgabe in einer Klasse-10-Sitzung wird verworfen (R39-Test).

## 5. Klasse 10 ausdrücklich geprüft

- **Bestand:** Klasse 10 hat weiter **156 Aufgaben** in denselben Fächern und Themen wie in R38; die 24 neuen Oberstufen-Aufgaben je Fach sind ausschließlich den Klassen 11–13 zugeordnet.
- **Fachpools:** Die sechs Klasse-10-Pools sind in `round39.test.mjs` einzeln festgeschrieben (36/34/38/16/16/16) und enthalten keine einzige Aufgabe aus Klasse 11–13. Der Test „Klasse 10 bleibt unverändert“ ist grün.
- **Browser:** Für alle sechs Fächer wurde in Klasse 10 die Stufe „Abschlussprüfung (Klasse 10)“, die exakte Poolgröße und die genutzte Aufgabenzahl geprüft. Die Simulation Mathematik Klasse 10 nutzt 20 von 36 Aufgaben, die Simulation Physik Klasse 10 zieht 16 verfügbar / 10 genutzt, wertet 2 von 10 Punkten aus und speichert 10 Versuche mit Klasse 10. Formular und Ergebnis nennen in Klasse 10 „deine Abschlussprüfung“ bzw. „Abschlussprüfung.“ und nicht „Oberstufe“; in der Oberstufe steht „Prüfungen in der Oberstufe“, in Klasse 5–9 „nächste Prüfung“.
- **Live:** Im Live-Browser zeigt die App für Klasse 11 Mathematik 8 Aufgaben und für Klasse 10 Mathematik 36 Aufgaben im Filter; der Prüfungstrainer zeigt für Klasse 10 Mathematik „Abschlussprüfung (Klasse 10)“ mit 36 verfügbaren und 10 genutzten Aufgaben, für Klasse 11 Mathematik „Oberstufe (Klassen 11–13)“ mit 24 verfügbaren und 10 genutzten Aufgaben.
- **Ergebnis:** Der Teil für Klasse 10 ist funktional und inhaltlich unverändert; alle bisherigen Klasse-10-Prüfungen und die neuen Regressionstests sind grün.

## 6. Prüfungen und Ergebnis

| Prüfung | Umfang | Ergebnis |
| --- | --- | --- |
| `npm test` | 652 Tests = 643 bisherige + 9 neue in `round39.test.mjs`; `round36`/`round37` an 704 Bestand und neue Fächer angepasst | **652/652 bestanden, 0 Fehler** (9,1 s im Workspace) |
| Runde-39-Tests | 704er-Matrix, neue Aufgabenstruktur, Antwortpositionen A–D, Physik-Konzeptaufgaben, Oberstufenthemen, Stufenhelfer und Stufentexte, Prüfungstrainer-Trennung inkl. Sitzungsschutz, Klasse-10-Regression, Filter/Runden/Zähler/Lernplan, Fortschritt/Fachsumme/Prüfungsreife, UI-Marker | **9/9 bestanden** |
| App-Browserprüfung (`r39-browser.mjs`, Chromium) | Desktop dunkel/hell 1280×900, Tablet 820×1180 mit Touch, Mobil 390×844 und 320×640, Tastatur; axe, Kontrast, Überlauf; Filter 5–13, echte Runden, Klasse-10-Pools, Oberstufenpool, Simulationen, Stufentexte in Formular/Ergebnis, Fortschritt | **175/175 Prüfungen, 0 Fehler, 0 axe-/Kontrastverstöße, 0 Konsolenfehler** |
| Öffentliche Browserprüfung (`r39-public.mjs`) | 9 Seiten × Desktop 1280 + Mobil 390: Meta, Canonical, OG/Twitter, Überlauf, Konsole; axe; JSON-LD; 17 Linkziele; 17 Icon-/OG-Dateien; Manifest; Teilen-Mocks | **148/148 Prüfungen, 0 Fehler** |
| Druck (`r39-print.mjs`, Chromium) | A4-Druckbild mit geöffneter Vorschau, Klasse 5 Mathematik, Oberstufenformular sichtbar (24 verfügbar / 20 genutzt) | **16/16 Prüfungen, 0 Fehler**; 0 Kontrastfunde; PDF 4 Seiten, 1.991.810 B |
| Offline (`r39-offline.mjs`, Chromium) | Service Worker, Cache, Offline-Neuladen, Filter, Oberstufe/Klasse 10, Simulation Klasse 5 | **22/22 Prüfungen, 0 Fehler**; `LearnTrainer` im Runtime-Cache |
| Live-Probe (`live39.mjs`) | 8 Seiten Meta/Canonical/OG, JSON-LD, robots, Sitemap + Ziele, 404-Status, OG-Bild, 16 Icons, Manifest, Browser Desktop/Mobil/Tablet 820, App inkl. Klasse 11/10 und Oberstufe/Klasse-10-Pool, 404 | **78/78 Prüfungen, 0 Fehler, 0 Konsolenfehler**; 7 Live-Bilder |
| Live-Hashes (`live39-hash.mjs`) | 192 Dateien in `dist/` gegen live | **191 bytegleich, 0 Fehler**; 1 Abweichung nur in der Precache-Reihenfolge (`app/sw.js`, gleiche Menge 155/155) |
| Screenshots | `docs/screenshots/round39/` | **55 Dateien**: 42 im Hauptordner, 7 live, 3 offline, 3 Druck (2 PNG + PDF) |
| `app/src/App.jsx` | Zeilenlimit | unverändert **1190 Zeilen** (< 1200) |
| Build | `npm run build:web` → `node app/scripts/split-dayclear-css.mjs` → `npm run build:app`; im Klon wie CI `build:web` + `build:app` | Exit 0; 155 Precache-Einträge (~2,17 MiB); `app/assets/index-C9CKHuGE.js`, `app/assets/index-BYQfYPls.css`; `publicViewPatch.js` unverändert |
| Klon-Tests | `npm test` in `/c/tmp/daily-deploy25` nach Kopie | **652/652 bestanden** (Wiederholungslauf; erster Lauf hatte ein Windows-Temp-Aufräumrennen `ENOTEMPTY` in `kraken.test.mjs`, ohne Bezug zu R39) |

**Browserprüfung im Detail:**

- **Filter und Matrix:** „Alle Klassen“ zeigt 704 Aufgaben; Klasse 10 startet mit 156; Klassenfilter bietet „Alle Klassen“ und „Klasse 5“ bis „Klasse 13“; Fachfilter alle sechs Fächer. Die 18 Kombinationen Klasse 11–13 × sechs Fächer zeigen je 8 Aufgaben, die 12 Kombinationen Physik/Biologie/Geschichte × Klasse 5–8 je 4 Aufgaben; alle Startknöpfe sind aktiv, keine leere Seite.
- **Oberstufenrunde Mathematik Klasse 11:** 8 Aufgaben, je vier Antworten, jede mit Fach/Klasse 11 und Rechenweg + Probe; Ergebnis „8 von 8 richtig“ und „Ergebnis gespeichert.“; 8 Versuche im Übungsbestand; Fortschritt Fachsumme Mathematik „8 Versuche, 100 % richtig, 8 von 8 Aufgaben“; Prüfungsreife „sitzt“ für Ableitungen (4/4) und Analysis: Kurven und Extremstellen (4/4).
- **Oberstufenrunde Deutsch Klasse 11:** absichtlich 5 von 8 richtig; Fachsumme Deutsch „8 Versuche, 63 % richtig, 5 von 8 Aufgaben“; Prüfungsreife „fast“ für Erörterung (3/4 = 75 %) und „noch üben“ für Sprachwandel (2/4 = 50 %).
- **Simulationen:** Mathe Klasse 5 10/10 und Übungsnote 1; Physik Klasse 10 2/10 und 10 gespeicherte Versuche; Mathe Oberstufe Klasse 11 mit 10 Aufgaben aus Klasse 11–13 (`ma11-`/`ma12-`/`ma13-`), 10/10, Ergebnis-Hinweis „Prüfungen in der Oberstufe.“; 20 Versuche im Fach Mathematik (Klasse 5 + Oberstufe).
- **Stufentexte:** Formular Klasse 5 „deine nächste Prüfung“ und Ergebnis „nächste Prüfung.“ (nicht Abschlussprüfung/Oberstufe); Formular Klasse 10 „deine Abschlussprüfung“ und Ergebnis „Abschlussprüfung.“ (nicht Oberstufe); Formular Oberstufe „deine Prüfungen in der Oberstufe“ statt Abschlussprüfung.
- **Tablet und Mobil:** Browserlauf prüft Tablet 820×1180 mit Touch (Filter in zwei Spalten, Klasse 9 Physik, Biologie Klasse 9, Oberflächen) sowie Mobil 390×844 und 320×640 (eine Filterspalte, Vorschau, Simulation, kein Überlauf); Screenshots `08-tablet-820-uebungsbestand.png`, `09-tablet-820-simulation.png`, `10-mobil-…`, `11-mobil-…`.
- **Kontrast und Barrierefreiheit:** `axe` und `scanContrast` in Dunkel und Hell sowie im Druckbild ohne Verstöße; Tastaturbedienung des Klassenfilters (Pos1 = „Alle Klassen“ 704; Pfeil runter Klasse 5 mit 64, nochmal Klasse 6 mit 68; danach Mathematik 20) und sichtbarer Fokus geprüft.
- **Konsolenfehler:** 0 in Desktop dunkel/hell, Oberstufe, Tablet, Mobil und Tastatur.

**Druck:** A4 mit geöffneter Vorschau (Klasse 5 Mathematik, 20 Aufgaben) und sichtbarem Oberstufenformular; alle 20 Aufgaben vollständig im Drucktext, kein Scrollkasten, keine abgeschnittenen Texte oder Bedienelemente, keine Schrift unter 7,5 pt, kein horizontaler Überlauf; 0 Kontrastfunde; PDF 4 Seiten (`docs/screenshots/round39/print/chromium/uebungsbestand.pdf`, 1.991.810 B). Zusätzlich `simulation-oberstufe-print.png` mit Prüfungsniveau Oberstufe und 24 verfügbar / 20 genutzt.

**Offline:** Service Worker aktiv, `LearnTrainer` mit Übungsbestand und Simulation im Offline-Cache, Manifest/Icons im Cache; nach Offline-Neuladen startet die App mit Offline-Banner; Filter vollständig; Klasse 5 Mathematik 20, Klasse 9 Physik 16, Klasse 12 Geschichte 8 Aufgaben nur der jeweiligen Klasse; Oberstufe Mathe Klasse 11 mit 24 verfügbar / 10 genutzt und Stufe Oberstufe, Klasse 10 Mathe mit 36 verfügbar und Abschlussprüfung; Simulation Klasse 5 startet offline, Timer läuft, vier Antworten ohne Lösung, Auswertung und Speicherung. Screenshots `offline/chromium-uebungsbestand-offline.png`, `offline/chromium-oberstufe-offline.png`, `offline/chromium-simulation-offline.png`.

## 7. Screenshots

**55 Dateien unter `docs/screenshots/round39/`:** 42 im Hauptordner (öffentliche Seiten wie in R38, App-Regression Klasse 5/9, Tablet/Mobil, Oberstufe, Fortschritt), 7 live, 3 offline, 3 Druck (2 PNG + PDF).

**Neue R39-Bilder (Auswahl):**

- `15-oberstufe-uebungsbestand-klasse11-mathe.png` – Klasse 11 Mathematik, 8 Aufgaben, Themen Ableitungen und Analysis: Kurven und Extremstellen.
- `16-oberstufe-simulation-formular.png` – Prüfungsniveau Oberstufe (Klassen 11–13), Hinweis „deine Prüfungen in der Oberstufe“, 24 verfügbar / 20 genutzt.
- `17-oberstufe-simulation-laeuft.png` und `18-oberstufe-simulation-ergebnis.png` – Oberstufensimulation Mathe, 10/10, Hinweis „Prüfungen in der Oberstufe.“, Themen aus Klasse 11–13.
- `19-oberstufe-mathe-klasse11-ergebnis.png` – Übungsrunde Klasse 11 Mathematik, 8/8.
- `20-oberstufe-fortschritt-sitzt.png` – Fachsumme Mathematik 8 Versuche / 100 %, Prüfungsreife „sitzt“ für beide Oberstufenthemen.
- `21-oberstufe-deutsch-gemischt-ergebnis.png` und `22-oberstufe-fortschritt-fast-noch-ueben.png` – Deutsch Klasse 11 mit 5/8, Prüfungsreife „fast“ (Erörterung 3/4) und „noch üben“ (Sprachwandel 2/4).
- `docs/screenshots/round39/offline/chromium-oberstufe-offline.png`, `print/chromium/simulation-oberstufe-print.png`, `live/live-07-app-oberstufe.png`.
- **Klasse 10 und Bestand:** `04-simulation-ergebnis-klasse5.png`, `05-uebungsrunde-ergebnis-klasse5.png`, `06-uebungsrunde-physik-9-ergebnis.png`, `14-fortschritt-neue-faecher.png`; öffentliche Seiten wie `01-startseite-desktop.png` bis `13-startseite-mobil-390.png`, `20-teilen-vorschau-whatsapp.png`, `21-teilen-vorschau-x.png`, `22-og-bild-1200x630.jpg`, `23-icons-groessen.png`.

## 8. Befunde und Fixes in dieser Runde

| Befund | Fix | Beleg |
| --- | --- | --- |
| Alle 192 neuen Aufgaben hatten die richtige Antwort auf Position A (`richtig: 0`); der alte Bestand war ausgewogen. Damit waren Oberstufenrunden und Simulationen durch immer Klick auf A austricksbar. | Antworten deterministisch gemischt (Distraktoren seeded gemischt, richtige Antwort auf Zielposition); je Klasse/Fach der Oberstufe 2-mal A/B/C/D, in Klasse 5–8 je 1-mal; gesamt 48 je Position. Die 512 alten Aufgaben blieben unverändert. | `r39-fix-content.cjs`; `round39.test.mjs` prüft die Verteilung; 652/652; Browser 175/175. |
| Oberstufenformular und Ergebnis-Hinweis sprachen pauschal von „Abschlussprüfung“; Klasse 5–9 bekamen im Ergebnis ebenfalls „Abschlussprüfung.“ | Stufentexte zentral in `EXERCISE_STAGES` (`honesty`, `result`); `PublicExamSim.jsx` rendert nur noch `stage?.honesty` und `resultStage?.result`: Klasse 10 „Abschlussprüfung“, Oberstufe „Prüfungen in der Oberstufe“, Klasse 5–9 „nächste Prüfung“. | Screenshots `16-oberstufe-simulation-formular.png`, `02-simulation-formular-klasse5.png`; Browser 175/175; Live 78/78; `round39`/`round31`-Tests. |
| Der Physik-Validator verlangte „Einheit:“ auch bei Konzeptaufgaben; dadurch standen Sätze wie „Einheit: Pol.“ oder „Stromstärke in Ampere“ bei Fragen zu Schaltern und Magneten, außerdem erzwungene „Rechenweg:“/„Probe:“-Floskeln. | Acht Konzeptaufgaben in Physik Klasse 5/6 neu und ohne Rechen-/Einheitsschritt erklärt; Validator verlangt Rechenweg, Probe und Einheit nur noch bei Physik-Aufgaben, die mit „Rechenweg:“ beginnen, und lehnt diese Floskeln bei Konzeptaufgaben ab. | `app/src/uebungen.js`; `round36`/`round39`-Tests; 64 Rechen- und 8 Konzeptaufgaben in Physik. |
| Die alten Browser- und R38-Prüfungen erwarteten für Klasse 11–13 und für Physik 8 / Biologie 5 / Geschichte 7 eine leere Seite mit „keine Aufgaben“. Das widerspricht dem R39-Auftrag. | Prüfungen auf die gefüllte 5–13-Matrix umgestellt: 18 Oberstufen-Kombinationen mit 8 Aufgaben, 12 Mittelstufen-Kombinationen mit 4 Aufgaben, alle Startknöpfe aktiv. | `r39-browser.mjs` 175/175; `round39.test.mjs`; `round36`/`round37` angepasst. |
| Der erste Browserlauf für die Oberstufen-Fortschrittsprüfung zeigte bei Mathematik 22 statt 8 Versuche und bei Deutsch 9 statt 8, weil der Test-Seed bereits Mathe- und Deutsch-Versuche enthielt (Ableitungen 50 %, ein Deutsch-Versuch). | Die Oberstufen-Testkontexte starten mit geleertem Versuchsstand (`cleanSeed`), damit die neue Runde isoliert zählt; die App-Logik war korrekt. | Browserlog: Mathe 8 Versuche / 8 von 8 / „sitzt“; Deutsch 8 Versuche / 5 von 8 / „fast“ + „noch üben“. |
| Beim Kopieren in den Klon hätten die drei CRLF-Datenbestecke (Mathematik, Deutsch, Englisch) durch LF-Normalisierung als komplette Dateien im Diff erschienen. | Der Kopierhelfer behält die vorhandene Zeilenendung der Zieldatei bei: Mathematik/Deutsch/Englisch wieder CRLF (je 384 neue Zeilen), Physik/Biologie/Geschichte LF (je 640 neue Zeilen). | `git diff --stat` im Klon: 12 Dateien, 3.188 Einfügungen, 58 Löschungen; keine Zeilenendungs-Churn. |
| Der erste `npm test` im Windows-Klon scheiterte an `ENOTEMPTY` beim Temp-Ordner-Aufräumen in `kraken.test.mjs` (651/652), ohne R39-Bezug. | Keine Codeänderung; Wiederholungslauf im Klon ausgeführt. | Zweiter Klon-Lauf **652/652**, CI auf Linux **652/652**. |

## 9. R38-Lehre und offene Punkte

- **R38-Lehre gilt weiter:** `/daily/robots.txt` liefert live HTTP 200 mit den Regeln unter `/daily/` (auch in der R39-Live-Probe geprüft); der Ursprung `https://phil089669.github.io/robots.txt` liegt außerhalb dieses Repos und liefert 404. Die Sitemap `https://phil089669.github.io/daily/sitemap.xml` muss weiter in der Google Search Console und den Bing Webmaster Tools eingereicht werden. Die 404-Seite trägt `noindex,nofollow`; die App-Regeln bleiben unverändert.
- **Klasse 10:** bewusst nicht verändert; siehe Abschnitt 5. Die neuen Aufgaben liegen ausschließlich in Klasse 11–13 sowie in Physik/Biologie/Geschichte Klasse 5–8.
- **Rechtstexte und öffentliche Seiten:** unverändert; die Platzhalter in Impressum, Datenschutz, AGB und Widerruf bleiben wie in R38 und müssen vor einem öffentlichen Start mit echten Angaben gefüllt werden.
- **Lokaler Vorschau-Server:** läuft weiter auf `http://127.0.0.1:4175` und liefert den R39-Build; er wurde nicht beendet. `/daily/`, `/daily/app/`, `/daily/start/` und `/daily/404.html` antworten mit 200.
- **Lernstand:** Die Fortschrittsanzeige zählt nur echte Ergebnisse; „sitzt / fast / noch üben“ erscheint weiter erst ab genügend Versuchen je Thema. Die R39-Browserprüfung belegt die drei Stufen mit echten Runden (Mathematik „sitzt“, Deutsch „fast“ und „noch üben“); die R39-Unit-Tests decken zusätzlich alle drei Stufen inklusive Fachsumme ab.
- **Keine neuen offenen Punkte** in der App; die einzige fortbestehende externe Aufgabe ist das Einreichen der Sitemap (R38).

## 10. Deployment und Live-Nachweis

- **Code-Commits:** Zuerst `681be16` („Neununddreißigster Durchgang: Oberstufe für Klasse 11 bis 13“, 61 Dateien, 3.831 Einfügungen, 58 Löschungen). Der Nachzug `d7254da` („R39 Nachzug: Antwortpositionen ausbalanciert und Stufentexte vereinheitlicht“, 34 Dateien, 637 Einfügungen, 558 Löschungen) korrigiert Antwortpositionen, Stufentexte und Physik-Konzeptaufgaben; dies ist der ausgelieferte Stand auf `main`.
- **GitHub Actions:** Lauf [51845613056](https://github.com/Phil089669/daily/actions/runs/51845613056) zu `d7254dada4f5623152a902cb33582cd0c9d0cecb`: **success** (Build in 1m8s mit `npm test`, `npm run build:web`, `npm run build:app`, Pages-Upload; Deploy in 8s). Der erste Lauf 51842854588 zu `681be16` war ebenfalls erfolgreich und wurde durch den Nachzug ersetzt.
- **Live-Probe (`.dc-tmp/live39.mjs`, 78/78, 0 Fehler, 0 Konsolenfehler):**
  - Acht Seiten mit HTTP 200, eindeutigen Titeln und Beschreibungen, korrekter kanonischer Adresse und vollständigen OG-/Twitter-Angaben; OG-Bild live als JPEG 1200×630 mit 57.484 B.
  - Startseite mit JSON-LD `WebSite` + `WebApplication`, Start mit `FAQPage` (7 Fragen = 7 sichtbare FAQ) + `WebApplication`; robots.txt und Sitemap mit 8 Zielen, alle Ziele HTTP 200; 16 Icon-Dateien mit echten PNG-/ICO-Größen; Manifest live mit Name, Kurzname, Farben `#060708`, Start/Scope `/daily/app/`.
  - Live-Browser App: Titel, Canonical und kein Überlauf; **Klasse 11 Mathematik zeigt 8 Aufgaben**, **Klasse 10 Mathematik zeigt 36 Aufgaben**; Prüfungstrainer Oberstufe Mathe Klasse 11: „Oberstufe (Klassen 11–13)“, 24 verfügbar / 10 genutzt, Hinweis „deine Prüfungen in der Oberstufe“; Klasse 10 Mathe: „Abschlussprüfung (Klasse 10)“, 36 verfügbar / 10 genutzt, Hinweis „deine Abschlussprüfung“; keine Fehler.
  - Live 404 unter `/daily/r39-gibt-es-nicht-xyz/`: HTTP 404, freundliche Seite, drei Wege, Desktop/Tablet 820/Mobil 390 ohne Überlauf; `/daily/404.html` direkt 200.
  - **Live-Bilder:** `docs/screenshots/round39/live/live-01-startseite-desktop.png`, `live-02-startseite-mobil-390.png`, `live-03-start.png`, `live-04-app.png`, `live-05-404-desktop.png`, `live-06-404-mobil-390.png`, `live-07-app-oberstufe.png`.
- **Live-Hashes (`.dc-tmp/live39-hash.mjs`, `.dc-tmp/live39-hashes.log`):** 192 Dateien geprüft, **191 bytegleich, 0 Fehler**; 1 Abweichung nur in der Precache-Reihenfolge von `app/sw.js` (155/155 gleiche Mengen, `setsEqual=true`). Live bestätigt: `index.html`, `start/index.html`, `app/index.html` (f738bacb…), `app/assets/index-C9CKHuGE.js`, `app/assets/index-BYQfYPls.css` und `app/sw.js` (Reihenfolge, live 0bbe8819…).
- **Lokale Vorschau:** `http://127.0.0.1:4175/daily/` liefert weiter den neuen Build mit `assets/index-C9CKHuGE.js`; der Server bleibt laufen.
- **Doku-Nachzug:** Dieser Bericht, die Live-Bilder und die Screenshots unter `docs/screenshots/round39/` liegen im anschließenden Doku-Commit auf `main`.

## 11. Was Phil testen soll

1. **Übungsbestand öffnen** (Lernen → Prüfungstrainer): Klasse 11, 12 oder 13 und ein Fach wählen; es erscheinen 8 Aufgaben mit Oberstufenthemen und aktiver Startmöglichkeit. In Physik, Biologie und Geschichte auch Klasse 5–8 ausprobieren (je 4 Aufgaben).
2. **Oberstufenrunde starten:** z. B. Mathematik Klasse 11 (8 Aufgaben, Rechenweg und Probe) oder Deutsch Klasse 11 (Erörterung, Sprachwandel); danach unter Fortschritt die Fachsumme und „sitzt / fast / noch üben“ ansehen.
3. **Prüfungstrainer:** Mathematik Klasse 11 mit 45 Minuten (24 verfügbar, 20 genutzt, Niveau Oberstufe) und Mathematik Klasse 10 mit 45 Minuten (36 verfügbar, 20 genutzt, Niveau Abschlussprüfung) starten; die Ergebnis-Hinweise vergleichen.
4. **Klasse 10 gegenprüfen:** Abschlussprüfungs-Aufgaben in allen sechs Fächern starten; Poolgrößen 36/34/38/16/16/16 und Aufgabeninhalt müssen wie vor R39 sein.
5. **Grenzen:** Tablet 820 px, Handy 390 px, A4-Druck und Offline (Flugmodus) mit geöffnetem Prüfungstrainer prüfen; die neuen Screenshots liegen unter `docs/screenshots/round39/`.
