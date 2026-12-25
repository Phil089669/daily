# Runde 24 – Browser-, Kontrast-, Offline- und Druckbericht

**Prüfgerät:** Windows, lokaler Build (`http://127.0.0.1:4175/daily/`), Playwright mit Chromium, Firefox und WebKit. Browserläufe je 1280 × 900 im hellen Theme; zusätzlich Tablet-Breiten 820 × 1180 und 1180 × 820, hoher Kontrast hell/dunkel, Offline in Chromium und Firefox sowie echte Druck-PDFs aus Chromium.

## Prüfläufe

| Lauf | Umfang | Ergebnis |
| --- | --- | --- |
| Chromium (`r24-browsers.mjs chromium`) | 53 Prüfungen, 15 Ansichten | **53/53 bestanden**, 0 Fehler, 0 Kontrastfunde, 0 Überläufe |
| Firefox (`r24-browsers.mjs firefox`) | 53 Prüfungen, 15 Ansichten | **53/53 bestanden**, 0 Fehler, 0 Kontrastfunde, 0 Überläufe |
| WebKit (`r24-browsers.mjs webkit`) | 52 Prüfungen, 15 Ansichten | **52/52 bestanden**; eine optionale Zwischenablage-Leseprobe wird in WebKit nicht angeboten und übersprungen; 0 App-Fehler, 0 Kontrastfunde, 0 Überläufe. Das bekannte Testwerkzeug-Stylesheet beim Screenshot (CSP-Meldung) wird separat als `harnessCsp` geführt. |
| Tablet (`r24-contrast.mjs`) | 820 × 1180 und 1180 × 820, je 13 Ansichten | **0 Kontrastfunde, 0 Fehler, 0 Überläufe**; 26 PNG |
| Hoher Kontrast (`r24-contrast.mjs`) | hell und dunkel, je 9 App-Ansichten plus 3 Pläne-Ansichten | **0 Kontrastfunde, 0 Fehler, 0 Überläufe**; 16/16 Prüfungen bestanden; 24 PNG |
| Offline Chromium (`r24-offline.mjs chromium`) | 11 Prüfungen | **11/11 bestanden**, 0 Fehler; Service Worker aktiv, 148 Cache-Einträge |
| Offline Firefox (`r24-offline.mjs firefox`) | 11 Prüfungen | **11/11 bestanden**, 0 Fehler; Service Worker aktiv, 148 Cache-Einträge |
| Druck (`r24-print.mjs` + `r24-pdf.py`) | 10 Prüfungen, 3 PDFs | **10/10 bestanden**, 3/3 PDFs inhaltlich und geometrisch geprüft, 0 Fehler |
| Live (`.dc-tmp/live24.mjs`, Chromium) | Landing und Seed-App gegen `https://phil089669.github.io/daily/` | **bestanden**, 0 Fehler, 0 Fremd-Requests; 6 Live-PNG |

Der Kontrastscanner prüft Text und Icons gegen den effektiven Hintergrund (inklusive Verlaufsecken) mit WCAG-Schwellen 4,5:1 für Text und 3:1 für große Schrift/Icons.

## Abgedeckte Wege

- **Landing:** Free-Hinweis „Dayclear ist gerade kostenlos nutzbar“, fünf Plankarten, kein Kauf-Button, siebte FAQ zur Warteliste mit Mail-Entwurf, fehlender Empfängeradresse, fehlendem Server und fehlender automatischer Warteliste.
- **Einstieg:** Ein-Schritt-Intro, Überspringen speichert `onboardingDone`, Beispiel-Testlauf klar als Beispiel mit 0 Aktionen und ohne KI-Schlüsselverbrauch.
- **Wunschkasten:** Zwei Wünsche lokal gespeichert; Export als `.txt` mit allen Wünschen und ohne erfundene Adresse; „Alle als Mail-Entwurf“ mit `mailto:` ohne Empfänger; „Alle kopieren“ (Chromium/Firefox mit echter Zwischenablage, WebKit ohne Rücklesen); keine Serverübertragung.
- **KI-Weg:** Testlauf mit 0 Aktionen, Schlüsselknopf führt ins Schlüsselfeld, kein Schlüssel und kein Verbrauch gespeichert.
- **Sicherung:** JSON-Export lädt Datei, Vorschau zeigt Bestand, Bestätigungsdialog, Wiederherstellung ersetzt Daten und lädt neu (9/9 Aufgaben). Der Fehlerheft-Abgleich mit dem Seed ergänzt die drei Buch-Einträge auf sechs Einträge.
- **Prüfungstrainer:** Prüfungsmodus zeigt „Kosten: 2 Aktionen“ und führt zurück; Fehlerheft zeigt sechs Einträge, Übungsrunde gibt Rückmeldung, Dialog schließt.
- **Pläne:** Fünf Karten, vier Status „Noch nicht buchbar – Bezahlung in Vorbereitung“, kein Checkout, Erklärung „Prüfung auf diesem Gerät“, Warteliste mit optionalem Kontaktfeld, Mail-Entwurf ohne Empfänger, „Text kopieren“ und Hinweis, dass nichts gespeichert oder gesendet wird.
- **Offline:** Neuladen offline startet die App, Banner nennt erlaubte und internetpflichtige Funktionen, Stundenplan öffnet, Aufgabe „Offline-Testaufgabe“ wird angelegt und bleibt erhalten, Wunsch „Offline-Wunsch bleibt auf dem Gerät“ wird gespeichert, zweites Neuladen behält beides, online verschwindet das Banner.

## Gefundene und behobene Fehler

1. **Kontrastfund „Gesichert“:** `.backup-status .pill--muted` im hellen Theme hatte 4,38:1 (9,5 px fett, erforderlich 4,5:1). Behoben in `app/src/publicPolish.css` mit `color: #3f4652`; danach 0 Kontrastfunde in allen Läufen.
2. **Leere Druck-PDFs:** Die später geladene Regel `.dc-print-root { display: none !important; }` aus `lazy.css` überschrieb den `@media print`-Block; die ersten PDFs waren 1.067 Bytes leer. Behoben mit einer höher spezifischen `@media print`-Regel in `app/src/publicPolish.css`; danach echte PDFs mit Inhalt.
3. **Wochenplan auf zwei Seiten:** Der Freitag rutschte allein auf Seite 2. Kompakte Druckregeln nur für den Wochenplan in `app/src/publicPolish.css`; jetzt alle fünf Tage samt Fußzeile auf einer A4-Querseite.
4. **WebKit-CSP-Meldung beim Screenshot:** Playwright injiziert beim Screenshot ein Inline-Stylesheet, das die strenge CSP der App ablehnt; im Probe-Lauf ohne Screenshot traten 0 Fehler auf. Kein App-Fehler; im Bericht als `harnessCsp` getrennt.
5. **Wörtliche Anführungszeichen um „Leistungen ansehen“:** Auf allen fünf Plankarten stand `'Leistungen ansehen'` mit Hochkommas. Behoben in `app/src/ProView.jsx` als JSX-Text; ein Test prüft, dass die Hochkommas nicht im Quelltext stehen.
6. **Doppelter Free-Hinweis:** In der Bezahlkarte stand „Dayclear ist gerade kostenlos nutzbar“ direkt hintereinander in der Fettschrift und im folgenden Hinweistext. Die Fettschrift sagt jetzt nur „Die Bezahlung ist noch nicht möglich.“
7. **Wartelisten-Entwurf klang nach Speicherung:** „Notiert am … auf diesem Gerät.“ widersprach „nichts wird gespeichert“. Der Entwurf sagt jetzt „Erstellt am … mit Dayclear.“
8. **Nachweise vor dem finalen Build:** Nach den Korrekturen 5–7 wurden `npm test` (492/492), alle drei Builds und sämtliche Browser-, Kontrast-, Offline- und Druckläufe gegen den finalen Build wiederholt; alle Ergebnisse wie oben, `r24-pdf.py` meldet `FAILURES: keine`. Die Screenshots in diesem Ordner stammen aus diesen Läufen.

## Screenshots und Dateien

- `chromium/`, `firefox/`, `webkit/`: je 15 PNG (Landing, Intro, Intro-Beispiel, Wunschkasten gefüllt, KI-Beispiel, Sicherung-Vorschau, Prüfungstrainer, Prüfungsmodus, Fehlerheft, Fehlerheft-Übung, Übungsrückmeldung, Pläne, Pläne-Erklärung, Warteliste, Pläne voll).
- `tablet/`: 26 PNG (13 Ansichten je Hoch- und Querformat).
- `contrast/`: 24 PNG (hoher Kontrast hell/dunkel, inkl. Pläne und Warteliste).
- `offline/`: 8 PNG (Chromium und Firefox: Heute offline, Stundenplan, Aufgaben, Wunschkasten).
- `print/`: 3 PDFs (`tagesplan.pdf`, `wochenplan.pdf`, `pruefungsplan.pdf`) und 3 gerenderte Seiten-PNGs (`-p1.png`).
- `live/`: 6 PNG aus dem Live-Lauf nach dem Deploy (`live-start.png`, `live-start-plans.png`, `live-start-faq.png`, `live-plans.png`, `live-waitlist.png`, `live-wishes.png`).
- Zusammen **112 PNG und 3 PDFs** unter `docs/screenshots/round24/`.

## Deploy und Live-Nachweis

- Commits auf `main`: **`2b61981`** (Code, Tests, Doku, Screenshots; Lauf **`51693329464`**, success), **`b021987`** (Doku und Live-Nachweis; Lauf **`51696121624`**, success), **`493df3d`** (Nachbesserungen aus der Prüfung; Lauf **`51698023980`**, success).
- **Live-Hashes (nach `493df3d`):** 241 Dateien aus `dist/` von `https://phil089669.github.io/daily/` geladen: **239 bytegleich, 0 Fehler**, 2 Service Worker nur in der Precache-Reihenfolge anders (`sw.js` 65/65, `app/sw.js` 148/148, `setsEqual=true`). App-Index `713ddee…`, `app/assets/index-1JF96QJZ.js` `a11e82d…`, `app/assets/index-7zv5sNTQ.css` `a8e7336…`, Root-Index `faaa05f…`, `assets/index-BXZSkMI9.js` `6c0f681…`, `assets/index-DTzeuQjU.css` `dd7c9de…`, `start/index.html` `e3061d4…`.
- **Live-Probe:** Landing mit fünf Plankarten, Free-Hinweis, „noch nicht buchbar“, 0 Kaufbuttons und siebter FAQ; App mit 4 Status „Noch nicht buchbar – Bezahlung in Vorbereitung“, 0 Kaufbuttons, Warteliste (`mailto:` ohne Empfänger, Text kopiert, nichts gespeichert), Wunschkasten (zwei Wünsche, Export `dayclear-wuensche-2026-12-25.txt` mit 457 Zeichen, „Alle als Mail-Entwurf“ ohne Empfänger, „Alle kopieren“), 0 Fremd-Requests, 0 Fehler.

## Druckblätter im Einzelnen

| Datei | Seiten | Format | Text | Schrift | Ränder | App-Reste |
| --- | ---: | --- | ---: | --- | --- | --- |
| `tagesplan.pdf` | 1 | A4 hoch (209,9 × 297,0 mm), 54.694 Bytes | 795 Zeichen, 100 Wörter | 7,8–21,0 pt | 0 Verstöße | 0 |
| `wochenplan.pdf` | 1 | A4 quer (297,0 × 209,9 mm), 40.939 Bytes | 865 Zeichen, 117 Wörter | 7,8–21,0 pt | 0 Verstöße | 0 |
| `pruefungsplan.pdf` | 1 | A4 hoch (209,9 × 297,0 mm), 46.202 Bytes | 844 Zeichen, 133 Wörter | 7,8–21,0 pt | 0 Verstöße | 0 |

Geprüft wurde außerdem: keine leeren Seiten, kein Text außerhalb des Sicherheitsrands, keine App-Reste wie „Einstellungen“, „Hauptnavigation“ oder Druck-Knöpfe; die gerenderten PNGs wurden angesehen und sind lesbar. Stand der Prüfung: 25.12.2026.

## Ergebnis und Grenzen

Alle geplanten Browser-, Tablet-, Kontrast-, Offline-, Druck- und Live-Läufe bestehen ohne offene App-Fehler. Nicht geprüft: echte Mobilgeräte (iOS/Android), WebKit offline, ein physischer Drucker, Druck aus Firefox/WebKit, echte KI-Antworten mit Schlüssel, echtes Bezahlverfahren und eine echte Warteliste auf einem Server. Der Wartelisten- und Wunsch-Übergabeweg endet bewusst bei einem Mail-Entwurf ohne Empfängeradresse; nichts wird automatisch gespeichert oder gesendet. Note: **2,0** (46 Features, kein neues Feature; gegenüber Runde 23 unverändert). Verbesserungshinweise: echter Zahlungsanbieter mit serverseitiger Planprüfung, echte Empfängeradresse oder Server-Endpunkt für Warteliste/Wünsche, Tests auf echten Geräten und mit Drucker, Test mit echtem KI-Schlüssel.
