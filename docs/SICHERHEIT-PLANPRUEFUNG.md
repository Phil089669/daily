# Sicherheit und Planprüfung – ehrlicher Stand Runde 25

**Kurzstatus:** Dayclear hat keine Konten und keinen Anmeldeserver. Pläne, Monatszähler,
Tagesgrenze und KI-Schlüssel liegen im Browser auf diesem Gerät. Es gibt **keine serverseitige
Planprüfung**. Seit Runde 25 gibt es einen optionalen Cloudflare-Worker nur für Warteliste
und Wunschkasten; er prüft keine Pläne und schaltet nichts frei. Die App sagt das in den
Plänen und in den Einstellungen ausdrücklich. Dieses Dokument trennt, was die App heute
selbst prüft, was das nicht leistet und was für eine echte serverseitige Prüfung fehlt.

## 1. Was die App heute selbst prüft

| Prüfung | Wo | Wirkung und Grenze |
| --- | --- | --- |
| Pläne, Preise, Aktionsgrenzen | `src/lib/aiPlans.js` | Eine zentrale Datei für Frei (3), Limited (25), Pro (60), Alles (180) und Unlimited (keine Monatsgrenze, faire Tagesgrenze). Die App berechnet daraus Anzeige und lokale Freigabe. Keine Zahlung, keine Abrechnung. |
| Monatszähler | `src/lib/aiPlans.js`, `app/src/app/useAiQuotaActions.js` | `normalizeAiQuota` setzt den Zähler am Monatsanfang zurück; `quotaSummary` zeigt Rest, „aufgebraucht“ und Warnung. Der Wert liegt in `localStorage` (`dayclear.store.v1.aiQuota`) und gilt pro Gerät. |
| Freigabe einer KI-Aktion | `src/lib/aiActionGate.js`, `app/src/app/useAiQuotaActions.js` | Jede öffentliche KI-Aktion läuft durch eine Warteschlange: reservieren, Aktion ausführen, bei Fehler vor dem Anbieteraufruf zurückgeben. Zwei schnelle Klicks können nicht dieselbe Aktion reservieren. Der Vertrag ist so geschnitten, dass ein Server ihn später ersetzen kann. |
| Harte Aufrufgrenzen | `app/src/aiBudget.js`, `app/src/publicBrowserAi.js` | Auf diesem Gerät höchstens **8 Anbieteraufrufe pro Tag** und **248 pro Monat** (rechnerisches Maximum aus 31 Tagen); zusätzlich eine Kostenbremse von standardmäßig **8 US-Dollar** im Monat. Vor dem Anbieteraufruf wird reserviert; Fehler vor dem Aufruf werden zurückgegeben. |
| Prüfungsreservierung | `app/src/ExamMode.jsx`, `app/src/app/useAiQuotaActions.js` | Für die Auswertung einer Prüfung wird eine Aktion reserviert, damit die Auswertung nicht mitten in der Prüfung an der Grenze scheitert. |
| KI-Schlüssel | `app/src/aiKeyVault.js`, `app/src/publicBrowserAi.js` | Der Schlüssel wird mit AES-GCM (256 Bit) verschlüsselt; der Geräteschlüssel ist ein nicht exportierbarer `CryptoKey` in IndexedDB. Fehlt IndexedDB oder WebCrypto, wird das Speichern abgelehnt, statt den Schlüssel im Klartext abzulegen. Die Oberfläche zeigt nur die letzten vier Zeichen; der volle Schlüssel steht nicht in DOM, Adressen, Sicherung, Sync oder Protokollen. Löschen entfernt Behälter und Geräteschlüssel-Datenbank. |
| Sicherung | `app/src/backupPublic.js`, `app/src/settings/PublicBackupSection.jsx` | Die öffentliche Sicherung enthält nach Whitelist keine KI-Schlüssel und keine Zugangsdaten. Optional verschlüsselt AES-GCM mit PBKDF2 (600.000 Iterationen, zufälliges Salz); ohne Passwort ist die Datei lesbar, und die Oberfläche warnt davor. |
| Browser-Härtung | `app/index.html`, `app/vite.config.js` | Strenge Content-Security-Policy ohne Inline-Skripte/Inline-Styles, `object-src 'none'`, `frame-src 'none'`, `connect-src` auf eigene Herkunft und HTTPS/den Google-Gemini-Endpunkt begrenzt. Der öffentliche Build bricht ab, wenn die CSP oder Inline-Regeln abweichen. |
| Warteliste und Wunschkasten | `server/waitlist-worker/worker.js`, `app/src/community.js` | Nur aktiv, wenn in `app/public/community.json` eine https-Worker-Adresse steht (im Repository leer). Der Worker prüft Methode, JSON-Typ, Größe (4 KiB), Länge und Format der Felder, Honeypot `website`, erlaubte Herkunft (`ALLOWED_ORIGINS`, Standard `https://phil089669.github.io`) und Ratenbegrenzung (5 Anfragen je 10 Minuten je Route und IP-Hash). Die Daten liegen hinter `/entries` und sind nur mit Bearer-Secret `ADMIN_TOKEN` lesbar (zeitkonstanter Vergleich); ohne oder mit falschem Token antwortet `/entries` mit 401, ohne gesetztes `ADMIN_TOKEN` mit 503. `/admin` liefert ohne Secret nur eine öffentliche HTML-Hülle ohne Einträge und ohne Token (Status 200), die den Token abfragt und die Listen erst mit `Authorization: Bearer` von `/entries` lädt. `/entries` liefert die neuesten Einträge zuerst; `MAX_ENTRIES` (Standard 1000) begrenzt nur die Anzeige, nicht den Speicher. Gespeichert werden Eintrag, Zeitstempel, optionale Notiz/Kategorie und ein E-Mail-Hash für Doppelt-Erkennung in Workers KV; keine IP-Adresse, kein User-Agent, keine Schlüssel. Der Worker ist kein Konto- oder Zahlungssystem und gibt keine Einträge an Dritte weiter. |
| Keine Konten, kein Tracking | gesamte öffentliche App | Kein Anmeldeserver, keine Analyse, keine Werbung. Netzwerkaufrufe gehen nur an den gewählten KI-Anbieter (mit eigenem Schlüssel), beim ICS-Link-Import an die eingegebene Adresse und – nur mit gesetzter Worker-Adresse – an den eigenen Cloudflare-Worker für Warteliste oder Wunschkasten. |

## 2. Was das ausdrücklich nicht ist

- **Keine serverseitige Durchsetzung.** Wer die Browserdaten ändert oder `localStorage`
  bearbeitet, kann Plan-ID, Monatszähler und Tageszähler verändern. Auch der Code im Browser
  kann verändert werden. Die lokalen Grenzen sind eine Bedien- und Kostenbremse, keine
  Sicherheitsgrenze gegen Manipulation.
- **Keine echte Planprüfung.** Der aktuelle Plan ist nur ein lokal gespeicherter Wert
  (`planId`); niemand prüft bei einem Server, ob der Nutzer den Plan bezahlt hat. Es gibt
  keine Abos und keine Zahlung (siehe `docs/ZAHLUNG-VORBEREITUNG.md`).
- **Kein Schutz gegen Zugriff auf das Gerät.** Einträge im Browser sind nicht verschlüsselt;
  wer das Gerät oder Browserprofil kontrolliert, kann sie lesen. Der verschlüsselte
  KI-Schlüssel schützt vor Klartext in Sicherung, Sync und Oberfläche, aber nicht vor
  Schadsoftware oder Erweiterungen, die im Browser mitlaufen.
- **Kein Schlüssel-Schutz durch einen Server.** KI-Aufrufe gehen direkt vom Browser an den
  Anbieter. Ein kompromittiertes Gerät oder eine bösartige Erweiterung kann den Schlüssel
  während der Nutzung abgreifen. Schutz vor hohen Kosten bieten nur die Anbieterkonten selbst
  (Ausgabenlimits, Schlüsselbeschränkungen) und die lokalen Grenzen.
- **Keine Rücknahme durch den Anbieter.** Eine lokale Grenze verhindert keine Aufrufe, die
  außerhalb der App mit demselben Schlüssel gemacht werden. Sie ersetzt kein serverseitiges
  Rate-Limit und keinen KI-Proxy.
- **Keine Sicherheitsgarantie für Dritte.** CSP und verschlüsselte Ablage sind Maßnahmen, aber
  keine Zertifizierung und kein Versprechen, dass Angriffe unmöglich sind.
- **Keine Zahlungsdaten und keine Planfreigabe durch den Worker.** Die App speichert keine
  Karten- oder Bankdaten. Die interne Zahlungsvorschau ist nur ein lokaler Entwurf im
  Entwicklungsmodus. Der Warteliste-/Wunsch-Worker kennt keine Pläne, keine Konten und keine
  Zahlungen; er speichert nur die freiwillig gesendeten Einträge in Cloudflare KV.
- **Kein Schutz von Wartelisten- und Wunscheinträgen auf dem Server.** Sie liegen in Workers KV
  im Cloudflare-Konto des Betreibers, sind nicht zusätzlich verschlüsselt und hängen vom
  Schutz des Cloudflare-Kontos und des `ADMIN_TOKEN` ab. Wer den Admin-Token hat, sieht die
  Einträge. Die Ratenbegrenzung ist eine einfache Bremse je IP-Hash, kein Schutz gegen
  verteilte Angriffe. Ohne gesetzte Worker-Adresse verlässt keine Wartelisten- oder
  Wunscheingabe den Browser.

## 3. Was für eine serverseitige Planprüfung fehlt

1. **Server und Datenbank:** Eine Laufzeit für API-Endpunkte (z. B. Edge Functions) mit
   Datenbank für Konten, Abos, Freischaltungen, Nutzung und Webhook-Ereignisse.
2. **Anmeldung/Sitzung:** Konten oder sichere Tokens, damit eine Freischaltung einem Nutzer
   zugeordnet und auf mehreren Geräten wiederhergestellt werden kann. Heute gibt es nur
   lokale Daten und einen Geräte-Sync per Code.
3. **Zahlungsanbindung:** Anbieter, Preis-IDs, Checkout, signierte Webhooks, Kundenportal,
   Rückerstattungen und Widerruf. Ohne Zahlung gibt es keine verlässliche Grundlage für einen
   bezahlten Plan.
4. **Serverseitige Entscheidung pro KI-Aktion:** `POST /api/ai/authorize` und
   `POST /api/ai/refund` (oder ein KI-Proxy) müssen Plan, Monatsgrenze, Tagesgrenze und
   Kostenbudget atomar prüfen und reservieren. Der Browser darf die Entscheidung nicht selbst
   treffen. Die bestehende Schnittstelle in `src/lib/aiActionGate.js` ist dafür vorbereitet.
5. **Signierte oder kurzlebige Freischaltung:** `GET /api/entitlements` liefert den Stand;
   Änderungen kommen nur aus geprüften Webhooks, nicht aus Browserangaben.
6. **Missbrauchsschutz:** Rate-Limits, Idempotenz, Wiederholungsschutz, Protokollierung ohne
   Inhalte/Geheimnisse, Alarm bei auffälliger Nutzung, saubere Fehlerfälle (Server nicht
   erreichbar → bezahlte KI-Aktion nicht freigeben, kostenlose Funktionen bleiben nutzbar).
7. **Anbieter-Kontoschutz:** Falls der Schlüssel weiter im Browser bleibt, müssen Ausgaben-
   und Schlüsselgrenzen beim KI-Anbieter gesetzt werden. Besser wäre ein KI-Proxy auf dem
   Server, damit der Anbieterschlüssel nie im Browser liegt; auch das ist noch nicht gebaut.
8. **Recht und Datenschutz:** Auftragsverarbeitung, Speicherdauer, Löschwege, Auskunft und
   Einwilligungen für Konto-/Zahlungsdaten; für Minderjährige sind die Fragen vor dem Verkauf
   zu klären.

## 4. Zielbild der Planprüfung (noch nicht gebaut)

- Jeder KI-Aufruf wird vor dem Anbieteraufruf beim Server reserviert. Der Server liest den
  Plan aus `entitlements`, nicht aus dem Browser, und antwortet mit `allowed`, `reservationId`,
  Restständen und Ablauf.
- Der Server erhöht Monats- und Tageszähler atomar. Schlägt der Aufruf vor dem Anbieter fehl,
  gibt `POST /api/ai/refund` die Reservierung genau einmal zurück.
- Der Browser zeigt die Serverstände an und kann ohne Server keine bezahlten Aktionen
  freischalten. Lokale Zähler bleiben nur als Anzeige- und Offline-Hilfe für kostenlose
  Funktionen.
- Die Tarifgrenzen und Preise bleiben in `src/lib/aiPlans.js` als gemeinsame Quelle; der
  Server spiegelt sie mit Tests gegen diese Datei (inklusive Kostenrechnung: schlimmster Fall
  pro Nutzer unter dem Preis).
- Wenn der Anbieter später direkt aus dem Browser angesprochen wird, bleiben die lokalen
  Tages-/Monatsgrenzen und die Kostenbremse als zusätzliche Bremse erhalten. Sie ersetzen
  die Serverprüfung nicht.

## 5. Prüfpunkte vor der Behauptung „serverseitige Planprüfung“

- [ ] Kein `planId`, `used` oder `remaining` aus dem Browser wird für eine Freigabe vertraut.
- [ ] Signatur jedes Webhooks geprüft; Ereignisse idempotent; Freischaltung nur aus
      Webhook-/Datenbankzustand.
- [ ] Gleichzeitige Aufrufe können keine Grenze überschreiten (atomare Reservierung).
- [ ] Fehler vor dem Anbieteraufruf gibt die Reservierung genau einmal zurück.
- [ ] Tages- und Monatsgrenze gelten zeitzonenfest und über Neustarts hinweg.
- [ ] Manipulierte lokale Daten und manipulierte Anfragen werden serverseitig abgelehnt.
- [ ] Keine Geheimnisse im Browser-Bundle, in Logs, Sicherungen oder Sync.
- [ ] Tests für Zahlung, Kündigung, Widerruf, Zahlungsverzug und Ablauf.
- [ ] Oberfläche und Landing-Page behaupten erst dann eine serverseitige Prüfung, wenn diese
      Punkte belegt sind.

## 6. Bezug

- Zahlungsvorbereitung: `docs/ZAHLUNG-VORBEREITUNG.md`
- Aktuelle Grenzen in der App: `app/src/ProView.jsx` (Abschnitt „Prüfung auf diesem Gerät“),
  `app/src/settings/LegalSection.jsx` („Plan und KI-Grenzen auf diesem Gerät“)
- Aktueller Worker und Anleitung: `server/waitlist-worker/worker.js`, `server/README.md`
- Tests: `server/tests/aiPlans.test.mjs`, `server/tests/round22.test.mjs`,
  `server/tests/round23.test.mjs`, `server/tests/round24.test.mjs`,
  `server/tests/round25.test.mjs`
