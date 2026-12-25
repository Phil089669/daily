# Runde 30 – Screenshots und Prüfbelege

Stand: 25.12.2026. Alles läuft lokal im Browser, ohne Konto, ohne Schlüssel und ohne KI-Kosten.

## Ordner

- `chromium/`, `firefox/`, `webkit/` – je **23 PNG** der Browser-Suite: leerer Prüfungstrainer hell und dunkel, Vorschau, Filter, Runde mit Feedback, Ergebnis, Fehlerheft mit Erklärung, Fällig-Hinweis, fällige Runde, normaler Trainer mit eigenem Fach, hoher Kontrast/reduzierte Bewegung, 320 px hell/dunkel, Tablet hoch/quer, Abbrechen mit Rückfrage.
- `offline/` – **12 PNG**: je 4 Offline-Ansichten in drei Engines (Bestand, Feedback, Ergebnis, Fehlerheft).
- `print/` – **12 PNG und 6 PDFs**: je Engine die drei Druckblätter plus der Übungsbestand im Druck-Medium; PDFs aus Chromium (3) und Firefox über „Microsoft Print to PDF“ (3); WebKit prüft das Drucklayout ohne nativen PDF-Export.
- `live/` – **8 PNG** der Live-Probe gegen `https://phil089669.github.io/daily/`: Übersicht (96/3/16, Leerzustand-Hinweis), Filter, Feedback, Ergebnis 5/10, Fehlerheft mit Erklärung, 320 px mit Fällig-Hinweis, 320 px fällige Runde, eigene Fächer.

## Inhaltliche Belege

- Browser-Suiten: **110/110** Prüfungen je Engine, **23 Ansichten je Engine**, **0 Kontrastfunde, 0 Überläufe, 0 abgeschnittene Elemente, 0 Fehler** (`.dc-tmp/r30-bank-*.json`).
- Offline: **16/16** je Engine, 0 Fehler (`.dc-tmp/r30-offline-*.json`).
- Druck: **32/38/29** Prüfungen (Chromium/Firefox/WebKit), **0 Fehler, 0 Findings**, 6 PDFs (`.dc-tmp/r30-print-*.json`).
- `npm test`: **569/569** Tests, davon 15 neue in `round30.test.mjs`.
- Bestand: **96 Aufgaben** in 3 Fächern und 16 Themen (Mathematik 36, Deutsch 30, Englisch 30). Jede Lösung wurde geprüft; die Verteilung und die Zusage stehen in `docs/PRUEFBERICHT-R30.md`.
- Dateien unter `docs/screenshots/round30/`: **108 Dateien** (101 PNG, 6 PDF, 1 `BERICHT.md`); Details und Grenzen im Prüfbericht.
- Live-Nachweis: Deploy-Lauf **51758657655** success; Live-Hashes 251 Dateien, **249 bytegleich, 0 Fehler**, 2 Service Worker nur in der Precache-Reihenfolge anders (`setsEqual=true`); Live-Probe **0 Fehler**, Exit 0.
