# Prüfbericht Runde 42 – Öffentliche Lernseiten nach Fach und Klasse

**Prüfdatum:** 26.12.2026 · **Gegenstand:** Öffentliche Lernseiten für Dayclear (`scripts/build-lernseiten.mjs`, `scripts/build-public-web.mjs`, `site/lernen/topicGuides.js`, `site/lernen/lernen.css`, `public/sitemap.xml`, `app/src/publicUebenLink.js`, `app/src/App.jsx`, `app/src/PublicExerciseBank.jsx`, `app/src/publicPolish.css`, `site/home/index.html`, `public/start/index.html`, lokaler Build `http://127.0.0.1:4175/daily/lernen/`, live `https://phil089669.github.io/daily/lernen/`) · **Auftrag:** Öffentliche, indexierbare Themenseiten je Fach und Klasse mit Übersicht unter `/daily/lernen/...`, gespeist aus dem vorhandenen Übungsbestand; je Seite eigenes Titel/Beschreibung, saubere Adresse, Verweise auf Hauptseite und Nachbarseiten, klarer Knopf „In der App üben“ mit Fach und Klasse in den Prüfungstrainer; Sitemap vollständig; strukturierte Daten nur, wo sie stimmen; offene Hinweise bei kleinen Beständen; Erhalt von App, 704 Übungen, 156 Klasse-10-Aufgaben, Probeläufen, Fehlerheft und Schreibtraining; Tests, Browser, Kontrast, Tablet, Tastatur, Druck, Offline, Tempo, Live-Probe, Screenshots, Bericht und Deployment.

## 1. Was neu ist

- **55 öffentliche Lernseiten:** eine Übersicht unter `/daily/lernen/` und 54 Themenseiten je Fach und Klasse unter `/daily/lernen/<fach>/klasse-<n>/` (6 Fächer × 9 Klassen). Die Seiten sind reines HTML mit einer lokalen CSS-Datei (`/daily/lernen/lernen.css`), ohne ausführbares Skript, ohne Formular, ohne Anmeldung und ohne Speicherung von Nutzerdaten.
- **Inhalt aus einer Quelle:** Ein Generator (`scripts/build-lernseiten.mjs`) erzeugt alle Seiten, die Sitemap und die strukturierten Daten aus `buildExerciseBank` (`app/src/uebungen.js`) und den 154 Themen-Leitfäden (`site/lernen/topicGuides.js`). Themen, Reihenfolge, Aufgabenzahlen, Fragen, Antwortoptionen, richtige Lösungen und Erklärungswege stammen direkt aus dem Übungsbestand. Es gibt keine erfundenen Themen.
- **Jede Fach-Klasse-Seite enthält:** Titel und Beschreibung, Brotkrümelnavigation, Überblick über Themenzahl, Aufgaben im Bestand, Beispielzahl und Stand, zu jedem Thema „Was muss man können“, „Typische Fehler“ und zwei bis drei Beispielaufgaben mit vier Antwortmöglichkeiten, Lösung und Lösungsweg. Dazu kommen Sprungmarken zu den Themen, Klassen- und Fachwechsel, Verweise auf die Hauptseite, die Übersicht und die Nachbarseiten (vorherige/nächste Seite) sowie zwei Knöpfe „In der App üben“ (oben und am Seitenende).
- **Übersicht:** sechs Fächer mit Sprungmarken, 54 Klassenkarten mit Thema- und Aufgabenzahl, offener Hinweis auf kleine Bestände, Link zur App und zur Hauptseite. Alles ist mit Tastatur bedienbar; der Sprunglink „Zum Inhalt springen“ ist der erste Tab-Stopp.
- **App-Knopf mit Fach und Klasse:** Jede Themenseite verlinkt auf `/daily/app/?ueben=<fach>&klasse=<n>`. Der Deep-Link wird in `app/src/publicUebenLink.js` gelesen: Die App startet direkt im Prüfungstrainer, überspringt die Einführung, stellt Klasse und Fach im Übungsbestand ein und scrollt zum Bestand (mit `scroll-margin-top: 112px` unter der festen Kopfleiste). Das funktioniert auch für einen frischen Besucher ohne gespeicherten Stand.
- **Sitemap und strukturierte Daten:** `public/sitemap.xml` enthält 63 URLs (8 bisherige + 55 Lernseiten) mit Stand; `/daily/`, `/daily/start/` und `/daily/app/` tragen `2026-12-26`, die Rechtsseiten bleiben bei `2026-12-25`, alle Lernseiten tragen `2026-12-26`. JSON-LD beschreibt nur, was auf der Seite steht: `CollectionPage`, `BreadcrumbList`, `ItemList`/`ListItem` und die Referenz auf die Website. Keine Bewertungen, keine Preise, kein FAQ, keine erfundenen Autoren oder Anbieter.
- **Ehrliche Bestände:** Wo eine Seite weniger als zehn Aufgaben hat, steht ein sichtbarer Hinweis („Kleiner Bestand: Für Biologie in Klasse 5 gibt es derzeit nur 4 Aufgaben zu einem Thema. Die Seite zeigt das Thema mit 2 Beispielen. Weitere Aufgaben kommen dazu, sobald sie geprüft sind.“). Die Übersicht markiert dieselben 30 Seiten mit „kleiner Bestand“. Auch die Beispiele werden begrenzt: drei bei mindestens fünf Aufgaben im Thema, sonst zwei.
- **Einstieg von den bestehenden Seiten:** Startseite (`site/home/index.html`) und Startseite der öffentlichen Vorstellung (`public/start/index.html`) verlinken im Kopf und im Fuß auf die Lernübersicht (`./lernen/` bzw. `../lernen/`).
- **Erhalt:** 704 Übungen, 156 Klasse-10-Aufgaben, Poolgrößen, sechs Probeläufe (102 Aufgaben), Fehlerheft, Schreibtraining (8 Sorten) und die App bleiben unverändert. `App.jsx` bleibt mit 1196 Zeilen unter 1200; `site/home/index.html` bleibt unter 20 KB (16.329 B), `public/start/index.html` unter 26 KB (24.399 B), alle Landing-Links bleiben relativ.

## 2. Seiten, Themen und Quelle

| Fach | Aufgaben | Themen | Seiten (Klasse 5–13: Aufgaben/Themen) |
| --- | ---: | ---: | --- |
| Mathematik | 176 | 38 | K5 20/5 · K6 20/5 · K7 20/5 · K8 20/5 · K9 36/6 · K10 36/6 · K11 8/2 · K12 8/2 · K13 8/2 |
| Deutsch | 158 | 31 | K5 16/4 · K6 20/5 · K7 16/4 · K8 16/4 · K9 32/4 · K10 34/4 · K11 8/2 · K12 8/2 · K13 8/2 |
| Englisch | 154 | 31 | K5 16/4 · K6 16/4 · K7 16/4 · K8 16/4 · K9 28/4 · K10 38/5 · K11 8/2 · K12 8/2 · K13 8/2 |
| Physik | 72 | 18 | K5–K8 je 4/1 · K9 16/4 · K10 16/4 · K11–K13 je 8/2 |
| Biologie | 72 | 18 | K5–K8 je 4/1 · K9 16/4 · K10 16/4 · K11–K13 je 8/2 |
| Geschichte | 72 | 18 | K5–K8 je 4/1 · K9 16/4 · K10 16/4 · K11–K13 je 8/2 |
| **Gesamt** | **704** | **154** | **54 Seiten · 331 Beispiele · 30 Seiten mit kleinem Bestand** |

- **Mathematik Klasse 10:** 6 Themen (Lineare Gleichungen, Quadratische Funktionen, Satz des Pythagoras, Prozent- und Zinsrechnung, Wahrscheinlichkeit, Trigonometrie), 36 Aufgaben im Bestand, 16 Beispiele. Die Seite behauptet weder „Stochastik“ noch „Lineare Funktionen“ als eigenes Thema, weil diese Themen im Bestand nicht vorkommen; die vorhandenen Themen decken Gleichungen, Prozentrechnung, Pythagoras und Wahrscheinlichkeit ab.
- **Deutsch Klasse 9:** 4 Themen (Rechtschreibung & Zeichensetzung, Grammatik & Satzglieder, Wortschatz & Stil, Leseverstehen & Texte), 32 Aufgaben. „Erörterung“ ist kein Thema des Übungsbestands und wurde deshalb nicht erfunden; das Schreibtraining mit der Erörterung bleibt in der App und ist nicht Teil der Lernseiten.
- **Kleine Bestände (30 Seiten):** alle 18 Seiten der Klassen 11–13 (je 8 Aufgaben, 2 Themen) sowie Physik, Biologie und Geschichte in den Klassen 5–8 (je 4 Aufgaben, 1 Thema). Jede dieser Seiten nennt Aufgaben-, Themen- und Beispielzahl offen; die Übersicht markiert sie mit „kleiner Bestand“.
- **Leitfäden:** 154 Themen-Leitfäden, Schlüssel exakt gleich den 154 Themen aus dem Bestand; jeder Eintrag hat „Was muss man können“ (mindestens 40 Zeichen) und „Typische Fehler“ (mindestens 30 Zeichen). Fehlende oder zusätzliche Schlüssel würden Tests und Build scheitern lassen.
- **Titel und Beschreibungen:** 55 eigene Titel (60–65 Zeichen) und 55 eigene Beschreibungen (111–165 Zeichen), keine Dopplung; jede Seite hat Canonical, `robots index,follow`, Open Graph und Twitter-Card.

## 3. Aufbau, Verhalten und Datenschutz

- **Linkprüfung:** Alle Verweise der 55 Seiten bleiben unter `https://phil089669.github.io/daily/`; kein `javascript:`-Link, kein leerer Link, keine fremde Adresse. Die Tests prüfen über 1.800 Verweise samt Ankern (Sprungmarken, Themenanker, Fächer- und Klassenwechsel, Nachbarseiten, Rechtstexte). Jede Themenseite hat 2 App-Knöpfe (108 insgesamt), 8 Klassen- und 5 Fachwechsel-Links, vorherige/nächste Seite mit `rel="prev"`/`rel="next"` und die Randseiten ohne falschen Nachbarn.
- **Tastatur:** Der erste Tab fokussiert den sichtbaren Sprunglink. Auf der Übersicht sind Sprungmarken und Klassenkarten per Tab erreichbar; Enter auf „Mathematik“ springt zum Abschnitt, Enter auf der ersten Karte öffnet Mathematik Klasse 5. Auf den Themenseiten ist „In der App üben“ per Tab erreichbar und sichtbar fokussiert (3-px-Fokusrahmen, mindestens 3 px auf allen geprüften Stationen); Enter öffnet den Prüfungstrainer.
- **Keine Nutzerdaten:** Kein `<form>`, kein `<input>`, kein `localStorage`/`sessionStorage`-Zugriff, kein Cookie, kein `fetch`, kein `XMLHttpRequest`, kein Service Worker auf den Lernseiten. Browserprüfung: `localStorage`, `sessionStorage` und Cookies bleiben nach dem Besuch von Übersicht, Mathematik 10 und Biologie 5 leer; `navigator.serviceWorker.getRegistrations()` liefert 0. Die Seiten laden nur Dokument, CSS und lokale Icons.
- **Strukturierte Daten:** Je Seite ein JSON-LD-Block mit `CollectionPage`, `BreadcrumbList` und `ItemList` (54 Themenlisten bzw. 6 Fächer in der Übersicht). `numberOfItems`, Positionen und Namen stimmen mit der sichtbaren Liste überein; alle Themen-URLs zeigen auf vorhandene Anker. Verbotene Behauptungen (`aggregateRating`, `review`, `offers`, `price`, `author`, `FAQPage` usw.) werden im Test ausgeschlossen.
- **Barrierefreiheit:** `lang="de"`, genau eine H1 pro Seite, Sprunglink, sichtbarer Fokus, `prefers-reduced-motion`, kontrastreiche Palette, `overflow-wrap` für lange Wörter. Axe und Kontrastprüfung (WCAG AA) auf Übersicht und Mathematik 10 bei 1280, 820 und 390 sowie Biologie 5 bei 390: 0 Verstöße.

## 4. Prüfungen und Ergebnis

| Prüfung | Umfang | Ergebnis |
| --- | --- | --- |
| `npm test` | 689 Tests = 679 bisherige + 10 neue in `server/tests/round42.test.mjs`; angepasst: `round12` (Sitemap), `round37` (Landing-Link `../lernen/`), `round38` (Sitemap und Linkprüfung für Lernseiten) | **689/689 grün**, 0 Fehler; auch im Deploy-Klon 689/689 grün |
| Browser/Kontrast/Tastatur (`r42-browser.mjs`, Chromium) | Alle 55 Seiten HTTP 200; Übersicht 1280/820/390, Mathematik 10 1280/820/390, Biologie 5 390; Übersicht/Mathe 10 mit axe und Kontrast; Tastaturbedienung; Deep-Link mit Tastatur, Maus, mobil, mit Seed und als frischer Besucher | **92/92 Prüfungen, 0 Fehler, 0 axe-/Kontrastverstöße, 0 Konsolenfehler** |
| Überlauf-Scan alle Seiten (`r42-overflow.mjs`) | 55 Seiten × 3 Breiten (390, 820, 1280) = 165 Seitenaufrufe; Dokumentbreite, seitlich herausragende Elemente, H1, Sprache, Titel, Beschreibung | **165/165 ohne Überlauf, ohne Überstand, 0 Fehler** |
| Druck (`r42-print.mjs`, Chromium/PDF) | Übersicht, Mathematik 10, Biologie 5: Druckansicht, DOM, PDF-Text, A4, Seitengröße, verborgene Bedienelemente | **25/25 Prüfungen, 0 Fehler**; 3 PDFs |
| Offline (`r42-offline.mjs`, Chromium) | Ohne JavaScript, offline mit eingebettetem CSS, Netzwerkanfragen, Speicherprüfung, Service-Worker-Trennung | **16/16 Prüfungen, 0 Fehler** |
| Tempo | 55 Seiten roh/gzip; Übersicht und Mathematik 10 im Browser; CSS | **alle Budgets eingehalten**, 0 JS-Dateien, 0 externe Anfragen |
| Live-Probe (`r42-live.mjs`) | 55 Live-Seiten, Sitemap, CSS, Startseitenlinks, Service Worker; Desktopprüfung, Deep-Link mit Seed, frischer Besucher, mobil 390 | **15/15 Prüfungen, 0 Fehler, 0 Konsolenfehler** |
| Live-Hashes (`r42-hash.mjs`) | 250 Dateien in `dist/` gegen live | **249 bytegleich, 0 Fehler**; 1 Abweichung nur in der Precache-Reihenfolge (`app/sw.js`, gleiche Menge 157/157, `setsEqual=true`) |
| Screenshots | `docs/screenshots/round42/` | **29 Dateien**: 15 Hauptordner, 3 Offline, 6 Druck (3 PDFs + 3 Vorschau-PNGs), 5 Live |

### Neue Tests in `round42.test.mjs` (10)

1. **Bestand und Seiten:** 54 Fach-Klasse-Seiten plus Übersicht entstehen aus dem Bestand; 704 Aufgaben (176/158/154/72/72/72), 156 Klasse-10-Aufgaben, 154 Themen, 154 Leitfäden, 30 kleine Bestände; je Seite Themen, Reihenfolge, Aufgabenzahlen und Beispielauswahl (2 bzw. 3) direkt aus dem Pool; jedes Beispiel stimmt in Frage, Antworten, richtiger Antwort, Buchstabe, Stufe und Erklärungsweg mit der Quelle überein.
2. **Titel, Beschreibung, strukturierte Daten:** 55 eindeutige Titel und Beschreibungen, Längen und Meta-Angaben, Canonical, Open Graph/Twitter, genau ein JSON-LD-Block mit ehrlichen Typen und Werten, Themenliste gleich sichtbaren Themen, Anker vorhanden, keine doppelten IDs.
3. **Sichtbare Inhalte:** Überschriften, Leitfäden, Beispiele, Lösungen und Antworten im HTML; Themenzahl und Aufgabenzahl im Text stimmen; 12 Leitfäden und 16 Beispiele für Mathematik 10; jede Übersichtskarte nennt Klasse, Themen, Aufgaben und alle Themen.
4. **Kleine Bestände:** 30 Seiten mit offenem Hinweis und genauer Zahl; 30 Markierungen in der Übersicht; Mathematik 10 ohne falschen Mangelhinweis; konkrete Beispiele Biologie 5 und Physik 11.
5. **Links und App-Knopf:** Über 1.800 Verweise geprüft; kein toter Link, kein toter Anker, keine fremde Adresse; 108 App-Knöpfe mit Fach und Klasse; Nachbarseiten, 8 Klassen- und 5 Fachwechsel; Sprungmarken der Übersicht; 54 Kartenlinks.
6. **Sitemap und Build:** 63 Einträge, Reihenfolge, Stände (`2026-12-26` für Start, Startseite, App und alle Lernseiten; `2026-12-25` für Rechtsseiten), Generatorausgabe gleich `public/sitemap.xml`; `writeLernPages`/`writeSitemap` schreiben 55 HTML-Dateien und die CSS-Kopie in ein temporäres Verzeichnis.
7. **Öffentlich und ohne Daten:** Nur JSON-LD, kein ausführbares Skript, kein Formular, keine Speicher- oder Netzaufrufe, keine Fremd-Ressourcen, keine Werbesprache, Datenschutzhinweis; CSS ohne `@import`/Fremd-URL, mit Fokus-, Touch-, Print- und Reduced-Motion-Regeln.
8. **Deep-Link:** Hin- und Rückweg `exerciseLinkHref`/`parseExerciseLink` für alle 54 Kombinationen, ungültige Eingaben ergeben `null`, App-Verdrahtung (`readExerciseLink`, Start im Trainer, Einführung übersprungen, Filter und Scrollen im Bestand), `App.jsx` unter 1200 Zeilen.
9. **Einstiege:** Startseite und Start verlinken die Lernübersicht, alle Landing-Links bleiben relativ, Größengrenzen 20 KB/26 KB eingehalten, Startseite ohne ausführbares Skript.
10. **Erhalt:** 704 Übungen validiert, 156 Klasse-10-Aufgaben, Poolgrößen, 6 Probeläufe mit 102 Aufgaben, 8 Schreibsorten, Fehlerheft, Prüfungstrainer-Einbindung, Testskript enthält R41 und R42.

## 5. Browser, Kontrast, Tablet und Tastatur

- **Alle 55 Seiten:** HTTP 200 mit Titel, Beschreibung und Canonical; Sitemap 63 Einträge; CSS 200; Browser-Scan bei 390, 820 und 1280: 165/165 Seiten ohne horizontalen Überlauf und ohne seitlich herausragende Elemente, Sprache Deutsch, eine H1, Titel und Beschreibung vorhanden; keine Konsolen- oder Seitenfehler.
- **Desktop 1280×900:** Übersicht mit 54 Karten, 6 Fächern, 6 Sprungmarken und 30 „kleiner Bestand“-Markierungen; Mathematik 10 mit 6 Themen, 12 Leitfäden, 16 Beispielen, 64 sichtbaren Antworten, 16 sichtbaren Lösungswegen, zwei App-Knöpfen (162×46 px), Nachbarn Mathematik 9/11 und 13 Wechsel-Links; Biologie 5 mobil mit offenem Hinweis „nur 4 Aufgaben zu einem Thema“, „2 Beispiele“, „4 Aufgaben im Bestand“.
- **Kontrast und axe:** Übersicht 1280/820/390, Mathematik 10 1280/820/390 und Biologie 5 390: 0 axe-Verstöße, 0 WCAG-AA-Kontrastfehler. Geprüfte Palette: Hintergrund `#f4f2ed`, Papier `#fffdf9`, Text `#1d2127`, gedämpft `#56616e`, Grün `#2c6553`, Fokus `#1d5b8f`.
- **Tablet 820×1180 mit Touch:** Übersicht und Mathematik 10 ohne Überlauf, axe/Kontrast sauber; Karten 168 px hoch, Kopfnavigation 44 px, Sprungmarken 40 px; zweispaltiges Kartenraster.
- **Mobil 390×844 mit Touch:** Übersicht einspaltig, Karten mindestens 44 px, „In der App üben“ 46 px hoch und volle Breite; kein Überlauf; Biologie 5 mit sichtbarem Mangelhinweis; ohne JavaScript vollständig lesbar.
- **Tastatur:** Sprunglink sichtbar beim ersten Tab; Sprungmarke „Mathematik“ und erste Klassenkarte je nach 8 bzw. 14 Tab-Stopps erreichbar, Fokus auf allen Stationen sichtbar (3 px); Enter öffnet die Sprungmarke und die Karte; auf Mathematik 10 ist „In der App üben“ nach 9 Stationen erreicht, Enter öffnet die App.
- **Deep-Link:** Getestet mit Tastatur (Desktop, Seed), Maus (mobil 390, Seed), ohne Seed (frischer Besucher) und für Biologie 5 (`?ueben=biologie&klasse=5` → 4 Aufgaben). Ergebnis jeweils: Prüfungstrainer aktiv, keine Einführung, Klasse/Fach gesetzt, Bestand sichtbar bei 112 px unter der Kopfleiste, kein Überlauf, keine Fehler. Mathematik 10 zeigt „36 Aufgaben im Filter · eine Runde hat bis zu 10 Aufgaben“, Biologie 5 „4 Aufgaben im Filter“.
- **Konsolenfehler:** 0 in Browser-, Überlauf-, Druck-, Offline- und Live-Läufen.

## 6. Druck

`@media print` blendet Kopfzeile, Brotkrümelnavigation, Sprungmarken, Wechsel, App-Knöpfe, Nachbarseiten, Zurück-Link, Übersichtsnavigation und Fußzeile aus; Inhalt wechselt auf Weiß/Schwarz, 11,5 pt, Leitfäden zweispaltig, Themen mit Trennlinie und `break-after: avoid` für Überschriften.

| Seite | PDF | Seiten | Größe | PDF-Text geprüft |
| --- | --- | ---: | ---: | --- |
| Übersicht | `print/lernseite-uebersicht.pdf` | 6 | 96.027 B | Lernen nach Fach und Klasse, 704 Aufgaben, alle Fächer, „kleiner Bestand“, Hinweis zur Quelle; keine Bedienelemente |
| Mathematik Klasse 10 | `print/lernseite-mathematik-klasse-10.pdf` | 8 | 173.404 B | alle 6 Themen, Leitfäden, 16× „Lösungsweg:“ inklusive „x = 2 oder x = 3“, 36 Aufgaben im Bestand; keine Navigation |
| Biologie Klasse 5 | `print/lernseite-biologie-klasse-5.pdf` | 2 | 64.388 B | Kleiner-Bestand-Hinweis, Leitfaden, Lösung und Lösungsweg, 4 Aufgaben im Bestand; keine Navigation |

Alle drei PDFs sind A4 hoch (596×843 pt), ohne horizontalen Überlauf in der Druckansicht; die Druckvorschauen liegen als `print/vorschau-uebersicht.png`, `print/vorschau-mathematik-klasse-10.png` und `print/vorschau-biologie-klasse-5.png` bei. 25/25 Druckprüfungen grün.

## 7. Offline

- **Ohne JavaScript:** Mathematik 10 und Übersicht rendern mit deaktiviertem JavaScript vollständig (6 Themen, 16 Beispiele, 16 sichtbare Lösungen, 54 verlinkte Karten, aktives CSS, kein Überlauf). Auf der Seite steht nur der JSON-LD-Block, kein ausführbares Skript.
- **Offline-Kopie:** HTML mit eingebettetem CSS, Netzwerk aus (`offline: true`) und ohne Nachladen: Mathematik 10 vollständig mit Lösungen, App-Links und Navigation, Übersicht mit 54 Karten, Gestaltung und Kontrast in Ordnung. Die Bilder liegen unter `offline/`.
- **Netz und Speicher:** Drei besuchte Lernseiten laden ausschließlich HTML, CSS und lokale Icons; keine Skript-, JSON-, API- oder Fremdanfragen. `localStorage`, `sessionStorage` und Cookies bleiben leer; keine Service-Worker-Registrierung auf Lernseiten.
- **Trennung zur App:** Der App-Service-Worker (`/daily/app/sw.js`) precacht keine Lernseiten und enthält weder `lernen/` noch `lernen.css`; die Lernseiten binden weder App-Skript noch Manifest ein. Der App-Precache bleibt bei 157 Einträgen.

## 8. Tempo

| Messung | Ergebnis |
| --- | --- |
| Alle 55 Lernseiten (roh) | 13.126–41.838 B, Ø 20.798 B; größte Rohdatei: Übersicht mit 41.838 B |
| Alle 55 Lernseiten (gzip) | 3.104–6.392 B, Ø 4.152 B; größte gzip-Datei: Mathematik 10 mit 6.392 B |
| `lernen.css` | 15.260 B roh / 3.475 B gzip |
| Übersicht im Browser (lokal, gzip) | HTML 4.858 B, CSS 3.496 B, Transfer 8.954 B; DOMContentLoaded 37 ms, Load 56 ms; 0 JS-Dateien, 0 externe Anfragen |
| Mathematik 10 im Browser (lokal, gzip) | HTML 6.445 B (roh 35.661 B), CSS 3.496 B, Transfer 10.541 B; DOMContentLoaded 26 ms, Load 33 ms; 0 JS-Dateien, 0 externe Anfragen |

Die Budgets (Seite ≤ 45 KB roh und ≤ 15 KB gzip, CSS ≤ 20 KB roh und ≤ 6 KB gzip, 0 Skripte) sind überall eingehalten. Die Ladezeiten sind lokale Messwerte am Vorschau-Server, keine Feldmessung.

## 9. Screenshots

**29 Dateien unter `docs/screenshots/round42/`:**

- **Hauptordner (15):** `01-uebersicht-desktop.png`, `02-uebersicht-themen-desktop.png`, `03-uebersicht-tastatur-fokus.png`, `04-mathematik-klasse-10-desktop.png`, `05-thema-mit-loesungsweg.png`, `06-uebersicht-tablet-820.png`, `07-mathematik-klasse-10-tablet-820.png`, `08-uebersicht-mobil-390.png`, `09-mathematik-klasse-10-mobil-390.png`, `10-thema-mit-loesungsweg-mobil-390.png`, `11-biologie-klasse-5-kleiner-bestand-mobil.png`, `12-app-knopf-tastatur-fokus.png`, `13-app-nach-klick-mathematik-10.png`, `14-app-nach-klick-mobil-390.png`, `15-app-nach-klick-frischer-besucher.png`.
- **Druck (6):** `print/lernseite-uebersicht.pdf`, `print/lernseite-mathematik-klasse-10.pdf`, `print/lernseite-biologie-klasse-5.pdf` sowie die drei Vorschau-PNGs.
- **Offline (3):** `offline/ohne-javascript-mathematik-10.png`, `offline/ohne-javascript-uebersicht.png`, `offline/offline-kopie-mathematik-10.png`.
- **Live (5):** `live/live-01-uebersicht.png`, `live/live-02-mathematik-klasse-10.png`, `live/live-03-app-nach-klick.png`, `live/live-04-app-frischer-besucher.png`, `live/live-05-app-nach-klick-mobil.png`.

Visuell geprüft: Übersicht, Themenabschnitt, Fokusrahmen auf der ersten Karte, Mathematik 10 mit Leitfäden und Lösungswegen, Biologie-5-Hinweis, Druckvorschau, App nach dem Klick mit Filter Klasse 10/Mathematik, Mobilansichten und Live-Bilder.

## 10. Befunde und Lehren

| Befund | Ursache | Lösung | Nachweis |
| --- | --- | --- | --- |
| Axe meldete `landmark-unique`: Die beiden Leitfäden je Thema waren `<section aria-labelledby>` mit immer gleichen Namen („Was muss man können“, „Typische Fehler“) und wurden als mehrfach gleich benannte Regionen gewertet. | Die semantischen Bereiche waren als Landmark-Regionen ausgezeichnet, obwohl sie nur Textblöcke innerhalb eines Themas sind. | Die Leitfäden sind jetzt neutrale `<div class="guide">`-Blöcke mit je einer H3-Überschrift. | Axe 0 Verstöße auf Übersicht und Mathematik 10 in allen drei Breiten und live; R42-Test prüft weiter die H3-IDs und Leitfadeninhalte. |
| Nach dem Klick auf „In der App üben“ scrollte die App den Übungsbestand auf `top=0`; die feste Kopfleiste verdeckte die Überschrift des Bestands. | `scrollIntoView({ block: 'start' })` berücksichtigte die feste Kopfleiste nicht. | `.dc-bank` hat `scroll-margin-top: 112px`. | Browser und live: `bankTop=112px` auf Desktop und Mobil; Screenshots `13-app-nach-klick-mathematik-10.png`, `14-app-nach-klick-mobil-390.png`, `live-03-app-nach-klick.png`. |
| Chips (38 px) und Kopfnavigation (40 px) lagen unter der üblichen Fingertipphöhe von 44 px. | Die Größen waren für Mausbedienung knapp bemessen. | Chips, Kopfnavigation und kleine Knöpfe auf 44 px erhöht, Themensprungmarken auf 40 px. | Tablet-/Mobil-Prüfung: Kopfnavigation 44 px, Karten 168 px, App-Knopf 46 px, kein Überlauf. |
| Die Sitemap nannte für Startseite und Start noch `2026-12-25`, obwohl beide in R42 geändert wurden und die App neue Bundles ausliefert. | Die bestehenden Sitemap-Einträge waren pauschal auf dem Vortag festgehalten. | `/daily/`, `/daily/start/` und `/daily/app/` tragen `2026-12-26`; Rechtsseiten bleiben `2026-12-25`; Test prüft die Stände. | R42-Test, `public/sitemap.xml` und live: 63 Einträge, Hash `31724007…`. |
| Die PDF-Textextraktion fand „Was muss man können“ und „Typische Fehler“ nicht, weil die Druck-CSS die Überschriften in Großbuchstaben setzt. | Der Vergleich war fälschlich zeichengenau auf gemischte Schreibweise. | Der Drucktest vergleicht ohne Groß-/Kleinschreibung und prüft weiter alle Pflichtinhalte und verbotenen Bedienelemente. | Druckprüfung 25/25 grün, PDF-Textauszüge in Abschnitt 6. |
| Die App-Filter aus dem Deep-Link durften den bestehenden Startzustand des Übungsbestands nicht still überschreiben; ein alter Test sichert den Initialisierer der Profilklasse wörtlich. | Der Prüfungstrainer startet standardmäßig in der Profilklasse. | Der Deep-Link setzt Klasse und Fach in einem `useLayoutEffect` vor dem ersten Bild; Einführung wird nur bei Deep-Link übersprungen; `App.jsx` bleibt unter 1200 Zeilen. | Tests R36/R37/R42 grün; Browser/Live: 36 Aufgaben bei Mathematik 10, 4 bei Biologie 5, frischer Besucher ohne Fehler. |

## 11. Deployment und Live-Nachweis

- **Code-Commit:** `9bb991dade8ef48d11a310be356bc93fb3f6adfa` („Zweiundvierzigster Durchgang: Öffentliche Lernseiten nach Fach und Klasse“) auf `main`; enthalten sind Quellcode, Generator, Leitfäden, CSS, Sitemap, Tests sowie die 24 Screenshots/PDFs des Haupt-, Druck- und Offline-Ordners (ohne Live-Bilder und ohne diesen Bericht).
- **GitHub Actions:** Lauf [52006800583](https://github.com/Phil089669/daily/actions/runs/52006800583) zu `9bb991d`: **success** (Build 20:50:26–20:51:13 UTC mit `npm ci`, `npm test`, `npm run build:web`, `npm run build:app`, Pages-Upload; Deploy 20:51:19–20:51:28 UTC). Auch der Deploy-Klon baute lokal mit `build:web` → CSS-Split → `build:app` erfolgreich.
- **Live-Probe (`.dc-tmp/r42-live.mjs`, 15/15, 0 Fehler, 0 Konsolenfehler):**
  - **Live-HTML:** alle 55 Lernseiten HTTP 200 mit Titel, Beschreibung und Canonical (55/55); Live-Sitemap mit 63 Einträgen inklusive aller Lernseiten; Live-CSS 200 mit Fokus- und Druckregeln; Startseite (`./lernen/`) und Start (`../lernen/`) verlinken die Lernseiten; App-Service-Worker precacht keine Lernseiten.
  - **Live-Desktop 1280×900:** Übersicht mit Titel „Lernen nach Fach und Klasse: Themen und Beispiele | Dayclear“, 54 Karten, 6 Fächern, 6 Sprungmarken, 0 px Überlauf; Mathematik 10 mit 6 Themen, 16 Beispielen, 16 sichtbaren Lösungen, zwei App-Knöpfen `/daily/app/?ueben=mathematik&klasse=10`, 0 px Überlauf; keine Fehler.
  - **Live-App-Knopf:** Mit Seed öffnet „In der App üben“ den Prüfungstrainer (`?ueben=mathematik&klasse=10`, aktiv „Prüfungstrainer“, keine Einführung, Klasse 10, Fach Mathematik, 36 Aufgaben im Filter, `bankTop=112px`, 0 px Überlauf). Als frischer Besucher ohne Seed ebenso: Trainer mit Klasse 10/Mathematik und 36 Aufgaben, `bankTop=301px`, 0 px Überlauf, keine Fehler. Mobil 390: Mathematik 10 ohne Überlauf, App-Knopf 46 px hoch; Klick öffnet Trainer mit Klasse 10/Mathematik und 36 Aufgaben, `bankTop=112px`, 0 px Überlauf.
  - **Live-Bilder:** `docs/screenshots/round42/live/live-01-uebersicht.png`, `live-02-mathematik-klasse-10.png`, `live-03-app-nach-klick.png`, `live-04-app-frischer-besucher.png`, `live-05-app-nach-klick-mobil.png`.
- **Live-Hashes (`.dc-tmp/r42-hash.mjs`, `.dc-tmp/live42-hashes.json`):** 250 Dateien geprüft, **249 bytegleich, 0 Fehler**; 1 Abweichung nur in der Precache-Reihenfolge von `app/sw.js` (157/157 gleiche Mengen, `setsEqual=true`). Live bestätigt: `index.html` (`1d1b9340…`), `start/index.html` (`f6490515…`), `sitemap.xml` (`31724007…`), `lernen/index.html` (`834a0f8d…`), `lernen/mathematik/klasse-10/index.html` (`bbae508c…`), `app/index.html` (`3e06a77e…`), `app/assets/index-CwpUEeFe.js` (`9da4b2c4…`), `app/assets/index-2lSizwx2.css` (`0edb50da…`), `app/assets/LearnTrainer-BvPhXnJu.js` (`157ba59f…`), `app/assets/LearnTrainer-BFN34y5J.css` (`d0f61472…`), `app/sw.js` live `e8e00554…` (Reihenfolge).
- **Lokale Vorschau:** `http://127.0.0.1:4175/daily/lernen/` liefert weiter den R42-Build (HTTP 200); der Server bleibt laufen.
- **Doku-Nachzug:** Dieser Bericht und die 5 Live-Bilder liegen im anschließenden Doku-Commit auf `main`.

## 12. Was Phil testen soll

1. **Übersicht öffnen:** `https://phil089669.github.io/daily/lernen/` (oder lokal `http://127.0.0.1:4175/daily/lernen/`). Alle sechs Fächer und 54 Klassenkarten prüfen; bei einigen Karten muss „kleiner Bestand“ stehen. Die Sprungmarken (Mathematik, Deutsch, …) und die Karten mit der Tastatur bedienen: Der Fokusrahmen muss überall sichtbar sein.
2. **Themenseite ansehen:** Mathematik Klasse 10 öffnen. Erwartet: 6 Themen (Lineare Gleichungen, Quadratische Funktionen, Satz des Pythagoras, Prozent- und Zinsrechnung, Wahrscheinlichkeit, Trigonometrie), je Thema „Was muss man können“, „Typische Fehler“ und 2–3 Beispiele mit Lösung und Lösungsweg. Danach Biologie Klasse 5 öffnen: Der Hinweis „Kleiner Bestand: … derzeit nur 4 Aufgaben zu einem Thema“ muss oben stehen.
3. **App-Knopf testen:** Auf Mathematik 10 „In der App üben“ drücken. Erwartet: Der Prüfungstrainer öffnet direkt (ohne Einführung), Klasse 10 und Fach Mathematik sind eingestellt, 36 Aufgaben im Filter, der Übungsbestand ist sichtbar. Dasselbe auf Biologie 5 (4 Aufgaben) und mobil auf dem Handy prüfen. Auch als frischer Browser ohne gespeicherten Stand testen.
4. **Tablet, Handy, Tastatur:** Bei 820 px und 390 px prüfen, dass nichts seitlich überläuft und die Knöpfe gut treffbar sind; auf der Übersicht mit Tab und Enter durch Sprungmarken und Klassenkarten gehen.
5. **Drucken:** Auf Mathematik 10 oder Biologie 5 „Drucken“ (oder als PDF speichern). Erwartet: A4 ohne Kopfzeile, Navigation und App-Knöpfe, dafür Leitfäden und Lösungswege; die Übersicht druckt alle Klassenkarten.
6. **Offline/Datenschutz:** Lernseite ohne JavaScript laden (Browser-Entwicklerwerkzeuge) – Inhalt und Gestaltung müssen vollständig sein. Nach dem Besuch der Lernseiten müssen lokaler Speicher und Cookies leer bleiben; die App bleibt wie gewohnt unter `/daily/app/` erreichbar.
7. **Bestehendes gegenprüfen:** Startseite und Start verlinken „Lernen“; in der App weiter 704 Übungen, 156 Klasse-10-Aufgaben, 6 Probeläufe, Fehlerheft und Schreibtraining (8 Sorten).
8. **Google:** Die Sitemap ist live unter `https://phil089669.github.io/daily/sitemap.xml` erreichbar und enthält alle 63 Seiten; `robots.txt` erlaubt die Seiten. Die Aufnahme in den Google-Index dauert nach dem Deploy einige Tage und lässt sich nicht sofort erzwingen; in der Google Search Console kann Phil die Sitemap einreichen und die Indexierung beobachten.
