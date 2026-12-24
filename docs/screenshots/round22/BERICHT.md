# Runde 22 – Kontrastbericht helles Theme (Dayclear)

**Prüfgerät:** Chromium 161.0.8219.4 (Playwright), helles Theme (`data-dc-theme="light"`), zwei Größen: Desktop 1280 × 900 und Mobil 390 × 844.  
**Umfang:** 47 Ansichten je Größe = **94 View-Durchläufe**; zusätzlich wurden geöffnete `details`-Bereiche (Fehlerheft, Einstellungen, Lernen usw.) mitgescannt. Fehlerheft, Fehlerheft-Übung, Prüfungssimulation (läuft/Ergebnis), Einstellungen (alle Kacheln) und KI-Bereiche (Plan, Schlüssel leer/gespeichert, Verbrauch, Aufgaben aus Text) sind enthalten.  
**Screenshots:** `docs/screenshots/round22/before/{desktop,mobile}/<ansicht>.png` und `docs/screenshots/round22/after/{desktop,mobile}/<ansicht>.png` (je 47 PNG pro Ordner, zusammen 188 PNG). Sicherheitsbelege: `docs/screenshots/round22/security/schluessel-geloescht.png` und `schluessel-entfernt.png`.

## Verfahren und Grenzwerte

- Automatischer Scanner `.dc-tmp/r22-lib.mjs`: ermittelt sichtbare Text-, Knopf-, Eingabe-, Placeholder- und Icon-Elemente; rechnet Vordergrund- und effektiven Hintergrund (inkl. Transparenz/Vererbung) in sRGB-Luminanz um und vergleicht mit **4,5 : 1** für normalen Text, **3 : 1** für großen Text (≥ 24 px oder ≥ 18,66 px fett) und **3 : 1** für Icons. Deaktivierte Elemente, geschlossene `details` (außer `summary`) und unsichtbare SVGs werden übersprungen; geöffnete `details` werden zusätzlich geprüft.
- **Vorher:** 94 Views, **24 echte Funde** in 5 Ansichten/Gruppen, 0 Konsolen-/Seitenfehler, 0 horizontaler Überlauf.
- **Nachher:** 94 Views, **0 Funde**, 0 Konsolen-/Seitenfehler, 0 horizontaler Überlauf.
- **Grenze:** Geprüft wurde in Chromium; echte Mobilgeräte, Firefox/WebKit und Screenreader liefen nicht. Der Scanner prüft gemessene Farbwerte, keine subjektive Lesbarkeit, und keine Pseudo-Elemente (`::before`/`::after`). Die 47 Zustände decken Hauptansichten, Tabs, Einstellungen, KI und Simulation ab; **nicht** im Raster sind Dialoge/Editoren (Aufgabe, Projekt, Kalendereintrag, Notiz, Material hinzufügen), Druckblatt, Intro- und Rechtsseiten, Zwischenzustände von Karten/Quiz (Antwort, Ergebnis) sowie gesonderte Leer- und Fehlerzustände.

## Funde mit Ansicht und Element (vorher)

| Ansicht | Element | Text | Vordergrund / Hintergrund | Kontrast | Nötig |
| --- | --- | --- | --- | --- | --- |
| `learn` (Desktop + Mobil) | `strong` in `.learn-subject__next.is-urgent` | „Mündliche Prüfung: Französische Revolution“ | rgb(120, 105, 80) / rgb(221, 222, 222) | 3,97 : 1 | 4,5 : 1 |
| `learn-themen` (Desktop + Mobil) | 2× `button.topic-item__status.is-safe` (je Größe) | „kann ich“ | rgb(198, 239, 216) / rgb(226, 238, 228) | 1,05 : 1 | 4,5 : 1 |
| `learn-themen` (Desktop + Mobil) | 2× `button.topic-item__status.is-unsure` (je Größe) | „unsicher“ | rgb(243, 221, 176) / rgb(242, 236, 223) | 1,13 : 1 | 4,5 : 1 |
| `learn-themen` (Desktop + Mobil) | 2× `button.topic-item__status.is-cannot` (je Größe) | „kann ich nicht“ | rgb(244, 195, 195) / rgb(242, 227, 225) | 1,26 : 1 | 4,5 : 1 |
| `learn-arbeiten` (Desktop + Mobil) | `.learn-countdown-badge.is-urgent` | „in 2 Tagen“ | rgb(120, 105, 80) / rgb(222, 220, 214) | 3,88 : 1 | 4,5 : 1 |
| `learn-arbeiten` (Desktop + Mobil) | `.learn-countdown-badge.is-near` | „in 5 Tagen“ | rgb(120, 105, 80) / rgb(229, 229, 227) | 4,24 : 1 | 4,5 : 1 |
| `learn-meine-materialien` (Desktop + Mobil) | `input#learn-library-search` (Placeholder) | „Titel, Fach, Thema, Quelle oder Inhalt suchen“ | rgb(99, 106, 117) / rgb(212, 213, 213) | 3,70 : 1 | 4,5 : 1 |
| `trainer-meine-materialien` (Desktop + Mobil) | `input#learn-library-search` (Placeholder) | „Titel, Fach, Thema, Quelle oder Inhalt suchen“ | rgb(99, 106, 117) / rgb(212, 213, 213) | 3,70 : 1 | 4,5 : 1 |
| `trainer-probeklausur` (Desktop + Mobil) | `.dc-probe-topic__check` (SVG-Häkchen) | [Icon] | rgb(217, 237, 229) / rgb(220, 235, 229) | 1,01 : 1 | 3 : 1 |

Summe: 2 + 12 + 4 + 2 + 2 + 2 = **24 Funde** (jeweils hälftig Desktop/Mobil).

## Fixes (in `app/src/publicContrast.css`, geladen nach `publicBase.css`)

- Heller Placeholder `--g-placeholder: #4d545f` (war zu hell auf hellem Feld).
- `.learn-subject__next.is-urgent strong` / `.is-near strong`: dunkler Warnton `#5a4a32`.
- `.learn-countdown-badge.is-urgent` / `.is-near`: Text `#5a4a32`, dunklerer Rahmen und ruhigere helle Fläche (`rgba(131, 104, 60, 0.14)`).
- `.topic-item__status` und `.topic-week__topic`: `is-safe` Text `#1b4a38` auf `rgba(125, 211, 160, 0.16)`, `is-unsure` Text `#5a4316` auf `rgba(240, 196, 110, 0.16)`, `is-cannot` Text `#7a2630` auf `rgba(240, 128, 128, 0.15)`, jeweils mit kräftigerem Rahmen.
- `.dc-probe-topic__check`: hell `#4f5c58` auf `rgba(24, 28, 35, 0.04)`, ausgewählt `#214d40` auf `rgba(44, 101, 83, 0.14)` mit dunklerem Rahmen.

Die Regeln liegen bewusst in einer eigenen, in `app/src/main.jsx` nach `publicBase.css` importierten Datei, damit `public.css` unverändert bleibt und der CSS-Split bytegleich zum Generator bleibt.

## Kurzer Bericht je Ansicht

Spalten: Anzahl Funde **vorher** (Desktop / Mobil) und **nachher** (Desktop / Mobil), jeweils inkl. geöffneter `details`.

| Ansicht | Vorher D / M | Nachher D / M | Bericht |
| --- | --- | --- | --- |
| `today` | 0 / 0 | 0 / 0 | Keine Funde, kein Überlauf. |
| `timetable` | 0 / 0 | 0 / 0 | Keine Funde, kein Überlauf. |
| `tasks` | 0 / 0 | 0 / 0 | Keine Funde, kein Überlauf. |
| `projects` | 0 / 0 | 0 / 0 | Keine Funde, kein Überlauf. |
| `calendar` | 0 / 0 | 0 / 0 | Keine Funde, kein Überlauf. |
| `focus` | 0 / 0 | 0 / 0 | Keine Funde, kein Überlauf. |
| `closure` | 0 / 0 | 0 / 0 | Keine Funde, kein Überlauf. |
| `weekly` | 0 / 0 | 0 / 0 | Keine Funde, kein Überlauf. |
| `notes` | 0 / 0 | 0 / 0 | Keine Funde, kein Überlauf. |
| `learn` | 1 / 1 | 0 / 0 | Fund: `strong` in `.learn-subject__next.is-urgent` (3,97 : 1). Fix: dunkler Warnton `#5a4a32`; Nachscan 0 Funde. |
| `learn-themen` | 6 / 6 | 0 / 0 | Funde: 6 Status-Pills (`is-safe` 1,05, `is-unsure` 1,13, `is-cannot` 1,26 : 1). Fix: dunkle Texte und kräftigere Rahmen; Nachscan 0 Funde. |
| `learn-arbeiten` | 2 / 2 | 0 / 0 | Funde: Fällig-Badges `.is-urgent` (3,88) und `.is-near` (4,24 : 1). Fix: `#5a4a32` auf ruhigerer Fläche; Nachscan 0 Funde. |
| `learn-materialien` | 0 / 0 | 0 / 0 | Keine Funde, kein Überlauf. |
| `learn-lernzettel` | 0 / 0 | 0 / 0 | Keine Funde, kein Überlauf. |
| `learn-meine-materialien` | 1 / 1 | 0 / 0 | Fund: Such-Placeholder (3,70 : 1). Fix: `--g-placeholder: #4d545f`; Nachscan 0 Funde. |
| `trainer` | 0 / 0 | 0 / 0 | Keine Funde, kein Überlauf. |
| `trainer-probeklausur` | 1 / 1 | 0 / 0 | Fund: Häkchen `.dc-probe-topic__check` (1,01 : 1). Fix: dunkleres Häkchen/Hintergrund; Nachscan 0 Funde. |
| `trainer-lernplan` | 0 / 0 | 0 / 0 | Keine Funde, kein Überlauf. |
| `trainer-lernmethoden` | 0 / 0 | 0 / 0 | Keine Funde, kein Überlauf. |
| `trainer-fortschritt` | 0 / 0 | 0 / 0 | Keine Funde, kein Überlauf. |
| `trainer-meine-materialien` | 1 / 1 | 0 / 0 | Fund: derselbe Such-Placeholder wie im Lernen (3,70 : 1). Fix: `--g-placeholder`; Nachscan 0 Funde. |
| `finalexam` | 0 / 0 | 0 / 0 | Keine Funde, kein Überlauf. |
| `mistakes` | 0 / 0 | 0 / 0 | Keine Funde, kein Überlauf (Fehlerheft-Liste). |
| `mistakes-practice` | 0 / 0 | 0 / 0 | Keine Funde im Übungsdialog, kein Überlauf. |
| `cards` | 0 / 0 | 0 / 0 | Keine Funde, kein Überlauf. |
| `quiz` | 0 / 0 | 0 / 0 | Keine Funde, kein Überlauf. |
| `topics` | 0 / 0 | 0 / 0 | Keine Funde, kein Überlauf. |
| `grades` | 0 / 0 | 0 / 0 | Keine Funde, kein Überlauf. |
| `settings-overview` | 0 / 0 | 0 / 0 | Keine Funde, kein Überlauf. |
| `settings-profile` | 0 / 0 | 0 / 0 | Keine Funde, kein Überlauf. |
| `settings-areas` | 0 / 0 | 0 / 0 | Keine Funde, kein Überlauf. |
| `settings-modules` | 0 / 0 | 0 / 0 | Keine Funde, kein Überlauf. |
| `settings-order` | 0 / 0 | 0 / 0 | Keine Funde, kein Überlauf (deaktivierte Steuerung ausgenommen). |
| `settings-reminders` | 0 / 0 | 0 / 0 | Keine Funde, kein Überlauf. |
| `settings-appearance` | 0 / 0 | 0 / 0 | Keine Funde, kein Überlauf. |
| `settings-backup` | 0 / 0 | 0 / 0 | Keine Funde, kein Überlauf. |
| `settings-sync` | 0 / 0 | 0 / 0 | Keine Funde, kein Überlauf. |
| `settings-install` | 0 / 0 | 0 / 0 | Keine Funde, kein Überlauf. |
| `settings-legal` | 0 / 0 | 0 / 0 | Keine Funde, kein Überlauf. |
| `settings-ai-plan` | 0 / 0 | 0 / 0 | Keine Funde, kein Überlauf. |
| `settings-ai-key` | 0 / 0 | 0 / 0 | Keine Funde, kein Überlauf (Schlüssel leer). |
| `settings-ai-key-stored` | 0 / 0 | 0 / 0 | Keine Funde, kein Überlauf (Schlüssel gespeichert, nur letzte 4 Zeichen). |
| `settings-ai-usage` | 0 / 0 | 0 / 0 | Keine Funde, kein Überlauf. |
| `settings-ai-tools` | 0 / 0 | 0 / 0 | Keine Funde, kein Überlauf. |
| `finalexam-simulation-running` | 0 / 0 | 0 / 0 | Keine Funde im laufenden Vollbild, kein Überlauf. |
| `finalexam-simulation-result` | 0 / 0 | 0 / 0 | Keine Funde im Ergebnis, kein Überlauf. |
| `search` | 0 / 0 | 0 / 0 | Keine Funde, kein Überlauf. |

## Nachscan

- Gezielter Nachscan der sechs betroffenen Ansichten (`.dc-tmp/r22-check-contrast.mjs`): 0 Funde bei beiden Größen.
- Vollständiger Nachher-Lauf (`.dc-tmp/r22-views.mjs after`, `.dc-tmp/round22-after.log`, `.dc-tmp/round22-after.json`): **94 Views, 0 Funde, 0 Fehler, 0 Überlauf**.
- Screenshots nachher: `docs/screenshots/round22/after/desktop/` (47 PNG) und `docs/screenshots/round22/after/mobile/` (47 PNG).
