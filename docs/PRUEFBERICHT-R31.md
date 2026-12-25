# Prüfbericht Runde 31 – Übungsbestand und Prüfungs-Simulation für Dayclear

**Prüfdatum:** 25.12.2026 · **Gegenstand:** öffentliche Dayclear-App (`app/`, Build `http://127.0.0.1:4175/daily/app/`) · **Auftrag:** Übungsbestand auf mindestens 200 Aufgaben ausbauen und eine Prüfungs-Simulation im bestehenden Prüfungstrainer einbauen, ohne neuen Reiter und ohne KI-Kosten.

## 1. Aufgabenbestand: Anzahl je Fach, Thema, Klasse und Schwierigkeit

Der Bestand liegt als JSON in `src/data/uebungen/` und umfasst **204 Aufgaben** in denselben drei Fächern und 16 Themen wie in Runde 30. Jede Aufgabe hat Frage, vier Antwortmöglichkeiten, genau eine richtige Antwort, eine Erklärung in einfacher Sprache, Fach, Thema, Klasse (9 oder 10) und Schwierigkeit (leicht, mittel, schwer). Mathe-Aufgaben beginnen die Erklärung mit „Rechenweg:“ und zeigen die Schritte mit „→“.

**Neu in Runde 31:** **108 Aufgaben** (je 36 in Mathematik, Deutsch und Englisch); der bisherige Bestand von 96 Aufgaben bleibt unverändert erhalten.

| Fach | Gesamt | Klasse 9 | Klasse 10 | leicht | mittel | schwer | neu in R31 |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| Mathematik | 72 | 36 | 36 | 22 | 34 | 16 | 36 |
| Deutsch | 66 | 32 | 34 | 16 | 33 | 17 | 36 |
| Englisch | 66 | 28 | 38 | 20 | 30 | 16 | 36 |
| **Gesamt** | **204** | **96** | **108** | **58** | **97** | **49** | **108** |

**Verteilung je Thema, Klasse und Schwierigkeit:**

| Fach | Thema | Gesamt | K9 | K10 | leicht | mittel | schwer |
| --- | --- | ---: | ---: | ---: | ---: | ---: | ---: |
| Mathematik | Lineare Gleichungen | 12 | 8 | 4 | 4 | 5 | 3 |
| Mathematik | Quadratische Funktionen | 16 | 7 | 9 | 4 | 8 | 4 |
| Mathematik | Satz des Pythagoras | 12 | 7 | 5 | 3 | 6 | 3 |
| Mathematik | Prozent- und Zinsrechnung | 12 | 6 | 6 | 4 | 6 | 2 |
| Mathematik | Wahrscheinlichkeit | 8 | 4 | 4 | 3 | 3 | 2 |
| Mathematik | Trigonometrie | 8 | 0 | 8 | 2 | 4 | 2 |
| Mathematik | Lineare Funktionen | 4 | 4 | 0 | 2 | 2 | 0 |
| Deutsch | Rechtschreibung & Zeichensetzung | 18 | 9 | 9 | 4 | 9 | 5 |
| Deutsch | Grammatik & Satzglieder | 18 | 9 | 9 | 4 | 9 | 5 |
| Deutsch | Wortschatz & Stil | 15 | 7 | 8 | 4 | 8 | 3 |
| Deutsch | Leseverstehen & Texte | 15 | 7 | 8 | 4 | 7 | 4 |
| Englisch | Tenses | 18 | 8 | 10 | 6 | 9 | 3 |
| Englisch | Questions & Conditionals | 8 | 4 | 4 | 3 | 4 | 1 |
| Englisch | Passive & Reported Speech | 8 | 0 | 8 | 1 | 4 | 3 |
| Englisch | Vocabulary | 16 | 8 | 8 | 6 | 6 | 4 |
| Englisch | Reading & Everyday English | 16 | 8 | 8 | 4 | 7 | 5 |
| **Gesamt** | **16 Themen in 3 Fächern** | **204** | **96** | **108** | **58** | **97** | **49** |

Alle Zahlen sind im neuen Test `server/tests/round31.test.mjs` fest hinterlegt; der bestehende R30-Test wurde auf den neuen Bestand (204 Aufgaben) angepasst.

## 2. Zusage: Jede Lösung wurde geprüft

**Jede der 108 neuen Lösungen wurde vor der Aufnahme geprüft; jede neue Mathe-Lösung wurde zusätzlich unabhängig nachgerechnet.**

- **Mathematik (36 neue Aufgaben):** Jede Aufgabe wurde per Formel/Rechnung nachgerechnet und die markierte Antwort mit dem Rechenweg in der Erklärung abgeglichen. Zusätzlich enthält `round31.test.mjs` eine unabhängige Erwartungstabelle für alle 36 neuen Mathe-Aufgaben (`NEW_MATH_ANSWERS`) und vergleicht sie mit der jeweils als richtig markierten Antwort. Die 36 alten Mathe-Aufgaben bleiben im Bestand und werden vom bestehenden R30-Test weiter auf Rechenweg und Schritte geprüft; zusammen 72 Mathe-Aufgaben mit „Rechenweg:“ und „→“.
- **Deutsch (36 neue Aufgaben):** Rechtschreibung, Zeichensetzung, Grammatik/Satzglieder, Wortschatz, Stil und Leseverstehen wurden fachlich geprüft; die Erklärungen wurden auf einfache, eindeutige Sprache und korrekte Lösung abgeglichen.
- **Englisch (36 neue Aufgaben):** Tenses, Questions & Conditionals, Passive & Reported Speech, Vocabulary und Reading & Everyday English wurden fachlich geprüft; Erklärungen auf Deutsch, Aufgaben auf Englisch, jeweils genau eine eindeutige Lösung.
- **Keine doppelte Aufgabe:** IDs sind eindeutig; die normalisierten Fragetexte sind alle verschieden. Jede Aufgabe hat vier unterschiedliche Antwortmöglichkeiten und genau einen Lösungsindex von 0 bis 3.
- **Struktur:** Jede Aufgabe hat Pflichtfelder, Fach, Klasse 9 oder 10, eines der 16 Themen und eine erlaubte Schwierigkeit; ID-Präfix und Klasse stimmen überein; Erklärungen haben mindestens 20 Zeichen; keine Werbe- oder Garantiefloskeln in Fragen, Erklärungen oder Oberfläche.
- **Gefundener und behobener Logikfehler:** Beim Testen fiel auf, dass `applyExamAnswer` den Wert `null` als Antwortindex 0 angenommen hätte. Die Funktion akzeptiert jetzt nur noch echte Indizes 0–3 (Zahl oder Ziffernstring); `null`, leere Strings, Wahrheitswerte und andere Werte werden abgewiesen. Der Test deckt diesen Fall ab.

**Ehrliche Einordnung:** Die fachliche Prüfung wurde in dieser Runde selbst vorgenommen; eine unabhängige Lehrkraft hat die 108 neuen Aufgaben nicht gegengelesen. Die automatischen Tests sichern Struktur, Eindeutigkeit und bei Mathe die nachgerechneten Werte, nicht die fachliche Wahrheit aller Deutungen. Nichts, was nicht sicher belegbar war, wurde aufgenommen.

## 3. Was neu ist

- **Daten:** `mathematik.json` 72, `deutsch.json` 66, `englisch.json` 66 Aufgaben (204 gesamt); 16 Themen unverändert.
- **Simulationslogik:** `app/src/pruefung.js` – reine Funktionen ohne DOM:
  - feste, deterministische Aufgabenauswahl: 20 Minuten = 10 Aufgaben, 45 Minuten = 20 Aufgaben, 90 Minuten = alle verfügbaren Aufgaben des Fachs/der Klasse bis höchstens 40; Themen wechseln sich ab, je Thema zuerst leichter, dann schwerer; keine Aufgabe doppelt;
  - Timer: Deadline = Start + Zeit, Restzeit und Laufzeit werden aus der festen Deadline berechnet, Format `MM:SS` bzw. `H:MM:SS`;
  - Antworten (0–3), Markierungen, Blättern mit Begrenzung; Abgeben manuell oder automatisch bei 0:00;
  - Notenschlüssel: **1 ab 92 %, 2 ab 81 %, 3 ab 67 %, 4 ab 50 %, 5 ab 30 %, 6 darunter**; Note und Prozent werden auf die erreichten Punkte dieser Aufgaben bezogen;
  - Auswertung: Punkte, Prozent, Note, Gesamtzeit und Ø-Zeit pro Aufgabe, Themen mit „sitzt“/„sitzt noch nicht“ (ab 67 % richtig), falsche und offene Aufgaben, richtige Aufgaben;
  - Speicherung der laufenden Simulation unter `dayclear.examSim.v1` (separater localStorage-Schlüssel), Validierung beschädigter oder manipulierter Daten, automatische Abgabe einer abgelaufenen gespeicherten Simulation;
  - Ergebnisse werden über die vorhandene `gradeExerciseRound`-Logik in Trainer-Versuche, Wiederholungen (1/3/7 Tage, stark ≥ 67 %) und MC-Aufgaben fürs Fehlerheft überführt.
- **Oberfläche:** `app/src/PublicExamSim.jsx`, eingebunden über `app/publicViewPatch.js` im bestehenden `LearnTrainer.jsx` – **kein neuer Reiter**, sowohl im Leerzustand („Noch kein eigenes Fach“) als auch bei eigenen Fächern.
  - Start mit **Fach** (Mathematik, Deutsch, Englisch), **Klasse** (9, 10) und **Zeit** (20, 45, 90 Minuten), dazu eine ehrliche Startinfo („X Aufgaben verfügbar · diese Simulation nutzt Y Aufgaben“).
  - Laufende Simulation im Dialog: sichtbarer **Rückwärts-Timer**, Fortschritt, **Fragenübersicht** zum Springen, **Zurück/Weiter**, **Fragen markieren**, Antwort A–D mit Auswahlzustand. **Keine Lösung und keine Erklärung während der Simulation** – auch keine Richtig/Falsch-Markierung; der Hinweis „Keine Lösung und keine Erklärung während der Simulation.“ steht dabei.
  - **Abgeben** mit Rückfrage; die Rückfrage nennt ausdrücklich, wie viele Aufgaben noch offen sind. Bei 0:00 wird automatisch abgegeben und das Ergebnis klar als „Zeit abgelaufen – automatisch abgegeben“ gekennzeichnet.
  - **Ergebnis:** Punkte, Prozent, **Übungsnote 1–6** mit vollem Punkteschlüssel, Zeit insgesamt und Ø pro Aufgabe, Themen „sitzt“/„sitzt noch nicht“, falsche/offene Aufgaben mit eigener Antwort, richtiger Lösung und Erklärung, aufklappbare richtige Aufgaben, Speicherhinweis mit nächster Wiederholung.
  - **Ehrlichkeit:** Im Formular und im Ergebnis steht klar: Die Note ist eine **Übungsnote auf genau diese Aufgaben**, sie ist **keine Vorhersage für die Abschlussprüfung**. Kein „garantiert bestehen“, kein Werbeversprechen.
  - **Fehlerheft:** Falsch beantwortete Aufgaben landen mit Optionen, richtiger Antwort und Erklärung als MC-Einträge im bestehenden Fehlerheft; nicht beantwortete Aufgaben werden im Ergebnis als offen gezeigt, zählen als 0 Punkte, werden aber **nicht** ins Fehlerheft übernommen – das steht so auch im Speicherhinweis. Die vorhandene Fehlerheft-Wiederholung bleibt nutzbar.
  - **Speichern/Neuladen/Abbruch:** Laufende Simulation wird bei jeder Antwort, Markierung und beim Blättern gespeichert; nach Neuladen öffnet sie automatisch wieder an derselben Frage mit denselben Antworten, Markierungen und weiterlaufendem Timer. Schließen per X lässt sie mit weiterlaufender Zeit gespeichert (Fortsetzen-Panel). Abbrechen löscht sie erst nach Rückfrage. Eine abgeschlossene Simulation bleibt bis „Fertig“/„Zum Fehlerheft“ gespeichert; Neuladen auf dem Ergebnis erzeugt keine doppelten Versuche oder Fehlerheft-Einträge. Der Speicherstatus wird beim Neuladen aus dem Store geprüft: Nur wenn die Versuche dieses Laufs wirklich gespeichert sind, steht „Ergebnis gespeichert“; sonst erscheint ehrlich „Ergebnis nicht gespeichert (Speicher nicht verfügbar)“.
  - **Rückfragen und 0:00:** Die Rückfragen („Abgeben“, „Schließen“, „Abbrechen“) werden innerhalb der Simulation verwaltet. Läuft die Zeit während einer offenen Rückfrage ab, wird automatisch abgegeben und die Rückfrage schließt sich; das Ergebnis bleibt sichtbar und die Karte ist danach bedienbar (kein leerer Zustand, kein Dialog über dem Ergebnis).
  - **Offline:** keine KI-, `fetch`- oder Netzaufrufe; nach dem ersten Laden läuft die Simulation aus dem Service-Worker-Cache weiter, auch mit Verbindungsabbruch und Neuladen offline.
- **CSS:** R31-Block in `app/src/publicPolish.css` (Karte, Formular, Resume-Panel, Dialog, Timer, Fragenübersicht, Optionen, Ergebnis, Themen, Fehlerliste, 320 px, Tablet, Dunkel, Hoher Kontrast, reduzierte Bewegung); danach `node app/scripts/split-dayclear-css.mjs` und `npm run build:app`; `app/src/App.jsx` bleibt mit **1189 Zeilen** unter 1200.
- **Tests:** `server/tests/round31.test.mjs` mit 15 Tests (Daten/Verteilung/keine Duplikate, unabhängige Mathe-Nachrechnung, feste Auswahl, Timer, Antworten/Markieren/Blättern, Neuladen mitten in der Simulation, automatische Abgabe bei abgelaufener Deadline, ehrlicher Speicherstatus beim Neuladen, Notenschlüssel-Grenzen, Auswertung mit Punkten/Note/Zeit/Themen, Fehlerheft mit/ohne offene Aufgaben, Notenbildung 1–6, ungültige Starts/Speicherschutz, Einbindung ohne neuen Reiter und ohne KI); `server/tests/round30.test.mjs` auf 204 Aufgaben aktualisiert; `package.json` um `round31.test.mjs` erweitert.

## 4. Prüfläufe (finaler Build)

| Lauf | Umfang | Ergebnis |
| --- | --- | --- |
| `npm test` | **584 Tests**, davon **15 neue** in `round31.test.mjs` | **584/584 bestanden**, 0 Fehler |
| Browser-Suite (`r31-bank.mjs`) | je **138 Prüfungen**, 26 Ansichten | **Chromium 138/138, Firefox 138/138, WebKit 138/138** = 414 Prüfungen; 0 Kontrastfunde, 0 Überläufe, 0 abgeschnittene Elemente, 0 Konsolen-/Seitenfehler |
| Kontrast (in der Browser-Suite) | 26 Ansichten je Engine: hell, dunkel, hoher Kontrast, reduzierte Bewegung, 320 px, Tablet 820/1024, Formular, laufende Simulation, Rückfrage, Ergebnis, Fehlerheft, Auto-Abgabe bei offener Rückfrage | **0 Findings** je Engine |
| Tablet | 820 × 1180 (3 Spalten im Formular, laufende Simulation, Ergebnis) und 1024 × 768 | **0 Überläufe, 0 abgeschnittene Elemente** |
| 320 px | Formular, laufende Simulation, Ergebnis oben und unten gescrollt | **0 Überläufe, 0 abgeschnittene Elemente**, alle Knöpfe in der Breite |
| Offline (`r31-offline.mjs`) | je **19 Prüfungen** | **Chromium 19/19, Firefox 19/19, WebKit 19/19** = 57 Prüfungen; 0 Fehler |
| Druck (`r31-print.mjs`) | Chromium 37, Firefox 43, WebKit 34 Prüfungen; drei Druckblätter plus Übungsbestand und Prüfungs-Simulation im Druck-Medium | **0 Fehler, 0 Findings**; PDFs: Chromium 3, Firefox 3 (echter Systemdruck), WebKit 0 (kein nativer PDF-Export, Layout als A4-Screenshot geprüft) |
| `check-patches.mjs` | Patch-/Marker-Prüfung | `done failed 0` |
| `App.jsx` | Zeilenlimit | **1189 Zeilen** (< 1200) |
| `split-dayclear-css.mjs` + `npm run build:app` | Build | Exit 0 |

**Build (Workspace):** JS `index-CXk5s9X_.js` 214.239 B (69.750 B gzip), CSS `index-CJK3f-Nc.css` 300.809 B (50.603 B gzip), `sw.js` 9.582 B (3.186 B gzip), **157 Precache-Einträge** (7.384,34 KiB).

**Unit-Tests im Detail (`round31.test.mjs`, 15/15):** Bestand 204 mit voller Verteilung; keine doppelten Aufgaben/Floskeln; 36 neue Mathe-Lösungen unabhängig nachgerechnet; feste Auswahl (10/20/alle bis 40, Fach/Klasse gebunden, Themen abwechselnd, leichter vor schwerer); Timerformat und Rückwärtslauf bis 0:00; Antwort/Markieren/Blättern; Neuladen mit Memory-Storage inklusive beschädigter/fehlender Daten und Speicherschutz; automatische Abgabe bei abgelaufener Deadline; ehrlicher Speicherstatus (nur volle Versuche dieses Laufs zählen als gespeichert); Notenschlüssel-Grenzen (92/81/67/50/30); Auswertung 6/10 = 60 % = Übungsnote 4 mit Zeit 12:00/Ø 1:12 und Themen; Fehlerheft nur für falsch beantwortete MC-Aufgaben mit Erklärung; Notenbildung 1–6 über ganze Simulationen; Einbindung ohne neuen Reiter, ohne KI/fetch/Inline-Styles und mit Ehrlichkeits-Text.

**Browser-Suite im Detail (`r31-bank.mjs`, 138/138 je Engine):** Ohne neues Fach ist die Simulation im bestehenden Prüfungstrainer sichtbar; Fach/Klasse/Zeit-Auswahl (3/2/3 Optionen), ehrliche Startinfo (Mathematik Klasse 10, 45 Min.: 36 verfügbar, 20 genutzt; Englisch Klasse 9, 20 Min.: 28 verfügbar, 10 genutzt) und Ehrlichkeits-Hinweis. Laufende Simulation Englisch Klasse 9, 20 Min.: Timer `20:00 → 19:59` rückwärts, 10 Aufgaben, 4 Optionen, **keine Erklärung/Lösung/Richtig-Falsch-Markierung**, Frage 1 markiert, Weiter/Zurück mit erhaltener Antwort, Sprung per Fragenübersicht zu Frage 5 und zurück, Fragen 3–10 beantwortet (6 richtig, 2 falsch, 2 offen), Fortschritt „8 von 10 beantwortet · 2 markiert“, Timer läuft weiter. Abgeben-Rückfrage nennt „2 Aufgaben sind noch unbeantwortet“; Abbrechen der Rückfrage lässt die Simulation laufen; Bestätigen führt zum Ergebnis **6/10 = 60 % = Übungsnote 4** mit Punkteschlüssel, Zeit und Ø-Zeit pro Aufgabe, Themen (Tenses und Questions & Conditionals „sitzt“, Vocabulary und Reading & Everyday English „sitzt noch nicht“), 4 falsche/offene Zeilen mit Erklärung und richtiger Lösung, 6 richtige Aufgaben aufklappbar, Speicherhinweis mit Wiederholung am 26.12.2026 und Fehlerheft-Hinweis. Gespeichert: 10 Trainer-Versuche (6 richtig, 4 nicht richtig) mit MC-Feldern/Erklärung, 4 Themen-Wiederholungen (Stufe 1, fällig 26.12.2026), 2 MC-Fehlerheft-Einträge mit Erklärung (nur die 2 falsch beantworteten; die 2 offenen nicht). Neuladen auf dem Ergebnis zeigt denselben Stand, weiterhin 10 Versuche und 2 Einträge; „Zum Fehlerheft“ öffnet 2 offene Einträge und leert den Simulationsschlüssel, Musterlösung und Erklärung sind sichtbar. Schließen per X → Resume-Panel mit weiterlaufendem Timer; Fortsetzen öffnet Frage 3 mit erhaltenen Antworten/Markierung; Neuladen mitten in der Simulation setzt sie mit Hinweis fort, gleicher Frage, erhaltenen Antworten/Markierung und kleinerem Timer; Abbrechen mit Rückfrage löscht ohne Versuche. Automatische Abgabe: gespeicherte Simulation mit Deadline ~2,2 s vor dem Laden; Ergebnis erscheint automatisch mit Hinweis „Zeit abgelaufen – automatisch abgegeben“, 0/10, 0 %, Übungsnote 6, 20:00 Gesamtzeit, 10 Versuche, 0 Fehlerheft-Einträge. Dunkel, hoher Kontrast und reduzierte Bewegung (0 s Übergänge an Antworten) geprüft; 320 px einspaltiges Formular, laufende Simulation, Ergebnis oben und unten gescrollt; Tablet 820/1024 mit drei Formularspalten.

**Regressionen aus der Prüfung (in der Browser-Suite je Engine):** Lief die Zeit während der offenen Abgeben-Rückfrage ab, schloss sich die Rückfrage, das Ergebnis mit „Zeit abgelaufen – automatisch abgegeben“ erschien und es blieb genau ein Dialog; nach „Fertig“ war das Formular wieder da. Dasselbe mit offener Schließen-Rückfrage: 0:00 schloss die Rückfrage, zeigte das Ergebnis und hinterließ keinen leeren Zustand; „Fertig“ führte zurück zum Formular. Wurden die gespeicherten Versuche vor einem Neuladen aus dem Store entfernt, zeigte das wiederhergestellte Ergebnis „Ergebnis nicht gespeichert (Speicher nicht verfügbar).“ statt fälschlich „Ergebnis gespeichert.“.

**Offline im Detail (`r31-offline.mjs`, 19/19 je Engine):** Service Worker aktiv, 157 Cache-Einträge, App-Bundle und Trainer-Chunk enthalten; nach Offline-Schalten und Neuladen startet die App, Offline-Hinweis sichtbar, Prüfungstrainer zeigt 204 Aufgaben und die Simulation. Offline gestartet (Mathematik Klasse 9, 20 Min.): Frage 1 richtig + markiert, Frage 2 falsch, Frage 3 erreicht; **Neuladen offline mitten in der Simulation** setzt bei Frage 3 mit erhaltenen Antworten/Markierung und Hinweis fort; Rest beantwortet (7 weitere richtig, Frage 10 offen); Abgeben offline → **8/10 = 80 % = Übungsnote 3**, Speicherhinweis mit Fehlerheft und offener Aufgabe, 10 Trainer-Versuche, 6 Themen-Wiederholungen, 1 MC-Fehlerheft-Eintrag mit Erklärung (die offene Aufgabe nicht), Fehlerheft zeigt Lösung und Erklärung; 0 Konsolenfehler. WebKit meldet in der Offline-Suite keine Fehler.

**Druck im Detail (`r31-print.mjs`):** Tagesplan, Wochenplan und Prüfungsplan weiter auf einer A4-Seite, lesbar, ohne abgeschnittenen Text, Mindestschrift ≥ 10 px, Kontraste 0 Findings; zusätzlich bleiben Übungsbestand (204 Aufgaben) und Prüfungs-Simulation (Fach/Klasse/Zeit, Startknopf, Ehrlichkeits-Hinweis) im Druck-Medium sichtbar, ohne seitliches Herausragen, ohne abgeschnittenen Text und ohne horizontalen Überlauf. Chromium erzeugt 3 PDFs, Firefox 3 echte System-PDFs über „Microsoft Print to PDF“; WebKit hat keinen nativen PDF-Export und prüft das Drucklayout per A4-Screenshot (5 CSP-Stylesheet-Hash-Warnungen der Testumgebung, 0 App-Fehler, wie in R30).

## 5. Grenzen der Prüfung

- Die fachliche Prüfung der 108 neuen Aufgaben wurde in dieser Runde selbst vorgenommen; eine unabhängige Lehrkraft hat nicht gegengelesen. Automatische Tests sichern Struktur, Eindeutigkeit, Verteilung und bei Mathe die nachgerechneten Werte, aber nicht jede fachliche Deutung.
- Die Note ist ausdrücklich eine **Übungsnote auf die Aufgaben dieser Simulation**, kein offizieller Prüfungsbescheid und keine Vorhersage für die Abschlussprüfung. Es gibt kein „garantiert bestehen“.
- Die Auswahl ist fest und deterministisch, nicht adaptiv. 20 Minuten nutzen 10 Aufgaben, 45 Minuten 20, 90 Minuten alle verfügbaren Aufgaben bis 40 – bei höchstens 38 Aufgaben je Fach/Klasse sind das aktuell maximal 38. Jede Aufgabe zählt 1 Punkt. Themen „sitzt“/„sitzt noch nicht“ beruhen auf kleinen Stichproben (z. B. 2–3 Aufgaben je Thema bei 20 Minuten) und sind eine Momentaufnahme.
- Nicht beantwortete Aufgaben zählen als 0 Punkte und werden im Ergebnis als offen mit Erklärung gezeigt; sie werden nicht ins Fehlerheft übernommen. Falsch beantwortete Aufgaben kommen mit Erklärung ins Fehlerheft. Die Wiederholungsplanung läuft wie bisher über `updateTrainerReviews` (1/3/7 Tage) und umfasst die Themen der Simulation.
- Die laufende Simulation liegt in `localStorage` (`dayclear.examSim.v1`), offline über den Service-Worker-Cache. Sie übersteht Neuladen und Verbindungsabbruch im selben Browserprofil, aber keinen Gerätewechsel und kein Löschen der Browserdaten; bei blockiertem Speicher zeigt das Ergebnis ehrlich „nicht gespeichert“. Offline startet die App erst, wenn sie vorher einmal online geladen wurde.
- Geprüft auf Windows mit Chromium, Firefox und WebKit (Playwright) sowie 320/820/1024/1280 px; kein echtes Handy, kein Screenreader, keine weiteren Browser. Die automatische Abgabe wurde im Browser mit einer gespeicherten Deadline ~2,2 s in der Zukunft geprüft (echter Timer/Clock-Pfad), nicht über 20 echte Minuten Wartezeit.
- Der Drucklauf prüft die Druckblätter und die Simulation im Druck-Medium; WebKit liefert in Playwright keinen nativen PDF-Export. Es gab keine KI-Anfragen, keine Schlüssel und keine KI-Kosten; die Simulation braucht weder KI noch Netz. Der Live-Nachweis läuft mit einer Browserprobe gegen die veröffentlichte Seite.

## 6. Deploy und Live-Nachweis

- **Code-Commits:** **`dc0cfee`** („Einunddreißigster Durchgang: 204 Übungsaufgaben und Prüfungs-Simulation“) und die Nachbesserung **`5fe5dc2`** („R31 Nachbesserung: Auto-Abgabe bei offener Rückfrage und ehrlicher Speicherstatus“) auf `main` nach `https://github.com/Phil089669/daily.git` gepusht. Der erste Code-Commit umfasst 120 Dateien (6.538 Einfügungen, 1.099 Löschungen), die Nachbesserung 27 Dateien (148 Einfügungen, 56 Löschungen) inklusive sechs neuer Regression-Screenshots und aktualisierter Berichte. Der Zwischenstand der Doku (`2863022`) wurde durch die Nachbesserung ersetzt.
- **Deploy-Lauf:** **51766541745** (`https://github.com/Phil089669/daily/actions/runs/51766541745`), `gh run watch 51766541745 --exit-status` → **success** (Build-Job mit `npm ci`, `npm test`, `build:web`, `build:app` und Deploy-Job grün).
- **Build im Klon (`/c/tmp/daily-deploy25`):** `npm test` **584/584**, `npm run build`, `npm run build:web`, `npm run build:app` alle Exit 0; gleiche Dateien und Größen wie im Workspace: JS `index-CXk5s9X_.js` 214.239 B, CSS `index-CJK3f-Nc.css` 300.809 B, `sw.js` 9.582 B, 157 Precache-Einträge (7.384,34 KiB).
- **Live-Hashes:** `.dc-tmp/live31-hashes.json` – **251 Dateien** gegen `https://phil089669.github.io/daily/` geladen, **249 bytegleich, 0 Fehler**, 2 Service Worker nur in der Precache-Reihenfolge anders (`app/sw.js` 157/157, `sw.js` 65/65, `setsEqual=true`). App-JS `app/assets/index-CXk5s9X_.js` MATCH `74e39f54…`, App-CSS `app/assets/index-CJK3f-Nc.css` MATCH `e2dd74a8…`, App-HTML `app/index.html` MATCH `4cf6d1e0…`, Startseite `index.html` MATCH `b01c17cc…`, `start/index.html` MATCH `3d6f81a4…`.
- **Live-Probe:** `.dc-tmp/live31.mjs` (Chromium gegen die Live-URL) → **0 Konsolenfehler, 0 Seitenfehler**, Exit 0. Ohne eigene Fächer: Prüfungstrainer zeigt 204 Aufgaben, die Simulation genau einmal, kein eigener Reiter; Formular mit 3 Fächern, 2 Klassen, 3 Zeiten; Ehrlichkeits-Hinweis „Übungsnote auf genau diese Aufgaben“ und „nichts über deine Abschlussprüfung voraus“, kein Werbeversprechen; Englisch Klasse 9, 20 Min. zeigt „28 Aufgaben verfügbar · nutzt 10 Aufgaben“. Laufende Simulation: Timer `20:00 → 19:59`, 10 Aufgaben, 4 Optionen, keine Erklärung/Lösung/Richtig-Falsch-Markierung; Frage 1 richtig + markiert, Frage 2 falsch; **Neuladen live mitten in der Simulation** setzt bei Frage 3 mit erhaltenen Antworten/Markierung fort (Timer 1199 → 1197). Fragen 3–7 richtig, Fragen 8–10 offen; Abgeben-Rückfrage nennt „3 Aufgaben sind noch unbeantwortet“; Ergebnis **6/10 = 60 % = Übungsnote 4** mit Punkteschlüssel, Zeit/Ø-Zeit pro Aufgabe (live 00:07 insgesamt, Ø 00:01), 4 Themen, 4 falschen/offenen Zeilen mit Erklärung, Speicherhinweis mit Wiederholung am 26.12.2026 und ehrlichem Hinweis zu offenen Aufgaben. Gespeichert: 10 Trainer-Versuche (6 richtig, 4 nicht richtig), 4 Themen-Wiederholungen (Stufe 1, fällig 26.12.2026), 1 MC-Fehlerheft-Eintrag mit Erklärung. Neuladen auf dem Ergebnis: gleicher Stand, weiterhin 10 Versuche und 1 Eintrag; „Zum Fehlerheft“ öffnet 1 Eintrag mit Musterlösung und Erklärung und leert den Simulationsschlüssel. Automatische Abgabe: gespeicherte Simulation mit Deadline ~2,5 s vor dem Laden → Hinweis „Zeit abgelaufen – automatisch abgegeben“, 0/10, 0 %, Übungsnote 6, 20:00 Gesamtzeit, 10 Versuche, 0 Fehlerheft-Einträge. 320 px: Formular einspaltig, kein Überlauf, nichts abgeschnitten.
- **Live-Screenshots:** **9 PNG** unter `docs/screenshots/round31/live/` (Formular, laufende Simulation, nach Neuladen, Ergebnis, Ergebnis nach Neuladen, Fehlerheft mit Erklärung, automatische Abgabe, 320 px Formular, 320 px laufende Simulation), neu aufgenommen mit dem finalen Build `5fe5dc2`.
- **Screenshots gesamt:** **124 Dateien** unter `docs/screenshots/round31/` (117 PNG, 6 PDF, 1 `BERICHT.md`).
- **Doku-Nachzug:** Dieser Abschnitt, `BERICHT.md`, die 9 Live-Bilder des finalen Laufs und die Endzahlen werden in einem eigenen Commit nachgeschoben und mit `gh run watch --exit-status` geprüft.
