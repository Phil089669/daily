# Hinweise für Claude

- Verbindliche Spezifikation: `docs/SPEC.md`. Die UI ist deutsch.
- Arbeitsweise: Phasen laut SPEC. Nach jeder Phase committen, kurz zusammenfassen und auf das OK des Users warten; nie selbst mit der nächsten Phase beginnen.
- Befehle: `npm run dev`, `npm test`, `npm run lint`, `npm run build`. Supabase CLI über `npx supabase`.

## Code

- `src/domain` bleibt frei von DOM und Bibliotheken und importiert mit `.ts`-Endung: Die Edge Functions (Deno) sollen dieselben Regeln nutzen (Tageswechsel, fällige und offene Gewohnheiten).
- `erasableSyntaxOnly` ist an: keine Parameter-Properties im Konstruktor, keine Enums.
- Tageslogik immer über `src/domain/day.ts` (`logicalDay`, `DayKey`). Tests laufen mit `TZ=Europe/Berlin`.
- Tagesplan in `src/domain/plan.ts`: Zeiten sind Minuten auf der Wanduhr; auf der Zeitachse zählen sie ab Tagesbeginn (Offsets), Zeiten vor dem Tageswechsel gehören zum Vortag. Börsenzeiten (`src/domain/markets.ts`) werden in New Yorker Zeit gerechnet und erst dann umgerechnet; der Feiertagstest prüft gegen den offiziellen NYSE-Kalender.
- Persönliche Daten (Projekte, Termine, Kalender-Links) nie ins Repo; sie kommen per Plan-Datei-Import oder über die App.

## Sync

- Jede synchronisierte Tabelle hat `updated_at` (Client, die neuere Änderung gewinnt), `deleted` (Grabstein statt Löschen) und `synced_at` (Server, Cursor fürs Abholen).
- Neue synchronisierte Tabelle: Dexie-Tabelle in `src/data/db.ts`, Eintrag in `syncedTables` und `RecordOf`, Tabellenname in `src/data/remote.ts`, Migration mit Trigger, RLS und Realtime (siehe die Schleife in der ersten Migration).
- Schreiben nur über `Store.save`, damit jede Änderung in die Upload-Warteschlange kommt.
- Abhaken, Zähler und Aussetzen sind Ereignisse (`habit_events`); Rückgängig markiert das Ereignis als gelöscht.
- Fokus-Sitzungen (`focus_sessions`) speichern Start und Ende als Zeitstempel. Eine laufende Sitzung hat `endedAt = null`. Ist sie abgelaufen, schließt `FocusWatcher` sie beim Planende (Stoppuhr: nach 6 Stunden). Es läuft höchstens eine Sitzung.
- Tageseinträge (`day_entries`) haben den Tag als `id`. Sie enthalten Stimmung, Notiz, Top 3 (Aufgaben-IDs) und Bildschirmzeit. Schreiben über `updateDay` in `src/data/dayActions.ts`.
- Sport: Übungen (`exercises`), Einheiten (`workouts`, Übungsliste als jsonb `items`) und Protokolle (`workout_logs`). Ein Protokoll hat die ID `<Tag>~<Einheit>`, damit alle Geräte denselben Eintrag schreiben. Schreiben über `src/data/sportActions.ts`; `changeLog` liest vorher den gespeicherten Stand, damit schnelle Taps sich nicht überschreiben. Wochenplan und Programmstart sind Einstellungen.
- Übungsbilder: Fotos nur aus free-exercise-db nach `public/exercises/`, sonst Strichfiguren (`src/features/sport/figure.ts` rechnet Posen per Zwei-Knochen-IK, `figures.ts` enthält die Posen). Neue Zuordnungen auch in `docs/BILDQUELLEN.md` eintragen.
- Lernen: `exams`, `study_progress`, `card_states` gehören der App. `study_packs` (Lernzettel) und `study_nodes` (Inhalte der Schritte) schreibt nur die Edge Function `learn`; die App legt deren Antwort sofort lokal ab (`learnBuilder.ts`), ohne Outbox. `aiUsage` in den Settings schreibt nur die Funktion.
- Schule: `school_items` schreibt nur die Edge Function `school` (Service-Key); die App liest sie über den normalen Sync, pusht sie aber nie. Abhaken liegt in `school_marks` (`src/data/schoolActions.ts`). Verbindungsstatus steht im Settings-Eintrag `schoolStatus`, den nur die Funktion schreibt; Backups lassen ihn aus (`serverSettings`). `school_accounts` hat RLS ohne Policy und ist für anon/authenticated gesperrt.
- Edge Functions: Code in `supabase/functions`, ohne npm-Abhängigkeiten. Reine Logik in `_shared/*.ts`, getestet von Vitest (`supabase/tests/school.test.ts`). Deploy ohne Docker: `npx supabase functions deploy school --use-api`. `verify_jwt = false`, die Funktion prüft die Sitzung selbst.
- Datenbank-Tests laufen in PGlite (`supabase/tests`). Der Stub gibt wie Supabase neuen Tabellen Rechte für anon/authenticated; wer das nicht will, muss in der Migration `revoke` schreiben.
- Anmeldung per E-Mail und Passwort. Links aus Supabase-Mails (Passwort-Reset) liest `src/data/authCallback.ts`, bevor der Hash-Router die URL sieht; `detectSessionInUrl` bleibt deshalb aus.

## Design

- Zwei Looks seit 2026-12-14: Dunkel als Glas (Karten mit heller Kante auf fast Schwarz, Akzent Violett), Hell mit weißen Karten und weichem Schatten auf kühlem Grau, Akzent fast Schwarz.
- Boxen über die Utilities in `src/index.css`: `card` (normale Box), `card-hero` (die eine hervorgehobene Box einer Seite, weiße Schrift), `glass-tile` mit `--tile` (farbige Kachel, Farben `tiles` in `src/domain/learn.ts`), `btn-accent` (Hauptknopf), `num-display` (große dünne Zahlen), `chip-ring` (runder Icon-Chip mit dünnem Ring). Icons sitzen in runden Chips, nicht in bunten Quadraten.
- Tokens: `paper` (Hintergrund), `sheet` (feste Flächen), `raised`/`modal` (Sheets), `fill` (Felder), `rule` (Trennlinien), `fg`, `muted`, `accent` (Bedienelemente), `ink` (nur „erledigt“), `redpen` (Korrekturen, Löschen, Fristen), `card-bg`/`card-shadow`/`hero-bg`.
- Projekt- und Blockfarben über `--sys-<farbe>` (Hell/Dunkel), im Code über `tint()`/`colorVar()` aus `src/features/plan/format.ts`.
- Systemschrift; Größen in `rem` mit 1rem = Fließtext, auf Apple-Geräten folgt die Wurzelgröße der iPhone-Textgröße.
- Listen als „inset grouped“ (`groupedList`, `groupedRow`, `rowSeparator` in `components/styles.ts`).
- Bewegung mit Federn aus `src/lib/spring.ts` (Dämpfung + Response wie bei Apple); Gesten folgen dem Finger 1:1, übergeben ihre Geschwindigkeit und lassen sich unterbrechen. Feedback beim Berühren (`pressable`, `row-press`).
- „Bewegung reduzieren“, „Transparenz reduzieren“ und „Mehr Kontrast“ werden beachtet.
- Dashboard-Karten über `components/Widget.tsx`, Kennzahlen über `StatTile`.
- Lange Seiten (Heute, Fokus, Statistik) haben unterhalb von `lg` Tabs statt einer langen Liste:
  - `PaneTabs` klebt unter der Navigationsleiste, `usePane` merkt sich den Tab für die Sitzung.
  - Karten außerhalb des aktiven Tabs bekommen `max-lg:hidden` und bleiben gemountet.
  - Ab `lg` sind alle Karten sichtbar und die Tabs ausgeblendet.
- Diagramme in `components/charts`:
  - Eine Achse; Balken höchstens 24px breit, oben gerundet; Linien 2px.
  - Ziele als gestrichelte Linie mit Namen.
  - Tooltip per Maus und Pfeiltasten, dazu eine versteckte Tabelle für Screenreader.
  - Serienfarben `--chart-*` (in Hell und Dunkel mit dem Paletten-Validator geprüft). Text nie in Serienfarbe.

## Geheimnisse

Der Supabase-Service-Key liegt nur in den Edge-Function-Secrets, nie im Repo. Ebenso `SCHOOL_KEY` (verschlüsselt die Schul-Passwörter; neu setzen macht gespeicherte Zugänge unlesbar, dann neu verbinden). Schul-Zugangsdaten gibt der User nur in der App ein, nie im Chat. `ANTHROPIC_API_KEY` setzt der User selbst als Secret der Funktion `learn`, nie im Chat oder Repo. URL und anon key kommen als Build-Variablen (`VITE_SUPABASE_URL`, `VITE_SUPABASE_ANON_KEY`).

## Quant Lab (Masterplan auf dem Handy)

- Inhalte kommen aus Masterplan (`C:\dev\masterplan-app`, Ziel Jane Street / Citadel). Dort bearbeiten, dann `C:/dev/masterplan-app/.venv/Scripts/python scripts/quant-export.py C:/dev/masterplan-app` → `public/quant/` (index, Lektionen, Übungen mit Tests). Große Tests (`gross.yaml`, Dateien > 48 KB) bleiben weg.
- Funktions-Tests (`args`, `erwartet`) sind JSON-**Text**: JavaScript würde Ganzzahlen über 2^53 runden.
- Fortschritt liegt in `study_progress` mit `examId = 'quant'` und `id = quant:<Übung>` (keine eigene Tabelle). Schreiben über `recordAttempt` in `src/data/quantData.ts`. Code-Entwürfe nur lokal (`localStorage`).
- Regeln (rein, getestet) in `src/domain/quant.ts`: Modul offen ab 70 % im Modul davor, Wiederholung nach 3/10/30/90 Tagen, Ausgabevergleich wie Masterplans Runner (`exakt`, `gleitkomma`, `json`).
- Python läuft per Pyodide im Web Worker (`src/features/quant/py.worker.ts`, CDN jsdelivr, vom Service Worker gecacht). Zeitlimit: Masterplan-Limit × 6; bei Überschreitung wird der Worker beendet.
- Look: immer dunkel, Ölgemälde hinter Glas, Bernstein-Haarlinien, Monospace-Zahlen (`.quant`, `.q-glass`, `.q-btn` in `src/index.css`). Die App zeigt nie eine Lösung.
