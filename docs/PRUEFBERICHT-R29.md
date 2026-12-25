# Prüfbericht Runde 29 – strenger Detail-Durchgang Dayclear

**Prüfdatum:** 25.12.2026 · **Prüfgegenstand:** öffentliche Dayclear-App (`app/`, Build `http://127.0.0.1:4175/daily/app/`) · **Prüfart:** fremder Prüfer, jedes Modul geöffnet und bedient, Grenzfälle, Sprache, kleine Fehler sofort behoben.

## 1. Noten je Bereich

Schulnoten (1 = sehr gut, 6 = mangelhaft). Das Ziel war mindestens 2,0; die Gesamtnote liegt bei **1,9**.

| Bereich | Note | Kurzurteil |
| --- | ---: | --- |
| Tagesblick | 2,0 | Klarer Fokus, ehrliche leere Zustände. Datum und Lernvorschlag-Satz waren unsauber, jetzt behoben. Erste Ansicht mit Beispieldaten ist dicht. |
| Wöchentlich & Stundenplan | 2,0 | Verständlich, leere und volle Wochen funktionieren; 100 Aufgaben und 30 Klausuren erzeugen keinen Überlauf. |
| Kalender-Import | 1,7 | ICS/PDF mit Vorschau, Duplikaten und 0-Termine-Meldung funktionieren; sichtbarer Doku-Pfad entfernt. Direkter Abruf bleibt bei blockierenden Anbietern auf Datei-Weg angewiesen. |
| Klausuren & Lernweg | 1,7 | Rückwärtsplanung, Pausen und Wiederholungstag sind stimmig. Zwei Klausuren am selben Tag zeigten den falschen Titel im zweiten Reiter, jetzt behoben. |
| Fehlerheft | 1,7 | Abstände 1/3/7/14 Tage, Fälligkeiten und leere Zustände sind klar und getestet. |
| Prüfungsmodus | 1,7 | Ehrliche Regeln, kein Hilfe-Knopf, Ergebnis mit „Ehrlichem Blick“; irreführendes „Echte Simulation“ gestrichen. |
| Noten, Aufgaben, Projekte | 2,0 | Anlegen, Abhaken und leere Zustände funktionieren; 100 Aufgaben bleiben beherrschbar, die Liste ist lang. |
| Suche | 2,0 | Öffnet per Strg+K und sichtbarem Knopf (auch mobil), Treffer und „Keine Treffer“ sind klar. Sucht bewusst nur Aufgaben, Karteikarten und Themenpakete. |
| Einstellungen & Darstellung | 2,0 | Kacheln, KI-Tabs, Hell/Dunkel, hoher Kontrast und Bewegung reduzieren wirken und bleiben erhalten; 320-px-Überläufe bei Erinnerungen und Selbsttest behoben. |
| Datenschutz & Rechtliches | 1,7 | Transparente, kurze Datenschutztexte, klare Grenzen bei lokalem Speicher, KI-Schlüssel und Warteliste. |
| Wunschkasten | 2,0 | Lokal, exportierbar, ohne erfundene Adresse; Offline- und Online-Weg getestet. |
| Warteliste | 2,3 | Ehrlich als „nicht angeschlossen“ erklärt, aber nur Mail-Entwurf/Kopieren statt echter Warteliste; kein Kauf. |
| Selbsttest | 2,0 | Kostenhinweis vorab, genau ein kleiner Aufruf, klare Fehlerfälle, Schlüssel nur verschlüsselt gespeichert; im Browser mit Attrappe geprüft, nicht mit echtem Schlüssel. |
| Pläne | 2,3 | Jetzt auch mit vorhandenen Lerndaten über Einstellungen erreichbar; fünf Pläne und Warteliste sichtbar, kein Kaufknopf. Seite bleibt lang, Bezahlung fehlt naturgemäß. |
| Sprache & Grenzfälle | 2,0 | Keine Hype-Floskeln gefunden; Überclaims, rohe ISO-Daten und der Einzahl-Fehler im leeren Lernweg korrigiert. In der Unlimited-Plan-Karte bleibt eine ältere „KI-Anfragen“-Formulierung offen. 0 Daten, 100 Aufgaben, 30 Klausuren, 320/768 px, quer, dunkel und reduzierte Bewegung geprüft. |

**Rechnung:** (2,0 + 2,0 + 1,7 + 1,7 + 1,7 + 1,7 + 2,0 + 2,0 + 2,0 + 1,7 + 2,0 + 2,3 + 2,0 + 2,3 + 2,0) / 15 = 29,1 / 15 = 1,94 → **1,9**.

## 2. Die drei wichtigsten Funde

1. **Pläne waren mit vorhandenen Lerndaten nicht über die Oberfläche erreichbar.** Die Heute-Karte „KI & Pläne“ erscheint nur bei leerem Lernstoff; mit Daten fehlte jeder Weg. Jetzt gibt es in den Einstellungen die Kachel „Pläne“ („Die fünf Pläne und die Warteliste – noch nicht buchbar“) mit direktem Weg zur Planseite.
2. **Zwei Klausuren am selben Tag trugen im Lernweg denselben Titel.** Der zweite Reiter und der Plantitel zeigten den Titel der ersten Klausur („Klausur Bio“ statt „Klausur Mathe“), weil die Zuordnung zusätzlich über das Datum lief. Jetzt zählt nur die Klausur-ID; beide Reiter und der jeweilige Plan zeigen den eigenen Titel.
3. **KI-Kostenbremse nannte falsche feste Aufrufgrenzen.** Der Erklärungstext sprach von „20 am Tag, 100 im Monat“, während Zähler und Technik 8 Aufrufe am Tag und 248 im Monat durchsetzen. Text und Fallbackwerte heißen jetzt „8 am Tag, 248 im Monat“.

## 3. Behoben (kleine Fehler, jeweils mit Test)

| Fund | Ort | Fix | Nachweis |
| --- | --- | --- | --- |
| Pläne mit Lernstoff nicht erreichbar | Einstellungen | Kachel `plans` → `onNavigate('plans')`, Beschreibung „noch nicht buchbar“ | `round29.test.mjs`, Browser-Suite 113/113, Live-Probe |
| Zweite Klausur am selben Tag mit fremdem Titel | `ExamPathView.jsx` | Suche nur über `examId`/`refId`, nicht über das Datum | `round29.test.mjs`, Flows 28/28 („Klausur Alpha“/„Klausur Beta“), Edge-Probe „Klausur Bio“/„Klausur Mathe“ |
| „Alle 1 gespeicherten Klausuren liegen in der Vergangenheit“ | `ExamPathView.jsx` | Einzahl: „Die gespeicherte Klausur liegt in der Vergangenheit.“, Mehrzahl bleibt „Alle N gespeicherten Klausuren …“ | `round29.test.mjs`, Flows 28/28 (Textprüfung), Screenshot `r29-exam-path-past.png` |
| Falsche Aufrufgrenze 20/100 | `publicViewPatch.js` (KI-Panel) | „8 am Tag, 248 im Monat“, Fallback 8/248 | `round29.test.mjs`, Browser-Suite („R29 KI-Kostenbremse“), Live-Probe |
| Rohe ISO-Daten sichtbar | `ExamPathFocus.jsx`, `examLearningPath.js` | `formatShortDate` für Fokus, Pause, Klausurtermin und nächste Wiederholung („26. Dez.“, „14. Jan.“) | `round29.test.mjs`, Flows (kein ISO-Datum im Fokus), 163 Probenansichten ohne ISO-Datum |
| 320 px: „60 Min.“ abgeschnitten, 11 px Überlauf | `publicPolish.css`, R29-Regeln | Vorlauf-Schalter teilen sich die Breite, kleinere Polster/Schrift | R29-Kontrastlauf, Edge-Probe und Live-Probe 320 px: 0 Überlauf |
| 320 px: Selbsttest-Karte 15 px zu breit | `publicPolish.css` | `minmax(0, 1fr)` für die Karte, Linktext bricht um | R29-Kontrastlauf, Edge-Probe, Live-Probe 320 px |
| Sichtbarer Doku-Pfad im Kalender-Import | `IcsImportPanel.jsx` | Satz entfernt; übrig bleibt die klare Funktionsbeschreibung | `round29.test.mjs`, Live-Probe |
| „Echte Simulation“ widersprach „keine echte Prüfung“ | `ExamSimulation.jsx` | „Simulation unter Prüfungsbedingungen“ | `round29.test.mjs` |
| „Dann klappt der Datei-Weg immer.“ | `IcsImportPanel.jsx` | „Der Datei-Weg funktioniert auch dann.“ | `round29.test.mjs` |
| Doppeltes „oben“ im Lernvorschlag | `TodayPage.jsx` | „Deine eine Sache für heute steht oben im Lernweg. Fächer, Karten und Lernplan findest du im Lernbereich.“ | `round29.test.mjs`, Screenshot |
| „KI-Anfragen … oder“ vs. „KI-Aufrufe … und“ | `ProView.jsx` | Kopf und Unlimited-Absatz auf „KI-Aufrufe … und eine faire Tagesgrenze“; die Plan-Karte aus `src/lib/aiPlans.js` und die Beispielkarte `SampleTrialCard.jsx` bleiben offen (siehe Abschnitt 6) | `round29.test.mjs` |
| ICS mit 0 Terminen | `icsImport.js` (geprüft, unverändert) | Klare Meldung „Der Kalender enthält keine Termine.“ | `round29.test.mjs`, Edge-Probe, Live-Probe |

## 4. Grenzfälle und Bedienung (echte Läufe)

- **Leere Daten:** alle Module, alle Einstellungskacheln, alle KI-Tabs, Suche, Pläne und jede Unteransicht geöffnet; kein Absturz, keine leere Fläche ohne nächsten Schritt, 0 Konsolenfehler.
- **Sehr viele Daten:** 100 Aufgaben, 30 Klausuren, 30 Termine, 40 Themen, 20 Fehlerheft-Einträge, 8 Projekte; Tagesblick nach 639 ms bereit, 30 Klausur-Reiter im Lernweg, kein Überlauf. Die Aufgabenliste bleibt lang (offener Punkt).
- **Zwei Klausuren am selben Tag:** im Tagesblick „2 Klausuren an diesem Tag“, im Lernweg gemeinsamer Wiederholungstag, beide Reiter und Pläne mit eigenem Titel.
- **Klausur gestern:** kein falscher Countdown; „Keine kommende Klausur“, „Alle 1 gespeicherten Klausuren liegen in der Vergangenheit“, Anlegen-Knopf.
- **Fach ohne Noten:** Notenansicht bleibt verständlich, Formular und leerer Zustand funktionieren.
- **Import mit 0 erkannten Terminen:** „Der Kalender enthält keine Termine.“, kein Absturz, kein Übernehmen-Knopf.
- **Größen und Darstellung:** 320 × 720, 768 × 1024, 667 × 375 quer, 1280 × 900 hell und dunkel, hoher Kontrast und „Bewegung reduzieren“ (`data-dc-motion="reduce"`, `mode=reduce`); 0 Überläufe, 0 abgeschnittene Texte.
- **Bedienung:** Aufgabe, Note, Termin, Projekt, Themenpaket, Lernweg, Wunsch, Suche (Treffer und keine Treffer), Pläne + Warteliste, Kalender-Import, Selbsttest und Einstellungen wirklich geklickt und gespeichert.

## 5. Sprache

Alle in den 163 Ansichten sichtbaren Texte wurden gesammelt und auf KI-Klang geprüft; zugeklappte Aufklapp-Bereiche (Pläne, Heute, KI-Tabs, Rechtliches) wurden zusätzlich über ihren DOM-Text gelesen. Kein „revolutionär“, kein „ganz einfach“, keine leeren Versprechen, keine Werbefloskeln. Auffällig waren vor allem **Überclaims, Widersprüche und ein Grammatikfehler**, nicht Hype: „Echte Simulation“ gegen „keine echte Prüfung“, die falschen Aufrufgrenzen 20/100, rohe ISO-Daten, der doppelte „oben“-Satz und „Alle 1 gespeicherten Klausuren“. Alles korrigiert. **Verbleibend:** In der geschlossenen Unlimited-Plan-Karte steht weiter „KI läuft über deinen eigenen Schlüssel oder eine faire Tagesgrenze“ und „KI-Anfragen über deinen eigenen Schlüssel“ (Quelle `src/lib/aiPlans.js`, in R29 nicht direkt geändert); die Beispielkarte der Intro (`SampleTrialCard.jsx`) sagt ebenfalls „KI-Anfragen laufen dann direkt über deinen Schlüssel“. Außerdem erklärt die KI-Kostenbremse drei Grenzen (Aktionen pro Plan, harte Aufrufe, Dollar-Limit) auf mehreren Tabs; korrekt, für 15-Jährige aber viel auf einmal.

## 6. Offene Verbesserungen (nicht angefangen, mit Aufwand)

| Punkt | Aufwand | Warum offen |
| --- | --- | --- |
| Echte Bezahlung und serverseitige Planprüfung | groß | Braucht Zahlungsanbieter, Backend, Verträge; Pläne sind bewusst nur Vorschau, Kauf fehlt. |
| Warteliste wirklich anschließen | mittel | Braucht Cloudflare-Worker-Endpunkt und Datenschutz-Freigabe; heute nur Mail-Entwurf/Kopieren, ehrlich benannt. |
| KI-Läufe mit echtem Schlüssel prüfen | mittel | In R29 waren keine KI-Kosten erlaubt; Selbsttest und KI-Wege nur mit Attrappe/ohne Schlüssel geprüft. |
| Drei KI-Grenzen in einer Statuskarte bündeln | mittel | Aktionen, Aufrufe und Dollar-Limit sind korrekt, aber über Plan- und Kostenbremse-Tab verteilt. |
| 30 Klausuren im Lernweg gruppieren (z. B. „nächste 5“, Rest einklappen) | mittel | 30 Reiter sind bedienbar, aber lang; bei 30 Klausuren entstehen 30 Planblöcke. |
| 100 Aufgaben seitenweise oder nachladen | mittel | Liste bleibt flüssig (639 ms Ladezeit), wird aber sehr lang. |
| Plan-Karte und Beispielkarte auf „KI-Aufrufe“ vereinheitlichen | klein | `src/lib/aiPlans.js` (Generator) und `SampleTrialCard.jsx` sagen weiter „KI-Anfragen … oder eine faire Tagesgrenze“; drei ältere Tests erwarten die alte Formulierung, deshalb in R29 nur im Bericht offengelegt und nicht direkt in `src/**` geändert. |
| Doppelte Einleitung in Einstellungen → Module/Reihenfolge entfernen | klein | Sichtbar doppelt („Module Tippe Module an oder ab…“ zweimal); reine Text-/Layoutdopplung. |
| Preistabelle auf 320 px deutlicher scrollbar machen | klein | Tabelle scrollt horizontal, wirkt aber wie abgeschnitten; Hinweis „seitlich wischen“ fehlt. |
| Installation: Titel „aufs Handy“, Text nennt „PC oder Tablet“ | klein | Kein Fehler, aber uneinheitlich; auf dem Desktop schwer prüfbar. |
| Suche auf Notizen, Materialien und Klausuren erweitern | mittel | Heute bewusst nur Aufgaben, Karteikarten, Themenpakete; Text sagt das klar. |
| Lokale Daten verschlüsseln | groß | Dokumentiert offen; nur Sicherung und KI-Schlüssel sind verschlüsselt. |

## 7. Prüfläufe (finaler Build)

| Lauf | Umfang | Ergebnis |
| --- | --- | --- |
| `npm test` | **554 Tests**, davon **11 neue** in `round29.test.mjs` | **554/554 bestanden**, 0 Fehler |
| R29-Flows (`r29-flows.mjs`) | je 28 Prüfungen, 10 Screenshots | **Chromium 28/28, Firefox 28/28, WebKit 28/28**; WebKit 10 Test-Harness-CSP-Meldungen getrennt |
| Browser-Suite (`r29-browsers.mjs`) | 113 / 113 / 112 Prüfungen, je 22 Screenshots | **Chromium 113/113, Firefox 113/113, WebKit 112/112**; 0 Findings, 0 Fehler, 0 Überläufe; Chromium 5 erwartete Mock-Netzfehler, WebKit 21 CSP-Meldungen + 3 Mock-Netzfehler getrennt |
| Kontrast/Tablet R27-Ansichten (`r29-contrast.mjs`) | 52 Ansichten, 10 Prüfungen | **0 Findings, 0 Überläufe** |
| Kontrast/Tablet R28-Ansichten (`r29-new-contrast.mjs`) | 42 Ansichten, 7 Prüfungen | **0 Findings, 0 Überläufe** |
| R29-Fixes Kontrast (`r29-fixes-contrast.mjs`) | 5 Ansichten (Pläne hell/dunkel, 320 px Erinnerungen, Selbsttest, Kostenbremse) | **0 Findings, 0 Überläufe** |
| Druck (`r29-print.mjs`) | Chromium 28, Firefox 34, WebKit 25 Prüfungen | **0 Fehler, 0 Findings**; PDFs 3/3/0 im Browser (WebKit 3 CSP-Meldungen), 9 Raster-PDFs separat |
| PDF-Nachprüfung (`r29-pdf.py`) | 9 PDFs (3 Ansichten × 3 Engines) | **keine Fehler**, A4, je 1 Seite |
| Offline (`r29-offline.mjs`) | je 22 Prüfungen | **22/22** je Engine; erwartete Mock-Netzfehler 2/1/2; WebKit 7 CSP-Meldungen getrennt |
| Bewegung (`r29-motion.mjs`) | je 47 Prüfungen, 28 Screenshots | **47/47** je Engine, 0 Fehler, 0 Überläufe; WebKit 28 CSP-Meldungen getrennt |
| Übergänge (`r29-transitions.mjs`) | 2 WebM-Videos | 2/2 ok |
| Detail-Probe (`r29-pruefung.mjs chromium`) | **163 Ansichten**, 19 Module/Einstellungen, 10 Szenarien | **0 Findings, 0 Fehler, 0 Überläufe**, 0 ISO-Daten in sichtbaren Texten |
| `check-patches.mjs` | Patch-/Marker-Prüfung | `done failed 0` |
| `App.jsx` | Zeilenlimit | 1189 Zeilen (< 1200) |

**Build (Workspace und Deploy-Klon identisch):** JS `index-iEU3s5on.js` 213.930 B (69.613 B gzip), CSS `index-Ck76F5DL.css` 270.007 B (47.409 B gzip), `sw.js` 9.533 B (3.177 B gzip), **156 Precache-Einträge** (7.218,05 KiB).

## 8. Grenzen der Prüfung

- Keine echten KI-Anfragen und keine echten Schlüssel: ausdrücklich keine KI-Kosten. Der Selbsttest und die KI-Wege wurden mit Attrappe bzw. ohne Schlüssel geprüft; ein echter Gemini-Aufruf mit Rechnung bleibt offen.
- Keine echte Zahlung, keine echte Warteliste, kein echter WebUntis-Login: beides ist in der App bewusst nicht angeschlossen.
- Geprüft wurde auf Windows mit Chromium, Firefox und WebKit (Playwright) sowie 320/667/768/820/1180/1280 px; kein echtes Handy, kein Screenreader, keine weiteren Browser.
- **Sprachabdeckung:** Die 163 Ansichten speichern den sichtbaren Text; geschlossene Aufklapp-Bereiche wurden nicht in jeder Ansicht geöffnet, sondern stichprobenartig über DOM-Text geprüft (Pläne, Heute, KI-Tabs, Rechtliches). Dabei fiel die verbliebene Plan-Karten-Formulierung auf; sie steht offen in Abschnitt 6.
- Die Testwerkzeug-Meldungen (WebKit-CSP-Hashes, absichtliche Mock-Netzfehler) sind getrennt gezählt und keine App-Fehler.

## 9. Deploy und Live-Nachweis

- **Code-Commits:** **`6ea4dae`** (513 Dateien: 501 neu, 12 geändert; 727 Einfügungen, 21 Löschungen) mit allen R29-Fixes, 10 Tests, Testdateien, Prüfbericht und Screenshots; danach **`9b2a893`** (238 Dateien, 63 Einfügungen, 37 Löschungen) mit dem Einzahl-Fix im leeren Lernweg, dem 11. R29-Test, korrigierten Berichten und aktualisierten Screenshots des finalen Builds. Beide auf `main` nach `https://github.com/Phil089669/daily.git` gepusht; der Doku-Nachzug mit diesem Abschnitt und den finalen Live-Bildern folgt als eigener Commit.
- **Deploy-Läufe:** **51750540012** (`https://github.com/Phil089669/daily/actions/runs/51750540012`) und **51753108153** (`https://github.com/Phil089669/daily/actions/runs/51753108153`), jeweils `gh run watch <ID> --exit-status` → **success**.
- **Build im Klon (final):** `npm test` **554/554**, `npm run build`, `npm run build:web`, `npm run build:app` alle mit Exit 0; gleiche Dateinamen und Größen wie im Workspace: JS `index-iEU3s5on.js` 213.930 B (69.613 B gzip), CSS `index-Ck76F5DL.css` 270.007 B (47.409 B gzip), `sw.js` 9.533 B (3.177 B gzip), 156 Precache-Einträge (7.218,05 KiB).
- **Live-Hashes (final, `9b2a893`):** `.dc-tmp/live29-hashes.json`: **250 Dateien** gegen `https://phil089669.github.io/daily/` geladen, **248 bytegleich, 0 Fehler**, 2 Service Worker nur in der Precache-Reihenfolge anders (`app/sw.js` 156/156, `sw.js` 65/65, `setsEqual=true`). App-JS `app/assets/index-iEU3s5on.js` MATCH `a917ee44…`, App-CSS `app/assets/index-Ck76F5DL.css` MATCH `3903b967…`, App-HTML `app/index.html` MATCH `b5fbd7d2…`, Startseite `index.html` MATCH `75201b71…`.
- **Live-Probe (final):** `.dc-tmp/live29.mjs` (Chromium gegen Live-URL) → **0 Konsolenfehler, 0 Seitenfehler**, Exit 0; Landing 5 Pläne/0 Kaufbuttons. Zwei Klausuren am selben Tag: Reiter „Klausur Alpha“/„Klausur Beta“, Plan „Klausur Beta“, Tagesblick „2 Klausuren an diesem Tag“. Pläne über die Einstellungs-Kachel erreichbar. KI-Kostenbremse „0 / 8“ und „0 / 248“. 320 px: Erinnerungen Überlauf 0, alle 4 Vorlauf-Knöpfe (5/15/30/60 Min.) sichtbar und ungeklippt; Selbsttest Überlauf 0, 0 getrennte Elemente außerhalb eines Scrollbereichs; Kalender-Import mit 0 Terminen meldet „Der Kalender enthält keine Termine.“, kein Doku-Pfad.
- **Live-Screenshots:** 7 PNG unter `docs/screenshots/round29/live/` (Tagesblick-Fokus, Lernweg gleicher Tag, Pläne, KI-Kostenbremse, 320 px Erinnerungen, Selbsttest, Import leer).
- **Screenshots gesamt:** **500 Dateien** unter `docs/screenshots/round29/` (488 PNG, 9 PDF, 2 WebM, 1 Bericht `BERICHT.md`); Live-Bilder und dieser Abschnitt kamen im Doku-Nachzug dazu.
- **Nachbesserung nach Prüfung:** Einzahl-Fehler im leeren Lernweg behoben (`ExamPathView.jsx`), Test dafür ergänzt (11 R29-Tests); Flows in drei Engines (28/28), Browser-Suiten (113/113/112) und die 163-Ansichten-Probe erneut grün (0 Findings, 0 Überläufe, 0 ISO-Daten, 639 ms bei 100 Aufgaben). Kontrast (52 + 42 + 5 Ansichten), Offline (22/22), Druck/PDF und Bewegung (47/47) liefen auf demselben CSS und Quellstand; die Änderung betraf nur einen Text in einem leeren Zustand.
- **Grenzen:** Die Live-Probe ist wie alle Läufe ein Browserlauf mit Attrappen für Warteliste/Wunschkasten und ohne echten KI-Schlüssel; sie ersetzt keinen Test auf echtem Handy oder mit echtem Anbieterkonto.
