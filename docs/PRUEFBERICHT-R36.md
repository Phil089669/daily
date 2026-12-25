# Prüfbericht Runde 36 – Übungsbestand für Klasse 5 bis 13, neue Fächer und Klassenfilter für Dayclear

**Prüfdatum:** 25.12.2026 · **Gegenstand:** öffentliche Dayclear-App (`app/`, Build `http://127.0.0.1:4175/daily/app/`, live `https://phil089669.github.io/daily/app/`) · **Auftrag:** Übungsbestand auf mindestens 400 Aufgaben erweitern (Physik, Biologie und Geschichte für Klasse 9/10; Mathematik, Deutsch und Englisch für Klasse 5–8), jede Lösung prüfen, Fach und Klasse im Übungsbestand und in der Simulation passend filtern, alle Klassen 5–13 wählbar machen, einfache Sprache für Klasse 5–7, Tests/Browser/Kontrast/Tablet/Druck/Offline/Live prüfen, Screenshots und deployen. Keine KI, keine Schlüssel, keine KI-Kosten.

## 1. Was neu ist

- **512 Aufgaben in sechs Fächern** (vorher 204 in drei Fächern), gleiche Aufgabenstruktur wie bisher (`id`, `klasse`, `fach`, `thema`, `schwierigkeit`, `frage`, `antworten` mit vier eindeutigen Optionen, `richtig`, `erklaerung`):
  - **Neu für Klasse 9/10:** `src/data/uebungen/physik.json` (32), `biologie.json` (32), `geschichte.json` (32), je Klasse 16 Aufgaben in vier Themen mit je vier Aufgaben.
  - **Neu für Klasse 5–8:** Mathematik 80 (je Klasse 20 in fünf Themen), Deutsch 68 (Klasse 5/7/8 je 16 in vier Themen, Klasse 6 bewusst 20 in fünf Themen), Englisch 64 (je Klasse 16 in vier Themen).
- **Mathematik:** alle 152 Erklärungen beginnen mit `Rechenweg:`, nennen Zwischenschritte mit `→` und enden mit einer `Probe:`. Bei den 23 alten Mathe-Aufgaben aus Runde 30/31, denen die Probe fehlte, wurde sie aus der bestehenden Lösung ergänzt und nachgerechnet.
- **Physik:** alle 32 Aufgaben sind Rechenaufgaben mit Zahlenwerten; die Erklärung enthält zusätzlich einen Schritt `Einheit:` und prüft die Einheit (z. B. m/s, N, J, C, V, Ω, W, kWh, Pa, kJ).
- **Code und Oberfläche:**
  - `app/src/uebungen.js`: `EXERCISE_CLASSES = [5…13]`, `BANK_CLASSES = [5…10]`, sechs Fächer mit Tönen, Validierung (u. a. `Rechenweg:`/`→`/`Probe:` für Mathe und Physik sowie `Einheit:` für Physik), Filterung nach `klasse`, Themenliste je Fach und Klasse, Runden mit Klassenfilter (auch bei „Fällig üben“), `defaultExerciseClass(state)` für die Startklasse aus `state.meta.grade` (Fallback 10).
  - `app/src/PublicExerciseBank.jsx`: Klassenfilter als vierter Filter, sechs Fächer, Start in der Profilklasse aus `state.meta.grade` (Fallback 10; „Alle Klassen“ bleibt wählbar), Filter-Reset bei ungültigem Thema nach Fach-/Klassenwechsel, ehrlicher Leerzustand, Vorschau per Tastatur erreichbar (`tabIndex={0}`, `aria-label`), Texte „Übungsbestand · Klasse 5 bis 13“; lädt keine Daten nach und enthält keine KI.
  - `app/src/pruefung.js` und `app/src/PublicExamSim.jsx`: Prüfungs-Simulation mit sechs Fächern und Klasse 5–13; startet in der Profilklasse aus `state.meta.grade` (Fallback 10); Auswahl ohne Aufgaben (z. B. Physik in Klasse 8 oder Klasse 11–13) zeigt eine klare Fehlermeldung statt eines Absturzes; Simulationen laden nur Aufgaben aus Fach und Klasse.
  - `app/src/PublicDailyPlan.jsx` und `app/src/lernplan.js`: alle sechs Fächer und Klassen 5–13 unterstützt; Prüfungsfach-Erkennung um Physik, Biologie und Geschichte erweitert; Klasse 11–13 liefert ehrlich „keine Aufgaben“.
  - `app/src/fortschritt.js`, `app/src/mistakeBook.js`, `app/publicViewPatch.js`: neue Bank-Fächer (`bank-physik`, `bank-biologie`, `bank-geschichte`) werden dem eigenen Fach zugeordnet; Einleitung des Übungsbestands nennt alle sechs Fächer.
  - `app/src/publicPolish.css`: vier Filter in einer Reihe ab 981 px, zwei Spalten bis 980 px, eine Spalte bis 760 px; im Druck wird die Aufgabenvorschau vollständig ausgegeben (vorher war sie im 320-px-Scrollkasten abgeschnitten).
- **Tests:** `server/tests/round36.test.mjs` mit 10 Tests in `package.json` aufgenommen (Struktur, genau eine richtige Antwort, keine Duplikate, Filter je Klasse, Mathe-/Physik-Rechenwege und Einheiten, 148 Lösungswerte inklusive der 36 Mathe-Aufgaben aus Runde 30, Standardklasse aus dem Profil, Simulation, Lernplan/Fortschritt, Sprache/Floskeln, Oberflächenmarker). `round30`, `round31`, `round32` wurden an sechs Fächer, neue Fächer und die zusätzlichen Klassen angepasst; die alten 204 Aufgaben bleiben unverändert prüfbar.

## 2. Bestand: Anzahl je Fach, Klasse und Thema

**Gesamt: 512 Aufgaben** · **Fachsummen:** Mathematik 152 · Deutsch 134 · Englisch 130 · Physik 32 · Biologie 32 · Geschichte 32.

**Klassensummen:** Klasse 5: 52 · Klasse 6: 56 · Klasse 7: 52 · Klasse 8: 52 · Klasse 9: 144 · Klasse 10: 156 · Klasse 11–13: 0 (wählbar, ehrlich leer).

| Fach | Klasse | Aufgaben | Themen mit Anzahl |
| --- | ---: | ---: | --- |
| Mathematik | 5 | 20 | Grundrechenarten 4, Brüche und Dezimalzahlen 4, Größen und Einheiten 4, Rechtecke und Flächen 4, Textaufgaben 4 |
| Mathematik | 6 | 20 | Brüche und Dezimalzahlen 4, Prozente und Verhältnisse 4, Ganze Zahlen und Koordinaten 4, Winkel und Flächen 4, Textaufgaben 4 |
| Mathematik | 7 | 20 | Rationale Zahlen 4, Terme und Gleichungen 4, Proportionalität und Prozentrechnung 4, Dreiecke und Winkel 4, Textaufgaben 4 |
| Mathematik | 8 | 20 | Terme und binomische Formeln 4, Lineare Funktionen und Gleichungen 4, Wahrscheinlichkeit 4, Flächen und Körper 4, Textaufgaben 4 |
| Mathematik | 9 | 36 | Lineare Gleichungen 8, Quadratische Funktionen 7, Satz des Pythagoras 7, Prozent- und Zinsrechnung 6, Wahrscheinlichkeit 4, Lineare Funktionen 4 |
| Mathematik | 10 | 36 | Lineare Gleichungen 4, Quadratische Funktionen 9, Satz des Pythagoras 5, Prozent- und Zinsrechnung 6, Wahrscheinlichkeit 4, Trigonometrie 8 |
| Deutsch | 5 | 16 | Nomen und Verben 4, Adjektive und Wortfamilien 4, Rechtschreibung: Groß und klein 4, Satzzeichen und Lesen 4 |
| Deutsch | 6 | 20 | Zeitformen 4, Wortarten und Satzglieder 4, Rechtschreibung: kurz oder lang 4, Rechtschreibung und Zeichensetzung 4, Wortschatz und Lesen 4 |
| Deutsch | 7 | 16 | Sätze verbinden 4, Aktiv und Passiv 4, Rechtschreibung: das oder dass 4, Wortschatz und Lesen 4 |
| Deutsch | 8 | 16 | Argumentieren und Stellung nehmen 4, Rechtschreibung: Fremdwörter und Zeichensetzung 4, Wortschatz und Stil 4, Leseverstehen: Texte und Nachrichten 4 |
| Deutsch | 9 | 32 | Rechtschreibung & Zeichensetzung 9, Grammatik & Satzglieder 9, Wortschatz & Stil 7, Leseverstehen & Texte 7 |
| Deutsch | 10 | 34 | Rechtschreibung & Zeichensetzung 9, Grammatik & Satzglieder 9, Wortschatz & Stil 8, Leseverstehen & Texte 8 |
| Englisch | 5 | 16 | Present Simple 4, Questions and Short Answers 4, Vocabulary: School and Family 4, Reading: Short Texts 4 |
| Englisch | 6 | 16 | Present Continuous 4, Past Simple 4, Vocabulary: Free Time and Food 4, Reading: Everyday Texts 4 |
| Englisch | 7 | 16 | Present Perfect 4, Comparatives and Superlatives 4, Vocabulary: Travel and Health 4, Reading: Short Texts and Notices 4 |
| Englisch | 8 | 16 | Future: will and going to 4, Modal Verbs 4, Vocabulary: Media and Technology 4, Reading: Texts and Messages 4 |
| Englisch | 9 | 28 | Tenses 8, Questions & Conditionals 4, Vocabulary 8, Reading & Everyday English 8 |
| Englisch | 10 | 38 | Tenses 10, Questions & Conditionals 4, Passive & Reported Speech 8, Vocabulary 8, Reading & Everyday English 8 |
| Physik | 9 | 16 | Geschwindigkeit und Weg 4, Kraft und Masse 4, Arbeit und Energie 4, Strom und Spannung 4 |
| Physik | 10 | 16 | Ohmsches Gesetz und Widerstand 4, Elektrische Energie und Kosten 4, Druck und Auftrieb 4, Wärmelehre 4 |
| Biologie | 9 | 16 | Zellen und Zellteilung 4, Verdauung und Ernährung 4, Atmung und Blutkreislauf 4, Immunsystem und Gesundheit 4 |
| Biologie | 10 | 16 | Genetik und DNA 4, Evolution 4, Nervensystem und Hormone 4, Ökosysteme und Stoffkreisläufe 4 |
| Geschichte | 9 | 16 | Französische Revolution 4, Industrialisierung 4, Deutsches Kaiserreich und Erster Weltkrieg 4, Weimarer Republik 4 |
| Geschichte | 10 | 16 | Nationalsozialismus und Zweiter Weltkrieg 4, Holocaust und Erinnerung 4, Besatzung und Teilung Deutschlands 4, Kalter Krieg und Wiedervereinigung 4 |

**Hinweis zur Verteilung:** Deutsch hat in Klasse 6 bewusst 20 statt 16 Aufgaben, weil dort fünf Grundthemen (zusätzlich „Rechtschreibung und Zeichensetzung“) abgedeckt sind. Das erhöht die Gesamtzahl auf 512; alle 77 neuen Themen haben je vier Aufgaben (eine leicht, zwei mittel, eine schwer). Die 204 alten Aufgaben behalten ihre bisherige Verteilung. Neue Aufgaben gesamt: 308 (212 in Klasse 5–8, 96 in den drei neuen Fächern).

**Schwierigkeit gesamt (leicht / mittel / schwer):** 135 / 251 / 126 · Mathematik 42/74/36 · Deutsch 33/67/34 · Englisch 36/62/32 · Physik 8/16/8 · Biologie 8/16/8 · Geschichte 8/16/8.

## 3. Genauigkeit: Prüfmethode je Fach und was aussortiert wurde

- **Mathematik (152, davon 80 neu):**
  - Jede der 80 neuen Aufgaben wurde mit einer **unabhängig geführten Lösungstabelle** verglichen; die 112 neuen Zahlenlösungen (80 Mathe + 32 Physik) stehen dauerhaft als Prüfwerte im Test `round36.test.mjs`. Das temporäre Prüfwerkzeug `.dc-tmp/verify-r36-numeric.mjs` (nicht Teil der App) prüfte dieselben 112 Lösungen und rechnete zusätzlich 57 Aufgaben aus den Aufgabendaten **eigenständig nach** (Summe, Produkt, Division, Bruch, Prozent, Gleichung, Fläche, Volumen, Funktion, Satz des Pythagoras, Trigonometrie, Wahrscheinlichkeit). Ergebnis: 0 Abweichungen.
  - **Alle 152 Mathe-Lösungen sind durch unabhängige Wertetabellen abgedeckt:** 36 alte Aufgaben aus Runde 31 in `round31.test.mjs` (`NEW_MATH_ANSWERS`), 36 alte Aufgaben aus Runde 30 und die 80 neuen Aufgaben in `round36.test.mjs` (148 Einträge; zusammen mit Physik 184 Werte). Die 36 Werte aus Runde 30 wurden einzeln nachgerechnet und in den neuen Test aufgenommen (z. B. `ma9-lin-01`: x = 5; `ma10-quad-04`: S(−2|−4); `ma10-trig-04`: 12 m; `ma10-wahr-04`: 1/6).
  - Jede Aufgabe hat vier eindeutige Antworten und genau eine richtige; `validateExerciseItem` prüft bei Mathe und Physik `Rechenweg:`, `→` und `Probe:`, bei Physik zusätzlich den `Einheit:`-Schritt; der Test prüft alle 512 Aufgaben darauf.
  - Die 23 fehlenden Proben der alten Mathe-Aufgaben wurden aus der bestehenden richtigen Lösung ergänzt und gegen die geltenden Lösungswerte geprüft (z. B. `ma9-pyth-01`: 3² + 4² = 25 = 5²; `ma10-trig-04`: tan(45°) = 12/12 = 1; `ma9-funk-03`: f(−2) = 10).
- **Physik (32, alle neu):** Jede Aufgabe ist eine Rechenaufgabe. Alle 32 Lösungen wurden unabhängig nachgerechnet und mit der markierten Antwort verglichen; Formel, Einsetzen, Einheit und Probe stehen in der Erklärung (`Rechenweg: … → Einheit: … → Probe: …`). Der Test prüft für alle 32 Aufgaben den `Einheit:`-Schritt und die Lösungswerte (z. B. `v = 150 m / 30 s = 5 m/s`, `R = 12 V / 0,4 A = 30 Ω`, `Q = 4,2 · 1 · 50 kJ = 210 kJ`).
- **Biologie (32), Geschichte (32), Deutsch (68 neu), Englisch (64 neu):** Nur Fakten und Grundfertigkeiten, die in Schulbüchern der jeweiligen Stufe zum Kernstoff gehören. Keine Randthemen, keine Spekulation, keine Quellen ohne Beleg. In Geschichte werden Jahreszahlen nur in den Kernfragen verwendet (alle vorkommenden 20 Jahresangaben wurden einzeln geprüft: 1769, 1789, 1871, 1914, 1918, 1919, 1923, 1929, 1932, 1933, 1935, 1938, 1939, 1945, 1948, 1949, 1955, 1961, 1989, 1990). Biologie beschränkt sich auf Lehrplan-Kernbegriffe (Zelle, Zellteilung, Verdauung, Blutkreislauf, Immunsystem, DNA, Evolution, Nerven/Hormone, Ökosystem). Deutsch und Englisch prüfen Rechtschreibung, Grammatik, Wortschatz und einfaches Leseverstehen; alle Fakten- und Sprachaufgaben wurden von Hand auf eindeutige Lösung, Stufenpassung und korrekte Fachbegriffe durchgesehen.
- **Sprache Klasse 5–7:** 160 Aufgaben mit 341 Erklärungssätzen; durchschnittlich 9,2 Wörter pro Satz, längster Satz 38 Wörter (Rechenweg mit Pfeilen). Fachwörter werden bei der ersten Verwendung erklärt (z. B. „Nomen (Namenwort)“, „Subjekt (Satzgegenstand)“, „Nebensatz (Teilsatz mit eigenem Verb)“, „Destruenten (Zersetzer)“). Eine Floskel-Liste (`revolutionär`, `ganz einfach`, `mühelos`, `blitzschnell`, `Traumnote`, `KI-generiert`, `garantiert`, `adaptiv`, `Algorithmus`, `bahnbrechend`) wird für alle 512 Aufgaben geprüft; kein Treffer.
- **Aussortiert bzw. überarbeitet:**
  - **13 doppelte Fragetexte** wurden vor der Aufnahme erkannt und zu eindeutigen Fragen umformuliert; die Doppel-Fassungen wurden nicht in den Bestand aufgenommen.
  - Eine **doppelte Würfel-Frage** zwischen altem und neuem Bestand wurde geändert, damit keine Frage zweimal vorkommt.
  - **23 fehlende Proben** in alten Mathe-Aufgaben wurden ergänzt (siehe oben); ohne Probe wurde keine Mathe-Aufgabe aufgenommen.
  - **Sprachglättungen:** In Geschichte 9 wurde die Floskel „garantiert“ durch die sachliche Formulierung „legte … fest“ ersetzt; in Deutsch 6/7 wurden Erklärungen zu Nebensätzen und Wortarten gekürzt bzw. so ergänzt, dass Fachwörter erklärt sind; die alte Mathe-Aufgabe `ma10-trig-08` erhielt den fehlenden Schlusspunkt nach der Probe.
  - **Keine Aufgabe wurde nach der Aufnahme wegen fachlicher Unsicherheit entfernt**; unsichere Randthemen und unklare Jahreszahlen kamen nicht in die Entwürfe. Die Prüfung ist eine fachliche Handprüfung gegen Schulbuch-Kernstoff, keine externe Datenbank-Zertifizierung.

## 4. Bedienung, Filter und Grenzen

- **Startklasse:** Übungsbestand, Simulation und Lernplan starten in der Profilklasse aus `state.meta.grade` (Fallback 10), damit jüngere Stufen nicht versehentlich in höhere Aufgaben geraten. Bei Profilklasse 10 zeigt der Übungsbestand zuerst 156 Aufgaben der Klasse 10; „Alle Klassen“ zeigt weiterhin alle 512 Aufgaben. Die Klassenwahl ist jederzeit sichtbar und änderbar.
- **Übungsbestand:** Klasse (Alle, 5–13) und Fach (Alle, Mathematik, Deutsch, Englisch, Physik, Biologie, Geschichte) lassen sich unabhängig filtern; Thema und Schwierigkeit bleiben zusätzlich. Ein Filter, der zur gewählten Klasse nicht passt, wird beim Fach-/Klassenwechsel zurückgesetzt; „Filter zurücksetzen“ stellt alle 512 Aufgaben wieder her.
- **Keine versteckten Sprünge:** Jede Klassenwahl liefert ausschließlich Aufgaben genau dieser Klasse. Klasse 5 Mathematik zeigt 20 Aufgaben aus fünf Grundthemen, Klasse 6 Deutsch 20, Klasse 8 Englisch 16, Klasse 9/10 Physik/Biologie/Geschichte je 16. Fachkombinationen ohne Aufgaben (z. B. Physik in Klasse 5–8, alle Fächer in Klasse 11–13) zeigen „0 Aufgaben“, deaktivieren den Startknopf und erklären den Leerzustand.
- **Simulation:** Fach, Klasse (5–13) und Zeit (20/45/90 Minuten) werden passend gefiltert; die Anzeige nennt „X Aufgaben verfügbar · diese Simulation nutzt Y Aufgaben“. Leere Kombinationen zeigen beim Start eine Fehlermeldung und öffnen keine Simulation. Die Auswertung speichert Fach, Klasse und Versuche; die Note bleibt eine Übungsnote.
- **Lernplan, Fortschritt, Fehlerheft:** Die neuen Fächer werden im Lernplan, im Fortschritt (Übungsbestand, Simulation, Lernplan) und im Fehlerheft erkannt. In der echten Browserprüfung zählte Physik nach einer Übungsrunde (10) und einer Simulation (2 beantwortet) 12 Versuche mit 100 % richtig aus beiden Quellen.
- **Bekannte Grenzen:** Für Klasse 11–13 gibt es noch keine Aufgaben und keine Simulation; die Klassen sind wählbar und werden ehrlich leer angezeigt. Physik, Biologie und Geschichte gibt es nur in Klasse 9/10, Mathematik/Deutsch/Englisch nur in Klasse 5–10. Die Filter-Reset-Logik gilt für Thema, nicht für Schwierigkeit (eine ungültige Schwierigkeit ergibt ehrlich 0 Aufgaben).

## 5. Prüfungen und Ergebnis

| Prüfung | Umfang | Ergebnis |
| --- | --- | --- |
| `npm test` | 633 Tests, davon 10 neue in `round36.test.mjs` | **633/633 bestanden, 0 Fehler** (7,8 s) |
| Round-36-Tests | 512 gültige Aufgaben, Verteilung, vier eindeutige Antworten, genau eine richtig, keine doppelten IDs/Fragen, Filterung je Klasse 5–13, Themen je Klasse, Mathe-/Physik-Rechenwege, 148 Lösungswerte (mit Runde 31 alle 152 Mathe- und 32 Physik-Lösungen), Standardklasse, Physik-Validator, Simulation je Fach/Klasse, Lernplan/Fortschritt, Sprache, Oberflächenmarker | **10/10 bestanden** |
| Unabhängige Rechenprüfung | 184 Lösungswerte (152 Mathe, 32 Physik), davon 112 neue im temporären Werkzeug + 57 eigenständige Formelrechnungen | **0 Fehler** |
| Browser (Chromium, `r36-browser.mjs`) | Desktop dunkel 1280×900 und hell, Tablet 820×1180, Mobil 390×844 und 320×640, Tastatur; echte Mathe- und Physik-Runde, echte Simulationen | **151/151 Prüfungen, 0 Fehler**: Desktop 68, hell 16, Tablet 18, Mobil 390 19, Mobil 320 19, Tastatur 11; axe 0 Verstöße, Kontrast 0 Funde (dunkel/hell), 0 px horizontaler Überlauf, nichts abgeschnitten, keine Konsolenfehler. Start in Profilklasse 10 mit 156 Aufgaben, „Alle Klassen“ 512. Echte Mathe-Runde Klasse 5: 10 Aufgaben nur Klasse 5, jede Erklärung mit Rechenweg/Probe. Echte Physik-Runde Klasse 9: 10 Aufgaben nur Klasse 9, jede Erklärung mit Rechenweg/Einheit/Probe. Simulation Mathe Klasse 5: 10/10, Übungsnote 1. Simulation Physik Klasse 10: 2/10 (8 offen), Übungsnote 6. 15 Fach-/Klassen-Kombinationen und 8 leere Kombinationen geprüft; leere Auswahl zeigt Fehlermeldung ohne Absturz. Tastatur: Start Klasse 10 (156), Pos1 „Alle Klassen“ (512), Pfeiltaste 5 → 52 Aufgaben, 6 → 56, Mathematik → 20; sichtbarer Fokus, Tab-Reihenfolge Klasse → Fach → Thema → Schwierigkeit. |
| Druck (`r36-print.mjs`) | A4-Druckbild mit geöffneter Vorschau (Klasse 5 Mathematik, 20 Aufgaben), Chromium/Firefox/WebKit | **Chromium 14/14, Firefox 13/13, WebKit 13/13**: Übungsbestand und Simulation sichtbar, alle zwanzig Vorschau-Aufgaben vollständig gedruckt (kein Scrollkasten, `max-height: none`), Filter und Klassenangaben lesbar, alle sechs Fächer und neun Klassen im Simulationsformular, keine Bedienelemente seitlich, kein abgeschnittener Text, 0 px Überlauf, keine Schrift unter 10 px, 0 Kontrastfunde; Chromium-PDF `uebungsbestand.pdf` 2.266.454 B, **4 Seiten** |
| Offline (`r36-offline.mjs`) | Service Worker, Cache, Offline-Neuladen, Filter und echte Simulation; Chromium/Firefox/WebKit | **19/19 je Engine (57 gesamt), 0 Fehler**: 159 Cache-Einträge, `LearnTrainer-CRUV13b4.js` im Cache, App startet nach Offline-Neuladen mit Offline-Banner, Klassen-/Fachfilter vollständig (10 Klassen, 7 Fächer), Klasse 5 Mathematik 20 Aufgaben, Klasse 9 Physik 16 Aufgaben, Offline-Simulation Mathe Klasse 5 startet mit Frage aus Klasse 5, vier Antworten, keine Lösung vor der Abgabe, wird ausgewertet und gespeichert, 0 Seitenfehler |
| Tablet/Mobil | 820×1180, 390×844, 320×640 | **einspaltig bzw. zweispaltig am Tablet, 0 horizontaler Überlauf, 0 abgeschnittene Elemente, 0 axe-Verstöße, 0 Kontrastfunde**; Filter: Desktop 4 Spalten, Tablet 2 Spalten, Mobil 1 Spalte |
| `src/App.jsx` | Zeilenlimit | **unverändert 1190 Zeilen** (< 1200) |
| Build (`node app/scripts/split-dayclear-css.mjs && npm run build:app`) | Workspace | Exit 0; JS `app/assets/index-DRjy8DjZ.js` 218,05 kB (71,64 kB gzip), CSS `app/assets/index-BYQfYPls.css` 317,39 kB (52,29 kB gzip), `app/assets/LearnTrainer-CRUV13b4.js` 334,51 kB (81,35 kB gzip), `app/sw.js` 9.682 B, **159 Precache-Einträge** (7598,29 KiB) |

**Screenshots:** 15 direkte PNG unter `docs/screenshots/round36/` (`01-uebungsbestand-klasse5-mathe-dunkel`, `02-simulation-formular-klasse5`, `03-simulation-laeuft-klasse5`, `04-simulation-ergebnis-klasse5`, `05-uebungsrunde-ergebnis-klasse5`, `06-uebungsrunde-physik-9-ergebnis`, `07-uebungsbestand-hell-klasse5`, `08-tablet-820-uebungsbestand`, `09-tablet-820-simulation`, `10-mobil-390-uebungsbestand`, `10-mobil-320-uebungsbestand`, `11-mobil-390-simulation`, `11-mobil-320-simulation`, `13-tastatur-fokus-klasse`, `14-fortschritt-neue-faecher`), dazu 4 Druckdateien (`print/chromium/uebungsbestand-print.png` + `uebungsbestand.pdf`, `firefox/`, `webkit/`), 6 Offline-Bilder (`offline/<engine>-uebungsbestand-offline.png` und `<engine>-simulation-offline.png`) und Live-Bilder (unten). Gesichtet: `01-uebungsbestand-klasse5-mathe-dunkel.png`, `03-simulation-laeuft-klasse5.png`, `04-simulation-ergebnis-klasse5.png`, `10-mobil-320-uebungsbestand.png`; die übrigen Bilder wurden automatisch über axe/Kontrast/Überlauf geprüft.

## 6. Befunde und Fixes in dieser Runde

| Befund | Fix | Beleg |
| --- | --- | --- |
| Die geöffnete Aufgabenvorschau ist ein scrollbarer Bereich ohne Tastaturfokus; axe meldete `scrollable-region-focusable` in hell und am Tablet. | `<ul className="dc-bank-preview__list">` hat `tabIndex={0}` und `aria-label="Aufgaben in der Vorschau"`. | Browser hell/Tablet axe 0; Test prüft die Marker. |
| Im Druck wurde die Vorschau im 320-px-Scrollkasten abgeschnitten (20 Aufgaben, sichtbar nur ca. 5; PDF 3 Seiten). | `@media print`: `.dc-bank-preview__list { max-height: none !important; overflow: visible !important; }`, `li { break-inside: avoid; }`. | Druck alle drei Engines: 20/20 Aufgaben vollständig, `clipped=false`; Chromium-PDF 4 Seiten; Test prüft die CSS-Regel. |
| Der vierte Filter brach in schmalen Layouts um bzw. konnte überlaufen. | `.dc-bank__filters` vierspaltig, unter 980 px zweispaltig, unter 760 px einspaltig; Klassenfilter als erster Filter. | Browser 1280/820/390/320: 0 px Überlauf, nichts abgeschnitten, 4/2/1 Spalten. |
| Alte Mathe-Aufgaben hatten 23-mal keine Probe in der Erklärung. | `EXTRA_PROBES` im Inhalts-Generator ergänzt; alle Mathe-Erklärungen haben jetzt Rechenweg, Zwischenschritte und Probe. | Test + Verifier 184 Lösungswerte, 57 unabhängige Rechnungen, 0 Fehler. |
| Der Validator akzeptierte eine Physik-Aufgabe auch ohne `Einheit:`-Schritt; `Einheit:` war nur im Test erzwungen. | `validateExerciseItem` verlangt bei Physik zusätzlich `Einheit:`; der Test entfernt den Schritt und prüft, dass der Validator ablehnt. | `round36.test.mjs` 10/10, `npm test` 633/633. |
| Die 36 alten Mathe-Aufgaben aus Runde 30 hatten keine unabhängige Lösungstabelle; der Bericht hätte „jede Lösung geprüft“ überzeichnet. | Alle 36 Werte einzeln nachgerechnet und in `NUMERIC_ANSWERS` von `round36.test.mjs` aufgenommen (148 Einträge); mit den 36 Werten aus `round31.test.mjs` sind alle 152 Mathe- und 32 Physik-Lösungen unabhängig abgedeckt. | `round36.test.mjs` 10/10; 184 Werte, 0 Abweichungen. |
| Übungsbestand und Simulation starteten mit „Alle Klassen“ bzw. fest Klasse 10 statt mit der Profilklasse; ein Fünftklässler konnte ohne eigene Auswahl höhere Aufgaben sehen. | Gemeinsames `defaultExerciseClass(state)` aus `state.meta.grade` (Fallback 10) für Übungsbestand, Simulation und Lernplan; `publicViewPatch.js` übergibt `state` an alle drei Ansichten. | Browser: Profilklasse 10 → 156 Aufgaben, „Alle Klassen“ → 512; Tastatur Pos1 → 512, 5 → 52, 6 → 56; `round36.test.mjs` prüft 5/6/7/13 sowie ungültige Grade. |
| `ma10-trig-08` endete in der Probe auf „…“ ohne Schlusspunkt. | Schlusspunkt ergänzt. | JSON-Prüfung; `validateExerciseItem` weiterhin fehlerfrei. |
| Prüfskript-Fehler in der ersten Browserrunde (Filterzustand der Vorschau, Altversuche aus Testdaten mitgezählt, Großschreibung durch CSS) | Prüfskript korrigiert; keine Produktänderung. | Browser 151/151 nach Korrektur. |

## 7. Deployment und Live-Nachweis

Wird nach dem Deploy mit Commit, GitHub-Actions-Lauf, Live-Probe, Live-Hashes und Live-Bildern ergänzt.
