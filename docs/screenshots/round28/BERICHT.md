# Runde 28 – Lernweg je Klausur, Fehlerheft-Abstände, fokussierter Tagesblick und härterer Prüfungsmodus

**Prüfgerät:** Windows, lokaler Build (`http://127.0.0.1:4175/daily/app/`), Playwright mit Chromium, Firefox und WebKit; Stand der Prüfung: 25.12.2026. Alles läuft lokal im Browser, ohne Konto, ohne Schlüssel und ohne KI-Kosten.

## Inhalt

1. Was neu ist
2. Testdateien
3. Prüfläufe (echte Zahlen)
4. Robustheit, Offline und Datenschutz
5. Screenshots und PDFs
6. Deploy und Live-Nachweis

## 1. Was neu ist

- **Lernweg je Klausur:** `examLearningPath.js` plant rückwärts vom Klausurtermin. Pro Tag gibt es höchstens **eine Einheit**; kein Fach steht doppelt am selben Tag. Der **Tag vor der Klausur ist Wiederholungstag**; liegen zwei Klausuren am selben Tag, teilen sie sich diesen Tag als gemeinsamen Wiederholungstag („Wiederholungstag: Prüfungsfach Alpha + Prüfungsfach Beta“). Sonntage und jeder fünfte Tag vor der Klausur sind Pausen. Werktage haben 30 Minuten, Wochenenden 25 Minuten, Ferien 20 Minuten; Fehlerheft-Einheiten 15 Minuten. Ferien werden aus Kalendereinträgen mit Titeln wie „Ferien“, „Urlaub“, „Feiertag“ oder „Holiday“ erkannt. In der Ansicht `ExamPathView` sind Wochenende, Ferien, Pausen und Wiederholungstag sichtbar anders markiert; Tabs wechseln zwischen den kommenden Klausuren.
- **Aus dem Fehlerheft lernen:** Falsche Antworten werden nach **1, 3, 7 und 14 Tagen** wiederholt (Stufe 0 bis 4, kompatibel zu den vorhandenen Feldern `reviewStage`, `intervalDays`, `nextReviewOn`, `reviewMastered`). Was zweimal in Folge sitzt, bleibt als „sicher“ erhalten und kommt erst am nächsten Wiederholungstag als Auffrischung – ohne Pflicht-Wiederholung. Das Fehlerheft zeigt offene Menge, heute fällige Einträge, nächste Wiederholung je Eintrag und die Abstände „1 / 3 / 7 / 14 Tage“. Der Lernweg zeigt ehrlich „Fehlerheft: 2 von 2 offen · 1 heute fällig“.
- **Fokussierter Tagesblick:** `ExamPathFocus` steht oben im Tagesblick, zeigt die nächste Klausur mit Fach und Countdown („Noch 14 Tage“) und **genau eine Sache** für heute mit einem einzigen Knopf „Jetzt üben“. Fällige Fehlerheft-Aufgaben haben Vorrang; der Knopf startet die Fehlerheft-Runde direkt. „Lernweg ansehen“ öffnet den Lernweg. Ohne Klausur erscheint „Noch keine Klausur“ mit Knopf „Klausur anlegen“; vergangene Klausuren erzeugen keinen falschen Countdown; zwei Klausuren am selben Tag werden ausdrücklich markiert („2 Klausuren an diesem Tag“).
- **Härterer Prüfungsmodus:** Die Simulation zeigt vor dem Start vier Regeln: Zeitlimit läuft, keine Hilfen (keine Musterlösung, keine Tipps, keine KI), Auswertung nach Fach und Thema, falsche Antworten landen im Fehlerheft. Während der Simulation läuft die Uhr, und es gibt keine Hilfe-Schaltflächen. Nach der Abgabe folgt der Block **„Ehrlicher Blick: Was saß, was nicht“** mit Fach- und Themenauswertung. Falsche Antworten werden automatisch im Fehlerheft gespeichert („1 Aufgabe ist automatisch im Fehlerheft gelandet – mit Wiederholung nach 1, 3, 7 und 14 Tagen.“), mit erstem Abstand von 1 Tag.
- **Leere und fehlende Daten:** Ohne Klausur sagt der Tagesblick „Noch keine Klausur“ und was zu tun ist; der Lernweg sagt „Noch keine Klausur geplant“ mit Knopf „Klausur anlegen“ und „Fehlerheft ist leer“; liegen alle Klausuren in der Vergangenheit, nennt der Lernweg die Zahl der gespeicherten vergangenen Klausuren. Keine leere Seite, keine erfundenen Daten.
- **Kontrastfehler behoben:** In der dunklen Darstellung waren kleine Status-Texte („kann ich nicht“) im Prüfungsplan und in der Prüfungsmodus-Ansicht mit 4,32:1 zu schwach; die R28-Regeln heben sie auf `--g-text-soft` an. Danach 0 Findings.
- **Nachbesserung nach interner Prüfung:** Der Lernweg vergibt Themen jetzt chronologisch – jedes Thema wird einmal gelernt, bevor Wiederholungen näher an die Klausur rücken (keine Wiederholung vor dem ersten Lernen, Wiederholungsstufe steigt chronologisch). Die Tagesrunde enthält mit Datum nur heute fällige Fehlerheft-Aufgaben und Auffrischungen, sodass die Abstände 1/3/7/14 Tage auch dort gelten. Der „Ehrliche Blick“ zählt nur beantwortete falsche Aufgaben, die tatsächlich im Fehlerheft landen (leere Aufgaben nicht). Die alte „Nächste Prüfung“-Karte zeigt einen schlichten Countdown statt eines zweiten Übungs-Knopfs, die „Lernvorschlag“-Karte verweist auf den Lernweg oben statt ein zweites Thema anzubieten, der Raum steht zusätzlich im Fokus, und die Legende zeigt „Wiederholungstag am Ende“ nur einmal.

## 2. Testdateien

Die Fixtures aus Runde 27 liegen unverändert unter `docs/testdateien/round28/` (5 Dateien, für die R28-Suiten erneut verwendet): `webuntis-stundenplan-test.pdf` (19.601 B, SHA-256 `84eb9750271cbf8e20544b94933dac85149a29f7c814a2b3045158ee11e6f545`), `webuntis-klausuren-test.ics`, `iserv-stundenplan-test.ics`, `handy-kalender-test.ics`, `fremd-test.pdf`.

## 3. Prüfläufe (echte Zahlen)

| Lauf | Umfang | Ergebnis |
| --- | --- | --- |
| `npm test` | **543 Tests**, davon **8 neue** in `round28.test.mjs` (Planlogik, Wiederholungsabstände inkl. Tagesrunde, Klausur morgen, Klausur vorbei, zwei am selben Tag, Wochenende/Ferien, leere Daten, Wiederholung erst nach dem Lernen) | **543/543 bestanden**, 0 Fehler (auch im Deploy-Klon) |
| `npm run build:app` | Vite-Build + Precache | grün: JS `index-2xYtrz3p.js` 213.915 B (69.672 B gzip), CSS `index-DO9FaZEU.css` 269.520 B (47.303 B gzip), `sw.js` 9.480 B (3.139 B gzip), **155 Precache-Einträge** (7.217,29 KiB) |
| R28-Flows (`r28-flows.mjs chromium`) | **25 Prüfungen**, 10 Screenshots | **25/25**, 0 Findings, 0 Fehler, 0 Überläufe |
| R28-Flows (`r28-flows.mjs firefox`) | **25 Prüfungen**, 10 Screenshots | **25/25**, 0 Findings, 0 Fehler, 0 Überläufe |
| R28-Flows (`r28-flows.mjs webkit`) | **25 Prüfungen**, 10 Screenshots | **25/25**, 0 Findings, 0 Fehler, 0 Überläufe; 10 Testwerkzeug-CSP-Meldungen getrennt |
| Browser-Suite (`r28-browsers.mjs chromium`) | **108 Prüfungen**, 20 Screenshots | **108/108**, 0 Findings, 0 Fehler, 0 Überläufe; 5 erwartete Mock-Netzfehler |
| Browser-Suite (`r28-browsers.mjs firefox`) | **108 Prüfungen**, 20 Screenshots | **108/108**, 0 Findings, 0 Fehler, 0 Überläufe |
| Browser-Suite (`r28-browsers.mjs webkit`) | **107 Prüfungen**, 20 Screenshots | **107/107**, 0 Findings, 0 Fehler, 0 Überläufe; 19 CSP-Meldungen getrennt, 3 erwartete Mock-Netzfehler |
| Kontrast/Tablet R27-Ansichten (`r28-contrast.mjs`) | **52 Ansichten**, 10 Prüfungen | **0 Findings, 0 Überläufe** |
| Kontrast/Tablet R28-Ansichten (`r28-new-contrast.mjs`) | **42 Ansichten**, 7 Prüfungen (4 Designs × 3 Größen) | **0 Findings, 0 Überläufe** nach dem Kontrastfix |
| Druck (`r28-print.mjs`) | Chromium 28, Firefox 34, WebKit 25 Prüfungen | alle **0 Fehler, 0 Findings**; PDFs: Chromium 3, Firefox 3, WebKit 0 im Browser (3 CSP-Meldungen), WebKit-Raster-PDFs separat |
| PDF-Nachprüfung (`r28-pdf.py`) | 9 PDFs (3 Ansichten × 3 Engines) | **keine Fehler**; A4, 1 Seite je Ansicht, lesbar |
| Offline (`r28-offline.mjs`) | je **22 Prüfungen** in Chromium, Firefox, WebKit | **22/22** je Engine, 0 Fehler; erwartete Mock-Netzfehler 2 / 1 / 2; WebKit 7 CSP-Meldungen getrennt |
| `check-patches.mjs` | Patch-/Marker-Prüfung | `done failed 0` |
| `App.jsx` | Zeilenlimit | 1189 Zeilen (< 1200) |

## 4. Robustheit, Offline und Datenschutz

- Die App startet und arbeitet nach dem ersten Laden offline über den Service Worker (`sw.js` mit 155 Precache-Einträgen); die Offline-Suite prüft Laden, Navigation und Kernansichten ohne Netz in allen drei Engines.
- Kein Konto, kein Schlüssel, keine KI-Aufrufe: Planlogik und Fehlerheft-Abstände sind reine lokale Funktionen; alle Daten bleiben in `localStorage`/`sessionStorage`.
- Der Tagesblick-Fokus ist per Lazy Import eingebunden; das Startbundle liegt bei 213,91 kB JS. Der Deploy-Klon lief mit 543/543 Tests und allen drei Builds grün.
- Bekannte Testwerkzeug-Meldungen (WebKit-CSP-Hash-Warnungen des Test-Harness, erwartete Mock-Netzfehler) sind getrennt gezählt und keine App-Fehler; die Live-Probe meldet 0 Konsolenfehler, 0 Seitenfehler und 0 Fremd-Requests.

## 5. Screenshots und PDFs

`docs/screenshots/round28/` enthält **240 Dateien** (231 PNG, 9 PDF):

- `chromium/`, `firefox/`, `webkit/`: je 30 PNG (20 aus der Browser-Suite, 10 R28-Flow-Bilder: `r28-today-focus`, `r28-mistake-round`, `r28-mistake-book`, `r28-exam-path`, `r28-exam-path-same-day`, `r28-today-focus-empty`, `r28-exam-path-empty`, `r28-exam-path-past`, `r28-examsim-setup`, `r28-examsim-result`).
- `contrast/`: 64 PNG (40 aus der R27-Ansichtsprüfung, 24 R28-Kontrastbilder in vier Designs); `tablet/`: 30 PNG (12 Tablet, 18 R28-Mobil-/Tablet-Bilder).
- `offline/`: 21 PNG; `print/`: 27 Dateien (18 PNG, 9 PDF in `chromium/`, `firefox/`, `webkit/`).
- `live/`: 8 PNG der Live-Probe (`live-today-focus`, `live-mistake-round`, `live-mistake-book`, `live-exam-path`, `live-examsim-setup`, `live-examsim-result`, `live-320-today`, `live-320-exam-path`).

## 6. Deploy und Live-Nachweis

- **Deploy:** Erster Code-Commit **`01f1a2a`** „Achtundzwanzigster Durchgang: Lernweg je Klausur, Fehlerheft-Abstände, fokussierter Tagesblick und härterer Prüfungsmodus“ (251 Dateien, 3.231 Einfügungen, 41 Löschungen) im Klon `/c/tmp/daily-deploy25`, Lauf **`51740186599`** **success**. Nachbesserungs-Commit **`6550eac`** „Achtundzwanzigster Durchgang: Nachbesserung für Lernweg-Reihenfolge, Tagesrunde und ehrlichen Blick“ (57 Dateien: 8 Quell-/Testdateien und aktualisierte Screenshots), Lauf **`51744167420`** **success** (543/543 Tests, Builds, Deploy); im Klon vorher `npm test` 543/543 und `npm run build`, `npm run build:web`, `npm run build:app` alle Exit 0.
- **Live-Hashes (nach `6550eac`):** 249 Dateien aus `dist/` gegen `https://phil089669.github.io/daily/` geladen: **247 bytegleich, 0 Fehler**, 2 Service Worker nur in der Precache-Reihenfolge anders (`app/sw.js` 155/155, `sw.js` 65/65, `setsEqual=true`). App-JS `app/assets/index-2xYtrz3p.js` `e0ba61ea…`, App-CSS `app/assets/index-DO9FaZEU.css` `fb2c79c8…`, `app/index.html` `08e6d97f…`, `start/index.html` `3d6f81a4…`; Rohwerte `.dc-tmp/live28-hashes.json`, Log `.dc-tmp/live28-hash.log`.
- **Live-Probe (`.dc-tmp/live28.mjs`, `.dc-tmp/live28-probe.json`, Log `.dc-tmp/live28-probe.log`):** Chromium gegen `https://phil089669.github.io/daily/`, **0 Konsolenfehler, 0 Seitenfehler**; Landing 5 Pläne, 0 Kaufbuttons; Tagesblick „Klausur Alpha“, „Prüfungsfach Alpha · Klassenarbeit · Raum 204“, „Noch 14 Tage“, genau eine Sache „Fehlerheft: Ableitungen“, Knopf „Jetzt üben“ startet die Runde mit „Potenzregel erklären“; Fehlerheft „1 heute fällig · nächste Wiederholung am 26.12.2026 · Abstände 1 / 3 / 7 / 14 Tage“; Lernweg mit 2 Tabs, 14 Tagen, 2 Pausen, 3 Wochenendtagen, 2 Ferientagen, Wiederholungstag am Ende, „Fehlerheft: 2 von 2 offen · 1 heute fällig“; Prüfungsmodus mit 4 Regeln, „Ehrlicher Blick: Was saß, was nicht“, 1 Aufgabe automatisch im Fehlerheft (Abstand 1 Tag); 320 px: 0 Überlauf, 0 abgeschnittene Elemente; 8 Live-PNG unter `docs/screenshots/round28/live/`.
- **Doku-Nachzug:** Dieser Bericht, der DETAIL-Abschnitt und die Live-PNG werden in einem eigenen Commit nachgeschoben und mit `gh run watch --exit-status` geprüft.
