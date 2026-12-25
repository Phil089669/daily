# Runde 31 – Screenshots und Prüfbelege

Stand: 25.12.2026. Alles läuft lokal im Browser, ohne Konto, ohne Schlüssel und ohne KI-Kosten.

## Ordner

- `chromium/`, `firefox/`, `webkit/` – je **26 PNG** der Browser-Suite: Formular hell, laufende Simulation mit Timer/Markierung, Abgeben-Rückfrage, Ergebnis (6/10, Übungsnote 4), Ergebnis nach Neuladen, Fehlerheft mit Erklärung, Resume-Panel, laufende Simulation nach Neuladen, automatische Abgabe bei 0:00, automatische Abgabe bei offener Abgeben- und bei offener Schließen-Rückfrage, dunkles Thema (Formular/laufend/Ergebnis), hoher Kontrast (Formular/laufend/Ergebnis), reduzierte Bewegung, 320 px (Formular/laufend/Ergebnis/Ergebnis unten), Tablet 820 (Formular/laufend/Ergebnis), Tablet 1024 (Formular).
- `offline/` – **15 PNG**: je 5 Offline-Ansichten in drei Engines (Trainer mit 204 Aufgaben und Simulation, laufende Simulation, nach Neuladen offline fortgesetzt, Ergebnis 8/10 = Übungsnote 3, Fehlerheft mit Erklärung).
- `print/` – **15 PNG und 6 PDFs**: je Engine die drei Druckblätter plus Übungsbestand (204) und Prüfungs-Simulation im Druck-Medium; PDFs aus Chromium (3) und Firefox über „Microsoft Print to PDF“ (3); WebKit prüft das Drucklayout ohne nativen PDF-Export (5 PNG, 0 PDF).
- `live/` – **9 PNG** der Live-Probe gegen `https://phil089669.github.io/daily/`: Formular mit Ehrlichkeits-Hinweis, laufende Simulation mit Timer/Markierung, laufende Simulation nach Neuladen (Frage 3), Ergebnis 6/10 = Übungsnote 4, Ergebnis nach Neuladen, Fehlerheft mit Erklärung, automatische Abgabe bei 0:00, 320 px Formular, 320 px laufende Simulation.

## Inhaltliche Belege

- Browser-Suiten: **138/138** Prüfungen je Engine, **26 Ansichten je Engine**, **0 Kontrastfunde, 0 Überläufe, 0 abgeschnittene Elemente, 0 Fehler** (`.dc-tmp/r31-bank-*.json`); inklusive Regression: 0:00 bei offener Abgeben-/Schließen-Rückfrage schließt die Rückfrage, zeigt das Ergebnis und hinterlässt keinen leeren Zustand; ehrlicher Speicherstatus beim Neuladen.
- Offline: **19/19** je Engine, 0 Fehler (`.dc-tmp/r31-offline-*.json`).
- Druck: **37/43/34** Prüfungen (Chromium/Firefox/WebKit), **0 Fehler, 0 Findings**, 6 PDFs (`.dc-tmp/r31-print-*.json`).
- `npm test`: **584/584** Tests, davon 15 neue in `round31.test.mjs`.
- Bestand: **204 Aufgaben** in 3 Fächern und 16 Themen (Mathematik 72, Deutsch 66, Englisch 66); 96 Klasse 9, 108 Klasse 10; 58 leicht, 97 mittel, 49 schwer. Jede Lösung wurde geprüft, jede neue Mathe-Lösung nachgerechnet; Verteilung und Zusage stehen in `docs/PRUEFBERICHT-R31.md`.
- Simulation: 20/45/90 Minuten = 10/20/alle verfügbaren bis 40 Aufgaben; Timer rückwärts, vor/zurück, markieren, keine Lösung/Erklärung vor dem Abgeben, automatische Abgabe bei 0:00; Auswertung mit Punkten, Prozent, Übungsnote 1–6, Zeit pro Aufgabe, Themen „sitzt“/„sitzt noch nicht“, Fehlerheft mit Erklärung und Wiederholung morgen; Neuladen mitten in der Simulation und offline fortgesetzt; Ergebnis-Neuladen ohne doppelte Einträge.
- Dateien unter `docs/screenshots/round31/`: **124 Dateien** (117 PNG, 6 PDF, 1 `BERICHT.md`).
- Live-Nachweis: Deploy-Lauf **51766541745** success (Build `5fe5dc2`); Live-Hashes 251 Dateien, **249 bytegleich, 0 Fehler**, 2 Service Worker nur in der Precache-Reihenfolge anders (`setsEqual=true`, 157/157 und 65/65); App-JS `index-CXk5s9X_.js` MATCH, App-CSS `index-CJK3f-Nc.css` MATCH; Live-Probe **0 Fehler**, Exit 0. Live geprüft: 204 Aufgaben, Simulation genau einmal, Timer rückwärts, Markieren, Neuladen mitten in der Simulation (Frage 3, Timer 1199 → 1197), Abgeben mit Rückfrage (3 offen), Ergebnis 6/10 = 60 % = Übungsnote 4, Fehlerheft mit 1 Eintrag und Erklärung, Neuladen auf dem Ergebnis ohne doppelte Einträge, automatische Abgabe 0:00 mit Übungsnote 6, 320 px einspaltig ohne Überlauf. Die 9 Live-Bilder zeigen den finalen Build.
