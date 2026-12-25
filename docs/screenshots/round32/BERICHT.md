# Runde 32 – Screenshots und Prüfbelege

Stand: 25.12.2026. Alles läuft lokal im Browser, ohne Konto, ohne Schlüssel und ohne KI-Kosten.

## Ordner

- `chromium/`, `firefox/`, `webkit/` – je **20 PNG** der Browser-Suite: Einrichtung hell, Plan hell (Mathematik Klasse 9, 9 Tage), laufende Runde mit Sofort-Feedback, Ergebnis 2/3, Plan nach abgehaktem Tag, Plan nach neuer Simulation (letzte Note 6), Einrichtung mit vorhandener Klausur, Plan aus Klausurdatum, nichts-übrig-Hinweis, kurzer Zeitraum mit sichtbarem Hinweis auf 39 offene Aufgaben, dunkles Thema (Plan/Runde), hoher Kontrast (Plan/Runde), Tablet 820 (Plan/Runde), Tablet 1024 (Plan), 320 px (Plan/Einrichtung/Runde).
- `offline/` – **15 PNG**: je 5 Offline-Ansichten in drei Engines (Trainer mit Lernplan, Simulation und 204 Aufgaben; offline erstellter Plan; Runden-Ergebnis 2/3; Plan mit abgehaktem Tag; Plan nach Neuladen offline).
- `print/` – **18 PNG und 6 PDFs**: je Engine die drei bestehenden Druckblätter plus Übungsbestand (204), Prüfungs-Simulation und Tages-Lernplan im Druck-Medium; PDFs aus Chromium (3) und Firefox über „Microsoft Print to PDF“ (3); WebKit prüft das Drucklayout ohne nativen PDF-Export (6 PNG, 0 PDF).
- `live/` – **9 PNG** der Live-Probe gegen `https://phil089669.github.io/daily/`: Plan (Mathematik Klasse 9), Runden-Ergebnis 2/3, Plan nach Neuladen mit abgehakten Tag, Plan nach Simulation mit Note 6, nichts-übrig-Hinweis, kurzer Zeitraum mit 39 offenen Aufgaben, 320 px Plan, 320 px Einrichtung, 320 px Runde.

## Inhaltliche Belege

- Browser-Suiten: **97/97** Prüfungen je Engine, **20 Ansichten je Engine**, **0 Kontrastfunde, 0 Überläufe, 0 abgeschnittene Elemente, 0 Fehler** (`.dc-tmp/r32-bank-*.json`).
- Offline: **17/17** je Engine, 0 Fehler (`.dc-tmp/r32-offline-*.json`).
- Druck: **44/50/41** Prüfungen (Chromium/Firefox/WebKit), **0 Fehler, 0 Findings**, 6 PDFs (`.dc-tmp/r32-print-*.json`).
- `npm test`: **596/596** Tests, davon 12 neue in `round32.test.mjs`.
- Lernplan: nur Übungsbestand, Trainer-Versuche, Wiederholungen, Fehlerheft und letzte Simulationsnote; keine KI, kein Netz, kein neuer Reiter; höchstens 30 Minuten pro Tag; schwache Themen zuerst und öfter; starke Themen später nur zur Wiederholung; Tag vor der Prüfung ohne neue Themen; Pausen sichtbar; Abhaken und Neuberechnung nach Fehlern/Simulation; nichts-übrig-Hinweis; offene Aufgaben bei kurzer Frist sichtbar; Warnung beim Zurücksetzen erledigter Tage.
- Dateien unter `docs/screenshots/round32/`: **109 Dateien** (102 PNG, 6 PDF, 1 `BERICHT.md`).
- Live-Nachweis: Deploy-Lauf **51773110425** success (Commit `b93bd62`), Doku-Nachzug Commit **57a6c48** mit Deploy-Lauf **51773569086** success; Live-Hashes 251 Dateien, **249 bytegleich, 0 Fehler**, 2 Service Worker nur in der Precache-Reihenfolge anders (`setsEqual=true`, 157/157 und 65/65); App-JS `index-D_TLhe8u.js` MATCH, App-CSS `index-BWEOoDc3.css` MATCH; Live-Probe **0 Fehler**, Exit 0. Live geprüft: Plan mit 9 Tagen und 3 Pausen, Runde 2/3 mit Sofort-Feedback, Abhaken und Neuberechnung nach Fehler, Neuladen ohne doppelte Einträge, letzte Simulationsnote 6 im Plan, nichts-übrig-Hinweis, sichtbarer Hinweis auf 39 offene Aufgaben bei kurzer Frist, 320 px einspaltig ohne Überlauf. Die 9 Live-Bilder zeigen den finalen Build.
