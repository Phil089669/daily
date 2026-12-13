# Daily

Persönliche PWA für Gewohnheiten, Sport, Schule (WebUntis und IServ), Denktraining und Fokus, für das iPhone (vom Homescreen) und den PC (im Browser). Die Spezifikation steht in [docs/SPEC.md](docs/SPEC.md).

Stand: Phase 2b plus Dashboard. Fertig sind:
- der Daily Checker mit Sync, Backup, Streaks, Heatmap und Erfüllungsquoten
- das Design im Apple-Stil
- der Tagesplan mit Wochenvorlage, Terminen, Projekten und Börsenzeiten
- „Heute“ als Dashboard mit Tagesringen, Top 3, Schnellerfassung, Fokus und Tagesrückblick
- der Fokus-Tab mit Timer, Projektzeiten und Bildschirmzeit
- die Statistik mit Kennzahlen und Verläufen

## Aufbau

| Ordner | Inhalt |
| --- | --- |
| `src/domain` | Regeln ohne Browser-Bezug: Tageswechsel, Häufigkeiten, Streaks, Quoten, Heatmap, Tagesplan, US-Börsenkalender, Fokuszeiten, Tageseinträge. Die Edge Functions nutzen sie später mit. |
| `src/data` | Lokale Datenbank (Dexie), Sync mit Supabase, Backup |
| `src/features` | Seiten: Heute, Planen, Gewohnheiten, Sport, Lernen, Fokus, Statistik, Einstellungen, Anmeldung |
| `src/components` | Gemeinsame Bausteine wie Kästchen, Heatmap, Sheets, Widgets und Diagramme (`components/charts`) |
| `public/exercises` | Übungsfotos aus free-exercise-db (gemeinfrei), Herkunft in [docs/BILDQUELLEN.md](docs/BILDQUELLEN.md) |
| `supabase` | Migrationen, Auth-Konfiguration, Mail-Vorlage, Edge Function `school` (WebUntis und IServ), Tests |

So funktioniert der Sync:
- Jede Änderung landet zuerst in IndexedDB und in einer Warteschlange.
- Sobald eine Verbindung besteht, lädt die App die Warteschlange hoch und holt die Änderungen der anderen Geräte.
- Pro Eintrag gewinnt die neuere Änderung. Das setzt auch ein Trigger in der Datenbank durch.
- Jedes Abhaken ist ein eigener Eintrag. So addieren sich Taps von mehreren Geräten, statt sich zu überschreiben.

## Lokal starten

Voraussetzung: Node 24.

```sh
npm install
npm run dev        # http://localhost:5173/daily/
```

Ohne Supabase-Zugangsdaten läuft die App nur lokal, ohne Anmeldung und Sync. Das reicht zum Entwickeln. Für den Sync legst du eine Datei `.env.local` an; sie wird nicht eingecheckt:

```sh
VITE_SUPABASE_URL=https://<projekt-ref>.supabase.co
VITE_SUPABASE_ANON_KEY=<anon key bzw. publishable key>
```

| Befehl | Zweck |
| --- | --- |
| `npm test` | Alle Tests (Vitest), auch die Datenbank-Tests in PGlite |
| `npm run lint` | Linter (oxlint) |
| `npm run build` | Typprüfung und Produktions-Build nach `dist/` |
| `npm run preview` | Produktions-Build lokal ansehen |

## Supabase einrichten

Einmalig. Die Supabase CLI ist als Dev-Abhängigkeit installiert:

```sh
npx supabase login
npx supabase link --project-ref <projekt-ref>
npx supabase db push        # Tabellen, Row Level Security, Trigger
npx supabase config push    # Anmeldung per Passwort, Site-URL, Weiterleitungen
```

Das Konto wurde einmalig über die App angelegt; die Registrierung ist seitdem abgeschaltet (`enable_signup = false` unter `[auth]` und `[auth.email]`). Für ein neues Konto: dort vorübergehend auf `true` setzen, `npx supabase config push`, Konto anlegen, zurücksetzen.

Schul-Abgleich (Edge Function `school`):

```sh
# 32 zufällige Bytes als Schlüssel für die gespeicherten Schul-Passwörter, nur als Secret
node -e "console.log('SCHOOL_KEY='+require('crypto').randomBytes(32).toString('base64'))" > school.env
npx supabase secrets set --env-file school.env && rm school.env
npx supabase functions deploy school --use-api
```

Lernen mit KI (Edge Function `learn`, Sonnet 5.5 und Haiku 5.5): den Schlüssel aus der Anthropic Console selbst im eigenen Terminal setzen, nicht im Chat.

```sh
npx supabase secrets set ANTHROPIC_API_KEY=<dein-schlüssel>
npx supabase functions deploy learn --use-api
```

Das Monatslimit (Standard 10 $) steht in der App unter Einstellungen → KI beim Lernen.

WebUntis und IServ haben keine offizielle Schnittstelle für Schüler; die Funktion nutzt die Endpunkte der Web-Oberflächen und kann brechen, wenn sich dort etwas ändert.

Kostenlose Supabase-Projekte pausieren nach 7 Tagen ohne Nutzung. Die App läuft dann offline weiter. Der Sync startet erst wieder, wenn du das Projekt im Supabase-Dashboard fortsetzt.

## Deployment

Jeder Push auf `main` startet die GitHub Action [`deploy.yml`](.github/workflows/deploy.yml): Lint, Tests, Build, Veröffentlichung auf GitHub Pages. Schlägt ein Test fehl, wird nicht deployt.

Einmalig im Repo einrichten:

- Settings → Pages → Source: „GitHub Actions“
- Settings → Secrets and variables → Actions → Variables: `SUPABASE_URL` und `SUPABASE_ANON_KEY`

Die App liegt unter [phil089669.github.io/daily](https://phil089669.github.io/daily/).

## Auf dem iPhone installieren

1. Die Adresse in **Safari** öffnen.
2. Teilen-Symbol → **Zum Home-Bildschirm**.
3. Die App vom Homescreen starten und dort mit E-Mail-Adresse und Passwort anmelden. Der Schlüsselbund schlägt das Passwort vor und speichert es.

Die Homescreen-App hat einen eigenen Speicher, getrennt von Safari. Deshalb erst installieren und dann in der installierten App anmelden. Die Anmeldung bleibt danach bestehen.

Passwort vergessen: Auf der Anmeldeseite „Passwort vergessen?“ antippen. Der Link aus der Mail öffnet sich in Safari; dort legst du das neue Passwort fest und meldest dich danach in der Homescreen-App damit an.

Am PC öffnest du die Adresse einfach im Browser. Chrome und Edge bieten in der Adressleiste zusätzlich „App installieren“ an.

## Backup und Plan-Datei

Unter Einstellungen → Backup:
- **Backup exportieren** speichert alle Daten als JSON-Datei. Auf dem iPhone geht das über das Teilen-Menü, z. B. „In Dateien sichern“.
- **Importieren** nimmt ein Backup oder eine Plan-Datei. Ein Backup ersetzt alle Daten, nach dem nächsten Sync auch auf den anderen Geräten.
- Eine **Plan-Datei** fügt Projekte, Blöcke, Termine und Aufgaben hinzu und lässt alles andere stehen. Einträge mit derselben `id` werden ersetzt, so aktualisiert ein zweiter Import, statt doppelt anzulegen. Persönliche Plan-Dateien gehören nicht ins Repo.

```json
{
  "app": "daily",
  "kind": "plan",
  "projects": [{ "id": "p-beispiel", "name": "Beispiel", "color": "orange", "activeUntil": "2026-12-31" }],
  "blocks": [{ "id": "b-lernen", "title": "Lernen", "kind": "study", "weekdays": [0, 1, 2, 3], "startMinute": 1005, "endMinute": 1065 }],
  "appointments": [{ "id": "a-abgabe", "title": "Abgabe", "day": "2027-01-15", "startMinute": 780, "deadline": true, "warnDays": [7, 1] }],
  "tasks": [{ "id": "t-1", "title": "Unterlagen sammeln", "projectId": "p-beispiel" }]
}
```

Minuten zählen ab Mitternacht (`1005` = 16:45), Wochentage ab Montag = 0. Arten: `school`, `study`, `trading`, `project`, `sport`, `other`. Farben: Apples Systemfarben (`red`, `orange`, `yellow`, `green`, `mint`, `teal`, `cyan`, `blue`, `indigo`, `purple`, `pink`, `brown`, `gray`).
