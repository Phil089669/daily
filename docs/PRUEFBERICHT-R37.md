# Prüfbericht Runde 37 – Texte, Grenzen, Sackgassen und Langzeitverhalten für Dayclear

**Prüfdatum:** 25.12.2026 · **Gegenstand:** öffentliche Dayclear-App (`app/`, Build `http://127.0.0.1:4175/daily/app/`, Landing `http://127.0.0.1:4175/daily/start/`, live `https://phil089669.github.io/daily/`) · **Auftrag:** Texte der ganzen App vereinheitlichen, die Unlimited-Karte aus Runde 29 schließen, Widersprüche mit einem Quelltest ausschließen, Sackgassen beseitigen, Langzeit-/Speicher-/Backup-Verhalten prüfen, alles testen und deployen.

## 1. Was neu ist

- **Eine Quelle für Preise, Aktionen und Aufrufgrenzen:** `src/lib/aiPlans.js` enthält `AI_FAIR_DAILY_CALLS = 8`, `AI_FAIR_MONTHLY_MAX_CALLS = 248` und die neuen Texte `AI_CALL_LIMITS_TEXT` („8 KI-Aufrufe pro Tag und 248 im Monat“), `AI_CALL_LIMITS_SENTENCE` und `AI_CALL_LIMITS_UPPER`. Plan-Karten, Vergleich, Landing, ProView, Rechtliches, Einstellungen, KI-Panel, Selbsttest, Beispielkarte und Lerntrainer lesen diese Werte aus einer Quelle.
- **Unlimited-Karte geschlossen:** Die Karte sagt jetzt „Feste Grenze: 8 KI-Aufrufe pro Tag und 248 im Monat“ und „Für alle, die täglich mit KI lernen.“; die Leistungszeile lautet „Keine Monatsgrenze in der App · eigener KI-Schlüssel · Höchstens 8 KI-Aufrufe pro Tag und 248 im Monat“. Der alte Satz mit „KI-Anfragen … faire Tagesgrenze“ ist aus Quellen und Build entfernt.
- **Begriffe getrennt:** Plan-Kontingent heißt überall **KI-Aktionen** (Monat), der Provider-Aufruf heißt **KI-Aufruf** (Tag/Monat). „KI-Anfragen“, „faire Tagesgrenze“ und „8 am Tag, 248 im Monat“ kommen nicht mehr vor.
- **Warteliste ohne Zukunftsversprechen:** Kartenkopf „Bei Interesse melden“, Knopf „Mail-Entwurf öffnen“, Mail-Betreff „Dayclear: Bei Interesse an der Bezahlung“, Text „bitte melde dich bei mir, wenn die Bezahlung in Dayclear startet.“ Die Warteliste bleibt funktional; wer nicht angeschlossen ist, bekommt ehrlich einen Mail-Entwurf ohne Empfängeradresse.
- **Ehrlicher Kaufbereich:** `PaymentPreview` zeigt keine „Zahlung starten“-Sackgasse mehr. Die Vorschau heißt „Kauf-Vorschau“, sagt „Die Bezahlung ist nicht angeschlossen“ und hat nur „Vorschau abbrechen“; „Kaufen“ bleibt deaktiviert, bis beide Häkchen gesetzt sind.
- **ProView, Rechtliches, Einstellungen, KI-Panel:** Hero-Pill „Deine Pläne“, Lead ohne doppelte Kostensätze, Status „Bezahlung nicht angeschlossen“ bzw. „Planwechsel nicht möglich“; Rechtliches ohne „PC-App“ und ohne doppelte Datensätze; Sicherungstexte ohne doppelte „Die Datei bleibt auf deinem Gerät“-Zeile; KI-Panel mit „KI-Aufruf“ statt „KI-Anfrage“, „Noch kein KI-Aufruf“ und ohne wiederholten Schlüsselsatz im Lead.
- **Fakten aus einer Quelle:** `app/src/uebungen.js` exportiert `EXERCISE_SUBJECTS_TEXT` und `EXERCISE_CLASS_RANGE_TEXT`; Übungsbestand, Prüfungs-Simulation, Tagesplan und Patch nutzen sie. Klassen 5 bis 13 und die sechs Fächer (Mathematik, Deutsch, Englisch, Physik, Biologie, Geschichte) stehen überall gleich.
- **Speicher und Sicherung:** `app/src/app/publicStore.js` nutzt für `loadState` dieselben Grenzen wie die Sicherungsdatei (5 MiB, 200.000 JSON-Knoten statt 3.000.000 Zeichen/150.000 Knoten); `loadState` und `saveState` fangen volle oder gesperrte Speicher ab. Die Sicherungsgrenze ist in `src/lib/publicInput.js` auf `5 * 1024 * 1024` Zeichen vereinheitlicht (passend zu `PUBLIC_BACKUP_MAX_BYTES`).
- **Sackgassen:** Tote Ankerlinks, `href="#"`, `alert`-Platzhalter und „kommt bald“/„in Vorbereitung“ sind entfernt; jeder Landing-Link, jeder `legalHref` und jede Aktionsschaltfläche führt zu einer echten Seite oder Funktion. Der Test prüft Landing-Ziele, Rechtsseiten, Wünsche-Export/Kopie/Mail, Zahlungs-Vorschau und alle Textdateien.
- **Neue Tests:** `server/tests/round37.test.mjs` mit 5 Tests (Preise/Grenzen aus einer Quelle, Übungsbestand/Fächer/Klassen/Namen, Textregeln/du-Anrede/Verbotsphrasen/Doppelungen, Sackgassen/Links/Rechtsseiten, große Datenmengen/Backup/Quota). In `package.json` ans Ende der Testliste gehängt.

## 2. Textänderungen alt → neu (eine Zeile je Stelle)

| Stelle | Alt | Neu |
| --- | --- | --- |
| `src/lib/aiPlans.js` (Unlimited `summary`) | „Alles frei, ohne Monatsgrenze in der App. KI läuft über deinen eigenen Schlüssel oder eine faire Tagesgrenze – damit niemand draufzahlt.“ | „Für alle, die täglich mit KI lernen.“ |
| `src/lib/aiPlans.js` (Unlimited `includes`, Grenze) | „Keine Monatsgrenze für Aktionen in der App“ / „Faire Tagesgrenze: 8 KI-Aufrufe pro Tag schützen vor Kosten“ | „Feste Grenze: 8 KI-Aufrufe pro Tag und 248 im Monat“ / „Fair Use für sehr intensives Lernen“ |
| `src/lib/aiPlans.js` (Unlimited `includes`, Schlüssel) | „KI-Anfragen über deinen eigenen Schlüssel – du zahlst nur beim Anbieter“ | „KI-Aufrufe über deinen eigenen Schlüssel – du zahlst nur beim Anbieter“ |
| `src/lib/aiPlans.js` (`formatPlanActionLine`, Unlimited) | „Keine Monatsgrenze in der App · eigener KI-Schlüssel oder faire Tagesgrenze“ | „Keine Monatsgrenze in der App · eigener KI-Schlüssel · Höchstens 8 KI-Aufrufe pro Tag und 248 im Monat“ |
| `src/lib/aiPlans.js` (`formatPlanActionLine`, bezahlte Pläne) | `${count} KI-${noun} pro Monat${fairUse ? ' (Fair Use)' : ''}` | `${count} KI-${noun} pro Monat${fairUse ? ' (Fair Use)' : ''} · Höchstens 8 KI-Aufrufe pro Tag und 248 im Monat` |
| `src/components/AiPlanUi.jsx` (Kostenzeile) | „kostet X KI-Aufruf(e) · keine Monatsgrenze“ / „X KI-Aufrufe genutzt“ / „X verbraucht“ | „kostet X KI-Aktion(en) · keine Monatsgrenze“ / „X KI-Aktionen genutzt“ / „X KI-Aktionen verbraucht“ |
| `app/src/ProView.jsx` (Hero-Pill) | doppeltes „Dayclear Pro“ | „Deine Pläne“ |
| `app/src/ProView.jsx` (Lead) | „Dayclear ist gerade kostenlos nutzbar. Fünf Pläne mit klaren Preisen zeigen, was später zählt … Unlimited hat keine Monatsgrenze in der App; KI-Aufrufe laufen über deinen eigenen Schlüssel und eine faire Tagesgrenze.“ | „Die fünf Pläne zeigen Preise und Grenzen. Bei Frei bis Alles zählt die Zahl der KI-Aktionen pro Monat, Unlimited hat keine Monatsgrenze in der App. Für alle Pläne gilt: höchstens 8 KI-Aufrufe pro Tag und 248 im Monat. Alle Funktionen ohne KI sind in jedem Plan frei.“ |
| `app/src/ProView.jsx` (Status) | „Noch nicht buchbar – Bezahlung in Vorbereitung“ / „Planwechsel noch nicht möglich“ | „Bezahlung nicht angeschlossen“ / „Planwechsel nicht möglich“ |
| `app/src/ProView.jsx` (Abschnittskopf) | „Der Unterschied liegt bei der Zahl der KI-Aktionen pro Monat. Unlimited hat keine faire Tagesgrenze.“ | „Der Unterschied liegt bei der Zahl der KI-Aktionen pro Monat. Für alle Pläne gilt: höchstens 8 KI-Aufrufe pro Tag und 248 im Monat.“ |
| `app/src/ProView.jsx` (Unlimited-Erklärung) | „Unlimited ehrlich erklärt: Keine Monatsgrenze in der App für KI-Aktionen. KI-Aufrufe laufen über deinen eigenen Schlüssel (du zahlst direkt beim Anbieter) und eine faire Tagesgrenze. Dayclear bezahlt keine KI und verspricht keine unbegrenzten Gratis-Aufrufe.“ | „Unlimited: Keine Monatsgrenze in der App für KI-Aktionen. KI-Aufrufe laufen über deinen eigenen Schlüssel (du zahlst direkt beim Anbieter), 8 KI-Aufrufe pro Tag und 248 im Monat. Dayclear bezahlt keine KI.“ |
| `app/src/PaymentPreview.jsx` (Titel) | „Zahlung · Vorschau“ / „Kauf vorbereiten“ | „Kauf · Vorschau“ / „Kauf-Vorschau“ |
| `app/src/PaymentPreview.jsx` (Lead) | „Keine echte Zahlung: Der Kaufknopf zeigt nur die Bestätigungs-Vorschau. Bezahlt wird erst, wenn der Zahlungsanbieter angeschlossen ist.“ | „Die Bezahlung ist nicht angeschlossen. Diese Vorschau löst keine Zahlung aus.“ |
| `app/src/PaymentPreview.jsx` (Vorschau-Hinweis) | „Der Zahlungsanbieter ist noch nicht angeschlossen.“ / „Zahlung starten – in Vorbereitung“ / „Zahlung abbrechen“ | „Vorschau“ / entfernt / „Vorschau abbrechen“ |
| `app/src/PaymentPreview.jsx` (Bestätigung) | „Prüfe deinen Plan und deine Häkchen. Es wird noch keine Zahlung ausgelöst; hier greift später der Zahlungsanbieter.“ / „Zahlung abgebrochen“ | „Prüfe deinen Plan und deine Häkchen. Die Bezahlung ist nicht angeschlossen; es wird keine Zahlung ausgelöst.“ / „Vorschau abgebrochen“ |
| `app/src/PaymentWaitlistCard.jsx` (Kopf) | „Bescheid geben, wenn es losgeht“ | „Bei Interesse melden“ |
| `app/src/PaymentWaitlistCard.jsx` (Knopf) | „Bescheid geben, wenn es losgeht“ / „Mail-Entwurf statt Warteliste“ | „Mail-Entwurf öffnen“ / „Mail-Entwurf statt Warteliste“ |
| `app/src/payment.js` (Betreff) | „Dayclear: Bescheid geben, wenn die Bezahlung startet“ | „Dayclear: Bei Interesse an der Bezahlung“ |
| `app/src/payment.js` (Mailtext) | „bitte gib mir Bescheid, wenn die Bezahlung in Dayclear startet.“ | „bitte melde dich bei mir, wenn die Bezahlung in Dayclear startet.“ |
| `app/src/settings/LegalSection.jsx` (WebUntis) | „… der PC-App, nicht in Dayclear.“ | „Dayclear meldet sich nicht bei WebUntis an und fragt keine Zugangsdaten ab.“ |
| `app/src/settings/LegalSection.jsx` (KI) | „… der Schlüssel verlässt es nur als Anfrage an deinen Anbieter …“ / „gehen Anfragen direkt von diesem Browser …“ | „… der Schlüssel verlässt es nur als KI-Aufruf an deinen Anbieter …“ / „gehen KI-Aufrufe direkt von diesem Browser …“ |
| `app/src/settings/LegalSection.jsx` (Daten) | doppeltes „Deine Einträge bleiben in diesem Browser auf diesem Gerät. Es gibt kein Konto und …“ | einmal „Wo deine Daten liegen“ mit kurzer Erklärung |
| `app/src/settings/LegalSection.jsx` (Werbe-/Planblock) | „die angezeigten Pläne sind noch nicht buchbar“ / „Monatszähler und die Tagesgrenze“ | „Die Bezahlung ist nicht angeschlossen; die Pläne zeigen Preise und Grenzen.“ / „Monatszähler und 8 KI-Aufrufe pro Tag und 248 im Monat“ |
| `app/src/AutoBackupSection.jsx` | „Alles bleibt lokal: kein Konto, keine Übertragung an uns.“ | „Alles bleibt lokal: kein Konto, und nichts wird an uns übertragen.“ |
| `app/src/settings/PublicBackupSection.jsx` (Haupttext) | „Es gibt kein Konto und keine Übertragung an uns.“ | „Es gibt kein Konto, und nichts wird an uns übertragen.“ |
| `app/src/settings/PublicBackupSection.jsx` (Hinweis) | „Die Datei bleibt auf deinem Gerät oder in einer Cloud, die du selbst wählst. Kein Konto, keine Übertragung an uns.“ | „Die Datei bleibt auf deinem Gerät oder in einer Cloud, die du selbst wählst.“ |
| `app/src/settings/PublicBackupSection.jsx` (Schluss) | „… Es gibt kein Konto und keine Übertragung an uns.“ | doppelte Schlusszeile entfernt |
| `app/src/app/AppNotices.jsx` (Speicher-Hinweis) | „Speichern im Browser ist gerade nicht möglich. Deine Änderungen gehen beim Neuladen verloren.“ | „Speichern im Browser ist nicht möglich – der Speicher ist voll oder gesperrt. Deine Änderungen gehen beim Neuladen verloren; lade vorher eine Sicherung herunter.“ |
| `src/App.jsx` (Speicher-Hinweis) | „Speichern im Browser ist gerade nicht möglich. Deine Änderungen gehen beim Neuladen verloren.“ | „Speichern im Browser ist nicht möglich – der Speicher ist voll oder gesperrt. Deine Änderungen gehen beim Neuladen verloren; lade vorher eine Sicherung herunter.“ |
| `src/components/AiPanel.jsx` (Schlüssel gelöscht) | „Ohne Schlüssel werden keine KI-Anfragen geschickt.“ | „Ohne Schlüssel werden keine KI-Aufrufe geschickt.“ |
| `src/components/AiPanel.jsx` (Sicherheit) | „Die App schickt ihn nur bei einer KI-Anfrage direkt an deinen KI-Anbieter.“ | „Die App schickt ihn nur bei einem KI-Aufruf direkt an deinen KI-Anbieter.“ |
| `src/components/AiPanel.jsx` (Fehler) | „Die KI-Anfrage ist fehlgeschlagen. Bitte versuche es noch einmal.“ | „Der KI-Aufruf ist fehlgeschlagen. Bitte versuche es noch einmal.“ |
| `src/components/AiPanel.jsx` (Nutzung) | „Anfrage“ / „Anfragen“ / „Noch keine Anfrage“ / „Anfrage · Tokens“ | „KI-Aufruf“ / „KI-Aufrufe“ / „Noch kein KI-Aufruf“ / „KI-Aufruf · Tokens“ |
| `src/components/AiPanel.jsx` (Limit) | „Es werden keine KI-Anfragen mehr geschickt.“ / „Dein KI-Anbieter verarbeitet die Anfrage nach seinen eigenen Regeln.“ | „Es werden keine KI-Aufrufe mehr geschickt.“ / „Dein KI-Anbieter verarbeitet den KI-Aufruf nach seinen eigenen Regeln.“ |
| `src/components/AiPanel.jsx` (Lead) | Schlusssatz „Der Schlüssel bleibt …“ | entfernt; Sicherheitsblock bleibt |
| `app/publicViewPatch.js` (`AI_PANEL_R21_EDITS`) | „Ohne Schlüssel werden keine KI-Anfragen geschickt.“ / „bei einer KI-Anfrage“ / „Es werden keine KI-Anfragen mehr geschickt.“ / feste „8 am Tag, 248 im Monat“ | „Ohne Schlüssel werden keine KI-Aufrufe geschickt.“ / „bei einem KI-Aufruf“ / „Es werden keine KI-Aufrufe mehr geschickt.“ / dynamische Grenzen `({dailyLimit} am Tag, {monthlyLimit} im Monat)` |
| `src/lib/browserAi.js` | „Es werden keine KI-Anfragen mehr geschickt.“ / „0 sperrt alle KI-Anfragen“ | „Es werden keine KI-Aufrufe mehr geschickt.“ / „0 sperrt alle KI-Aufrufe“ |
| `server/lib/ai.mjs` | „Ohne Schlüssel werden keine KI-Anfragen geschickt.“ / „Es werden keine KI-Anfragen mehr geschickt.“ | „Ohne Schlüssel werden keine KI-Aufrufe geschickt.“ / „Es werden keine KI-Aufrufe mehr geschickt.“ |
| `src/lib/aiApi.js`, `src/lib/learnApi.js`, `app/src/aiKeyVault.js`, `app/src/aiKeySelfTest.js`, `app/src/KeySelfTestCard.jsx`, `app/src/publicBrowserAi.js`, `app/src/aiBudget.js` | „KI-Anfrage(n)“, „zu viele Anfragen“, „Anfrage“ | „KI-Aufruf(e)“, „zu viele Aufrufe“, „1 KI-Aufruf“ |
| `app/src/sampleTrial.js` | `SAMPLE_TRIAL_NOTE = 'Keine KI-Anfrage · kein Schlüssel · 0 Aktionen'` / Kommentar „keine KI-Anfrage“ | `SAMPLE_TRIAL_NOTE = 'Kein KI-Aufruf · kein Schlüssel · 0 Aktionen'` / Kommentar „kein KI-Aufruf“ |
| `app/src/SampleTrialCard.jsx` | „KI-Anfragen laufen dann direkt über deinen Schlüssel; die Nutzung rechnet dein Anbieter mit dir ab. Dayclear speichert den Schlüssel nur verschlüsselt auf diesem Gerät.“ | „KI-Aufrufe laufen dann direkt über deinen Schlüssel; höchstens {AI_CALL_LIMITS_TEXT}. Die Nutzung rechnet dein Anbieter mit dir ab. Dayclear speichert den Schlüssel nur verschlüsselt auf diesem Gerät.“ |
| `app/src/aiBudget.js` (Grenzmeldung) | „Tagesgrenze erreicht: Heute wurden …“ / „Monatsgrenze erreicht: In diesem Monat wurden …“ | „Aufrufgrenze erreicht: Heute wurden …“ / „Aufrufgrenze erreicht: In diesem Monat wurden …“ |
| `app/src/PublicSettingsView.jsx` (Kacheln) | lange Kacheltexte (Bereiche, Module, Reihenfolge, KI, Installation, Pläne) | „Rolle und Modul-Vorschlag wählen“ / „Module für die untere Leiste an- und abschalten“ / „Reihenfolge in der unteren Leiste ändern“ / „KI einrichten und Grenzen im Blick behalten“ / „Dayclear als App installieren“ / „Preise, Grenzen und Warteliste“ |
| `app/src/settings/AreasSection.jsx` | doppelte innere Module-/Reihenfolge-Blöcke und lange Kopftexte | kurze Kopftexte, doppelte Blöcke entfernt |
| `public/start/index.html` (Anrede) | „Schüler:“ in Meta/OG/Twitter/Footer | „Schülerinnen und Schüler“ überall |
| `public/start/index.html` (Funktionen) | „Vier Bereiche aus Dayclear. Alle Bilder sind Screenshots aus der echten App.“ (alte Lead-Fassung) | „Vier Bereiche aus Dayclear.“ |
| `public/start/index.html` (Plan-Meta) | alte Plan-Meta-Texte (u. a. „8 am Tag, 248 im Monat“) | Meta je Plan aus `formatPlanActionLine`, z. B. „3 KI-Aktionen pro Monat · Höchstens 8 KI-Aufrufe pro Tag und 248 im Monat“ |
| `public/start/index.html` (Plan-Lead) | „… noch nicht buchbar“ / doppelte Kostensätze | „Die Bezahlung ist nicht angeschlossen; die Pläne zeigen Preise und Grenzen … Für alle Pläne gilt: höchstens 8 KI-Aufrufe pro Tag und 248 im Monat.“ |
| `public/start/index.html` (FAQ) | „Kann ich mich auf die Warteliste setzen lassen?“ / „Bescheid geben, wenn es losgeht“ | „Kann ich mich für die Bezahlung vormerken lassen?“ / „Bei Interesse melden“ |
| `app/src/uebungen.js`, `PublicExerciseBank.jsx`, `PublicExamSim.jsx`, `PublicDailyPlan.jsx` | „Mathematik, Deutsch, Englisch, Physik, Biologie und Geschichte“ / „Klasse 5 bis 13“ mehrfach von Hand | `EXERCISE_SUBJECTS_TEXT` / `EXERCISE_CLASS_RANGE_TEXT` aus einer Quelle |
| `app/src/app/publicStore.js` | `maxChars: 3_000_000`, `maxNodes: 150_000` | `PUBLIC_BACKUP_MAX_CHARS`, `maxNodes: 200_000` |
| `src/lib/publicInput.js` | `PUBLIC_BACKUP_MAX_CHARS = 5_000_000` | `PUBLIC_BACKUP_MAX_CHARS = 5 * 1024 * 1024` |

## 3. Zahlen und Quellen (Widerspruchstest)

- **Planpreise:** Frei 0 €, Limited 1,49 € im Monat, Pro 4,99 € im Monat oder 39,99 € im Jahr, Alles 9,99 € im Monat, Unlimited 19,99 € im Monat oder 149,99 € im Jahr. Quelle: `src/lib/aiPlans.js`; `round37.test.mjs` vergleicht Landing, Plan-Karten, ProView und Limits dagegen.
- **KI-Aktionen pro Monat:** Frei 3, Limited 25, Pro 60, Alles 180 (Fair Use), Unlimited keine Monatsgrenze in der App. **KI-Aufrufe:** für alle Pläne höchstens 8 pro Tag und 248 im Monat (`AI_FAIR_DAILY_CALLS`/`AI_FAIR_MONTHLY_MAX_CALLS`).
- **Übungsbestand:** 512 Aufgaben in sechs Fächern, Klassen 5 bis 13 (Klasse 11–13 wählbar und ehrlich leer). Quellen: `app/src/uebungen.js`, `src/data/uebungen/*.json`.
- **Namen:** Dayclear öffentlich; „Tagesklar“/„PC-App“/„Trading“ kommen in öffentlichen Texten nicht mehr vor (interne private Variante bleibt unverändert).

## 4. Sackgassen und Verhalten nach langer Nutzung

- **Landing:** Alle relativen Links geprüft: Anker haben ein Ziel, `../app/` existiert, alle Rechtslinks zeigen auf vorhandene Seiten unter `app/public/rechtliches/`, alle Assets existieren.
- **App:** `legalHref`-Links in App, Intro, ProView, PaymentPreview, CheckoutLegalNotice und LegalSection zeigen auf vorhandene Rechtsseiten; Wünsche-Aktionen (Speichern, Kopieren, Mail-Entwurf, Export) sind vorhanden; PaymentPreview hat keinen toten „Zahlung starten“-Knopf, nur „Vorschau abbrechen“.
- **Speicher voll:** `saveState` fängt `QuotaExceededError` und meldet den klaren Hinweis; `loadState` fängt Lesefehler und startet mit leerem Zustand statt abzustürzen. Der R37-Test prüft den Quota-Fehlerfall mit einem Speicher-Stub.
- **Viele Daten:** Der R37-Test erzeugt einen Zustand mit 2.000 Aufgaben, 3.000 Terminen, 500 Projekten, 500 Karteikarten, 160 Trainer-Versuchen und 500 Lerntrainer-Sitzungen (> 3.000.000 Zeichen), speichert und lädt ihn über die öffentlichen Grenzen (5 MiB/200.000 Knoten) und sichert ihn als JSON. Der Pretty-Backup bleibt unter 5 MiB; Restore funktioniert; ein Überschreiten der Grenze wird klar abgelehnt.

## 5. Prüfungen und Ergebnis

| Prüfung | Umfang | Ergebnis |
| --- | --- | --- |
| `npm test` | 638 Tests, davon 5 neue in `round37.test.mjs` | **638/638 bestanden, 0 Fehler** |
| Round-37-Tests | Preise/Grenzen aus einer Quelle, 512 Aufgaben/Fächer/Klassen/Namen, Textregeln/du-Anrede/Verbotsphrasen, Sackgassen, große Daten/Backup/Quota | **5/5 bestanden** |
| Text-Crawl (`r37-texts.mjs`) | 43 Ansichten in leerem und gefülltem Zustand, inkl. Einstellungen, KI-Tabs und Pläne | **43/43 gelesen, 0 Fehler**, keine verbotenen Formulierungen, keine Doppelungen mehr |
| Browser (Chromium, `r36-browser.mjs` auf R37-Build) | Desktop dunkel/hell 1280×900, Tablet 820×1180, Mobil 390×844 und 320×640, Tastatur; axe, Kontrast, Überlauf | **151/151 Prüfungen, 0 Fehler**: 0 axe-Verstöße, 0 Kontrastfunde, 0 px Überlauf, 0 Konsolenfehler |
| Komplette Ansichten (`r29-pruefung.mjs` Chromium) | 163 Ansichten inkl. Pläne, Rechtliches, Einstellungen, Wünsche, Sicherung | **163/163, 0 Befunde, 0 Fehler, 0 Überlauf** |
| Druck (`r36-print.mjs` Chromium) | A4-Druckbild mit geöffneter Vorschau, Klasse 5 Mathematik, 20 Aufgaben | **14/14 Prüfungen, 0 Fehler**; PDF `uebungsbestand.pdf` |
| Offline (`r36-offline.mjs` Chromium) | Service Worker, Cache, Offline-Neuladen, Filter, Simulation | **19/19 Prüfungen, 0 Fehler**, 159 Cache-Einträge |
| Live (`live37.mjs`, `live36-hash.mjs`) | `https://phil089669.github.io/daily/`, Landing, Pläne dunkel/hell/Tablet, Mobil 320, echte Karteninhalte | **15/15 Prüfungen, 0 Fehler, 0 px Überlauf**; **256 Live-Dateien: 254 bytegleich, 0 Fehler, 2 Service Worker nur in der Precache-Reihenfolge (gleiche Mengen 159/159 und 68/68)** |
| Pläne-Screenshots (`r37-shots.mjs`) | Pläne dunkel/hell, Tablet 820, Rechtliches | **4 Bilder**, Tablet-Überlauf **0 px**; Plan-Text enthält „Für alle Pläne gilt: höchstens 8 KI-Aufrufe pro Tag und 248 im Monat“ und „Unlimited: …“, kein alter Unlimited-Satz |
| `src/App.jsx` | Zeilenlimit | **unverändert 1190 Zeilen** (< 1200) |
| Build (`node app/scripts/split-dayclear-css.mjs && npm run build:app`) | Workspace | Exit 0; JS `app/assets/index-DH1IU-py.js` 218.142 B, CSS `app/assets/index-BYQfYPls.css` 317.396 B, `sw.js` 9.682 B, **159 Precache-Einträge** (7596,62 KiB) |
| Build Web (`npm run build:web`) | Workspace | Exit 0; 68 Precache-Einträge (1659,80 KiB) |

**Screenshots:** unter `docs/screenshots/round37/` liegen die 15 Ansichten aus der Browserprüfung (u. a. `01-uebungsbestand-klasse5-mathe-dunkel.png` bis `14-fortschritt-neue-faecher.png`), die neuen Plan-/Rechts-Bilder `20-plaene-dunkel.png`, `21-plaene-hell.png`, `22-plaene-tablet-820.png`, `23-rechtliches-einstellungen.png`, Druck `print/chromium/uebungsbestand-print.png` + `.pdf` und Offline `offline/chromium-uebungsbestand-offline.png` + `chromium-simulation-offline.png`.

## 6. Befunde und Fixes in dieser Runde

| Befund | Fix | Beleg |
| --- | --- | --- |
| Unlimited-Karte nannte noch „KI-Anfragen … faire Tagesgrenze“ (offene Baustelle aus R29). | Texte in `aiPlans.js` und `formatPlanActionLine` auf feste 8/248-Grenze umgestellt; Landing, ProView, Rechtliches und KI-Panel lesen dieselben Werte. | `round37.test.mjs`; Text-Crawl; Plan-Screenshot; Build-Suche 0 Treffer für „KI-Anfragen“/„faire Tagesgrenze“. |
| „KI-Aufruf“ und „KI-Aktion“ wurden gemischt, „KI-Anfragen“ kam in KI-Panel, Vault, APIs und Servermeldungen vor. | Überall „KI-Aufruf(e)“ für Provider-Aufrufe, „KI-Aktionen“ für das Monatskontingent; Patch `AI_PANEL_R21_EDITS` synchronisiert. | `round37.test.mjs` Textregeln; 0 Treffer im Build; `npm test` 638/638. |
| Landing und Rechtliches versprachen Warteliste/Benachrichtigung bzw. „noch nicht buchbar“, obwohl die Bezahlung nicht angeschlossen ist. | Warteliste auf „Bei Interesse melden“ und Mail-Entwurf umgestellt; FAQ umbenannt; ProView/PaymentPreview sagen ehrlich „Bezahlung nicht angeschlossen“. | Text-Crawl 0 Funde; `r29-pruefung.mjs` 163 Ansichten; `payment.test.mjs`/`round24.test.mjs`. |
| `PaymentPreview` hatte einen deaktivierten „Zahlung starten – in Vorbereitung“-Knopf und „Kauf vorbereiten“-Texte. | Vorschau auf „Kauf-Vorschau“/„Vorschau abbrechen“ umgestellt, toter Knopf entfernt. | `round37.test.mjs`; `r29-pruefung.mjs`; Build. |
| `publicStore.loadState` lehnte Daten zwischen 3.000.000 Zeichen und 5 MiB ab, obwohl das Backup-Format 5 MiB erlaubt; bei vielen Daten drohte Verlust. | Grenzen auf `PUBLIC_BACKUP_MAX_CHARS`/200.000 Knoten angeglichen; `PUBLIC_BACKUP_MAX_CHARS` auf 5 MiB vereinheitlicht; Quota-/Lesefehler abgefangen. | `round37.test.mjs` Big-Data-Test; `publicApp.test.mjs` angepasst. |
| Doppelte Sätze in Sicherung/Einstellungen („Die Datei bleibt auf deinem Gerät“, „Deine Einträge bleiben …“, „Es gibt kein Konto …“) und doppelte Bereiche-Blöcke. | Doppelungen entfernt, Kachel- und Abschnittstexte gekürzt. | Text-Crawl 0 Doppelungen; `round34.test.mjs`/`round37.test.mjs`. |
| Alte Tests erzwangen alte Formulierungen („Schüler:“, „Fünf Pläne“-Doppelung, „Zahlung abbrechen“, „keine Übertragung an uns“, „zu viele Anfragen“). | Tests gezielt auf die neuen, geprüften Texte angepasst; keine Assertion abgeschwächt, nur die erwartete Formulierung aktualisiert. | `npm test` 638/638. |

## 7. Offene Punkte (bewusst nicht geändert)

- **Rechtstexte:** Die Platzhalter „– bitte ergänzen –“ in Impressum, Datenschutz, AGB und Widerruf (Name, Anschrift, E-Mail) sind rechtliche Angaben und bleiben unangetastet; `legal.test.mjs` prüft weiter, dass die Seiten vorhanden und ehrlich sind. Hier muss Phil die echten Angaben eintragen.
- **Private Web-Variante:** `npm run build:web` baut weiterhin die private Variante mit „Tagesklar“-Texten; der R37-Texttest prüft die öffentlichen Dateien. Die öffentliche App (`build:app`) enthält kein „Tagesklar“/„PC-App“/„Trading“.

## 8. Deployment und Live-Nachweis

- **Code-Commit:** `c2dbe14` („Siebenunddreißigster Durchgang: Texte, Grenzen, Sackgassen und Langzeitverhalten“) auf `main`; 78 Dateien, 877 Einfügungen, 311 Löschungen.
- **Nachzug:** `60b3758` („R37 Nachzug: Grenzmeldung Aufrufgrenze und Bericht“): `app/src/aiBudget.js` meldet jetzt „Aufrufgrenze erreicht“ statt „Tages-/Monatsgrenze erreicht“; `round21.test.mjs` und `round37.test.mjs` prüfen das mit; Alt→Neu-Tabelle um exakte Paare ergänzt; `npm test` 638/638, Builds neu gebaut.
- **GitHub Actions:** Lauf [51826557994](https://github.com/Phil089669/daily/actions/runs/51826557994) zu `c2dbe147547a5cb42524634d9485949b037e9089`: **success**; **finaler Lauf [51828820943](https://github.com/Phil089669/daily/actions/runs/51828820943)** zu `60b3758740bd3fa59139ecc412ce8b1477abbd4c`: **success** (`npm test`, `build:web`, `build:app`, Pages-Upload und `deploy`).
- **Doku-Nachzug:** Commit `e192f66` („R37 Doku: Prüfbericht, Deploy-Nachweis und Live-Bilder“) auf `main`; Lauf [51827871031](https://github.com/Phil089669/daily/actions/runs/51827871031): **success**.
- **Live-Hashes (`live36-hash.mjs`, `.dc-tmp/live37-hashes.log`, nach `60b3758`):** 256 Dateien geprüft, **254 bytegleich, 0 Fehler**; 2 Abweichungen nur in der Precache-Reihenfolge der Service Worker (`app/sw.js` 159/159, `sw.js` 68/68, gleiche Mengen). `app/assets/index-uEEX0c8a.js`, `app/assets/publicBrowserAi-If1gOy8j.js`, `app/assets/index-BYQfYPls.css`, `app/index.html`, `start/index.html` und `assets/index-CLNADoem.js` stimmen bytegleich; das Live-Bündel enthält „Aufrufgrenze erreicht“ und weder „Tagesgrenze erreicht“ noch „Monatsgrenze erreicht“.
- **Live-Probe (`.dc-tmp/live37.mjs` gegen `https://phil089669.github.io/daily/`, nach `60b3758`):** **15/15 Prüfungen, 0 Fehler, 0 Konsolenfehler, 0 px Überlauf**:
  - **Landing:** „Schülerinnen und Schüler“ in Meta/OG/Twitter/Footer; alle fünf Plan-Karten nennen „Höchstens 8 KI-Aufrufe pro Tag und 248 im Monat“; Unlimited „Für alle, die täglich mit KI lernen.“; keine „KI-Anfragen“/„faire Tagesgrenze“/„noch nicht buchbar“/„in Vorbereitung“; FAQ „Kann ich mich für die Bezahlung vormerken lassen?“ und „Bei Interesse melden“; Mobil 320×640 ohne Überlauf.
  - **Pläne dunkel 1280×900 und hell/Tablet 820×1180:** gemeinsame Zeile „Für alle Pläne gilt: höchstens 8 KI-Aufrufe pro Tag und 248 im Monat.“; Unlimited-Karte mit „Feste Grenze: 8 KI-Aufrufe pro Tag und 248 im Monat“ und „Für alle, die täglich mit KI lernen.“; Status „Bezahlung nicht angeschlossen“ und „Dein aktueller Plan auf diesem Gerät“; Preise Kostenlos, 1,49 €, 4,99 €, 9,99 €, 19,99 €; keine Alttexte.
- **Live-Bilder:** `docs/screenshots/round37/live/live-01-landing.png`, `live-02-plaene-dunkel.png`, `live-03-plaene-tablet-hell.png`, `live-04-landing-320.png` (auf der Live-Seite aufgenommen).
- **Lokale Vorschau:** Der Vorschau-Server `http://127.0.0.1:4175/daily/app/` läuft weiter und liefert den R37-Build (`assets/index-uEEX0c8a.js`, HTTP 200).
