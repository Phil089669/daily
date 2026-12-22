# Tagesklar

Persönlicher Alltagshub für Schule, Aufgaben, Lernen und Trading. Installierbare PWA mit lokalen Daten, Beispielinhalten, echten Quellen (Kalender per ICS, WebUntis) über einen kleinen lokalen Server und fünf Designs: die helle Liquid-Glass-Familie mit **Silber** (Standard), **Perle** und **Graphit** sowie die beiden bisherigen dunklen Designs **Liquid Glass** und **Midnight Glass**.

**Adressen**

- **Online (Handy und PC):** <https://phil089669.github.io/daily/> – statische Version, ersetzt Daily. Sie läuft ohne lokalen Server; KI und Lernen mit Text oder Fotos funktionieren direkt im Browser mit eigenem API-Schlüssel. Was einen Server braucht (Kalender, WebUntis, PDFs, Kraken, Server-Sicherung), ist dort nicht verfügbar (siehe unten).
- **Lokal am PC:** <http://localhost:4173/> über `start.cmd` – mit Quellen, KI, Lernmaterialien, Kraken und Server-Sicherung.

## Am PC starten

**Ein Klick:** `start.cmd` doppelklicken. Das Skript installiert bei Bedarf die Abhängigkeiten, baut die App, startet den kleinen lokalen Server (App und Quellen-Abgleich unter <http://localhost:4173/>) und öffnet den Browser. Das Fenster „Tagesklar“ hält beides am Laufen; zum Beenden das Fenster schließen.

**Alternativ im Terminal:**

```bash
npm install        # nur beim ersten Mal
npm run app        # Produktions-Build + lokaler Server: http://localhost:4173/
npm run dev        # Entwicklung: http://127.0.0.1:5173/ (dazu in einem zweiten Terminal: npm run api)
```

## Am Handy und online nutzen

Tagesklar ist eine PWA (Manifest, Symbole, Startbildschirm und Service Worker für Offline-Betrieb). Die gehostete Adresse <https://phil089669.github.io/daily/> zeigt Tagesklar und lässt sich auf Handy und PC installieren. Deine Eingaben werden nur im Browser dieses Geräts gespeichert; es gibt keine Konten. Handy und PC gleichst du ohne Server über einen Abgleich-Code ab, für ein vollständiges Abbild nutzt du die Sicherungsdatei.

**1. Adresse öffnen:** Auf dem Handy <https://phil089669.github.io/daily/> in Safari (iPhone) oder Chrome (Android) öffnen. Am PC reicht ein normaler Browser.

**2. App installieren:**

- **iPhone (Safari):** **Teilen** → **Zum Home-Bildschirm** → **Hinzufügen**.
- **Android (Chrome):** **Menü (⋮)** → **App installieren** bzw. **Zum Startbildschirm hinzufügen**.
- **PC/Tablet (Chrome, Edge):** **Menü** → **App installieren**.

Die gleichen Schritte zeigt auch die Karte **„Tagesklar als App auf dem Handy“** in den Einstellungen und unter Quellen. Für die lokale Version am PC (`start.cmd`, `http://localhost:4173/`) funktioniert die Installation ebenfalls; eine reine WLAN-Adresse wie `http://192.168…` reicht dafür nicht.

**3. Erinnerungen erlauben:** In **Einstellungen → Erinnerungen** den Schalter aktivieren und optional **Browser-Benachrichtigungen erlauben** wählen. Der Browser fragt einmal nach; danach erscheinen Erinnerungen zusätzlich als System-Hinweis. Wichtig: Erinnerungen laufen **nur, solange Tagesklar geöffnet oder im Hintergrund offen ist** – auch als installierte App. Ist die App ganz geschlossen, kommt nichts; dafür bräuchte es einen Server mit Push-Nachrichten. Ruhige Zeiten (Standard 22:00–07:00) halten alles still.

**KI am Handy einrichten:** In **Einstellungen → KI** den Anbieter **Google Gemini** wählen, deinen eigenen Schlüssel (z. B. von [Google AI Studio](https://aistudio.google.com/apikey)) einfügen und **Verbindung testen** oder **Speichern** antippen. Der Schlüssel bleibt nur in diesem Browser auf dem Handy; die App ruft den Anbieter direkt aus dem Browser auf. Danach lassen sich Text einfügen oder Fotos als Material anlegen, Lernzettel und Karteikarten erzeugen und Quizze starten.

**Ohne Verbindung:** Ist das Handy oder der PC offline, zeigt Tagesklar oben einen klaren Hinweis und läuft mit den zuletzt gespeicherten Daten weiter. Die Online-Version ist nach dem ersten Laden komplett offline nutzbar (Service Worker).

### Was online geht und was lokal bleibt

**Online auf <https://phil089669.github.io/daily/> verfügbar** (Daten im Browser dieses Geräts):

- Heute, Stundenplan, Aufgaben, Projekte, Termine und Prioritäten
- Lernen mit Fächern, Arbeiten, Materialien (Text und Fotos), Lernzetteln, Karteikarten, Prüfungstrainer, Quizzen, Probeklausur, Lernplan, Lerntimer und Fortschritt
- KI direkt im Browser mit eigenem Schlüssel: Aufgaben und Projekte aus Text, Texterkennung aus Fotos, Lernzettel, Karteikarten, Quiz (auch Bewertung freier Antworten), Probeklausur und Prüfungstrainer
- Trading mit Handeinträgen, Übersicht, PnL-Kalender, Statistik und Journal
- Design-Wechsel, Erinnerungen (solange die App offen ist), Sicherung der Browser-Daten als JSON-Datei mit Sicherungsstatus und Erinnerung sowie Geräte-Abgleich per Code oder QR (ohne Fotos und PDFs)

**Braucht den lokalen Server am PC (`start.cmd`):**

- Kalender-Abgleich per ICS und WebUntis
- PDFs hochladen und auswerten (online sind nur Text und Fotos als Material möglich)
- Kraken-Abgleich (Spot und Futures)
- Sicherung und Wiederherstellung von Zugängen, Schlüsseln und am PC hochgeladenen Lernmaterialien

Die Online-Version ist statisch auf GitHub Pages gehostet. Dort gibt es keinen Tagesklar-Server; KI-Aufrufe rufen den gewählten Anbieter direkt aus dem Browser auf. Für die übrigen Serverfunktionen zeigt die App einen klaren Hinweis, statt still zu scheitern. Online angelegte Fotos liegen im Browser (IndexedDB) und sind nicht Teil der JSON-Sicherung. Jedes Gerät speichert zunächst eigene Daten; in **Einstellungen** bringst du Handy und PC per **Geräte-Abgleich** (Code oder QR) zusammen oder überträgst mit **Sicherung** ein vollständiges Abbild (online Browser-Daten, am PC mit Zugängen).

### Online veröffentlichen (GitHub Pages)

Die bisherige Daily-Adresse gehört zum öffentlichen Repo `Phil089669/daily`. GitHub Pages liefert Projekte unter `/daily/` aus; deshalb baut `npm run build:web` die App mit dem Basispfad `/daily/` und im statischen Online-Modus. Der GitHub-Workflow `.github/workflows/deploy.yml` führt bei jedem Push auf `main` Tests und Build aus und veröffentlicht `dist` auf <https://phil089669.github.io/daily/>.

- **Daily-Backup:** Der Stand vor Tagesklar liegt im Branch `daily-backup-vor-tagesklar` und als Tag `daily-vor-tagesklar` sowie lokal unter `C:\Users\philb\dev\daily`. Nichts von Daily wurde gelöscht; die Daily-Daten in Supabase bleiben bestehen.
- **Zurück zu Daily:** Branch `daily-backup-vor-tagesklar` wieder auf `main` bringen (oder den Tag `daily-vor-tagesklar` auf `main` setzen) und pushen; der alte Workflow deployed dann wieder Daily. Alternativ den alten Ordner `C:\Users\philb\dev\daily` verwenden.
- **Neu veröffentlichen:** Änderungen auf `main` pushen. Lokal prüfen mit `npm test`, `npm run build` (für `start.cmd`) und `npm run build:web` (für die Online-Adresse).

## Ansichten

- **Heute** – erste Ansicht mit großen, ruhigen Kacheln: was jetzt ansteht, nächster Termin, heutiges Lernen, offene Aufgaben und – nur wenn Trades vorhanden sind – ein kurzer Trading-Blick. Darunter folgen Tagesplan, Top-3-Prioritäten, offene Aufgaben, nächste Termine (Stundenplan + eigene Termine) und Projekte.
- **Stundenplan** – Stunden pro Wochentag mit Fach, Raum und Zeit; hinzufügen, bearbeiten, löschen.
- **Aufgaben** – hinzufügen (einmalig, täglich, werktags oder wöchentlich), abhaken, löschen, nach Status und Fach/Projekt filtern. Wiederkehrende Aufgaben legen beim Abhaken automatisch den nächsten Termin an.
- **Projekte** – Karten mit Titel, Notiz, Link, Status und verknüpften Aufgaben.
- **Lernen** – Fächer, Arbeiten (eigene und aus WebUntis), Materialien (Foto, PDF, Text), Lernzettel und Karteikarten mit Übungsmodus sowie die gezielte Prüfungsvorbereitung: Prüfungstrainer je Fach, Quiz mit KI-Bewertung freier Antworten, Probeklausur, Lernplan mit Aufgaben im Tagesplan, Lernmethoden, ruhiger Lerntimer und ehrlicher Fortschritt. Oben stehen die nächsten Arbeiten mit Countdown und was gerade ansteht.
- **Trading** – eigenes Dashboard für Futures und Meme Coins: Übersicht mit Konto-Kennzahlen, offenen und geschlossenen Trades, PnL je Trade und je Tag; PnL-Kalender mit grünen und roten Tagen, Tagesdetails sowie Wochen- und Monatssumme; Statistik; Journal mit Notiz und Grund je Trade; manuelles Eintragen und optionaler Read-only-Abgleich mit Kraken (Spot und Futures).
- **Quellen** – echte Verbindungen: Kalender per ICS-Link und WebUntis. Jede Quelle hat eine Karte mit Status (Verbunden / Nicht verbunden / Fehler), letztem Abgleich, Zugangsdaten-Feldern, **Verbindung testen**, **Jetzt aktualisieren** und **Trennen**. Ohne Verbindung bleiben Beispieltermine aktiv und ein Hinweis erklärt, was fehlt.
- **Einstellungen** – Design-Auswahl mit Vorschaukarten, der Abschnitt **KI** (Anbieter, Schlüssel, Kostenbremse, Aufgaben/Projekte aus Text), Erinnerungen (an/aus, Zeiten je Art, ruhige Zeiten, Browser-Benachrichtigung), Installationskarte fürs Handy, **Sicherung** mit Status und Erinnerung, **Geräte-Abgleich** per Code oder QR, Beispieldaten löschen und der Abschnitt **Konten** mit Link zu den Quellen.

Der Datumswechsel oben funktioniert über die Pfeile, den Datumsknopf (Gestern/Heute/Morgen + freies Datum) und am PC über die drei Schnellknöpfe. Beim ersten Start führt eine kurze Einrichtung in fünf freiwilligen Schritten durch Name, Fächer (Vorschlag für Klasse 10), Abschlussprüfungen, Erinnerungen und den Hinweis zu den Unterlagen. Daraus entsteht auf der Startseite der Prüfungs-Countdown; die Einrichtung lässt sich überspringen und alles später in **Einstellungen** ändern. Beispielinhalte aus älteren Ständen lassen sich dort nach einer Rückfrage komplett löschen. Die Design-Auswahl gilt sofort und wird in `localStorage` unter `tagesklar.settings.v1` gespeichert.

## Quellen: Kalender & WebUntis

Tagesklar holt echte Termine über einen kleinen lokalen Server (`server/index.mjs`, nur Node-Bordmittel, keine zusätzlichen Pakete). Er läuft nur auf `127.0.0.1`, speichert die Zugangsdaten ausschließlich auf diesem PC und leitet die Abfragen weiter, damit der Browser nicht an fremden Adressen scheitert. Es gibt keinen Cloud-Dienst und keine Weitergabe an Dritte.

- **Kalender (ICS):** ICS-Adresse eintragen (z. B. „Privatadresse“ oder „Export“ aus dem Kalender) und optional einen Namen. Tagesklar liest die Termine der nächsten 60 Tage ein, ordnet sie dem Kalender zu und zeigt sie im Tagesplan mit der Quelle „Kalender · Name“. Der Abgleich läuft beim Start automatisch und über **Jetzt aktualisieren**. Doppelte Termine entstehen nicht; die Kennung `ics:<UID>:<Datum>` bleibt stabil. Wiederkehrende Termine (täglich, wöchentlich, monatlich, jährlich) werden aufgelöst, verschobene und gelöschte Einzeltermine beachtet.
- **WebUntis:** Schule, Server (z. B. `wolke.webuntis.com` oder die volle Adresse aus der Anmeldeseite), Benutzername und Passwort. Nach erfolgreichem Test holt Tagesklar sofort den Stundenplan der nächsten zwei Wochen und – wenn die Schule es freigibt – Arbeiten, Hausaufgaben und Fehlzeiten. Stunden erscheinen im Stundenplan unter „Aus WebUntis“ und im Tagesplan, Arbeiten als Termine, Hausaufgaben als Aufgaben (mit Kennzeichnung „WebUntis“), Fehlzeiten auf der Quellen-Karte. Fehlende Rechte für einzelne Bereiche (z. B. Arbeiten bei Schülerkonten) brechen den Abgleich nicht ab, sondern werden als „nicht verfügbar“ angezeigt.
- **Keine doppelten Einträge:** Jeder Eintrag hat eine feste Kennung (`webuntis:lesson:…`, `webuntis:exam:…`, `webuntis:hw:…`, `webuntis:absence:…`). Ein erneuter Abgleich ersetzt nur die importierten Einträge der Quelle; eigene Termine, Aufgaben und Projekte bleiben unberührt. Bei Hausaufgaben bleibt der lokale Haken „erledigt“ erhalten.
- **Trennen:** löscht die Zugangsdaten von diesem PC und entfernt die importierten Einträge der Quelle. Eigene Einträge bleiben.
- **Fehler auf Deutsch:** falsches Passwort, unbekannte Schule, gesperrtes Konto, nicht erreichbarer Server oder Kalender, ungültiger ICS-Inhalt und ein fehlender lokaler Server werden verständlich angezeigt.
- **Beispieldaten:** Ohne Zugang bleibt die App voll nutzbar; eigene Termine und Aufgaben trägst du selbst ein, und die Quellen-Seite sagt klar, was für echte Termine fehlt.

Die Zugangsdaten liegen in `server/.data/sources.json` (nicht im Git, nur auf diesem PC). Das WebUntis-Passwort und der volle ICS-Link verlassen den Server nie zurück an den Browser; die Quellen-Seite zeigt nur eine gekürzte Adresse. Mit **Trennen** oder durch Löschen der Datei sind die Daten entfernt.

## KI-Assistent (eigener API-Schlüssel)

In **Einstellungen → KI** lässt sich ein eigener API-Schlüssel eintragen. Ohne Schlüssel bleiben alle anderen Funktionen der App normal nutzbar, der KI-Bereich und die KI-Knöpfe in Lernen zeigen dann einen klaren Hinweis.

- **Am PC (`start.cmd`):** Der Schlüssel liegt nur auf diesem PC in `server/.data/ai.json` (nicht im Git); der Browser bekommt ihn nie zu sehen, und der lokale Server leitet die Anfragen an den gewählten Anbieter weiter.
- **Online auf <https://phil089669.github.io/daily/>:** Der Browser ruft den Anbieter direkt auf. Der Schlüssel liegt nur in diesem Browser auf diesem Gerät (in `tagesklar.ai.browser.v1`, localStorage) und wird an keinen Tagesklar-Server geschickt – es gibt keinen. **Dein Schlüssel bleibt nur in diesem Browser auf diesem Gerät – nicht auf einem Server.** Wer Zugriff auf dieses Gerät und diesen Browser hat, kann ihn nutzen. Das Monatslimit zählt online pro Browser/Gerät; auf einem anderen Gerät gilt ein eigenes Limit. **Schlüssel löschen** entfernt ihn wieder.
- **Anbieter:** **Google Gemini** (Standard, `gemini-3.8-flash`; gratis Schlüssel mit Tageslimit über [Google AI Studio](https://aistudio.google.com/apikey)), **DeepSeek** (V4.1 Flash, `deepseek-flash`) und **OpenAI-kompatibel** (eigene API-Adresse wie `https://api.openai.com/v1` oder ein lokaler Anbieter, eigener Modellname und Schlüssel). Der Modellname ist ein Feld mit sinnvollem Standard; **Modelle laden** holt die Liste vom Anbieter, soweit er sie anbietet (sonst bleibt der Modellname von Hand eintragbar). **Verbindung testen** schickt einen kurzen Test und zeigt die Antwort direkt in der Oberfläche. Online funktioniert **Google Gemini** direkt im Browser (CORS erlaubt die nötigen Aufrufe und Header). **OpenAI-kompatible** Adressen (auch DeepSeek und eigene Anbieter) funktionieren online nur, wenn der Anbieter Aufrufe aus dem Browser erlaubt (CORS) und die Adresse mit `https://` beginnt. Beim offiziellen OpenAI-Endpunkt kommen erfolgreiche Aufrufe durch, Fehlerantworten wie 401 aber ohne CORS-Kopf; die App fragt dann `GET /models` ab, um falschen Schlüssel von CORS/Netz zu unterscheiden. Blockiert ein Anbieter Browseraufrufe, zeigt die App das klar und empfiehlt Google Gemini (am Handy) oder die PC-Version mit `start.cmd`.
- **Schlüssel:** **Speichern** legt Anbieter, Modell, Adresse und Schlüssel ab – am PC in `server/.data/ai.json`, online nur im Browser. **Schlüssel löschen** entfernt ihn wieder. Fehler werden auf Deutsch angezeigt; der Schlüssel erscheint nie in Meldungen oder Logs.
- **Kostenbremse:** Monatslimit standardmäßig **8 US-Dollar**, jederzeit änderbar (0 sperrt alle KI-Anfragen, sonst mindestens 0,01 US-Dollar). Die App rechnet die Kosten jeder Anfrage (auch des Verbindungstests) aus den Tokens der Anbieterantwort und den Listenpreisen je Modell aus und speichert sie pro Monat – am PC in `server/.data/ai.json`, online im Browser (`tagesklar.ai.browser.v1`). Online gilt das Limit je Browser/Gerät. Im KI-Bereich stehen Monatsverbrauch, Rest und der letzte Schätzwert; alle Beträge sind als **Schätzwerte** gekennzeichnet, ebenso die Preistabelle (Stand Dezember 2026, US-Dollar pro 1 Million Tokens). Ist das Limit erreicht, werden keine KI-Anfragen mehr geschickt und ein Hinweis erklärt, wie es weitergeht (Limit erhöhen oder bis zum nächsten Monat warten). Das Laden der Modellliste kostet nichts und bleibt möglich.
- **Aufgaben & Projekte aus Text:** Liste oder Text einfügen und daraus **Aufgaben** machen (Titel, Datum, Priorität, Fach/Projekt, wenn im Text erkennbar) oder ein **Projekt** beschreiben und Titel, kurze Beschreibung sowie erste Schritte als Aufgaben erhalten. Alles erscheint zuerst als bearbeitbare Vorschau (Zeilen ändern, entfernen, hinzufügen; bei Projekten Titel und Beschreibung) und wird erst nach **Übernehmen** lokal gespeichert. Unklare Angaben wie Datum oder Fach bleiben leer statt erfunden zu werden; Aufgaben ohne Datum landen am gewählten Tag. Bei Projekten heißt der Status „Idee“, und die Schritte werden als Aufgaben mit dem Projekttitel verknüpft.
- **Datenschutz:** Was in die KI-Felder eingegeben oder als Foto ausgewählt wird, schickt am PC der lokale Server und online dein Browser direkt an den gewählten Anbieter; dort gelten dessen eigene Regeln. Am PC verlässt der Schlüssel den Server nie in Richtung Browser; online bleibt er in diesem Browser auf diesem Gerät.
- **Attrappe für Tests:** `npm test` prüft den KI-Bereich mit einer eingebauten Attrappe (kein echtes Netz, keine echten Schlüssel): Vorschau und Normalisierung, Limit greift vor dem Absenden, falscher Schlüssel, kein Netz, Zeitüberschreitung, Modelllisten, Kostenrechnung und Monatswechsel sowie dass weder Schlüssel noch Anbietermeldungen im Browser ankommen. Zusätzlich prüft `npm test` den Online-Browser-Dienst mit Attrappe (u. a. Monatslimit, Netzfehler, Zeitüberschreitung, OpenAI-CORS-Fall und Erhalt der Foto-Kennung; kein echtes Konto).

## Lernen

Der Bereich **Lernen** bündelt die Vorbereitung auf Arbeiten und Prüfungen. Alle Lerndaten liegen lokal in `localStorage` (siehe **Daten**), es gibt kein Konto und keine Cloud.

- **Fächer:** eigene Fächer anlegen, umbenennen und löschen, jeweils mit Farbe und Symbol. Beim Löschen bleiben Arbeiten, Materialien, Lernzettel und Karteikarten erhalten und sind danach keinem Fach mehr zugeordnet. Themen, Aufgaben und Wiederholungen des Prüfungstrainers werden mit dem Fach entfernt.
- **Überblick:** oben auf der Seite stehen die nächsten Arbeiten mit Countdown in Tagen („heute“, „morgen“, „in X Tagen“), die nächste Arbeit und was gerade ansteht (fällige Karteikarten, fehlende Lernzettel, Materialien ohne Text). Mit **Jetzt üben** startet der Übungsmodus direkt für alle fälligen Karten.
- **Arbeiten:** Titel, Fach, Datum, Art (Klassenarbeit, Test, mündlich, Präsentation) und Notiz; anlegen, bearbeiten, löschen. Prüfungen aus WebUntis erscheinen automatisch mit dem Hinweis „WebUntis“ und lassen sich einem Fach zuordnen. Eine automatische Zuordnung über den Fachnamen im Titel wird angeboten; eine eigene Zuordnung (auch „Ohne Fach“) hat Vorrang. WebUntis-Arbeiten selbst sind nicht bearbeitbar oder löschbar – sie kommen aus dem Abgleich.
- **Materialien:** pro Fach oder pro Arbeit Fotos (Galerie oder Handykamera), PDFs oder Text hinzufügen. Fotos verkleinert der Browser vor dem Hochladen auf höchstens 1600 px (JPEG). Am PC werden Dateien in `server/.data/learn/files/` gespeichert (Bilder max. 5 MB, PDFs max. 10 MB); online liegen Fotos (JPG, PNG, WebP, bis 80 Stück) im Browser in IndexedDB (`tagesklar-learn-files`), PDFs sind online nicht verfügbar und gehen nur am PC mit `start.cmd`. Mit gespeichertem KI-Schlüssel holt **Text mit KI holen** den Text aus Foto (online und am PC) oder PDF (nur am PC); ohne Schlüssel gibt es ein Textfeld zum Einfügen und einen klaren Hinweis. Der Text bleibt bearbeitbar und wird am Original geprüft.
- **Lernzettel:** Die KI fasst die Materialien einer Arbeit oder eines Faches zu Kernpunkten, Definitionen und typischen Prüfungsfragen zusammen. Jede Aussage trägt einen Quellenverweis (M1, M2 …) auf das Material, aus dem sie stammt; Angaben ohne Quelle sind als **Ergänzung** markiert oder werden weggelassen. Der Entwurf ist vor dem Speichern bearbeitbar (Text ändern, Quellen umschalten, Punkte, Definitionen und Fragen ergänzen oder entfernen). Eigene Lernzettel ohne Materialquellen sind ebenfalls möglich. Ein Hinweis nennt ehrlich, dass die KI Fehler machen kann.
- **Karteikarten:** aus einem Lernzettel, aus Materialien mit Text oder als eigene Karte. Vorder- und Rückseite sind bearbeitbar, eigene Karten lassen sich ergänzen. Neue Karten starten in Box 1 und sind am selben Tag fällig. Der Übungsmodus bewertet mit **Nochmal**, **Schwer**, **Gut** und **Leicht** und plant die Wiederholung wie ein Karteikasten: Nochmal → Box 1 und heute erneut in derselben Runde; Schwer → gleiche Box und gleicher Abstand; Gut → eine Box weiter; Leicht → zwei Boxen weiter. Die Abstände der Boxen 1–5 sind 1, 3, 7, 16 und 35 Tage. Fällige Karten und der nächste Wiederholungstermin werden angezeigt.
- **Kostenbremse:** KI-Anfragen für Lernen (Text auslesen, Lernzettel, Karteikarten, Quiz, Bewertung, Probeklausur, Prüfungstrainer) laufen über denselben Schlüssel, dasselbe Monatslimit und dieselbe Kostenschätzung wie in **Einstellungen → KI** (online im Browser, mit Limit je Browser/Gerät). Ist das Limit erreicht oder fehlt der Schlüssel, erklärt die Oberfläche das und bietet die Handeingabe an; es bleibt kein Ladekreis hängen.

### Prüfungstrainer

- **Je Fach:** Der Bereich **Prüfungstrainer** führt pro Fach durch die Vorbereitung. Oben stehen die Tage bis zur nächsten eingetragenen Prüfung aus dem vorhandenen Countdown, der Prüfungstitel und ein konkreter nächster sinnvoller Schritt (Themen anlegen, erste Aufgabe, fällige Wiederholung, schwächstes Thema, neues Thema oder ganzer Durchlauf unter Zeit).
- **Themenpaket je Fach (offline):** Für die üblichen Fächer der 10. Klasse (Mathematik, Deutsch, Englisch, Physik, Chemie, Biologie, Geschichte, Politik, Erdkunde, Informatik sowie Französisch, Spanisch, Latein, Ethik, Religion, Kunst, Musik und Wirtschaft) liegt je ein fertiges Themenpaket mit prüfungsrelevanten Themen und kurzer, klarer Beschreibung in der App. Der Knopf **„Themen übernehmen“** füllt die Themenliste des Fachs, ohne eigene Themen zu löschen und ohne Doppelungen (Groß- und Kleinschreibung egal; ein zweiter Klick ändert nichts). Die Pakete brauchen keinen Server.
- **Themenliste:** Themen von Hand anlegen, aus dem Themenpaket übernehmen oder aus den eigenen Lernzetteln und Materialien des Fachs übernehmen (Überschriften, Lernzettel-Titel und Materialtitel als Vorschläge). Noch nicht geübte Themen lassen sich entfernen; bereits geübte Themen bleiben wegen ihrer Ergebnisse in der Liste und im Fortschritt. Jedes Thema zeigt einfache Zahlen: Aufgaben und Wiederholungsstufe („0 von 3 Wiederholungen“).
- **Aufgabe erzeugen:** Die KI erstellt wahlweise eine Aufgabe zum gewählten Thema oder einen ganzen Durchlauf (4 bis 6 Aufgaben) im Stil der deutschen Abschlussprüfung (10. Klasse), mit Punkten, Zeitvorgabe, Hinweisen, Musterlösung und Bewertungshinweis. Als Quellen nutzt die App automatisch passende Lernzettel und Materialien mit Text des Fachs (höchstens 6 Quellen, zusammen höchstens 36.000 Zeichen). Gibt es keine Materialien, wird das klar angezeigt und die Aufgabe aus allgemeinem Lehrplanwissen der 10. Klasse erstellt; erfundene Quellenangaben werden verworfen.
- **Schreiben und bewerten:** Während der Aufgabe läuft ein Countdown mit automatischer Abgabe; eine Abgabe mit offenen Antworten fragt vorher nach, Abbrechen ebenfalls. Die KI bewertet nach dem Sinn, nicht nach dem Wortlaut, vergibt Teilpunkte und sagt in einfachen Worten, was gefehlt hat (`missing`) und was Phil wiederholen soll (`repeat`). Danach stehen Punkte, Prozent, Themenauswertung, Antwort, Feedback und Musterlösung bereit.
- **Trainingsplan:** Aus den Ergebnissen entsteht die Liste **„Das solltest du wiederholen“**, sortiert nach schwächsten Themen zuerst, mit Prozentwert, Punkten und direktem Üben-Knopf. Für jedes geübte Thema plant die App Wiederholungen nach 1, 3 und 7 Tagen: neue Themen starten mit einer Wiederholung nach 1 Tag, ein starkes Ergebnis (ab 67 %) am fälligen Tag schiebt auf 3 und dann 7 Tage, ein schwaches Ergebnis setzt auf 1 Tag zurück. Fällige Wiederholungen werden oben angezeigt.
- **Fortschritt in einfachen Zahlen:** Aufgaben geschafft, durchschnittliche Punkte je Aufgabe (ohne Aufrunden auf schöne Werte), Punktquote insgesamt, Themen, die sitzen (ab 67 % der Punkte in allen Aufgaben zum Thema), schwache Themen und noch nicht geübte Themen. Ohne Bewertungen stehen dort Striche und ehrliche Hinweise statt erfundener Werte.
- **Heute dran:** Steht für das Fach heute eine Einheit im Lernplan, zeigt der Prüfungstrainer sie oben mit Thema, Art, Minuten und „Jetzt üben“; ein Klick öffnet die passende Aufgabe zum Thema (bei „Alles wiederholen“ den ganzen Durchlauf).
- **Ohne Schlüssel oder offline:** Klare Hinweise oben und im Erzeugen-Dialog, deaktivierte KI-Knöpfe (Aufgabe erzeugen, ganzer Durchlauf, Üben, Jetzt üben) mit Begründung und Link zu den KI-Einstellungen. Themenliste, gespeicherte Musterlösungen aus Prüfungstrainer und Probeklausuren (aufklappbar) sowie Karteikarten des Fachs bleiben trotzdem nutzbar; Karten lassen sich direkt im Trainingsbereich üben.

### Prüfungsvorbereitung

- **Quiz:** Fragen aus einem Lernzettel oder aus Materialien mit Text erzeugen lassen – gemischt Multiple Choice (1 Punkt) und freie Antwort (2 Punkte). Freie Antworten bewertet die KI nach dem Sinn, nicht nach dem Wortlaut („im Wandel der Bevölkerung“ gilt für „demografischer Wandel“ als richtig). Nach jeder Antwort gibt es die Erklärung und die Quelle im Material (M1, M2 … mit Textstelle); MC-Antworten werden sofort ausgewertet. Am Ende stehen Punkte, Prozent und Ergebnis. Falsche Fragen wandern in einen Fehlerkorb und kommen frühestens am nächsten Tag wieder; wer sie später richtig beantwortet, entfernt sie daraus. Ohne Eingabe kostet eine freie Antwort keine KI-Anfrage und gilt als falsch. Eine Batch-Bewertung gibt es nicht: jede freie Antwort wird einzeln nach dem Sinn geprüft.
- **Probeklausur:** Aufgaben im Stil der gewählten Arbeit (Art, Fach, Quellen) mit Titel, Zeitvorgabe, Hinweisen, Punkten je Aufgabe und Musterlösung. Dauer und Punkte lassen sich vor dem Start anpassen; während der Klausur läuft ein Countdown mit automatischer Abgabe, eine manuelle Abgabe fragt vorher nach. Die Auswertung vergibt Teilpunkte je Aufgabe und zeigt danach je Thema, was sitzt (ab 67 %) und was noch zu üben ist, mit Musterlösung und Erklärung.
- **Lernplan:** Arbeit und Datum wählen; die Themen kommen aus dem Prüfungstrainer (übernommene Themen), sonst aus Lernzetteln, und lassen sich ergänzen oder von Hand eintragen. Die App baut einen ruhigen Tagesplan bis zum Termin: höchstens ein neues Thema pro Tag, höchstens zwei kleine Einheiten pro Tag (Lernen 20 Minuten, Wiederholung 15, Abschluss 25), Wiederholungen nach 1, 3 und 7 Tagen (ein voller Tag schiebt eine Wiederholung auf den nächsten Tag) und der letzte Tag vor der Arbeit bleibt Pause (ab drei aktiven Tagen). Reicht die Zeit nicht für alle Themen, sagt der Plan offen, welche Themen nicht mehr in den Plan passen oder bei welchen Wiederholungen fehlen; sonst steht dort „Der Plan passt“. Jeder Planeintrag landet als Aufgabe („Lernen: …“, „Wiederholen: …“) im Tagesplan. Fällt ein Tag aus, verschiebt die App die Themen auf die übrigen Tage; bei verschobenem Prüfungstermin passt sie den Plan an. Erledigte Aufgaben bleiben erhalten, offene werden neu verteilt.
- **Heute dran und Fortschritt:** Oben im Lernplan stehen alle heutigen Einheiten aus allen Plänen mit Fach, Art, Minuten und einem Klick zu „Jetzt üben“ im passenden Fach des Prüfungstrainers. Im Plan zeigt **Fortschritt pro Thema** für jedes Thema einfache Zahlen („0 von 3 Einheiten erledigt“) und wie viele Themen angefangen und fertig sind.
- **Lernmethoden:** fünf kurze, erwachsene Anleitungen – aktiv abfragen, Karteikasten, aus dem Kopf zusammenfassen, in eigenen Worten erklären, alte Arbeiten durchgehen – jeweils mit Schritten und Tipp. Die Empfehlung oben sagt, was heute dran ist (fällige falsche Quizfragen, offene Plan-Aufgaben, fällige Karten, nahe Arbeit oder freie Wahl) und führt direkt dorthin.
- **Timer:** ruhige Lern-Sitzung mit Start, Pause, Fortsetzen und Ende, optional mit festen Pausen (25 oder 50 Minuten Fokus). Gezählt wird nur Fokuszeit; Pausen werden getrennt erfasst. Am Ende wird die Sitzung mit Fach und Arbeit im Fortschritt gespeichert.
- **Fortschritt:** Kennzahlen zu gemeisterten Karten (Box 3 oder höher), Quiz-Schnitt (punktgewichtet), Lernzeit und Probeklausuren; darunter je Fach und je Arbeit Kartenanteil, Quiz-Ergebnisse, gelernte Zeit und die letzten Probeklausur-Themen. Der Verlauf der letzten 14 Tage zeigt Lernzeit, Quiz- und Probeklausur-Punkte sowie Kartenwiederholungen; Tage ohne Eintrag bleiben bei null.

## Trading

Der Bereich **Trading** bündelt Phils Futures- und Meme-Coin-Trades. Alle Trades, Notizen und der zuletzt bekannte Kraken-Kontostand liegen lokal in `localStorage` unter `trading` (siehe **Daten**). Es gibt kein Konto und keine Cloud.

- **Übersicht:** Konto-Kennzahlen (Ergebnis, offene und geschlossene Trades, Trefferquote, optionaler Kraken-Kontostand), Summenkarten für Futures und Meme Coins, offene und geschlossene Trades mit PnL je Trade sowie die letzten Handelstage mit Tagesergebnis. Ein Tagesergebnis öffnet den passenden Tag im Kalender.
- **Manuell eintragen:** Markt (Futures oder Meme Coins), Symbol, Richtung (Long/Short), Einstieg, Ausstieg (leer = offen), Größe, Datum, Strategie, Grund/These und Notiz. Trades lassen sich bearbeiten und löschen. Der PnL wird ohne Gebühren berechnet: Long `(Ausstieg − Einstieg) × Größe`, Short `(Einstieg − Ausstieg) × Größe`; offene Trades haben keinen PnL. Beträge in USD.
- **PnL-Kalender:** Monatsansicht (Montag bis Sonntag), Tage über null grün, unter null rot, bei genau null neutral; offene Trades werden am Tag als „offen“ markiert. Jede Zeile zeigt die Wochensumme der sichtbaren Tage im Monat, oben stehen Monatssumme und Plus-/Minus-Tage. Ein Tag ist antippbar und zeigt die Trades dieses Tages.
- **Statistik:** Trefferquote, durchschnittlicher Gewinn und Verlust, Verhältnis von Ø-Gewinn zu Ø-Verlust (dazu Profitfaktor), bester und schlechtester Tag, längste Gewinn- und Verlustserie (ein Trade bei null unterbricht beide), Ergebnis je Markt und je Strategie („Ohne Strategie“ für leere Angabe).
- **Filter & Kennzeichnung:** „Alle“, „Futures“ und „Meme Coins“ filtern Übersicht, Kalender, Statistik und Journal. Futures tragen eine blaue, Meme Coins eine amberfarbene Kennzeichnung; die Summen je Bereich stehen immer über der Auswahl.
- **Journal:** je Trade Grund/These und Notiz, chronologisch mit PnL, Strategie und Quelle; fehlende Einträge werden klar als leer benannt.
- **Kraken (optional, nur Lesen):** In **Trading → Kraken** lassen sich getrennt ein Spot-Schlüssel (API-Key + Private Key) und ein Futures-Schlüssel (API-Key + Secret) eintragen. Der Server prüft die Verbindung, liest nur Kontostand und Handelshistorie (Spot: `Balance`, `TradesHistory`; Futures: `accounts`, `fills`) und legt die Trades als Importe mit Quelle „Kraken Spot“ bzw. „Kraken Futures“ an. Es gibt keine Order-, Kauf-, Verkaufs-, Transfer- oder Auszahlungsaufrufe. Der Schlüssel wird ausschließlich lokal in `server/.data/kraken.json` gespeichert (nicht im Git) und nie an den Browser zurückgegeben; die Oberfläche zeigt nur die letzten vier Zeichen. **Jetzt abgleichen** blättert die Historie seitenweise (je Quelle bis 30 Seiten à 100 Fills) und aktualisiert Kurse, Mengen und offene Positionen; eigene Notiz, Grund und Strategie bleiben erhalten, auch wenn sie leer sind. Reicht das Seitenlimit nicht, weist die App im Abgleich-Hinweis darauf hin. **Trennen** löscht den Schlüssel, die importierten Trades bleiben. Spot-Fills werden zu Long-Round-Trips (Durchschnittskosten), Futures-Fills zu Long-/Short-Positionen mit Teil- und Gesamtschließungen; Gebühren und Finanzierung sind nicht enthalten und werden als Quellen-Hinweis am importierten Trade gezeigt, nicht als Nutzernotiz.
- **Ohne Schlüssel:** Alle Funktionen bleiben von Hand nutzbar; die Kraken-Seite zeigt klar „Nicht verbunden“ und erklärt, dass ohne Read-only-Schlüssel keine echten Kraken-Daten geladen werden. Für Tests gibt es eine Attrappe (`npm test`, kein echtes Netz, keine echten Schlüssel).
- **Fehler auf Deutsch:** ungültige Eingaben, abgelehnter Schlüssel, falsche Rechte, nicht erreichbarer Server oder fehlendes Netz werden verständlich angezeigt; Schlüssel und Kraken-Fehlermeldungen gelangen nicht in Antworten oder Logs.

## Erinnerungen & wiederkehrende Aufgaben

- **Wiederkehrende Aufgaben:** Beim Anlegen einer Aufgabe wählst du „Einmalig“, „Täglich“, „Werktags“ oder „Wöchentlich“. Hakt man eine wiederkehrende Aufgabe ab, wird automatisch die nächste offene Aufgabe mit passendem Datum angelegt (bei überfälligen Aufgaben ab heute gerechnet, „Werktags“ überspringt das Wochenende, „Wöchentlich“ behält den Wochentag).
- **Schalter und Zeiten je Art:** In **Einstellungen → Erinnerungen** schaltest du alle Erinnerungen zusammen an oder aus. Getrennt einstellbar sind **Termine** (Vorlauf 5, 15, 30 oder 60 Minuten, Standard 15), **Aufgaben** (Uhrzeit am Fälligkeitstag, Standard 09:00) und **Lernen** (tägliche Uhrzeit, Standard 17:00, sobald Lerninhalte vorhanden sind). Ist die gewählte Zeit bei Aufgaben oder Lernen ruhig, kommt der Hinweis direkt nach Ende der Ruhezeit.
- **Ruhige Zeiten:** Standardmäßig 22:00–07:00. In dieser Zeit erscheint nichts; Aufgaben und Lernen warten bis zum Ende der Ruhezeit, Termine nur, solange sie noch nicht begonnen haben. Von und bis gleich schaltet die Ruhezeit aus.
- **Hinweise:** Fällige Erinnerungen erscheinen als schwebende Karte in der App (Termine, offene Aufgaben gesammelt je Tag, Lernen). Offene Aufgaben werden je Fälligkeitstag zu einem Hinweis zusammengefasst; erledigte Aufgaben lösen keinen Hinweis mehr aus.
- **Browser-Benachrichtigung:** Optional und nur mit ausdrücklicher Erlaubnis des Browsers. Am PC erscheint sie direkt, auf dem Handy über den Service Worker (am zuverlässigsten als installierte App; ein Tipp darauf holt Tagesklar nach vorn). Ohne Erlaubnis bleiben die Hinweise innerhalb der App.
- **Ehrliche Grenze:** Erinnerungen laufen nur, solange Tagesklar geöffnet oder im Hintergrund offen ist – auch als installierte App. Ist die App ganz geschlossen, kommt nichts; es gibt keinen Server und keine Hintergrund-Push-Nachrichten. Der lokale Verlauf liegt unter `tagesklar.reminders.v1` (letzte 200 Hinweise), damit ein Neuladen denselben Hinweis nicht doppelt meldet.

## Sicherung & Wiederherstellung

In **Einstellungen → Sicherung** erstellt Tagesklar mit **Sicherung herunterladen** eine einzelne JSON-Datei mit allen lokalen Daten – ohne Server und ohne Konto. Die Karte zeigt immer **„Letzte Sicherung: vor X Tagen“** (bzw. „heute“); nach 7 Tagen ohne Sicherung oder wenn noch nie gesichert wurde, erscheint eine Erinnerung und bei echten Daten zusätzlich ein Banner auf **Heute** mit **Zur Sicherung**.

- Aufgaben, Termine, Projekte, Stundenplan, Prioritäten, Fehlzeiten
- Lernen (Fächer, Arbeiten, Materialien, Lernzettel, Karteikarten, Prüfungstrainer, Quiz, Lernpläne, Fortschritt) und die hochgeladenen Lernmaterialien (Fotos/PDFs)
- Trading (Trades, Notizen, Kraken-Kontostand)
- Einstellungen (Design, Erinnerungen) sowie Erinnerungsverlauf und laufender Lerntimer

Online (ohne lokalen Server) enthält die Sicherung nur die Daten aus dem Browser-Speicher; Zugänge, Schlüssel und am PC hochgeladene Lernmaterialien lassen sich nur am PC mit `start.cmd` mitsichern. Online in IndexedDB gespeicherte Fotos sind nicht Teil der JSON-Sicherung.

Mit dem Häkchen **„Zugänge und Schlüssel einschließen“** enthält die Datei zusätzlich die ICS-Kalenderadresse, den WebUntis-Zugang, den KI-Schlüssel mit Kostenstand und die Kraken-Read-only-Schlüssel. Die Datei ist dann **nicht verschlüsselt** – Phil sollte sie sicher aufbewahren und nicht weitergeben. Ohne Häkchen bleiben alle Zugänge auf dem PC unverändert.

**Sicherung wiederherstellen:** Datei auswählen, Inhalt prüfen und bestätigen. Alle aktuellen Daten werden ersetzt; Zugänge und Lernmaterialien nur, wenn sie in der Sicherung enthalten sind. Danach lädt Tagesklar neu. Ohne Zugänge in der Datei bleiben Kalender-, WebUntis-, KI- und Kraken-Zugänge erhalten.

## Handy und PC abgleichen (ohne Server)

In **Einstellungen → Geräte-Abgleich** erzeugt ein Gerät einen Abgleich-Code als kopierbaren Text und – wenn er kurz genug ist – zusätzlich als QR-Bild. Der QR-Encoder ist selbst geschrieben (`src/lib/qr.js`, SVG, keine extra Bibliothek); das QR-Bild lässt sich auch als SVG speichern. Ist der Code länger als 2.000 Zeichen, zeigt die App stattdessen einen Hinweis und bietet **Nur Wichtiges mit QR erzeugen** an. Der Code ist nicht verschlüsselt; teile ihn nur mit deinen eigenen Geräten.

**Umfang:**

- **Alles:** Aufgaben, Fächer, Prüfungen, `examSubjects`, Karten, Lernfortschritt (Trainerdaten, Quizze, Fehlantworten, Probeklausuren, Lernpläne, Lern-Sitzungen, Kartenverlauf), Lernzettel und Textmaterialien. Fotos und PDFs bleiben außen vor; Termine, Projekte, Trading, Einstellungen und Zugänge ebenfalls. Für ein vollständiges Abbild inklusive Fotos und Einstellungen dient die Sicherungsdatei.
- **Nur Wichtiges:** Aufgaben, Fächer, Prüfungen, `examSubjects`, Karten sowie Trainingsdaten (Themen, Aufgaben, Wiederholungen) – ohne Lernzettel, Textmaterialien, Quizverlauf, Probeklausuren, Lernpläne, Sitzungen und Kartenverlauf. Reicht das für die Grenze von 120.000 Zeichen noch nicht, kürzt die App ältere Trainingsaufgaben; passt es weiterhin nicht, erscheint eine klare Fehlermeldung.

**Code einfügen:** Auf dem anderen Gerät in **Geräte-Abgleich** einfügen und **Code prüfen**. Vor dem Übernehmen zeigt die Vorschau die Anzahl Aufgaben, Fächer, Karten und Prüfungen, weitere Lern- und Trainingsinhalte sowie die Beziehung zum eigenen Stand („neuer“, „älter“, „gleich alt“) mit beiden Zeitstempeln. **Zusammenführen** führt beide Stände zusammen, statt zu überschreiben: Gleiche IDs werden anhand des neueren Zeitstempels aufgelöst, lokale einzigartige Daten bleiben erhalten, Trainings-Themen und -Wiederholungen werden nach Fach und Thema zusammengeführt. Ein zweiter Import desselben Codes legt nichts doppelt an („Nichts Neues“).

## Design

- **Liquid Glass – Silber** (Standard), **Perle**, **Graphit** – die helle, edle Familie: Milchglas über einem weichen Perlgrau-/Silber-Verlauf mit ganz weichen, ruhig wandernden Lichtflecken (kein Gemälde, kein Violett, kein kräftiges Blau). Die Glasflächen sind durchscheinend weiß mit leichter Unschärfe, feinen hellen Kanten und sanften Schatten; Text ist dunkles Grau bis Fast-Schwarz. Akzent ist Anthrazit mit einem Hauch Champagner-Gold an kleinen Stellen (Kicker, aktive Termine, Fortschritt, Icons). **Silber** ist kühl und hell, **Perle** wärmer mit champagnerfarbenen Lichtflecken, **Graphit** dunkel und edel mit Graphitflächen und silbrigem Glas. Die Geometrie (runde Glasflächen, schwebende Leisten, aktive Auswahl als Glaslinse, Lichtbrechung an den Kanten in Chromium) teilen sie mit dem bisherigen Liquid Glass; die Farben setzt `src/glass.css`. Bei reduzierter Transparenz werden die Flächen deckend, bei „Bewegung reduzieren“ stehen die Lichtflecken still.
- **Liquid Glass** (bisheriges Design) – das dunkle Design mit violett-blauem Gemälde-Hintergrund, dunklen Glasflächen und Lichtbrechung, unverändert als Auswahl erhalten.
- **Midnight Glass** – das bisherige dunkle Design mit ruhigem Nachtblau.

Es werden keine externen Design-Bibliotheken oder WebGL geladen; alles läuft offline über CSS, ein kleines Canvas-Map-Modul, die beiden lokalen Hintergrundbilder und den Service Worker.

## Daten

Die App-Daten liegen lokal in `localStorage` unter `tagesklar.store.v1`:

- `schemaVersion` für Migrationen
- `sync.deviceId`, `sync.revision`, `sync.lastSyncedAt`
- jedes Objekt mit stabiler `id`, `updatedAt` und `source` (`local`, `calendar`, `webuntis`)
- Aufgaben mit `repeat` (`none`, `daily`, `weekdays`, `weekly`); die nächste Wiederholung bekommt eine neue `id`
- Termine mit `externalId`, `calendarId` und `calendarName`; importierte Termine sind nicht bearbeitbar
- `schoolLessons` (WebUntis-Stundenplan der nächsten zwei Wochen) und `absences` (Fehlzeiten) – beide werden beim Trennen oder Löschen der Beispieldaten geleert
- `learning` mit `subjects`, `exams`, `materials`, `notes`, `cards`, `examSubjects` (manuelle Zuordnung von WebUntis-Arbeiten zu Fächern; `""` heißt ausdrücklich „Ohne Fach“) sowie `quizzes`, `missedQuestions`, `mockAttempts`, `plans`, `sessions`, `reviews` und `trainerTopics`, `trainerAttempts`, `trainerReviews` für die Prüfungsvorbereitung und den Prüfungstrainer
- `trading` mit `trades` (Markt, Symbol, Richtung, Einstieg, Ausstieg, Größe, Datum, Strategie, Notiz, Grund, Quelle, `externalId` für Importe) und `krakenAccount` (zuletzt bekannter Futures-Portfoliowert, unrealisierter PnL, Spot-Guthaben)
- `sources` als Platzhalter für spätere Verbindungen

Einstellungen und Erinnerungen liegen getrennt davon unter `tagesklar.settings.v1` (`design` und `reminders: { enabled, eventsEnabled, eventLeadMinutes, tasksEnabled, taskTime, learnEnabled, learnTime, quietEnabled, quietStart, quietEnd }`) sowie `tagesklar.reminders.v1` (bereits gemeldete Hinweise, maximal 200). Der Sicherungsstatus liegt separat unter `tagesklar.backup-status.v1` (`lastBackupAt`, `lastRestoreAt`). Alte gespeicherte Einstellungen mit nur `enabled`/`leadMinutes` werden beim Laden automatisch übernommen.

Am PC liegen die Quellen-Zugangsdaten in `server/.data/sources.json` (siehe oben), der KI-Schlüssel und die geschätzten Kosten in `server/.data/ai.json`, hochgeladene Lernmaterialien in `server/.data/learn/files/` und der optionale Kraken-Read-only-Schlüssel in `server/.data/kraken.json`. Online liegt der KI-Schlüssel mit Anbieter, Modell, Adresse, Limit und Kostenschätzung nur in diesem Browser unter `tagesklar.ai.browser.v1`; online angelegte Fotos liegen in IndexedDB (`tagesklar-learn-files`). Es gibt keinen Cloud-Dienst, kein Konto und keine Weitergabe an Dritte; IServ und weitere Plattformen sind noch nicht angebunden. Für KI-Anfragen gehen der eingegebene Text oder das Foto an den selbst gewählten KI-Anbieter.

## Befehle

| Befehl | Zweck |
| --- | --- |
| `npm run dev` | Entwicklungsserver auf `127.0.0.1:5173` (dazu `npm run api`) |
| `npm run dev:phone` | Entwicklungsserver im WLAN (ohne HTTPS) |
| `npm run api` | Nur der lokale Quellen-Server auf `127.0.0.1:4174` (für `npm run dev`) |
| `npm run build` | Produktions-Build in `dist/` inkl. Service Worker (Basispfad `/`, für `start.cmd`) |
| `npm run build:web` | Build für GitHub Pages unter `/daily/` (statisch, ohne lokalen Server) |
| `npm run server` | Lokaler Server: App + Quellen auf `127.0.0.1:4173` (Port mit `--port=` änderbar, `--api-only` nur API) |
| `npm run preview` | Build auf `127.0.0.1:4173` anzeigen (ohne Quellen-Server) |
| `npm run app` | Build und lokaler Server nacheinander |
| `npm test` | Tests für ICS-Parser, Zusammenführen, lokalen Server, KI-Bereich (Server und Browser), Lernen, Prüfungstrainer, Trading/Kraken, Erinnerungen, Heute-Logik, Sicherung und Wiederherstellung sowie Geräte-Abgleich (Code, QR, Grenzen, Zusammenführen) mit Testdaten und Attrappe |
| `node scripts/make-icons.mjs` | PWA-Icons aus den SVGs neu erzeugen |

## Kraken-CLI & MCP (optional, für Entwickler)

Die Kraken-CLI ist in WSL (Ubuntu) installiert und als MCP-Server in Claude Code, Codex und Cursor eingetragen (`wsl.exe -d Ubuntu -- kraken-mcp --no-update-check -s market,paper,feedback`). In PowerShell funktioniert `kraken ticker BTC/USD -o json` über das Skript `%USERPROFILE%\.local\bin\kraken.cmd`. Ohne API-Schlüssel sind nur die Dienste `market`, `paper` und `feedback` aktiv. Für Kontodienste später in WSL `kraken auth login` ausführen oder `KRAKEN_API_KEY` und `KRAKEN_API_SECRET` setzen und den MCP-Server mit weiteren Diensten starten.

## Nächste sinnvolle Schritte

1. Weitere Quellen wie IServ anbinden.
2. Hintergrund-Push über einen Server, damit Erinnerungen auch bei ganz geschlossener App ankommen.
3. Serverfunktionen (Quellen, PDF-Upload, Kraken, Server-Sicherung) auch online bereitstellen, falls gewünscht – dafür wäre ein Server-Hosting mit Functions nötig.
4. Optional: verschlüsselter Abgleich-Code oder automatische Synchronisation über einen Server; der Abgleich ohne Server ist bereits in **Einstellungen → Geräte-Abgleich** enthalten.
