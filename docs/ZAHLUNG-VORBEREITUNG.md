# Bezahlung vorbereiten – Stand Runde 25

**Kurzstatus:** Dayclear ist **gerade kostenlos nutzbar**. Es gibt keinen angeschlossenen
Zahlungsanbieter, kein Konto, kein Abo und keine echte Zahlung. In der App steht an jeder
Kaufstelle klar „noch nicht buchbar“; die Pläne zeigen nur die geplanten Preise und Leistungen.
Seit Runde 25 gibt es einen kleinen, optionalen Cloudflare-Worker für Warteliste und
Wunschkasten im Ordner `server/waitlist-worker/` mit Anleitung in `server/README.md`. Die App
sendet nur, wenn eine Worker-Adresse in `app/public/community.json` eingetragen ist; im
Repository ist sie leer. Der Worker ist kein Zahlungsserver und keine Planprüfung.

## 1. Was schon im Projekt steckt

| Bereich | Datei | Stand |
| --- | --- | --- |
| Preise, Pläne, Aktionen | `src/lib/aiPlans.js` | Fünf Pläne mit Preisen und Aktionen; `PAYMENT_CONNECTED` bleibt davon getrennt. |
| Zahlungsregeln | `app/src/payment.js` | `PAYMENT_CONNECTED = false`; Regeln für Häkchen, Bestätigungs-Vorschau, Laufzeit, Kündigung/Widerruf als lokale Vorschau; ohne Worker-Adresse bleibt die Warteliste ein Mail-Entwurf ohne Empfängeradresse. |
| Pläne-Seite | `app/src/ProView.jsx` | Keine Kaufknöpfe für Kunden. Bezahlte Pläne zeigen „Noch nicht buchbar – Bezahlung in Vorbereitung“ als Text, nicht als Schaltfläche. „Dayclear ist gerade kostenlos nutzbar“ steht oben und in der Erklärung. |
| Warteliste | `app/src/PaymentWaitlistCard.jsx`, `app/src/community.js` | Ohne Worker-Adresse öffnet „Bescheid geben, wenn es losgeht“ einen vorbereiteten Mail-Entwurf (`mailto:` **ohne** Empfängeradresse); „Text kopieren“ kopiert denselben Text, und die Karte sagt, dass nichts gesendet wurde. Mit eingetragener https-Worker-Adresse sendet „In die Warteliste eintragen“ die E-Mail (bis 254 Zeichen) an `POST /waitlist` und zeigt Erfolg, Doppeleintrag oder Fehler klar an. |
| Worker (optional) | `server/waitlist-worker/worker.js`, `server/README.md` | Cloudflare Worker mit KV-Bindung `WAITLIST_KV` und Secret `ADMIN_TOKEN`: `POST /waitlist`, `POST /wish`, `GET /health`, `GET /entries?type=…` (Bearer, neueste zuerst, `MAX_ENTRIES` = Anzeigegrenze für die neuesten Einträge, Standard 1000), `GET /admin` (öffentliche HTML-Hülle ohne Einträge, fragt nach dem Token und lädt `/entries` mit Bearer). Prüft Felder, optionalen Honeypot `website`, Größe (4 KiB), JSON-Typ und Ratenbegrenzung (5 Anfragen je 10 Minuten und IP-Hash). Legt keine IP und keine Geheimnisse ab. Kein Kaufweg, keine Zahlung. |
| Interne Vorschau | `app/src/PaymentPreview.jsx` | Nur im Entwicklungsmodus mit `?zahlung=vorschau` oder `VITE_PAYMENT_PREVIEW=1` erreichbar; im Produktionsbuild nicht eingeblendet. Sie sagt selbst „keine echte Zahlung“. |
| Rechtliches | `app/src/CheckoutLegalNotice.jsx`, `app/public/rechtliches/` | AGB, Widerruf, Datenschutz und Impressum sind vorhanden; die Platzhalter (`– bitte ergänzen –`) müssen vor einem echten Verkauf gefüllt und rechtlich geprüft werden. |
| Wunschkasten | `app/src/settings/WishesSection.jsx`, `app/src/community.js` | Wünsche bleiben lokal in `localStorage`. Ohne Worker-Adresse: Kopieren, Mail-Entwurf ohne Empfänger und `.txt`-Export. Mit Worker-Adresse: „An Phil senden“ je Wunsch an `POST /wish` mit klarer Rückmeldung; kein Automatikversand. |
| Tests | `server/tests/payment.test.mjs`, `round12.test.mjs`, `round24.test.mjs`, `round25.test.mjs` | Prüfen unter anderem, dass die Zahlung nicht verbunden ist, keine echten Zahlungen ausgelöst werden, die Warteliste ohne Adresse keine Adresse erfindet und der Worker mit Attrappe (KV, Ratenlimit, Honeypot, Admin) sowie der Schlüssel-Selbsttest korrekt arbeiten. |

### Was die Warteliste wirklich tut

**Ohne Worker-Adresse (Stand im Repository):**

1. Der Nutzer trägt optional eine E-Mail oder Nachricht ein. Der Text bleibt nur im Eingabefeld
   dieser Seite.
2. „Bescheid geben, wenn es losgeht“ öffnet das Mailprogramm mit Betreff und Text. Die
   Empfängeradresse ist absichtlich leer, weil im Projekt keine Kontaktadresse hinterlegt ist.
3. Der Nutzer trägt die Empfängeradresse im Mailprogramm ein und sendet die Mail selbst.
4. Alternativ kopiert er den Text und schickt ihn über einen anderen Weg.

Es gibt **keine automatische Warteliste** auf einem Server und keine Zusage, dass jemand
automatisch Bescheid gibt. Die Oberfläche sagt das ausdrücklich: „Es wurde nichts gesendet.“

**Mit eingetragener Worker-Adresse (von Phil in `app/public/community.json` gesetzt):**

1. Die App lädt `community.json` und erkennt den Online-Weg (`data-waitlist-mode="online"`).
2. „In die Warteliste eintragen“ sendet die geprüfte E-Mail (bis 254 Zeichen, optionale Notiz)
   per `POST` an den Worker. Erfolg, Doppeleintrag und jeder Fehler (429, 503, Netz, ungültige
   Antwort) werden klar angezeigt; bei Fehlern sagt die App ausdrücklich, dass nichts gesendet
   wurde.
3. Der Worker speichert den Eintrag unter `waitlist:<Zeitstempel>:<UUID>` in Workers KV und
   einen E-Mail-Hash für die Doppelt-Erkennung. Einträge sieht Phil im Browser über `/admin`
   (die Seite fragt nach dem Secret `ADMIN_TOKEN` und holt die Listen mit Bearer von
   `GET /entries?type=waitlist`, neueste zuerst) oder direkt per `curl` mit Bearer-Token.
4. Eine automatische Benachrichtigung an Phil gibt es weiterhin nicht; er sieht die Liste
   nach, wenn er `admin` öffnet. Ein Kaufweg ist damit nicht verbunden.

## 2. Was für einen echten Zahlungsanbieter fehlt

GitHub Pages liefert nur statische Dateien. Dort können weder geheime Anbieterschlüssel noch
Webhook-Prüfungen oder eine verlässliche Planprüfung liegen. Für echte Zahlungen braucht es
zusätzlich:

1. **Anbieter und Vertrag:** Auswahl eines Zahlungsanbieters (Abo-Zahlungen, monatlich und
   jährlich, Euro, Deutschland/EU, Umsatzsteuer, Kartenzahlung und geeignete weitere
   Zahlungsarten, Widerruf/Rückerstattung, Kundenportal). Anbieterkonto, Vertrag und
   Steuerprüfung sind noch nicht vorhanden. Nichts davon ist angeschlossen.
2. **Server oder Edge Functions** mit Datenbank für Konten, Abos und Freischaltungen.
3. **Geheimnisse nur auf dem Server:** Anbieter-Schlüssel, Webhook-Signaturgeheimnis,
   Preis-IDs und Datenbankzugang. Sie dürfen nicht im Browser-Bundle oder in diesem Repository
   landen.
4. **Echte Preise beim Anbieter:** Für jeden Plan und jede Laufzeit eine Preis-ID anlegen
   (Limited monatlich; Pro monatlich und jährlich; Alles monatlich; Unlimited monatlich und
   jährlich; Frei bleibt 0 €). Preise kommen beim Bezahlen vom Server, nicht aus dem Browser.
5. **Kundenkonto oder sicherer Sitzungsschlüssel:** Für Abos braucht der Nutzer eine
   Wiederherstellungsmöglichkeit (z. B. E-Mail-Link), damit Freischaltung, Kündigung und
   Wiederherstellung nicht nur an einem Browser hängen.
6. **Rechtliche Texte:** Impressum, Datenschutzerklärung, AGB und Widerrufsbelehrung müssen
   vollständig sein; der Bestellknopf muss die gesetzliche Beschriftung tragen (z. B.
   „Zahlungspflichtig bestellen“), Preise müssen Endpreise inklusive Steuern sein, und die
   Widerrufs-/Kündigungswege müssen im Bezahlbereich erreichbar sein. Das ist keine
   Rechtsberatung; vor dem Verkauf ist eine Prüfung nötig.
7. **Datenschutz und Minderjährige:** Zielgruppe sind Schülerinnen und Schüler. Vor einem
   Verkauf sind Einwilligungs- und Altersfragen, Speicherdauer, Auftragsverarbeitung des
   Anbieters und die Datenminimierung zu klären.

## 3. Zielaufbau (noch nicht gebaut)

```
Browser (Dayclear, statisch)
   |  startet Checkout            |  fragt Freischaltung / KI-Aktion
   v                              v
Server / Edge Functions  <---->  Zahlungsanbieter (Webhooks)
   |                              |
   +---- Datenbank: accounts, subscriptions, entitlements, webhook_events
```

### Vorgeschlagene Endpunkte (Vertrag)

| Methode und Pfad | Aufgabe | Wichtig |
| --- | --- | --- |
| `POST /api/billing/checkout-session` | Erstellt eine Anbieter-Sitzung für `planId` und `term`. | Preis und Plan werden serverseitig aus einer festen Tabelle gelesen; Eingaben aus dem Browser werden nur als Auswahl-ID akzeptiert. Antwort enthält nur die Weiterleitungs-URL. |
| `POST /api/billing/portal` | Öffnet Kundenportal für Abo-Verwaltung, Kündigung, Widerruf, Rechnungen. | Erfordert angemeldeten Nutzer; niemals Anbieter-Geheimnis im Browser. |
| `POST /api/billing/webhook` | Nimmt Anbieter-Ereignisse entgegen. | Rohen Request-Body und Signatur prüfen; Ereignis-ID eindeutig speichern (Idempotenz); keine Freischaltung aus Browseraufrufen. |
| `GET /api/entitlements` | Liefert den Freischaltungsstand für den angemeldeten Nutzer bzw. das Gerät. | Nur lesende Sicht; enthält Plan, Zeitraum, Zähler und Ablauf; keine Zahlungsdaten. |
| `POST /api/ai/authorize` | Prüft Plan, Monatsgrenze, Tagesgrenze und Budget und reserviert eine Aktion. | Atomar auf dem Server; gibt eine Reservierungs-ID zurück. |
| `POST /api/ai/refund` | Gibt eine reservierte Aktion zurück, wenn vor dem Anbieteraufruf ein Fehler passiert. | Nur einmal pro Reservierungs-ID; idempotent. |
| `GET /api/health` | Betriebsprüfung. | Ohne Geheimnisse und ohne personenbezogene Daten. |

Die bestehende Schnittstelle `src/lib/aiActionGate.js` ist bereits so geschnitten, dass
`authorizeAiAction` und `refundAiAction` später durch Serveraufrufe ersetzt werden können. Der
lokale Weg bleibt als Rückfall für die kostenlosen Funktionen und für Offline-Nutzung
bestehen; für bezahlte KI-Aktionen darf der Server die Freigabe nicht dem Browser überlassen.

### Datenmodell (Minimum)

- `accounts`: `id`, `email_normalized`, `created_at`, `deleted_at`.
- `subscriptions`: `id`, `account_id`, `provider_customer_id`, `provider_subscription_id`,
  `plan_id`, `term`, `status` (`trialing`, `active`, `past_due`, `canceled`, `withdrawn`,
  `expired`), `current_period_start`, `current_period_end`, `cancel_at_period_end`,
  `updated_at`. Eindeutig über `provider_subscription_id`.
- `entitlements`: `account_id`, `plan_id`, `period_start`, `period_end`, `actions_used`,
  `daily_calls` (pro Tag), `updated_at`; der Server berechnet Grenzen aus Plan und Zeitraum.
- `webhook_events`: `provider_event_id` (eindeutig), `type`, `received_at`, `processed_at`,
  `payload_hash`. Keine doppelte Verarbeitung.
- Optional `ai_usage`: `account_id`, `reservation_id`, `action`, `reserved_at`, `refunded_at`,
  `provider_request_id`. Keine Prompt-Inhalte und keine Schlüssel speichern.

### Umgebungsvariablen (Namen, keine Werte im Repo)

Nur auf dem Server setzen; niemals in `VITE_*` oder im Browser-Bundle:

- `PAYMENT_PROVIDER` (z. B. `stripe` oder `paddle`; Auswahl offen)
- `PAYMENT_PROVIDER_SECRET_KEY`
- `PAYMENT_WEBHOOK_SECRET`
- `PAYMENT_PRICE_LIMITED_MONTHLY`
- `PAYMENT_PRICE_PRO_MONTHLY`, `PAYMENT_PRICE_PRO_YEARLY`
- `PAYMENT_PRICE_ALL_MONTHLY`
- `PAYMENT_PRICE_UNLIMITED_MONTHLY`, `PAYMENT_PRICE_UNLIMITED_YEARLY`
- `APP_ORIGIN` (genaue erlaubte Rücksprung-URL, z. B. `https://…/daily/app/`)
- `DATABASE_URL` (oder projektspezifische Datenbank-Variablen)
- `ENTITLEMENT_SIGNING_SECRET` (falls kurzlebige Freischaltungs-Token genutzt werden)

Die Preis-IDs müssen zu den Beträgen in `src/lib/aiPlans.js` passen: Frei 0 €, Limited 1,49 €,
Pro 4,99 €/39,99 €, Alles 9,99 €, Unlimited 19,99 €/149,99 €. Bei Änderungen müssen Preisliste,
Anbieterpreise, Tests und Landing-Page zusammen angepasst werden.

## 4. Ablauf nach dem Anschluss

1. Nutzer wählt auf der Pläne-Seite Plan und Laufzeit und öffnet die Bestätigung.
2. Browser ruft `POST /api/billing/checkout-session` mit Plan-ID und Laufzeit auf; der Server
   wählt den hinterlegten Preis und erstellt die Anbieter-Sitzung.
3. Nutzer bezahlt beim Anbieter. Dayclear speichert keine Kartendaten.
4. Der Anbieter schickt signierte Webhooks. Der Server prüft die Signatur, speichert das
   Ereignis idempotent und setzt `subscriptions`/`entitlements` (aktiv, gekündigt, widerrufen,
   zahlungsverzug, abgelaufen).
5. Der Browser lädt `GET /api/entitlements` und zeigt den Plan. Vor jeder KI-Aktion fragt die
   App `POST /api/ai/authorize`; die Antwort entscheidet, nicht der lokale Zähler.
6. Kündigung, Widerruf und Rechnungen laufen über das Anbieter-Kundenportal; die App verlinkt
   den Weg dorthin und behält die lokalen Vorschau-Regeln als Vorbild für die Führung.

## 5. Prüfplan vor dem Go-live

- Zahlung im Anbieter-Testmodus: erfolgreich, Karte abgelehnt, 3-D-Secure-Abbruch, Zeitüberschreitung.
- Webhooks: gültige Signatur, falsche Signatur, doppelte Zustellung, verspätete Zustellung,
  Reihenfolge (Abo gekündigt vor „aktiv“), Wiederherstellung nach Serverausfall.
- Freischaltung: monatlich/jährlich, Verlängerung, Kündigung zum Periodenende, sofortiger
  Widerruf, Rückerstattung, Zahlungsverzug, Ablauf.
- Planprüfung: manipulierte `localStorage`-Werte, geänderte Anfrage mit fremder `planId`,
  gleichzeitige KI-Aufrufe (Race), Reservierung und Rückgabe, Tages- und Monatsgrenze,
  Wiederholung nach Neustart.
- Rechtliches: Endpreise, Bestellknopf, Widerrufsbelehrung, Kündigungsbutton, Rechnung,
  Datenschutzerklärung, Impressum, Minderjährige, Steuer.
- Sicherheit: keine Geheimnisse im Client, Webhook nur mit Signatur, Rate-Limits, keine
  Zahlungsdaten in Logs, Datenlöschung.

## 6. Go-live-Regeln für die App

- `PAYMENT_CONNECTED` in `app/src/payment.js` erst dann auf `true`, wenn echte Checkout- und
  Webhook-Wege getestet sind. Diese Konstante schaltet allein keine Zahlung frei.
- Vorher bleibt in `ProView`, Landing-Page und FAQ der klare Hinweis: **Dayclear ist gerade
  kostenlos nutzbar; Bezahlung ist noch nicht möglich; nichts ist buchbar.**
- Die interne Vorschau (`PaymentPreview.jsx`) bleibt hinter dem Entwicklungs-Schalter und wird
  nicht als Kaufweg bezeichnet.
- Nach dem Anschluss: echte Bestätigungsseite mit Preis, Laufzeit, Widerrufshinweis,
  Kundenportal-Link und ohne erfundene Bewertungen oder Abo-Zahlen.

## 7. Offen (Stand Runde 25)

- Kein Zahlungsanbieter ausgewählt oder angeschlossen.
- Keine Zahlungsdatenbank, keine Konten, keine Webhooks, keine echten Preise beim Anbieter.
- Der Cloudflare-Worker ist gebaut, mit einer KV-Attrappe getestet und dokumentiert, aber noch
  nicht in Cloudflare angelegt: Dafür muss Phil die Worker-Datei in Cloudflare einfügen, KV
  binden, `ADMIN_TOKEN` setzen und die Worker-Adresse in `app/public/community.json` eintragen
  (Schritte in `server/README.md`). Solange die Adresse leer ist, bleibt der Mail-Entwurf ohne
  Empfängeradresse aktiv. Auch mit Worker gibt es keine automatische Benachrichtigung.
- Keine serverseitige Planprüfung; siehe `docs/SICHERHEIT-PLANPRUEFUNG.md`.
