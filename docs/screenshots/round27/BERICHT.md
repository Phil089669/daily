# Runde 27 – ICS- und WebUntis-Import, Prüfungsplan und lokale Robustheit

**Prüfgerät:** Windows, lokaler Build (`http://127.0.0.1:4175/daily/app/`), Playwright mit Chromium, Firefox und WebKit; Stand der Prüfung: 25.12.2026. Alles läuft lokal im Browser, ohne Konto, ohne Upload und ohne KI-Kosten.

## Inhalt

1. Was neu ist
2. Selbst gebaute Testdateien
3. Prüfläufe (echte Zahlen)
4. Robustheit, Offline und Datenschutz
5. Screenshots, PDFs und WebM-Aufnahmen
6. Deploy und Live-Nachweis

## 1. Was neu ist

- **ICS-Import für IServ, WebUntis und Handy-Kalender:** Datei auswählen oder Link laden; die App zeigt eine Vorschau mit **Titel, Datum, Uhrzeit und Fach, wenn erkennbar**, sowie Raum bei Klausuren. Jeder Eintrag hat ein eigenes Häkchen, Gruppen-Häkchen zeigen Teilauswahl (unbestimmt) an. „Übernehmen“ legt nur die gewählten Einträge an und meldet danach klar, was übernommen, aktualisiert, doppelt übersprungen oder nicht ausgewählt wurde – samt Herkunft („aus Kalender importiert“, „aus WebUntis-Stundenplan importiert“).
- **Zeitzonen und Serientermine:** `TZID` mit `Europe/Berlin`, `America/New_York`, `UTC` und Windows-Zeitzonennamen (`W. Europe Standard Time`) werden korrekt umgerechnet. Wiederkehrende Termine mit `RRULE`, `EXDATE` (Ausnahme) und `RECURRENCE-ID` (Verschiebung eines Einzeltermins) werden aufgelöst; Ganztagestermine bleiben ganztägig. Geprüft u. a. Zahnarzt New York 15:00 → 21:00 Berlin, UTC 16:00 → 17:00 Berlin, Windows-Zeitzone 14:00, Fußballtraining 4×, Klassenfahrt 8.–9.2. ganztägig, Elternabend-Serie mit Ausnahme am 19.1. und verschobenem Termin am 26.1. um 19:30.
- **Doppelte und Änderungen:** Bereits bekannte Einträge werden nicht erneut angelegt (im Browser-Test: erster ICS-Import 1 neuer + 3 doppelte, dritter Import bietet nichts Neues an). Geänderte Einträge mit gleicher Kennung werden **zusammengeführt und aktualisiert** statt doppelt angelegt oder blind überschrieben; im PDF-Test ändert sich ein Raum und wird als Aktualisierung übernommen. Auch ein **verschobener Termin, eine verschobene Klausur oder eine verschobene Wochenstunde mit gleicher UID** wird aktualisiert (der alte Eintrag wird ersetzt, nicht dupliziert), und ein Fachwechsel bei einer Klausur legt das neue Fach an, statt eine tote Fachzuordnung zu hinterlassen.
- **WebUntis-Stundenplan-PDF:** Ein typischer WebUntis-Stundenplan (Tage als Spalten, Stunden als Zeilen) wird lokal mit `pdfjs-dist` gelesen: **25 Stunden**, Fach, Raum, Wochentag und Zeit. Zwei absichtlich unklare Zellen (Fach „Vertretung“ mit Raum Aula; Sport mit „Raum folgt“) werden **nicht geraten**: Die App fragt „Fach unklar … welches Fach gilt?“ und „Raum unklar … bitte eintragen oder ‚Kein Raum‘ wählen“. Alle Zeilen sind editierbar, und „Übernehmen“ bleibt gesperrt, bis alle Fragen beantwortet sind. Die mitgelieferte Datei trägt oben und unten den klaren Hinweis **„TESTDATEI“** und wird in der App als „Testdatei erkannt: Dieser nachgebaute Plan ist kein echter WebUntis-Export.“ gekennzeichnet. Samstag und Sonntag sind als Spalten wählbar; Text im Raster, der keiner Zelle zugeordnet werden kann, wird gezählt und ehrlich als „X unlesbare Zellen übersprungen“ gemeldet, statt still zu verschwinden.
- **Zusammenführen von PDF und ICS:** Nach IServ-ICS (5 Wochenstunden) erkennt der PDF-Import 20 neue Stunden und 5 bekannte; zusammen mit den 22 vorhandenen Stunden sind es **47 Stunden** (20 PDF, 5 ICS, 22 vorhanden), ohne Doppelung. Ein PDF-Reimport erkennt 25 Stunden im PDF und 25 doppelte, 0 neue; die Zahl bleibt bei 47. PDF-Stunden tragen im Stundenplan die Herkunft „aus WebUntis-PDF importiert“.
- **Prüfungsplan und Tagesblick:** Erkannte Klausuren bekommen Datum, **Countdown, Fach und Raum**. Im Tagesblick steht die nächste Prüfung als „Nächste Prüfung“ mit Fach, Raum und Countdown (im Test: „Klausur Mathematik · Mo., 18. Jan. · Raum 204 · IN 24 TAGEN“); der Raum bleibt nach dem Neuladen erhalten und erscheint auch im Lernbereich und in der Import-Vorschau.
- **Grenzen und verständliche Meldungen:** ICS höchstens 2,5 MB (vor dem Einlesen gestoppt), PDF höchstens 8 MB und 10 Seiten; zu große Dateien werden vor dem Lesen abgelehnt. Fremde PDFs: „Das PDF sieht nicht wie ein WebUntis-Stundenplan aus. Erkannt werden Tage als Spalten und Stunden als Zeilen. Bitte wähle den Stundenplan …“. Kaputte PDFs: „Das PDF konnte nicht geöffnet werden. Bitte prüfe die Datei oder exportiere den Stundenplan erneut.“ Fremde ICS: „Das ist keine gültige ICS-Kalenderdatei. Bitte exportiere den Kalender erneut.“ Keine Abstürze, keine Technikdetails, keine Netzwerkabhängigkeit für den Datei-Import.

## 2. Selbst gebaute Testdateien

Alle Dateien liegen unter `docs/testdateien/round27/` und wurden mit einem eigenen Generator (PyMuPDF) gebaut; die PDFs sind nachgebaute Testdateien, keine echten WebUntis-Exporte.

| Datei | Größe | Inhalt |
| --- | ---: | --- |
| `webuntis-stundenplan-test.pdf` | 19.600 B | 25 Stunden (5 Tage × 5), 2 unklare Zellen, TESTDATEI-Banner oben und unten |
| `webuntis-klausuren-test.ics` | 1.628 B | 4 Klausuren mit Fach, Datum, Zeitzone Europe/Berlin, Räume 204, B105, 009, 210 |
| `iserv-stundenplan-test.ics` | 1.666 B | 5 Wochenstunden mit Fach, Raum und Zeit (62 Vorkommen mit Serienterminen) |
| `handy-kalender-test.ics` | 1.859 B | 11 Vorkommen: New York, UTC, Windows-TZ, Serie mit EXDATE und RECURRENCE-ID, Ganztag |
| `fremd-test.pdf` | 1.412 B | absichtlich fremdes PDF (kein Stundenplan) für die Ablehnung |

SHA-256 der Hauptdatei `webuntis-stundenplan-test.pdf`: `84eb9750271cbf8e20544b94933dac85149a29f7c814a2b3045158ee11e6f545`.

## 3. Prüfläufe (echte Zahlen)

| Lauf | Umfang | Ergebnis |
| --- | --- | --- |
| `npm test` | **535 Tests**, davon **12 neue** in `round27.test.mjs` | **535/535 bestanden**, 0 Fehler (ca. 7,5 s) |
| Browser Chromium (`r27-browsers.mjs chromium`) | **108 Prüfungen**, 20 Screenshots | **108/108**, 0 Fehler, 0 Kontrast-Findings, 0 Überläufe; 5 erwartete Mock-Netzfehler des Tests |
| Browser Firefox (`r27-browsers.mjs firefox`) | **108 Prüfungen**, 20 Screenshots | **108/108**, 0 Fehler, 0 Findings, 0 Überläufe |
| Browser WebKit (`r27-browsers.mjs webkit`) | **107 Prüfungen**, 20 Screenshots | **107/107**, 0 Fehler, 0 Findings, 0 Überläufe; 19 Testwerkzeug-CSP-Meldungen getrennt, 3 erwartete Mock-Netzfehler |
| Kontrast/Tablet (`r27-contrast.mjs`) | **52 Ansichten** (10 Prüfungen), 40 Kontrast- + 12 Tablet-PNG | **0 Findings, 0 Überläufe**, 0 Fehler; hell, dunkel, hoher Kontrast hell/dunkel, 820 × 1180 und 1180 × 820 inkl. PDF-Fragen, PDF-Antworten und ICS-Vorschau |
| Offline (`r27-offline.mjs`) je Engine | **22 Prüfungen** je Engine, 7 PNG je Engine | **22/22** in Chromium, Firefox und WebKit; 0 App-Fehler; erwartete Netzfehler 2/1/2 getrennt |
| Motion (`r27-motion.mjs`) je Engine | **47 Prüfungen**, 28 PNG je Engine | **47/47** in Chromium, Firefox und WebKit; 0 App-Fehler, 0 Überläufe |
| Druck (`r27-print.mjs` + `r27-pdf.py`) | 28 / 34 / 25 Prüfungen (Chromium/Firefox/WebKit), 6 native Druck-PDFs + 18 PNG; `r27-pdf.py` erzeugt die 3 WebKit-Raster-PDFs und prüft alle 9 PDFs | **0 Fehler, 0 Findings**; `r27-pdf.py`: **alle 9 PDFs in Ordnung** (6 native Druck-PDFs aus Chromium/Firefox, 3 WebKit-Raster-PDFs), keine fehlenden/verbotenen Zeichen, keine Ränder, 1 Seite je Plan |
| Übergänge (`r27-transitions.mjs`) | 2 WebM (1280 × 720, 25 fps) | dunkel 1.699.997 B, hell 1.675.956 B, ok |
| Patch-Prüfung | `node .dc-tmp/check-patches.mjs` | `done failed 0`; `App.jsx` unverändert **1189 Zeilen** (< 1200) |

Nach der Nachbesserung (verschobene Einträge, Fachwechsel, PDF-Zählung) wurden `npm test` (535/535), Browser in allen drei Engines, Offline in allen drei Engines, Kontrast/Tablet und der Build erneut ausgeführt: gleiche Prüfzahlen, 0 Fehler, 0 Findings, 0 Überläufe.

**R27-Browserprüfung im Detail (Chromium, in Firefox/WebKit entsprechend):** Kalender-Import ohne Konto und ohne Netz sichtbar; vier Klausuren mit Fach, Datum und Raum; eigenes Häkchen je Ereignis, unbestimmter Gruppen-Haken bei Teilauswahl; Übernahme-Knopf zählt die Auswahl; Rückmeldung „3 Klausuren übernommen · 1 nicht ausgewählt · Herkunft ‚aus Kalender importiert‘“; drei Klausuren mit Räumen 204/B105/009 gespeichert; Doppelimport „1 neues und 3 doppelte“, doppelte nicht anhakbar, „1 Klausur übernommen · 3 Einträge doppelt übersprungen“; dritter Import ohne Neues; Handy-ICS mit 11 Terminen inkl. Serie/Ausnahme/Verschiebung; IServ-ICS mit 5 Wochenstunden (Mathematik Montag 07:45–08:30 Raum 204, Deutsch Montag 08:35–09:20 Raum 112, Englisch Mittwoch …); PDF-Testdatei gekennzeichnet, 25 Stunden erkannt, 2 Stellen offen, Fragen statt Raten, Übernehmen gesperrt, nach Antworten 20 neue Stunden (5 bekannt), Meldung „20 Stunden übernommen · 5 Einträge doppelt übersprungen · Herkunft ‚aus WebUntis-Stundenplan importiert‘“, 47 Stunden gesamt ohne Doppelung (Raum Aula gespeichert, Sport ohne Raum); Reimport „25 Stunden im PDF erkannt · 2 Stellen brauchen deine Antwort · 23 doppelt“, danach „25 doppelt“, weiterhin 47; Tagesblick „Klausur Mathematik … Raum 204 … IN 24 TAGEN“; Raum bleibt nach Neuladen; Stundenplan-Herkunft pdf=20, ics=5; fremde/leere/riesige ICS und fremde/kaputte/riesige PDFs werden verständlich abgelehnt; danach funktioniert der Import wieder; keine App- oder Konsolenfehler.

## 4. Robustheit, Offline und Datenschutz

- **Offline geprüft:** Die Offline-Suiten lesen im Offline-Modus (Service Worker aktiv) die IServ-ICS (5 neue Einträge), die Handy-ICS (11 neue Einträge inkl. Serie/Ausnahme/Verschiebung) und die WebUntis-PDF (25 Zeilen, 2 unklare) **nur aus lokalen Dateien**; der PDF-Leser kommt aus dem Offline-Cache, 0 App-Fehler. Ein ICS-Link benötigt Netz und meldet offline eine verständliche Meldung; Der Datei-Import braucht kein Netz.
- **Grenzen:** ICS max. 2,5 MB und max. 2.000 Ereignisse/6.000 Vorkommen (mit ehrlichem Hinweis bei Kürzung); PDF max. 8 MB und 10 Seiten, beide vor dem Lesen geprüft. Tests decken zu große, fremde, kaputte und leere Dateien sowie unsinnige Eingaben ab; nichts wirft einen unbehandelten Fehler.
- **Lokal:** Kein Upload, kein Konto, kein KI-Aufruf; der PDF-Leser wird per dynamischem Import geladen und arbeitet mit lokalem Worker. Die Import-UI enthält weiterhin genau einen `fetch`-Aufruf für optionale ICS-Links und keine WebUntis-Domain.
- **Public-only:** `src/**` und die generierten CSS-Dateien blieben unberührt; Änderungen laufen über `app/src/**` (Panel, Parser, Reader, TodayPage, Polish-CSS) und `app/publicViewPatch.js`; `check-patches` meldet 0 Fehler.

## 5. Screenshots, PDFs und WebM-Aufnahmen

- `chromium/`, `firefox/`, `webkit/`: je **20 PNG** (13 bestehende Ansichten + 7 neue R27-Ansichten: `import-ics-preview`, `import-pdf-questions`, `import-pdf-answered`, `import-pdf-reimport`, `import-today-exam`, `import-timetable-origin`, `import-error-huge-pdf`).
- `contrast/`: **40 PNG** (bestehende plus R27-Import-Vorschauen in hell, dunkel, hohem Kontrast hell/dunkel); `tablet/`: **12 PNG** (820 × 1180 und 1180 × 820 inkl. R27-Vorschauen).
- `offline/`: **21 PNG** (7 je Browser inkl. `*-offline-import.png`); `motion/`: **84 PNG** (28 je Engine); `print/`: **9 PDFs** (3 je Engine; WebKit als Raster-PDF) und **18 PNG** (Druckbild und gerenderte Seite je Engine und Plan); `transitions/`: **2 WebM**.
- `live/`: **14 PNG** nach dem Deploy (10 bestehende Live-Ansichten + `live-r27-ics-preview`, `live-r27-pdf-questions`, `live-r27-today-exam`, `live-r27-timetable`).
- Zusammen **249 PNG, 9 PDFs und 2 WebM** unter `docs/screenshots/round27/` (235 PNG, 9 PDFs und 2 WebM aus den Prüfläufen plus 14 Live-PNG).

## 6. Deploy und Live-Nachweis

- **Build (final, nach Nachbesserung):** App-JS `index-D59I9YBz.js` 217.000 B (70.341 B gzip), App-CSS `index-BEr2ew-o.css` 257.758 B (45.116 B gzip), PDF-Chunk `pdf-C29Kh7HW.js` 444.099 B (131.420 B gzip, nur bei PDF-Import geladen), `sw.js` 9.425 B (3.114 B gzip) mit **154 Precache-Einträgen** (7174,45 KiB). Gegenüber R26: App-JS gzip −46 B, App-CSS gzip +250 B; der PDF-Leser liegt als eigener Chunk und belastet den normalen Start nicht. Die bekannte Vite-Warnung zu `libheif-js` (> 500 kB) besteht unverändert.
- **Code-Commit auf `main`:** **`fa77dfd`** „Siebenundzwanzigster Durchgang: ICS- und WebUntis-Import, Prüfungsplan mit Raum und lokale Robustheit“ (262 Dateien, 3.088 Einfügungen, 108 Löschungen); GitHub-Actions-Lauf **`51730569645`**: **success** (533/533 Tests, `build:web`, `build:app`, Deploy). Im Klon vor dem Commit: `npm test` 533/533, `npm run build`, `build:web` und `build:app` alle Exit 0; die Dateinamen und Hashes entsprechen dem lokalen Build.
- **Live-Hashes (nach `fa77dfd`):** 248 Dateien aus dem vollständigen lokalen Build gegen `https://phil089669.github.io/daily/` geladen: **246 bytegleich, 0 Fehler**, 2 Service Worker nur in der Precache-Reihenfolge anders (`app/sw.js` 154/154, `sw.js` 65/65, `setsEqual=true`). App-Index `e8bc6e2e…`, `app/assets/index-CPe5p31E.js` `d8014d52…`, `app/assets/index-BEr2ew-o.css` `fb50c82a…`, `app/assets/pdf-C29Kh7HW.js` `4c5b8145…`. Rohwerte: `.dc-tmp/live27-hashes.json`.
- **Live-Probe im Browser (`.dc-tmp/live27.mjs`, `.dc-tmp/live27-probe.json`, Chromium 1280 × 900 und 320 × 720 gegen `https://phil089669.github.io/daily/`):** **0 Konsolenfehler, 0 Seitenfehler, 0 Fremd-Requests** im App-Kontext. Landing unverändert (5 Plankarten, 0 Kaufbuttons, FAQ Warteliste/Daten); R27 live: 4 Klausuren in der Vorschau mit Raum 204, Übernahme „4 Klausuren übernommen · Herkunft ‚aus Kalender importiert‘“; PDF mit 25 Zeilen, 2 Fragen, Testdatei-Hinweis, Übernahme „25 Stunden übernommen · Herkunft ‚aus WebUntis-Stundenplan importiert‘“; Tagesblick „Raum 204“ mit Countdown sichtbar; Stundenplan 25 Stunden mit PDF-Herkunft; 320 px: 0 Überlauf, Wochenraster 1 Spalte. 14 Live-PNG unter `docs/screenshots/round27/live/`.
- **Nachbesserung (Code-Commit `825dedf`, Lauf `51733391552`):** „Siebenundzwanzigster Durchgang: verschobene Einträge aktualisieren, Fachwechsel absichern, PDF-Lücken melden“ (81 Dateien, 222 Einfügungen, 38 Löschungen); GitHub-Actions-Lauf **`51733391552`**: **success** (535/535 Tests, `build:web`, `build:app`, Deploy). Im Klon vor dem Commit: `npm test` 535/535 und alle drei Builds Exit 0. Live-Hashes danach: 248 Dateien geladen, **246 bytegleich, 0 Fehler**, 2 Service Worker nur in der Precache-Reihenfolge anders (`app/sw.js` 154/154, `sw.js` 65/65, `setsEqual=true`); `app/assets/index-D59I9YBz.js` `0efc2feda62fb4d4f8fb796827673951237d737809ffe18a28c1ce753b6dd50d`, `app/assets/index-BEr2ew-o.css` `fb50c82a…`, `app/assets/pdf-C29Kh7HW.js` `4c5b8145…`. Live-Probe nach der Nachbesserung: **0 Konsolenfehler, 0 Seitenfehler, 0 Fremd-Requests**, 4 Klausuren mit Raum 204, PDF 25 Zeilen/2 Fragen, „25 Stunden übernommen · Herkunft ‚aus WebUntis-Stundenplan importiert‘“, Raum 204 mit Countdown im Tagesblick, 25 PDF-Stunden im Stundenplan, 320 px 0 Überlauf; die 14 Live-PNG wurden dabei erneuert. Finaler Code-Commit: **`825dedf`**.
- **Doku-Nachzug:** Dieser Abschnitt, der Bericht und die im finalen Lauf erneuerten Live-PNG werden in einem eigenen Commit nachgeschoben und mit `gh run watch --exit-status` geprüft.
