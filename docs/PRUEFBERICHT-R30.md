# Prüfbericht Runde 30 – Übungsbestand für Dayclear

**Prüfdatum:** 25.12.2026 · **Gegenstand:** öffentliche Dayclear-App (`app/`, Build `http://127.0.0.1:4175/daily/app/`) · **Auftrag:** eigener Übungsbestand ohne KI und ohne Konto, eingebunden in Prüfungstrainer und Fehlerheft.

## 1. Aufgabenbestand: Anzahl je Fach und Thema

Der Bestand liegt als JSON in `src/data/uebungen/` und umfasst **96 Aufgaben** für Klasse 9 und 10. Jede Aufgabe hat Frage, vier Antwortmöglichkeiten, genau eine richtige Antwort, kurze Erklärung in einfacher Sprache, Fach, Thema und Schwierigkeit. Mathe-Aufgaben beginnen die Erklärung mit „Rechenweg:“ und zeigen die Schritte mit „→“.

| Fach | Thema | Aufgaben |
| --- | --- | ---: |
| Mathematik (36) | Lineare Gleichungen | 6 |
| Mathematik | Quadratische Funktionen | 8 |
| Mathematik | Satz des Pythagoras | 6 |
| Mathematik | Prozent- und Zinsrechnung | 6 |
| Mathematik | Wahrscheinlichkeit | 4 |
| Mathematik | Trigonometrie | 4 |
| Mathematik | Lineare Funktionen | 2 |
| Deutsch (30) | Rechtschreibung & Zeichensetzung | 8 |
| Deutsch | Grammatik & Satzglieder | 8 |
| Deutsch | Wortschatz & Stil | 7 |
| Deutsch | Leseverstehen & Texte | 7 |
| Englisch (30) | Tenses | 8 |
| Englisch | Questions & Conditionals | 3 |
| Englisch | Passive & Reported Speech | 3 |
| Englisch | Vocabulary | 8 |
| Englisch | Reading & Everyday English | 8 |
| **Gesamt** | **16 Themen in 3 Fächern** | **96** |

Weitere Verteilung: **42 Aufgaben Klasse 9**, **54 Aufgaben Klasse 10**; **29 leicht**, **47 mittel**, **20 schwer**. Englisch-Aufgaben sind in englischer Sprache formuliert, die Erklärungen sind auf Deutsch in einfacher Sprache.

## 2. Zusage: Jede Lösung wurde geprüft

**Jede der 96 Lösungen wurde vor der Aufnahme geprüft.** Die 36 Mathe-Aufgaben wurden nachgerechnet (jede mit Rechenweg in der Erklärung und Probe bzw. Gegenprobe), die 30 Deutsch- und 30 Englisch-Aufgaben wurden fachlich geprüft (Rechtschreibung, Zeichensetzung, Grammatik, Wortschatz, Leseverstehen, indirekte Rede). Nichts, was nicht sicher belegbar war, ist in den Bestand aufgenommen.

Zusätzlich prüfen die automatischen Tests jede Aufgabe mechanisch:

- gültige JSON-Struktur und alle Pflichtfelder, Klasse 9 oder 10, Fach und Schwierigkeit erlaubt,
- genau vier unterschiedliche Antwortmöglichkeiten und ein gültiger Lösungsindex von 0 bis 3 (also genau eine markierte richtige Antwort),
- keine doppelten IDs, keine doppelten Fragen,
- Mathe-Erklärungen mit „Rechenweg:“ und Rechenweg-Schritten „→“,
- feste Verteilung je Fach und Thema (die Tabelle oben ist im Test hinterlegt).

Bei der Prüfung gefundene und behobene Datenfehler: drei zu allgemeine Fragetexte („Welche Schreibung ist richtig?“, „Welcher Satz ist richtig?“) waren mehrfach identisch und wurden auf den jeweiligen Satz zugeschnitten; bei `ma10-trig-03` fehlte der Rechenweg-Pfeil und wurde ergänzt; die Reported-Speech-Fragen `en10-gram-04` und `en10-gram-05` nennen jetzt ausdrücklich die Zeitverschiebung (Backshift), damit die Lösung eindeutig ist; die Probe bei `ma9-pyth-03` rechnet die Höhe auf die Hypotenuse nun ausdrücklich nach.

## 3. Was neu ist

- **Daten:** `src/data/uebungen/mathematik.json` (36), `deutsch.json` (30), `englisch.json` (30).
- **Logik:** `app/src/uebungen.js` – Validierung, Filter, Themenliste, Fällig-Erkennung, gemischte Runden (höchstens 10 Aufgaben, Fächer abwechselnd), Bewertung, MC-Trainer-Aufgaben, Fehlerheft-Gruppen und Wiederholungs-Einträge.
- **Oberfläche:** `app/src/PublicExerciseBank.jsx`, eingebunden über `app/publicViewPatch.js` in `LearnTrainer.jsx`. Sie erscheint im bestehenden Prüfungstrainer – **ohne neuen Reiter**, sowohl ohne eigenes Fach als auch mit eigenen Fächern.
- **Auswahl:** Filter nach Fach, Thema und Schwierigkeit („Alle …“ möglich), Trefferzahl, Zurücksetzen, Vorschau aller passenden Fragen ohne Lösungen, Startknopf. Ohne Fach- oder Themenfilter wechseln sich Mathematik, Deutsch und Englisch in der Runde ab.
- **Runde:** eine Frage nach der anderen, Auswahl A–D, sofortiges Feedback mit richtiger Antwort und Erklärung, Fortschrittsbalken, Ergebnisübersicht mit allen falschen Aufgaben samt Lösung und Erklärung.
- **Speichern und Wiederholung:** Ergebnisse werden als Trainer-Versuche gespeichert (MC-Felder `type`, `options`, `correctIndex` und Erklärung bleiben erhalten). Pro Fach und Thema plant die vorhandene `updateTrainerReviews`-Logik die Wiederholung nach 1, 3 und 7 Tagen (starke Wiederholung ≥ 67 % steigt auf, schwache fällt auf 1 Tag zurück). Fällige Themen erscheinen im Bestand als Hinweis „… zur Wiederholung fällig“ mit Knopf „Fällig üben“; die fällige Runde nutzt dieselbe Wiederholungsplanung.
- **Fehlerheft:** Falsche Antworten landen direkt als MC-Eintrag im bestehenden Fehlerheft (Optionen, richtige Antwort, Erklärung, Fachname). Die Details zeigen jetzt zusätzlich die Erklärung. Die vorhandene Fehlerheft-Wiederholung (1/3/7/14 Tage) und die MC-Praxisrunde bleiben unverändert nutzbar. Fachnamen für die Bank-IDs werden auch ohne eigene Fächer erkannt (`Mathematik`, `Deutsch`, `Englisch`).
- **Ohne KI, ohne Konto, offline:** die Bank ruft keine KI-API und kein Netz auf; sie funktioniert nach dem ersten Laden aus dem Service-Worker-Cache auch offline.
- **Hinweis im Leerzustand:** „Noch kein eigenes Fach“ erklärt jetzt, dass eigene Fächer jederzeit möglich sind und der Übungsbestand sofort läuft.

## 4. Prüfläufe (finaler Build)

| Lauf | Umfang | Ergebnis |
| --- | --- | --- |
| `npm test` | **569 Tests**, davon **15 neue** in `round30.test.mjs` | **569/569 bestanden**, 0 Fehler |
| Browser-Suite (`r30-bank.mjs`) | je **110 Prüfungen**, 23 Ansichten | **Chromium 110/110, Firefox 110/110, WebKit 110/110**; 0 Kontrastfunde, 0 Überläufe, 0 abgeschnittene Elemente, 0 Konsolen-/Seitenfehler |
| Kontrast (in der Browser-Suite) | 23 Ansichten je Engine: hell, dunkel, hoher Kontrast, 320 px, Tablet, Dialoge, Ergebnis, Fehlerheft | **0 Findings** je Engine |
| Tablet | 820 × 1180 (3 Filterspalten, Runde, Vorschau) und 1024 × 768 | **0 Überläufe, 0 abgeschnittene Elemente** |
| 320 px | Bestand, Vorschau, Filter, Runde, Feedback, Ergebnis, dunkles Thema | **0 Überläufe, 0 abgeschnittene Elemente**, alle Knöpfe sichtbar |
| Offline (`r30-offline.mjs`) | je **16 Prüfungen** | **16/16** in Chromium, Firefox und WebKit; 0 Fehler |
| Druck (`r30-print.mjs`) | Chromium 32, Firefox 38, WebKit 29 Prüfungen; Druckblätter plus Übungsbestand im Druck-Medium | **0 Fehler, 0 Findings**; PDFs: Chromium 3, Firefox 3 (echter Systemdruck), WebKit 0 (kein nativer PDF-Export, Layout geprüft) |
| `check-patches.mjs` | Patch-/Marker-Prüfung | `done failed 0` |
| `App.jsx` | Zeilenlimit | **1189 Zeilen** (< 1200) |
| `node app/scripts/split-dayclear-css.mjs` + `npm run build:app` | Build | Exit 0 |

**Build (Workspace):** JS `index-DQyBXum9.js` 214.230 B (69.748 B gzip), CSS `index-DVoq24ex.css` 283.753 B (49.080 B gzip), `sw.js` 9.582 B (3.190 B gzip), **157 Precache-Einträge** (7.292,76 KiB).

**Browser-Suite im Detail:** Ohne eigene Fächer erscheinen Leerzustand-Hinweis und Bestand mit 96 Aufgaben, 3 Fächern, 16 Themen. Filter (Mathematik 36, Lineare Gleichungen 6, Deutsch 30, Deutsch + schwer 7, Thema Tenses 8, Fachwechsel setzt unpassendes Thema zurück) stimmen mit dem Bestand. Die gemischte Runde hatte 10 Fragen aus allen drei Fächern, abwechselnd richtig/falsch; jede Rückmeldung zeigte richtige Antwort und Erklärung, die richtige bzw. falsche Option war markiert. Gespeichert wurden 10 MC-Versuche (5 richtig, 5 falsch), 3 Themen-Wiederholungen mit Fälligkeit am Folgetag und 5 MC-Fehlerheft-Einträge mit Erklärung. „Zum Fehlerheft“ öffnet die 5 offenen Einträge; Musterlösung und Erklärung sind sichtbar. Nach Neuladen bleiben Versuche und Wiederholung erhalten. Fällige Runde (14 fällige Aufgaben aus zwei Themen, 10 gestartet): 10/10 richtig, danach Stufe 2 mit Fälligkeit in 3 Tagen, nicht fällige Wiederholung unverändert, keine neuen Fehlerheft-Einträge. Mit eigenem Fach bleibt der normale Prüfungstrainer sichtbar, der Bestand erscheint genau einmal davor. Abbrechen fragt nach und speichert nichts.

## 5. Grenzen der Prüfung

- Die fachliche Prüfung der 96 Lösungen wurde in dieser Runde selbst vorgenommen; eine unabhängige Lehrkraft hat den Bestand nicht gegengelesen. Die automatischen Tests sichern Struktur und Eindeutigkeit, nicht die fachliche Wahrheit.
- Die Bank führt eigene Fach-IDs (`bank-mathematik`, `bank-deutsch`, `bank-englisch`). Ergebnisse erscheinen deshalb im Übungsbestand (Fällig-Hinweis, Runde, Ergebnis) und im Fehlerheft, aber nicht im Fortschrittsbericht eines selbst angelegten Schulfachs. Das ist bewusst getrennt, damit Zahlen nicht vermischt werden.
- Geprüft auf Windows mit Chromium, Firefox und WebKit (Playwright) sowie 320/820/1024/1280 px; kein echtes Handy, kein Screenreader, keine weiteren Browser.
- Der Drucklauf prüft die vorhandenen Druckblätter (Tagesplan, Wochenplan, Prüfungsplan) und zusätzlich den Übungsbestand im Druck-Medium. WebKit liefert in Playwright keinen nativen PDF-Export; dort wurde das Drucklayout als A4-Screenshot geprüft.
- Es gab keine echten KI-Anfragen und keine Schlüssel; die Bank braucht beides nicht. Der Live-Nachweis läuft wie in Runde 29 mit einer Browserprobe gegen die veröffentlichte Seite.

## 6. Deploy und Live-Nachweis

Wird nach dem Push mit den echten Commit-IDs, Deploy-Läufen, Live-Hashes und der Live-Probe ergänzt.
