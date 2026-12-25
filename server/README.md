# Dayclear-Warteliste und Wunschkasten (Cloudflare Worker)

Der Ordner `server/waitlist-worker/` enthält einen kleinen Cloudflare-Worker. Er ist für den
kostenlosen Cloudflare-Tarif gedacht und braucht **keinen eigenen Server, keine Domain und kein
Konto bei Dayclear**. Es gibt keine Schlüssel oder Geheimnisse im Code und im Repository.

Der Worker kann zwei Dinge:

| Adresse | Methode | Aufgabe |
| --- | --- | --- |
| `/waitlist` | `POST` | E-Mail in die Warteliste schreiben (optional mit kurzer Nachricht). |
| `/wish` | `POST` | Einen Wunsch mit Kategorie speichern. |
| `/health` | `GET` | Kurze Betriebsprüfung ohne Geheimnisse. |
| `/entries?type=waitlist` oder `?type=wish` | `GET` | Einträge lesen, neueste zuerst; braucht `Authorization: Bearer <ADMIN_TOKEN>`. `MAX_ENTRIES` (Standard 1000) begrenzt, wie viele der neuesten Einträge zurückkommen; `?limit=50` verkleinert die Zahl. |
| `/admin` | `GET` | Öffentliche HTML-Hülle **ohne Einträge und ohne Token**: Sie fragt im Browser nach dem Admin-Token und lädt die Listen erst dann mit `Authorization: Bearer` von `/entries`. |

**Stand im Repository:** In `app/public/community.json` steht `"waitlistEndpoint": ""`. Damit ist
keine Warteliste angeschlossen. Die App verhält sich dann wie bisher: Sie sagt klar, dass nichts
gesendet wird, und bietet Kopieren, Export und Mail-Entwurf ohne Empfängeradresse an. Erst wenn du
die Worker-Adresse einträgst (Schritt 7), sendet die App wirklich.

## Was du in Cloudflare einmal anklicken musst

Du brauchst ein kostenloses Cloudflare-Konto (`https://dash.cloudflare.com`). Die Bezeichnungen im
Dashboard können sich einmal ändern; die Schritte bleiben gleich.

1. **Worker anlegen:** Links **Workers & Pages** öffnen, **Create** anklicken, **Create Worker**
   wählen. Namen eintragen, zum Beispiel `dayclear-waitlist`, und auf **Deploy** klicken.
2. **Code einsetzen:** Beim neuen Worker auf **Edit code** (Code bearbeiten) klicken. Den
   Beispielcode komplett löschen und den Inhalt von `server/waitlist-worker/worker.js` aus diesem
   Repository hineinkopieren. Oben rechts auf **Deploy** klicken. Die Adresse des Workers steht
   danach oben, zum Beispiel `https://dayclear-waitlist.dein-name.workers.dev`.
3. **KV-Speicher anlegen:** Links **Storage & Databases** → **Workers KV** öffnen, **Create a
   namespace** anklicken, Namen zum Beispiel `dayclear-waitlist` eintragen und anlegen.
4. **KV mit dem Worker verbinden:** Zurück zum Worker, **Settings** (Einstellungen) → **Bindings**
   (Bindungen) → **Add** → **KV namespace** wählen. Als **Variable name** genau `WAITLIST_KV`
   eintragen (Großschreibung beachten) und den eben angelegten KV-Namespace auswählen. Speichern
   und falls gefragt erneut **Deploy** klicken.
5. **Admin-Token als Secret anlegen:** Beim Worker **Settings** → **Variables and Secrets** →
   **Add** → **Secret** wählen. Name `ADMIN_TOKEN`, Wert: ein langes Zufallspasswort (mindestens
   24 Zeichen, am besten aus einem Passwort-Manager). Speichern und **Deploy** klicken. Dieses
   Token steht nur in Cloudflare und wird nie in dieses Repository geschrieben.
6. **Optional: erlaubte Herkunft prüfen:** Ohne weitere Einstellung erlaubt der Worker nur
   Anfragen von `https://phil089669.github.io` (dort liegt die App). Wenn du die App woanders
   ausprobierst, kannst du unter **Variables and Secrets** die Variable `ALLOWED_ORIGINS` setzen,
   zum Beispiel `https://phil089669.github.io,http://127.0.0.1:4175`.
7. **Adresse in die App eintragen:** In `app/public/community.json` die Worker-Adresse ohne
   Schrägstrich am Ende eintragen:

   ```json
   {
     "waitlistEndpoint": "https://dayclear-waitlist.dein-name.workers.dev"
   }
   ```

   Dann wie gewohnt committen und auf `main` pushen. Der GitHub-Actions-Lauf baut und veröffentlicht
   die App mit dieser Adresse. Die Adresse ist öffentlich und kein Geheimnis. Zum Abschalten
   einfach wieder `""` eintragen und pushen; die App zeigt dann wieder den bisherigen Weg ohne
   Senden.

**Kurz prüfen, ob der Worker läuft:** `https://<dein-worker>.workers.dev/health` im Browser öffnen.
Dort muss `"ok":true` und `"kv":true` stehen. Steht `"kv":false`, fehlt die Bindung `WAITLIST_KV`
aus Schritt 4.

## Einträge ansehen

Am einfachsten im Browser: `https://<dein-worker>.workers.dev/admin` öffnen, das Admin-Token aus
Schritt 5 eingeben und **Einträge laden** anklicken. Die Seite zeigt die Warteliste (E-Mail,
Nachricht, Zeitpunkt) und die Wünsche (Text, Kategorie, Zeitpunkt). Das Token bleibt nur im
offenen Tab und wird nirgends gespeichert. Auf Handys funktioniert dieselbe Seite.

Alternativ als JSON mit `curl` (Token nicht in die Shell-History schreiben, deshalb fragt `curl`
es ab):

```bash
curl -sS -H "Authorization: Bearer $(read -rsp 'Admin-Token: ' token; echo "$token")" \
  "https://<dein-worker>.workers.dev/entries?type=waitlist"
curl -sS -H "Authorization: Bearer $(read -rsp 'Admin-Token: ' token; echo "$token")" \
  "https://<dein-worker>.workers.dev/entries?type=wish"
```

Im Cloudflare-Dashboard liegen die Einträge außerdem unter **Storage & Databases** → **Workers KV**
→ Namespace `dayclear-waitlist`: Schlüssel mit `waitlist:` sind Warteliste, Schlüssel mit `wish:`
sind Wünsche. Die Schlüssel `email:` sind nur Merker gegen doppelte Einträge, `rl:` sind
Zähler der Ratenbegrenzung.

## Was der Worker speichert und was er schützt

- **Warteliste:** `email` (getrimmt, kleingeschrieben, höchstens 254 Zeichen, gültiges Format),
  optionale `note` (höchstens 200 Zeichen), `createdAt` (ISO-Zeitpunkt). Dieselbe E-Mail wird nur
  einmal gespeichert; ein zweiter Eintrag bekommt eine ehrliche Antwort „steht schon auf der
  Warteliste“. Die E-Mail wird nicht als Klartextschlüssel gespeichert, sondern über einen
  SHA-256-Hash gefunden.
- **Wunsch:** `text` (1–500 Zeichen), `category` (nur `lernen`, `planung`, `bedienung`, `ki`,
  `sonstiges`), `createdAt`.
- **Größenlimit:** höchstens 4096 Bytes pro Anfrage, nur `Content-Type: application/json`.
- **Ratenbegrenzung:** standardmäßig höchstens 5 Anfragen pro IP und Endpunkt in 10 Minuten
  (Zähler in KV mit Ablaufzeit). Die IP wird nur als gekürzter Hash im Zählschlüssel abgelegt,
  nicht im Eintrag gespeichert. Das ist ein einfacher Schutz gegen Massen-Anfragen, keine
  Garantie: KV-Zähler sind nicht atomar, und Cloudflare kann die IP je nach Einstellung liefern
  oder nicht.
- **Feldprüfung:** fehlende, zu lange oder falsche Felder werden mit einer klaren deutschen
  Fehlermeldung und passendem HTTP-Status abgelehnt; gespeichert wird dann nichts.
- **Honeypot:** Der Worker kennt das optionale Feld `website`. Die App sendet es immer leer; wer
  den Worker direkt mit einem gefüllten `website` aufruft (typisch für einfache Bots), bekommt
  eine freundliche Antwort, aber es wird nichts gespeichert. Das ist eine einfache Bremse, kein
  vollständiger Bot-Schutz.
- **Herkunft:** Browser-Anfragen von anderen Seiten als den erlaubten werden abgelehnt (CORS).
  Das schützt nicht gegen Skripte, die CORS ignorieren; dafür sind Ratenbegrenzung und
  Feldprüfung da.
- **Admin:** Die Daten liegen hinter `/entries` und brauchen das Secret `ADMIN_TOKEN` als
  `Authorization: Bearer …`. Ohne gesetztes Secret antwortet `/entries` mit `503`, ohne oder
  mit falschem Token mit `401`. `/admin` ist nur die HTML-Hülle ohne Einträge und ohne Token
  (Status `200`); sie speichert das eingegebene Token nicht und holt die Daten erst mit
  `Authorization: Bearer` von `/entries`. Das Token wird nicht geloggt und steht nicht in der
  Admin-Seite. `MAX_ENTRIES` (Standard 1000, höchstens 5000) begrenzt die Zahl der neuesten
  Einträge, die `/entries` und `/admin` anzeigen; ältere bleiben in KV und werden nicht mit
  `MAX_ENTRIES` gelöscht.
- **Keine Zahlungen, keine Konten, kein Tracking:** Der Worker speichert nur die zwei genannten
  Eintragsarten und Ratenzähler. Er verschickt keine E-Mails und keine Bestätigungen.

## Grenzen und offene Punkte

- Die Warteliste ist keine automatische Benachrichtigung. Phil sieht die Einträge und schreibt
  von Hand, wenn die Bezahlung startet. Die App sagt das in der Oberfläche.
- Wer die Worker-Adresse kennt, kann `/waitlist` und `/wish` aufrufen; Ratenbegrenzung,
  Größenlimit und Feldprüfung halten Massen-Anfragen klein, verhindern sie aber nicht vollständig.
- Es gibt keine Löschfunktion per Klick. Einträge löschst du im Cloudflare-Dashboard im
  KV-Namespace oder über die Cloudflare-API. Für eine echte Datenschutz-Zusage (Löschen auf
  Anfrage, Speicherdauer) musst du das vor dem Betrieb mit deinen Rechtstexten abstimmen.
- Der kostenlose Cloudflare-Tarif hat Grenzen (Anfragen und KV-Schreibvorgänge pro Tag). Die
  genauen aktuellen Werte stehen im Cloudflare-Dashboard; für eine Warteliste mit einzelnen
  Anmeldungen ist das Kontingent gedacht.
- Zum Schutz gegen doppelte E-Mails und gegen Spam nutzt der Worker KV. KV ist ein einfacher
  Schlüssel-Wert-Speicher und keine Datenbank mit Transaktionen; bei sehr vielen gleichzeitigen
  Anfragen können Zähler oder Doppelprüfungen kurz hinterherhinken.

## Tests ohne Cloudflare-Konto

Der Worker ist so gebaut, dass er ohne Cloudflare-Konto mit einer KV-Attrappe getestet werden kann:

```bash
node --test server/tests/round25.test.mjs
```

Die Tests decken Feldprüfung, Größenlimit, Ratenbegrenzung, Honeypot, doppelte E-Mails,
Admin-Zugriff, Herkunft und die App-Seite (Senden, Fehler, Ersatzwege) ab. Sie benutzen keine
echten Cloudflare-Zugänge und keine echten Schlüssel.
