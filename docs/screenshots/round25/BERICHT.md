# Runde 25 – Worker-, Selbsttest-, WebKit- und Druckbericht

**Prüfgerät:** Windows, lokaler Build (`http://127.0.0.1:4175/daily/`), Playwright mit Chromium, Firefox und WebKit. Browserläufe je 1280 × 900 im hellen Theme; zusätzlich Kontrast/Tablet (28 Kontrast-Ansichten in hell, dunkel und hohem Kontrast hell/dunkel plus 6 Tablet-Ansichten 820 × 1180 und 1180 × 820), Offline in allen drei Browsern und echte Druck-PDFs aus Chromium, Firefox und WebKit. Stand der Prüfung: 25.12.2026.

## Prüfläufe

| Lauf | Umfang | Ergebnis |
| --- | --- | --- |
| `npm test` | 514 Tests, davon 22 neue in `round25.test.mjs` | **514/514 bestanden**, 0 Fehler |
| Chromium (`r25-browsers.mjs chromium`) | 71 Prüfungen, 13 Ansichten | **71/71 bestanden**, 0 App-Fehler, 0 Kontrastfunde, 0 Überläufe; 5 erwartete Netz-Konsolenmeldungen als `harnessNetwork` getrennt |
| Firefox (`r25-browsers.mjs firefox`) | 71 Prüfungen, 13 Ansichten | **71/71 bestanden**, 0 App-Fehler, 0 Kontrastfunde, 0 Überläufe |
| WebKit (`r25-browsers.mjs webkit`) | 70 Prüfungen, 13 Ansichten | **70/70 bestanden**, 0 App-Fehler, 0 Kontrastfunde, 0 Überläufe; Testwerkzeug-CSP (`harnessCsp: 12`) und 3 erwartete Netz-Konsolenmeldungen (`harnessNetwork: 3`) getrennt |
| Offline (`r25-offline.mjs`) | 19 Prüfungen je Browser | **Chromium 19/19, Firefox 19/19, WebKit 19/19**, 0 App-Fehler; `netErrors` 2 / 1 / 2 erwartet; WebKit `harnessCsp: 6` |
| Kontrast und Tablet (`r25-contrast.mjs`) | 4 Checks, 28 Kontrast-Ansichten plus 6 Tablet-Ansichten | **34 Ansichten, 0 Kontrastfunde, 0 Fehler, 0 Überläufe** |
| Druck (`r25-print.mjs`) | Chromium 28, Firefox 34, WebKit 25 Prüfungen | **28/28, 34/34, 25/25 bestanden**, 0 Fehler; WebKit `harnessCsp: 3` |
| PDF-Nachprüfung (`r25-pdf.py`) | 3 Chromium-, 3 Firefox-, 3 WebKit-PDFs | **9/9 bestanden**, `FAILURES: keine` |
| Live (`.dc-tmp/live25.mjs`, Chromium) | Landing und Seed-App gegen `https://phil089669.github.io/daily/` | **bestanden**, 0 Fehler, 0 Fremd-Requests; 7 Live-PNG |

Der Kontrastscanner prüft Text und Icons gegen den effektiven Hintergrund (inklusive Verlaufsecken) mit WCAG-Schwellen 4,5:1 für Text und 3:1 für große Schrift/Icons.

## Abgedeckte Wege

- **Landing:** Free-Hinweis „Dayclear ist gerade kostenlos nutzbar“, fünf Plankarten, kein Kauf-Button; FAQ zur Warteliste nennt den angeschlossenen Worker-Weg und den Mail-Entwurf ohne Empfängeradresse und sagt: „Eine automatische Benachrichtigung gibt es nicht“; Daten-FAQ nennt den optionalen Cloudflare-Worker.
- **Warteliste ohne Endpunkt (Stand im Repository):** ehrlich „Es wurde nichts gesendet“, kein Sende-Knopf, Mail-Entwurf ohne Empfängerin, Kopieren mit echter Zwischenablage (Chromium/Firefox) und Auswahl-Ersatzweg; keine Wartelisten- oder Wunschübertragung, 0 App-Fehler.
- **Warteliste online (Fetch-Attrappe):** Modus nennt Cloudflare-Worker, echter Sende-Knopf, ungültige E-Mail lokal abgefangen, eine gültige 254-Zeichen-Adresse bleibt vollständig im Feld (Zähler „0 Zeichen frei“), `POST` an `/waitlist`, klare Erfolgsmeldung ohne erfundene Bestätigungsmail, Duplikat, 429, Netzfehler und 503 jeweils klar gemeldet mit „nichts gesendet“, Mail-Entwurf bleibt Ersatzweg.
- **Wunschkasten:** ohne Endpunkt lokal mit Export `.txt` und Kopieren; mit Endpunkt sendet „An Phil senden“ je Wunsch per `POST /wish` (kein Automatikversand), Erfolg lokal mit `sentAt`/`remoteId`, Fehler bleibt sichtbar und der Wunsch weiter sendbar, zweiter Wunsch sendbar, Status überlebt Neuladen.
- **Selbsttest KI-Schlüssel (Fetch-Attrappe):** Kostenhinweis vor dem ersten Aufruf, Anleitung ohne Schlüssel mit Link auf `https://aistudio.google.com/apikey`, ungültiger Schlüssel ohne Aufruf, „Schlüssel wird abgelehnt“, „Netz nicht erreichbar“, „Schlüssel funktioniert“ mit genau einem Aufruf, Prompt „Antworte nur mit: ok“ und `maxOutputTokens: 16`, Schlüssel nur im Header `x-goog-api-key`, abgelehnter Schlüssel wird nicht gespeichert, funktionierender Schlüssel nur verschlüsselt gespeichert und nach Neuladen mit `…9876` genannt, Schlüssel in keiner Konsole, kein Budgetverbrauch, abgelehnter Schlüssel überschreibt gespeicherten nicht.
- **Zwischenablage gesperrt:** kein falscher Erfolg, „Auswahl anzeigen“ offen, Text vollständig und markiert, in Warteliste und Wunschkasten, 0 App-Fehler.
- **Offline (alle drei Browser):** Service Worker aktiv, Seite kontrolliert, Neuladen offline startet die App; Banner „Du bist offline.“ mit ehrlichen Grenzen; Stundenplan öffnet; Aufgabe „Offline-Testaufgabe“ wird angelegt; Warteliste meldet „nichts gesendet“ und bietet Mail-Entwurf und Auswahl; Wunsch „Offline-Wunsch bleibt auf dem Gerät“ wird lokal gespeichert; Selbsttest meldet „Netz nicht erreichbar“ und speichert keinen Schlüssel; zweites Neuladen behält Wunsch und Banner; online verschwindet das Banner.
- **Konfiguration fehlt / offline:** Warteliste und Wunschkasten zeigen „nichts gesendet“, Mail-Entwurf bleibt als Ersatzweg.

## Gefundene und behobene Fehler

1. **Firefox-Wochenplan abgeschnitten:** Firefox setzte `@page dc-week { size: A4 landscape; }` für das Layout, „Microsoft Print to PDF“ blieb aber bei A4 hochkant. Die rechte Spalte wurde abgeschnitten; im PDF fehlten „Stand: 25.12.2026“, „22 Stunden“ und die Räume (nur 710 Zeichen). Behoben mit einer Firefox-spezifischen Druckregel in `app/src/publicPolish.css` (`@supports (-moz-appearance: none)` + `@media print`, `page: auto !important` für den Wochenplan). Danach: 1 Seite A4 hochkant, 961 Zeichen, „Stand“, „22 Stunden“, alle fünf Tage, Fächer und Räume vorhanden, 0 Randverletzungen; PNG angesehen und lesbar. Firefox setzt weiterhin seinen eigenen Kopf/Fuß (Titel, URL, „1 of 1“, Datum) – das sind Firefox-Druckeinstellungen.
2. **WebKit-Druck ohne PDF:** WebKit bietet über Playwright kein `page.pdf`. Druckmedien emulieren, A4-Inhaltsfläche als vollständiges Druckbild rendern (`*-print.png`) und daraus mit PyMuPDF echte A4-Raster-PDFs mit Seitenspiegeln erzeugen; Format, Tintenanteil, Inhaltsgrenzen und gerenderte PNGs geprüft. Die PDFs sind als Rasterbilder gekennzeichnet; WebKit-Text ist darin nicht extrahierbar.
3. **Zwischenablage in WebKit nicht rücklesbar:** Neuer ehrlicher Ersatzweg `app/src/CopySelection.jsx` („Auswahl anzeigen“, Textarea schreibgeschützt, Text markiert und fokussiert), eingebaut in Warteliste und Wunschkasten; bei gesperrter Zwischenablage und in WebKit geprüft; kein falscher Erfolg.
4. **WebKit-Testwerkzeug bei der Gemini-Anfrage:** Playwright-Routen umgingen bei WebKit den Cross-Origin-Aufruf; ein Fake-Schlüssel wäre an Google gegangen. Der Browserlauf nutzt jetzt eine `addInitScript`-Attrappe im Seitenkontext mit Zähler und Modus in `sessionStorage`; die echte Google-API bleibt ungeprüft.
5. **Testwerkzeug- und erwartete Netz-Meldungen:** WebKit-Screenshot-CSP, absichtlich fehlende Konfiguration und abgeschaltetes Netz erscheinen in der Konsole; als `harnessCsp`, `harnessNetwork` und `netErrors` getrennt gezählt, 0 App-Fehler.
6. **`community.json` nicht precacht:** Offline zeigt die App ehrlich den Modus `failed` mit „nichts gesendet“ und behält Mail-Entwurf/Auswahl; Offline-Lauf 19/19 in allen drei Browsern.
7. **Online-E-Mail bei 201–254 Zeichen abgeschnitten:** Das Online-Feld nutzte den Offline-Reiniger `cleanWaitlistContact` (max. 200) und den 200er-Zähler. Eine gültige 254-Zeichen-Adresse wurde beim Tippen abgeschnitten und danach als ungültig abgelehnt. Behoben mit eigenem `cleanWaitlistEmail` in `app/src/community.js` (trimmt, entfernt Steuerzeichen, kürzt nicht), Zähler bis 254 im Online-Modus. Geprüft mit einer gültigen 254-Zeichen-Adresse (Unit-Test, Ablehnung von 255 Zeichen, Browserlauf in Chromium, Firefox und WebKit).
8. **`/entries` zeigte bei mehr als 1000 Einträgen die ältesten statt der neuesten:** `kv.list({ limit })` liefert höchstens 1000 Schlüssel, aufsteigend (älteste zuerst). Behoben: `handleEntries` lädt alle Schlüssel seitenweise mit Cursor, sortiert absteigend (neueste zuerst) und begrenzt erst dann auf `limit`/`MAX_ENTRIES`; die Antwort nennt `total`, `limit` und `truncated`. Test mit 5 Einträgen, 2er-KV-Seiten und `MAX_ENTRIES=3` prüft die neuesten drei sowie `limit=1`.
9. **Admin-/Honeypot-Aussagen und Knopfname in der Doku ungenau:** `/admin` liefert ohne Secret eine öffentliche HTML-Hülle (Status 200) und lädt die Daten erst mit Bearer von `/entries`; `MAX_ENTRIES` ist nur die Anzeigegrenze für die neuesten Einträge; das Honeypot-Feld `website` wird von der App nicht gerendert, sondern immer leer gesendet; der Knopf heißt „In die Warteliste eintragen“. `server/README.md`, `docs/SICHERHEIT-PLANPRUEFUNG.md`, `docs/ZAHLUNG-VORBEREITUNG.md` und der Worker-Kopf sind korrigiert; ein Test prüft, dass die Admin-Hülle keine Einträge und kein Token enthält.
10. **Wunschkasten-Hinweis nannte die Warteliste:** „Es ist keine Warteliste angeschlossen“ im Offline-Hinweis des Wunschkastens heißt jetzt „Der Wunschkasten ist nicht an einen Server angeschlossen. Es wird nichts an einen Server gesendet …“.

## Nachweise vor dem finalen Build

Nach den Korrekturen 7–10 liefen `npm test` (**514/514**), `node .dc-tmp/check-patches.mjs` (**done failed 0**) und alle drei Builds erneut grün (**69 Einträge / 1.361,18 KiB**, **65 / 1.435,80 KiB**, **152 / 7.125,61 KiB**, **246 Dateien** in `dist/`). Sämtliche Browser-, Offline-, Kontrast-/Tablet-, Druck- und PDF-Läufe wurden gegen diesen finalen Build wiederholt; alle Ergebnisse wie oben, `r25-pdf.py` meldet `FAILURES: keine`. Die Screenshots in diesem Ordner stammen aus diesen Läufen.

## Druckblätter im Einzelnen

| Engine | Datei | Seiten | Format | Text / Inhalt | Schrift | Ränder | App-Reste |
| --- | --- | ---: | --- | --- | --- | --- | --- |
| Chromium | `chromium/tagesplan.pdf` | 1 | A4 hoch (209,9 × 297,0 mm), 54.694 Bytes | 796 Zeichen | 7,8–21,0 pt | 0 Verstöße | 0 |
| Chromium | `chromium/wochenplan.pdf` | 1 | A4 quer (297,0 × 209,9 mm), 40.939 Bytes | 866 Zeichen | 7,8–21,0 pt | 0 Verstöße | 0 |
| Chromium | `chromium/pruefungsplan.pdf` | 1 | A4 hoch (209,9 × 297,0 mm), 46.202 Bytes | 845 Zeichen | 7,8–21,0 pt | 0 Verstöße | 0 |
| Firefox | `firefox/tagesplan.pdf` | 1 | A4 hoch (210,0 × 297,0 mm), 411.993 Bytes | 891 Zeichen | 7,8–21,0 pt | 0 Verstöße | 0 |
| Firefox | `firefox/wochenplan.pdf` | 1 | A4 hoch (210,0 × 297,0 mm), 364.967 Bytes | 961 Zeichen, inkl. „Stand: 25.12.2026“, „22 Stunden“, aller fünf Tage, Fächer und Räume | 7,8–21,0 pt | 0 Verstöße | 0 |
| Firefox | `firefox/pruefungsplan.pdf` | 1 | A4 hoch (210,0 × 297,0 mm), 379.689 Bytes | 940 Zeichen | 7,8–21,0 pt | 0 Verstöße | 0 |
| WebKit | `webkit/tagesplan.pdf` | 1 | A4 hoch (210,0 × 297,0 mm), 2.145.221 Bytes | Raster-PDF aus Druckbild 680 × 1009 px, Tinte 0,050, Inhalt in der Inhaltsfläche | – | 0 Verstöße | – |
| WebKit | `webkit/wochenplan.pdf` | 1 | A4 quer (297,0 × 210,0 mm), 2.309.715 Bytes | Raster-PDF aus Druckbild 1039 × 711 px, Tinte 0,093, Inhalt in der Inhaltsfläche | – | 0 Verstöße | – |
| WebKit | `webkit/pruefungsplan.pdf` | 1 | A4 hoch (210,0 × 297,0 mm), 2.145.223 Bytes | Raster-PDF aus Druckbild 680 × 1009 px, Tinte 0,054, Inhalt in der Inhaltsfläche | – | 0 Verstöße | – |

Geprüft wurde außerdem: keine leeren Seiten, kein Text außerhalb des Sicherheitsrands bei Chromium und Firefox (Firefox-Kopf/Fuß des Browsers getrennt betrachtet), keine App-Reste wie „Einstellungen“, „Hauptnavigation“ oder Druck-Knöpfe, erwarteter Inhalt in allen Vektor-PDFs vollständig, WebKit-Raster-PDFs nicht leer und vollständig innerhalb der A4-Inhaltsfläche. Die gerenderten PNGs (`*-p1.png`) wurden angesehen und sind lesbar. Stand der Prüfung: 25.12.2026.

## Screenshots und Dateien

- `chromium/`, `firefox/`, `webkit/`: je 13 PNG (Landing-FAQ, Warteliste offline, Warteliste online Erfolg/Fehler, Warteliste Kopier-Ersatzweg, Wunschkasten offline, online gesendet/Fehler, Kopier-Ersatzweg, Konfiguration fehlt, Selbsttest Start/Abgelehnt/Funktioniert).
- `contrast/`: 28 PNG (hell, dunkel, hoher Kontrast hell/dunkel; Warteliste offline/online Erfolg/online Fehler, Wunschkasten offline/online gesendet+Fehler, Selbsttest funktioniert/abgelehnt).
- `tablet/`: 6 PNG (3 Ansichten je Hoch- und Querformat: Warteliste online Fehler, Wunschkasten online gesendet+Fehler, Selbsttest funktioniert).
- `offline/`: 18 PNG (6 je Browser: Heute offline, Stundenplan, Aufgaben, Wunschkasten, Warteliste, Selbsttest).
- `print/`: je Engine 3 PDFs (`tagesplan.pdf`, `wochenplan.pdf`, `pruefungsplan.pdf`), 3 Druckbild-PNGs (`*-print.png`) und 3 gerenderte Seiten-PNGs (`*-p1.png`) – zusammen 9 PDFs und 18 PNG.
- `live/`: 7 PNG aus dem Live-Lauf nach dem Deploy (`live-start.png`, `live-start-plans.png`, `live-start-faq.png`, `live-plans.png`, `live-waitlist.png`, `live-wishes.png`, `live-keytest.png`).
- Zusammen **116 PNG und 9 PDFs** unter `docs/screenshots/round25/`.

## Deploy und Live-Nachweis

- **Commit auf `main`:** **`7ea71ed`** „Fünfundzwanzigster Durchgang: Cloudflare-Worker, KI-Schlüssel-Selbsttest und WebKit-Lücken schließen“ (142 Dateien: 13 geändert, 129 neu). GitHub-Actions-Lauf **`51707933982`**: **completed success** (Jobs `build` und `deploy` je success).
- **Live-Hashes (nach `7ea71ed`):** 246 Dateien aus `dist/` von `https://phil089669.github.io/daily/` geladen: **244 bytegleich, 0 Fehler**, 2 Service Worker nur in der Precache-Reihenfolge anders (`sw.js` 65/65, `app/sw.js` 152/152, `setsEqual=true`). App-Index `87b29fd…`, `app/assets/index-GNdRduYU.js` `c39b1c2…`, `app/assets/index-BpZuRn8m.css` `e19bec1…`, Root-Index `bcaaba8…`, `assets/index-DylLg9aK.js` `8603098…`, `assets/index-DTzeuQjU.css` `dd7c9de…`, `start/index.html` `3d6f81a…`.
- **Live-Probe:** Landing mit fünf Plankarten, Free-Hinweis, „noch nicht buchbar“, 0 Kaufbuttons, FAQ zur Warteliste („Ist die Warteliste angeschlossen, sendet er deine E-Mail direkt an die Warteliste“, „Mail-Entwurf ohne Empfängeradresse“, „Eine automatische Benachrichtigung gibt es nicht: Phil sieht die Einträge und schreibt von Hand“), Daten-FAQ mit Cloudflare-Worker; `community.json` live mit leerem `waitlistEndpoint`. App mit 4 Status „Noch nicht buchbar – Bezahlung in Vorbereitung“, 0 Kaufbuttons; Warteliste `offline` mit „nichts an einen Server gesendet“, kein Sende-Knopf, Mail-Entwurf ohne Empfänger, Text kopiert, nichts gespeichert; Wunschkasten `offline` mit zwei Wünschen, kein Senden-Knopf, Export `dayclear-wuensche-2026-12-25.txt` (457 Zeichen), „Alle kopieren“; Selbsttest-Tab mit Kostenhinweis, Anleitung/Link und „Noch kein Schlüssel gespeichert“ (kein echter Aufruf); 0 Fremd-Requests, 0 Fehler. Screenshots `docs/screenshots/round25/live/` (7 PNG).
- **Doku-Nachzug:** Commit **`d786526`** (Doku und 7 Live-PNG), GitHub-Actions-Lauf **`51708679849`**: **success** (`gh run watch --exit-status`).

## Ergebnis und Grenzen

Alle geplanten Test-, Build-, Browser-, Kontrast-, Offline-, Druck-, PDF- und Live-Läufe bestehen ohne offene App-Fehler. Nicht geprüft: ein echter Cloudflare-Worker mit echter KV (nur Attrappe), echte Gemini-Antworten mit einem echten Schlüssel (nur Fetch-Attrappe), ein echter WebKit-Druckdialog auf macOS/iOS und ein physischer Drucker, echte Mobilgeräte sowie echtes Bezahlen und serverseitige Planprüfung. Der Cloudflare-Worker muss von Phil noch angelegt, gebunden und in `app/public/community.json` eingetragen werden; ohne Adresse bleibt der Mail-Entwurf ohne Empfängeradresse aktiv. Note: **2,0** (48 Features, 2 neue: echter Warteliste-/Wunsch-Weg und KI-Schlüssel-Selbsttest). Verbesserungshinweise: Worker in Cloudflare anlegen und echt testen, Selbsttest mit echtem Schlüssel und Ausgabenlimit im Google-Konto prüfen, Druck aus Safari/WebKit auf einem Mac/iPad und mit physischem Drucker prüfen, Firefox-Wochenplan-Hinweis (Hochformat) ergänzen, Zahlungsanbieter und serverseitige Planprüfung angehen.
