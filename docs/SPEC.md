# Daily – Spezifikation

Persönliche Web-App (PWA) mit fünf Bereichen: **Heute** (Daily Checker), **Sport**, **Lernen** (Schule und Denktraining), **Fokus** und **Statistik**. Genutzt auf dem iPhone vom Homescreen und am PC im Browser, mit denselben Daten auf beiden Geräten.

Stand: 17.11.2026. Grundlage sind die ursprüngliche Spezifikation, die Antworten auf die offenen Fragen, die Änderungen und die beiden Ergänzungen „Sync und iPhone-Widget“ und „Sport“ vom 25.10.2026. Die Ergänzungen haben Vorrang vor der ursprünglichen Spezifikation. Am 17.11.2026 geändert: Anmeldung per Passwort statt Code, Sport als Phase 2. Am 12.12.2026 ergänzt: Apple-Design und Tagesplan (Abschnitt 6) als neue Phase 2; alle weiteren Phasen rücken eins nach hinten.

## Tech-Stack und Infrastruktur

- React + TypeScript + Vite + Tailwind
- PWA (vite-plugin-pwa): offline nutzbar, auf dem iPhone zum Homescreen hinzufügbar. Neue Versionen werden nie mitten in der Nutzung eingespielt, sondern beim nächsten Start.
- Deployment auf GitHub Pages per GitHub Action, öffentliches Repo `daily`. Tests laufen vor jedem Deployment; schlägt einer fehl, wird nicht deployt.
- Mobile-first, Dark Mode (Standard; Hell und „Wie System“ wählbar), große Touch-Ziele. Am PC eine Seitenleiste statt der Tab-Leiste. Gestaltung im Apple-Stil (Abschnitt 6).
- Navigation: Tabs Heute · Sport · Lernen · Fokus · Statistik (am PC zusätzlich Planen), Einstellungen über das Zahnrad. `#/denken` leitet auf `#/lernen` um. Hash-Routing, weil GitHub Pages keine Client-Routen kennt.

## Sync und Anmeldung

- Backend: Supabase (Postgres, Auth, Row Level Security) in Frankfurt (`eu-central-1`), kein eigener Server. Row Level Security auf allen Tabellen.
- Login per E-Mail-Adresse und Passwort, damit die Anmeldung in der Homescreen-App passiert und nicht in Safari. Die Sitzung bleibt dauerhaft angemeldet.
  - Das Formular nutzt die passenden `autocomplete`-Werte (`username`, `current-password`, `new-password`). So schlägt der iPhone-Schlüsselbund ein Passwort vor, füllt es aus und speichert es.
  - Passwort vergessen: Reset per Link aus der Mail. Der Link darf in Safari aufgehen; dort wird das neue Passwort gesetzt, danach meldet man sich damit in der App an.
  - Passwort ändern geht auch in den Einstellungen.
  - Ein Code per Mail (OTP) war geplant, geht aber nicht: Kostenlose Supabase-Projekte, die ab dem 3. Juni 2026 angelegt wurden, dürfen ihre Mail-Vorlagen nur mit eigenem SMTP-Server ändern, und die Standard-Mail enthält nur einen Link.
- Nur ein Nutzer: Nach dem Anlegen des Kontos wird die Registrierung in Supabase deaktiviert.
- Gleiche Daten auf PC (Browser) und iPhone (Homescreen-Web-App).
- Offline-first: Dexie (IndexedDB) ist der lokale Cache. Änderungen werden gepuffert und bei Verbindung synchronisiert. Konflikte löst „letzte Änderung gewinnt“ pro Eintrag.
- JSON-Export/-Import bleibt als Backup.
- Supabase-URL und anon key sind Build-Variablen der GitHub Action. Der Service-Key liegt nur in den Secrets der Edge Functions, nie im Repo.
- Kostenlose Supabase-Projekte pausieren nach 7 Tagen ohne Nutzung. Das ist akzeptiert; es gibt kein Keep-alive.

## 1. Daily Checker (Heute)

- Gewohnheiten anlegen, bearbeiten, sortieren, archivieren und löschen: Name, Slug, Kategorie, Häufigkeit (täglich, bestimmte Wochentage, X-mal pro Woche), Tagesziel.
- **Slug**: fest und kurz (z. B. „lesen“). Über ihn spricht die Kurzbefehle-API die Gewohnheit an.
- **Tagesziel**: Standard 1, optional mit Einheit (z. B. „2× meditieren“, „8 Gläser Wasser“). Es ersetzt „X-mal pro Tag“ und „Zählziel“. Bei „X-mal pro Woche“ zählt jeder Tag, an dem das Tagesziel erreicht ist.
- Startseite = Heute-Ansicht: alles Fällige auf einen Blick, Abhaken mit einem Tap, Zähler per Tap, Rückgängig-Funktion. Dazu die Sport-Einheit des Tages als abhakbare Gewohnheit (siehe Abschnitt 3).
- **Nachtragen**: In der Heute-Ansicht kann man zu vergangenen Tagen zurückblättern.
- **Aussetzen**: pro Gewohnheit und Tag (krank, Urlaub). Bricht die Streak nicht und verlängert sie nicht.
- **Tageswechsel** um 04:00 statt Mitternacht (einstellbar). Jeder Eintrag speichert sein Datum nach diesem Tageswechsel. Eine spätere Änderung der Einstellung verschiebt die Historie nicht.
- Ändert sich die Häufigkeit einer Gewohnheit, gilt das ab dem Änderungstag; alte Quoten bleiben korrekt.
- Streaks pro Gewohnheit, Heatmap im GitHub-Contribution-Stil, Wochen-/Monatsstatistik mit Erfüllungsquote. Die Woche beginnt am Montag.

## 2. Weniger Handy, mehr Fokus

Die App selbst darf nicht süchtig machen: kein Feed, keine Abzeichen, keine Zahl am App-Icon, höchstens eine Erinnerung pro Tag. Abhaken muss in unter 30 Sekunden erledigt sein; die App öffnet direkt in der Heute-Ansicht.

- **Fokus-Timer** für Deep-Work-Blöcke, Fokuszeit pro Tag wird geloggt. Der Timer rechnet mit Zeitstempeln und loggt korrekt, auch wenn die App zwischendurch geschlossen wird. Optional bleibt der Bildschirm an, am Ende kommt ein Gong. Zusätzlich gibt es eine Stoppuhr ohne festes Ende (Obergrenze 6 Stunden). Eine Sitzung kann eine Bezeichnung und ein Projekt tragen. Der Fokus-Tab zeigt Woche, Zeit pro Projekt und die heutigen Sitzungen.
- **Statistik-Tab**: Kennzahlen der Woche (Gewohnheiten, Fokus, erledigte Aufgaben, Bildschirmzeit) mit fairem Vergleich zur Vorwoche (gleich viele Tage). Dazu Verläufe für Fokus, Bildschirmzeit und Stimmung über 30 Tage, erledigte Aufgaben über 8 Wochen und die Gewohnheitsstatistik.
- **Bildschirmzeit** täglich manuell eintragen (aus den iPhone-Einstellungen abgelesen), standardmäßig für gestern, weil der heutige Tag noch läuft. Zielwert, Verlauf als Diagramm mit 7-Tage-Schnitt.
- Vorbelegte, löschbare Gewohnheiten: „Handy nicht im Schlafzimmer“, „Erste Stunde nach dem Aufstehen ohne Handy“, „20 Min. lesen“.
- **Erinnerung**: echte Web-Push-Nachricht über Supabase (Cron + Edge Function). Sie wird nur gesendet, wenn noch etwas offen ist, und nennt die offenen Punkte. Höchstens eine Nachricht pro Tag, Uhrzeit einstellbar.

## 3. Sport

Der Trainingsplan ist vorinstalliert; alles ist editierbar.

### Sport-Tab

- Wochenplan, Einheiten und Übungen sind editierbar; eigene Einheiten lassen sich anlegen.
- Die Heute-Ansicht zeigt automatisch die Einheit des Tages als abhakbare Gewohnheit. Tippen öffnet sie.
- In der Einheit: Sätze einzeln abhaken, Wiederholungen und Gewicht (kg) eintragen, Pausentimer, Notiz.
- Programmstart-Datum einstellbar. Die App berechnet die Programmwoche und zeigt automatisch die passende Version (siehe Steigerung).
- Verlauf pro Übung als Diagramm.
- Training und Joggen werden synchronisiert und sind auch über die Kurzbefehle-API abhakbar.

### Wochenplan (Standard)

| Tag | Einheit |
| --- | --- |
| Mo | Einheit A |
| Di | Oberkörper + Joggen |
| Mi | Einheit B |
| Do | Oberkörper + Joggen |
| Fr | Einheit A |
| Sa | Sprints (ab Woche 7) |
| So | Joggen |

- Täglich: Couch Stretch.
- Oberkörper: leere Einheit anlegen; die Übungen trägt der Nutzer selbst ein.
- Joggen: locker im Gesprächstempo. Eintragen: Minuten, km (optional), Schmerz Füße/Waden 0–10 mit Verlaufsdiagramm.

### Einheit A – Kraft & Sehnen

1. Einbeiniges Wadenheben auf Stufe, Hantel in der Hand – 3×8–12 pro Bein, 3 Sek hoch / 3 Sek runter (wichtigste Übung für Achillessehne und Fuß)
2. Wadenheben im Sitzen, Hanteln auf den Knien – 3×15
3. Bulgarian Split Squats mit zwei Hanteln – 3×8 pro Bein
4. Einbeiniges rumänisches Kreuzheben – 3×8 pro Bein
5. Einbeiniger Hip Thrust, Rücken auf dem Sofa, Hantel auf der Hüfte – 3×10, oben 2 Sek halten, voll durchstrecken
6. Hängendes Knieheben an der Klimmzugstange – 3×10 (Hüftbeuger für den Sprint)

### Einheit B – Explosiv & Reaktiv (barfuß oder flache Schuhe)

Aufwärmen: 5 Min locker, A-Skips, B-Skips

1. Pogo Jumps – 3×20 (nur aus den Füßen, Sprunggelenke steif, Bodenkontakt so kurz wie möglich)
2. Squat Jumps – 4×5
3. Standweitsprung – 4×4 (Hüfte beim Absprung komplett strecken)
4. Wechselsprünge – 3×6 pro Bein
5. Einbeinige Seit-Hops über eine Linie – 3×10 pro Bein (ab Woche 4)
6. Fußprogramm: Zehengang 30 Sek, Fersengang 30 Sek, Short Foot 3×10 (Fußgewölbe anspannen, Zehen nicht krallen)

### Täglich

Couch Stretch – 2×1 Min pro Seite, dabei Po anspannen (Timer mit Seitenwechsel-Signal)

### Sprints (Samstag, ab Woche 7)

6–8 Sprints über 20–30 m, 2–3 Min Pause (Timer). Hinweis: nie müde sprinten, Qualität vor Menge.

### Steigerung (automatisch nach Programmwoche)

- Woche 1–3: Einheit B nur Pogo Jumps 2×20 und Squat Jumps 2×5 (halbe Satzzahl, aufgerundet)
- Woche 4–6: Einheit B komplett. Einbeiniges Wadenheben: Wiederholungen steigern; sobald in allen Sätzen 12 sauber geloggt sind, schlägt die App vor, oben 3 Sek zu halten.
- Ab Woche 7: Sprints am Samstag aktiv

### Übungsanleitungen mit Bildern

Jede Übung hat eine Detailseite:

- Bilder aus free-exercise-db (github.com/yuhonas/free-exercise-db, Unlicense/Public Domain) werden ins Projekt kopiert, offline verfügbar, nicht gehotlinkt. Nur verwenden, wenn die Übung wirklich passt (z. B. nicht normales Wadenheben für die einbeinige Variante). Die Zuordnung Übung → DB-Eintrag wird in einer Tabelle dokumentiert und dem Nutzer zur Kontrolle gezeigt.
- Für Übungen ohne passenden Eintrag (z. B. Pogo Jumps, Couch Stretch, Short Foot, A-/B-Skips, Seit-Hops, Zehen-/Fersengang): eine selbst erstellte animierte SVG-Strichfigur (Start- und Endposition in Endlosschleife).
- Auf Deutsch: 3–5 Ausführungshinweise, 2–3 typische Fehler, Tempo/Halten, Zielmuskeln.
- Button „Video ansehen“: öffnet die YouTube-Suche nach „<Übungsname> richtige Ausführung“ (keine festen Video-Links).
- Keine Bilder von anderen Websites übernehmen.
- Die Zuordnung steht in `docs/BILDQUELLEN.md` und in der App unter „Woher die Bilder kommen“.

### Umsetzung (2026-12-13)
- Seiten: Sport-Tab (Heute, Woche, Verlauf, Übungen), Einheit `#/sport/einheit/<Tag>/<Einheit>`, Übung, Übung bearbeiten, Einheit bearbeiten, Wochenplan, Bildquellen.
- In der Einheit: Sätze mit Wiederholungen und kg abhaken; danach startet der Pausentimer mit Gong. Übungen auf Zeit haben einen Halte-Timer, bei „pro Seite“ mit Signal zum Seitenwechsel. Der letzte Satz schließt die Einheit ab.
- Joggen wird mit Minuten, Kilometern und Schmerz (0–10) eingetragen; Verlauf mit Laufminuten und Schmerz-Diagramm.
- Heute zeigt die Einheiten des Tages unter „Sport“ in der Gewohnheiten-Karte. Der Kreis hakt die ganze Einheit ab, die Zeile öffnet sie. Einheiten zählen in Ringen und Zusammenfassung wie Gewohnheiten.
- Wochenplan und Programmstart liegen in den Einstellungen (`sportPlan`, `sportStart`), jede Einheit im Plan mit „ab Woche“.

## 3b. Lernen: Schule (seit 2026-12-13)

Der Tab „Lernen“ ersetzt „Denken“. Das Denktraining (Abschnitt 4) wird später ein Teil davon.

### L1 Schule verbinden (fertig)
- WebUntis: Stundenplan mit Entfall und Vertretung (7 Tage zurück, 14 voraus), Hausaufgaben (±30 Tage), Prüfungen (bis 180 Tage voraus).
- IServ: offene Aufgaben, kommende Termine, Benachrichtigungen. Zwei-Faktor-Anmeldung und Anmeldungen, die auf eine andere Seite umleiten (z. B. Schuldock), gehen noch nicht.
- Beide Systeme haben keine offizielle Schnittstelle für Schüler. Genutzt werden die Endpunkte der eigenen Web-Oberflächen; ändert die Schule oder der Hersteller etwas, kann der Abgleich brechen. Fehler stehen dann in den Einstellungen und auf dem Lernen-Tab.
- Zugangsdaten gibt man einmal in den Einstellungen ein. Die Edge Function `school` prüft die Anmeldung, speichert das Passwort AES-GCM-verschlüsselt (Schlüssel `SCHOOL_KEY` nur in den Function-Secrets) in `school_accounts`, die nur die Funktion lesen kann, und schreibt die Einträge nach `school_items` (für die App nur lesbar).
- Abgleich beim Öffnen der App, wenn die Daten älter als 30 Minuten sind, und per Knopf. Stündlicher Abgleich im Hintergrund kommt mit L3.
- Abhaken von Hausaufgaben und Aufgaben passiert nur in Daily (`school_marks`); Untis und IServ bleiben unverändert.
- Lernen-Tab: Überblick (offene Aufgaben, nächste Prüfung, Stunden heute, Stundenplan, Neues aus IServ), Aufgaben (überfällig, heute, morgen, diese Woche, später; Erledigte einblendbar), Prüfungen mit Countdown.
- Heute: Karte „Schule“ mit Entfall, Hausaufgaben bis morgen zum Abhaken und Prüfungen der nächsten 7 Tage; die Zusammenfassung nennt fällige Hausaufgaben.

### L2 Lernpfade mit KI (seit 2026-12-14)
- **Prüfung anlegen** (`#/lernen/neu`, aus einer Untis-Prüfung mit „Plan erstellen“ vorausgefüllt): Fach, Termin und Art, Zielnote (Noten oder Punkte) und Klassenstufe, Material, Themen, Plan. Entwürfe werden nach jedem Schritt gespeichert.
- **Material**: Fotos (in der App auf 1600 px JPEG verkleinert) und PDFs, zusammen höchstens 12 MB, oder eingefügter Text. Sonnet 5.5 schreibt daraus einen Lernzettel und schlägt Themen vor. Die Dateien werden nicht gespeichert, nur der Lernzettel (`study_packs`).
- **Plan** (`buildPlan` in `src/domain/learn.ts`): Lerneinheiten vom heutigen Tag bis zum Tag vor der Prüfung, Stufen Verstehen → Anwenden → Verknüpfen im Verhältnis 4:3:2, die letzte Einheit ist die Generalprobe. Jede Einheit endet mit einer Boss-Runde. Schritte: Lernkarten mit Kurzcheck, Karteikarten, Quiz, Erklär-Aufgabe (Feynman), Wiederholen, Boss-Runde; dazu die Probeklausur.
- **Inhalte** baut die Edge Function `learn` pro Schritt mit Sonnet 5.5 (`study_nodes`), erst den ersten allein, dann drei gleichzeitig, damit Regeln und Lernzettel aus dem Prompt-Cache kommen. Gebaut wird die aktuelle und die nächste Einheit, sobald der Pfad offen ist.
- **Fragetypen**: Multiple Choice, Wahr/Falsch, Lückentext (ein Tippfehler wird bei längeren Wörtern verziehen), Zuordnen, Reihenfolge, Kurzantwort. Kurzantworten und Erklärungen bewertet Haiku 5.5, „Warum?“ erklärt einen Fehler ebenfalls mit Haiku.
- **Karteikarten** mit FSRS-7 (`ts-fsrs`, `src/domain/fsrs.ts`), Bewertung Nochmal/Schwer/Gut/Leicht, nie später fällig als am Abend vor der Prüfung. Fällige Karten aller Prüfungen unter `#/lernen/karten`.
- **Bereitschaft** pro Thema: 50 % Quiz-Treffer (Halbwertszeit 3 Tage), 30 % Erinnerung der Karteikarten, 20 % beste Boss-Runde oder Probeklausur; daraus eine geschätzte Note.
- **Kosten**: jede Anfrage steht mit Tokens und Dollar in `ai_usage` (für die App gesperrt). Monatslimit in den Einstellungen (Standard 10 $), die Funktion lehnt darüber ab. Bei Sonnet ist der serverseitige Fallback bei Ablehnungen eingeschaltet (`fallbacks: "default"`).
- **Design** wie der Rest der App, ohne Maskottchen: Glas-Kacheln in gedeckten Verläufen je Fach und Einheit, dünne große Zahlen.

### L3 Erinnerungen (geplant)
Push-Erinnerungen für Hausaufgaben, Prüfungen und Lerneinheiten, Abgleich im Hintergrund per Cron.

## 4. Denktraining (Kernstück)

Tägliche Session von 30, 45 oder 60 Minuten (wählbar), automatisch aus Blöcken zusammengestellt. Die Session zählt als Gewohnheit im Daily Checker.

Session-Aufbau:

- 5 Min. Kopfrechnen zum Aufwärmen, danach 3, 4 oder 5 Blöcke à 8–11 Min. (bei 30, 45 oder 60 Min.).
- Welche Module drankommen, richtet sich danach, was am längsten nicht trainiert wurde und wo die Schwächen liegen. Wiederholungen werden eingestreut.
- Pausieren und Fortsetzen am selben Tag, auch nach einem App-Neustart.
- Die Gewohnheit „Denktraining“ gilt als erledigt, sobald die Session fertig ist.
- **Freies Üben** einzelner Module: aktualisiert das Rating, zählt aber nicht als Session.

Module (alle Aufgaben prozedural generiert):

1. Kopfrechnen unter Zeitdruck: Grundrechenarten, Prozent, Brüche, Quadrate, Überschlag
2. Zahlenfolgen und Muster
3. Logik: Syllogismen, Aussagenlogik, Knights-and-Knaves, Mini-Sudoku (4×4, 6×6) und KenKen (3×3 bis 6×6) mit eindeutiger Lösung. Der Lösungsweg kommt aus den Schritten des Lösers.
4. Wahrscheinlichkeit und Erwartungswert: Würfel, Karten, Münzen, bedingte Wahrscheinlichkeit
5. Matrizen-Rätsel im Raven-Stil als generierte SVG-Muster. Die falschen Antworten sind so gebaut, dass man die Lösung nicht allein aus den Optionen erraten kann.
6. Arbeitsgedächtnis: Zahlenspanne rückwärts, Dual-N-Back (max. 10 Min.; Position + Buchstabe über die Sprachausgabe des iPhones, dazu eine stumme Variante mit Position + Farbe)
7. Schätzen und Kalibrierung: Fermi-Fragen mit 90-%-Intervall, Auswertung der Trefferquote. Fragenkatalog als JSON, mind. 150 Fragen mit belegbarer Antwort (Quelle, Stand-Jahr).

Anforderungen:

- Adaptive Schwierigkeit pro Modul: Elo-ähnliches Rating, Start 1000 („mittel“), Ziel ca. 75 % Trefferwahrscheinlichkeit. Intern pro Aufgabentyp, angezeigt pro Modul.
- Sofortiges Feedback, bei Fehlern Lösungsweg anzeigen.
- Falsch gelöste Aufgabentypen kommen per Spaced Repetition wieder: später in derselben Session, dann nach 1, 3, 7 und 21 Tagen, jeweils als neu generierte Aufgabe.
- Schätzen: Intervall-Score auf log-Skala (Treffer und Breite), damit riesige Intervalle nichts bringen. Angezeigt wird die Trefferquote neben dem Ziel von 90 %.
- Statistik pro Modul: Genauigkeit, Tempo, Level-Verlauf als Diagramm.
- Zusammenfassung am Session-Ende.

## 5. Kurzbefehle-API und iPhone-Widget

### API

- Supabase Edge Function als kleine REST-API, abgesichert mit einem persönlichen API-Token (in der App erzeugbar und widerrufbar, nur gehasht gespeichert).
- `POST /checkin {habit}` → abhaken bzw. Zähler +1. Antwort als kurzer Text, z. B. „Lesen ✓ · 5/8 heute“.
- `POST /undo {habit}` → letzte Aktion rückgängig.
- `GET /today` → offene Gewohnheiten als Text.
- Gewohnheiten werden über ihren Slug angesprochen. Der Tageswechsel (04:00) gilt auch in der API.

### Einrichtungsseite „iPhone-Widget“ (in den Einstellungen)

- Pro Gewohnheit URL, Header und Body zum Kopieren.
- Anleitung: Kurzbefehl mit „Inhalte von URL abrufen“ (POST, Authorization-Header) und „Mitteilung anzeigen“; alle Kurzbefehle in einen Ordner „Daily“; großes Kurzbefehle-Widget mit diesem Ordner auf den Homescreen.
- Nur Aktionen verwenden, die im Widget laufen, ohne die Kurzbefehle-App zu öffnen.

## 6. Apple-Design und Tagesplan

### Design
- Gestaltung nach Apples Prinzipien für flüssige Oberflächen (WWDC „Designing Fluid Interfaces“ u. a.), übertragen ins Web.
- Systemschrift (auf dem iPhone SF Pro) mit größenabhängiger Laufweite und Zeilenhöhe; Größen in `rem`, damit die iPhone-Textgröße greift.
- Durchscheinende Tab-Leiste und Kopfzeilen (`backdrop-filter`), Inhalt scrollt darunter. Bei „Transparenz reduzieren“ deckend.
- Feedback sofort beim Berühren, nicht erst beim Loslassen.
- Sheets folgen dem Finger 1:1, lassen sich mit Schwung wegwischen (Federn mit Geschwindigkeitsübergabe, Gummiband am Rand) und jederzeit wieder greifen.
- Federn statt fester Animationsdauern; Federn ohne Nachschwingen als Standard, leichtes Nachschwingen nur nach einem Wisch.
- „Bewegung reduzieren“: Überblenden statt Bewegen. „Mehr Kontrast“: deckende Flächen mit klaren Rändern.
- Farben: ruhige, systemnahe Palette in Hell und Dunkel; ein Akzent für „erledigt“.

### Tagesplan (Tab „Heute“)
- Zeitachse des logischen Tages mit „Jetzt“-Linie. Darin: Blöcke, Termine, Börsenzeiten, Kalender-Termine und die Gewohnheiten des Tages (abhakbar wie bisher).
- Oben „Jetzt und als Nächstes“: der laufende und der nächste Block.
- **Wochenvorlage**: Blöcke je Wochentag mit Uhrzeit, Titel, Art (Schule, Lernen, Trading, Projekt, Sport, Sonstiges) und optional Projekt. Einzelne Tage lassen sich abweichend ändern oder ausfallen lassen.
- **Termine und Fristen**: einmalige Einträge mit Datum, optional Uhrzeit, Projekt und Vorwarnung (Standard 7 und 1 Tag vorher). Anstehende Fristen erscheinen als Countdown.
- **Projekte**: Name, Farbe, aktiv bis (danach automatisch ausgeblendet), offene Handgriffe als abhakbare Punkte.
- **Börsenzeiten** in der Zeitzone der Börse berechnet (US-Aktien 9:30–16:00 New York; CME-Futures So 18:00 bis Fr 17:00 New York mit täglicher Pause 17:00–18:00 New York, in Deutschland meist 23:00–00:00), mit US-Feiertagen und verkürzten Tagen. Welche Märkte erscheinen, ist einstellbar.
- **Kalender-Abos** (iCal-Links, z. B. WebUntis-Stundenplan, IServ-Kalender): Eine Edge Function lädt sie, weil Browser fremde Kalender nicht direkt lesen dürfen. Die Links liegen nur in der eigenen Datenbank.
- Persönliche Daten (Projekte, Termine, Links) stehen nie im öffentlichen Repo. Startdaten werden aus einer privaten Datei außerhalb des Repos importiert.

### Heute als Dashboard (Ergänzung 2026-12-12)
- Begrüßung nach Tageszeit, optional mit Namen (Einstellungen → „Du und deine Ziele“).
- **Dein Tag**: drei Ringe für Gewohnheiten, Fokusziel und Top 3. Darunter die Woche als Mini-Ringe; ein Tipp auf einen vergangenen Tag öffnet diesen Tag.
- **Wichtig heute (Top 3)**: bis zu drei offene Aufgaben für heute auswählen oder neu anlegen und abhaken.
- **Schnell notieren**: legt eine Aufgabe an, mit dem Stern zusätzlich in die Top 3.
- **Fokus-Karte**: Fokuszeit des Tages, laufender Timer, Schnellstart (25, 50, Stoppuhr) und „Fokus bis Blockende“.
- **Tagesrückblick**: Stimmung in fünf Stufen und eine Notiz zum Tag.
- Auf dem PC zwei Spalten. Links stehen Jetzt, Top 3 mit Fokus und der Tagesplan, rechts die übrigen Karten.
- Auf dem iPhone Tabs statt einer langen Liste:
  - Heute: Übersicht (Jetzt, Gewohnheiten, Top 3), Plan (Fristen, Tagesplan), Aufgaben (Schnell notieren, Aufgaben), Bilanz (Ringe, Fokus, Rückblick)
  - Fokus: Timer, Verlauf, Bildschirmzeit
  - Statistik: Woche, 30 Tage, Gewohnheiten
- Die Tab-Leiste bleibt beim Scrollen oben stehen. Die App startet in der Übersicht.
- Ziele für Fokus pro Tag (Standard 2 Std.) und Bildschirmzeit (Standard höchstens 2 Std.) sind einstellbar.

### Erinnerungen
- Web-Push über Supabase (Cron + Edge Function), auf dem iPhone für die Homescreen-App (ab iOS 16.4).
- Vor Blöcken mit Erinnerung (Standard 10 Minuten), Vorwarnungen zu Fristen, abends offene Gewohnheiten (höchstens eine Sammelmeldung). Ruhezeiten einstellbar.
- Ersetzt die Erinnerung aus Phase „Fokus, Statistik, Erinnerung“.

### Projektstatus und KI (nachgelagert, sobald Schlüssel vorhanden)
- Status aus privaten Repos (z. B. Wächter-Ampel) über eine Edge Function mit Lese-Token aus den Secrets.
- Morgendliche Tagesübersicht mit Claude Opus über eine Edge Function; API-Key nur in den Secrets, Ausgabenlimit in der Anthropic Console. Ohne Key läuft alles andere unverändert.

## Qualität

- Vitest-Tests für alle Generatoren, mit reproduzierbarem Zufall und hunderten Durchläufen pro Level:
  - Lösung korrekt (z. B. Wahrscheinlichkeiten per vollständiger Aufzählung aller Ausgänge gegengerechnet)
  - Rätsel eindeutig (ein Löser zählt die Lösungen; bei Zahlenfolgen passt keine andere einfache Regel mit anderem nächstem Glied; Syllogismen nur mit Schlüssen, deren Gültigkeit nicht davon abhängt, ob die genannten Dinge existieren)
  - Schwierigkeit skaliert (eine messbare Größe je Generator steigt mit dem Level)
- Tests für Tageslogik (inkl. Zeitumstellung), Streaks, Quoten, Sync und Export → Import.
- Jedes Modul als Plugin mit einheitlichem Interface (`generate`, `check`, `explain`), damit neue Module leicht dazukommen.
- README: lokal starten, deployen, auf dem Handy installieren.

## Phasen

1. Grundgerüst, Daily Checker (inkl. Streaks, Heatmap, Quoten), Supabase-Sync (offline-first mit Dexie als lokalem Cache), Backup
2. Apple-Design und Tagesplan mit Erinnerungen (Abschnitt 6), in Schritten: 2a Design, 2b Tagesplan, 2c Kalender-Abos, 2d Push-Erinnerungen, 2e Projektstatus und KI
3. Sport: Trainingsplan und Übungsseiten mit Bildern
4. Kurzbefehle-API und Widget-Einrichtungsseite
5. Denktraining mit Modul 1, 2, 4
6. Fokus, Statistik (auf Wunsch vorgezogen: Fokus-Tab, Statistik-Tab und Heute-Dashboard sind fertig)
7. Restliche Module

Reihenfolge seit 2026-12-12 auf Wunsch des Users: nach dem Dashboard zuerst Sport (3), dann Denktraining (5). 2c bis 2e folgen, sobald die Zugangsdaten vorliegen. Sport ist seit 2026-12-13 fertig. Danach auf Wunsch: Lernen mit Untis und IServ (Abschnitt 3b), L1 seit 2026-12-13 fertig.

Nach jeder Phase: committen, kurz zusammenfassen, auf OK warten.

## Umsetzungsentscheidungen

- Abhaken, Zähler-Taps und Aussetzen werden als einzelne Ereignisse gespeichert, jedes Tippen ein Eintrag. So gehen Taps von iPhone, PC und Kurzbefehlen nicht verloren, auch wenn sie gleichzeitig passieren. „Rückgängig“ nimmt das letzte Ereignis zurück. Für alle übrigen Einträge (Gewohnheiten, Kategorien, Einstellungen) gilt „letzte Änderung gewinnt“, durchgesetzt auch in der Datenbank.
- Der Tageswechsel wird in der eingestellten Zeitzone berechnet (Standard: Zeitzone des Geräts beim ersten Start), damit App und API denselben Tag sehen.
- Archivieren pausiert eine Gewohnheit ab dem Tag. Die archivierte Zeit zählt weder als verpasst noch für Streaks.
- Vorbelegte Einträge tragen einen alten Zeitstempel, damit sie eigene Änderungen oder Löschungen nie überschreiben.
