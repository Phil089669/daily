# Prüfbericht Runde 38 – Teilen, Suche, Icons, 404 und Tempo für Dayclear

**Prüfdatum:** 25.12.2026 · **Gegenstand:** öffentliche Dayclear-Webseite (`public/`, `site/home/`, `app/`, Build `http://127.0.0.1:4175/daily/` und `…/daily/app/`, live `https://phil089669.github.io/daily/`) · **Auftrag:** Link-Vorschau für WhatsApp/Instagram/TikTok/X/iMessage, SEO für Google/Bing mit Sitemap, robots.txt und strukturierten Daten, Favicon/Apple-Touch-Icon/Manifest, freundliche 404-Seite, ehrliche Tempo-Messung vorher/nachher, Tests, Screenshots, Bericht und Deployment wie Runde 37.

## 1. Was neu ist

- **Öffentliche Startseite unter `/daily/`:** `site/home/index.html` ersetzt die bisherige Tagesklar-Wurzel. Sie ist eine ruhige, statische Seite mit Inline-CSS, einem echten App-Screenshot (`app-heute.webp`) und klaren Wegen zu App, Übersicht, Plänen, FAQ und Rechtlichem. Titel: „Dayclear – Schule einfach im Griff“.
- **Link-Vorschau überall:** Alle acht öffentlichen Seiten (Startseite, Start, App, Rechtliches-Übersicht und vier Rechtsseiten) haben eigene `og:*`- und `twitter:*`-Angaben mit demselben neuen Bild `public/start/assets/og-dayclear.jpg` (1200 × 630, 57.484 B, `summary_large_image`, `og:image:alt`). Titel und Texte bleiben in der ruhigen Sprache der App: „Dein Schulalltag an einem Ort.“ / „Ohne Konto. Deine Eingaben bleiben auf deinem Gerät.“ Keine Ausrufezeichen, keine Werbeflosken.
- **OG-Bild:** `scripts/make-og-dayclear.mjs` erzeugt das Bild aus der echten Heute-Ansicht mit dem Satz „Dein Schulalltag an einem Ort.“ und „Ohne Konto. Deine Eingaben bleiben auf deinem Gerät.“ (per `npm run og`).
- **Suche:** Eigener Titel, eigene Beschreibung und kanonische Adresse je Seite; `robots.txt` nur mit Regeln unter `/daily/`; `sitemap.xml` mit genau acht öffentlichen URLs; JSON-LD `WebSite` + `WebApplication` auf der Startseite, `WebApplication` + `FAQPage` (sieben sichtbare FAQ exakt gespiegelt) auf `/daily/start/`.
- **Icons und Manifest:** zentrale Icon-Erzeugung in `app/scripts/make-dayclear-icons.mjs`; Favicon als ICO (16/32/48) und PNG (16/32/48), Apple-Touch-Icon 180, App-Icons 192/512/1024, maskable 512; Manifest mit Name „Dayclear – Schule einfach im Griff“, Kurzname „Dayclear“, Startfarbe/Hintergrund `#060708`, Start `/daily/app/`, Scope `/daily/app/`, Icon 48 neu in der Liste. App-Seitentitel: „Dayclear App – Aufgaben, Stundenplan und Lernen“.
- **Eigene 404-Seite:** `public/404.html` (wird zu `dist/404.html`, unter `/daily/404.html` erreichbar) mit `noindex,nofollow`, freundlichem Text „Diese Seite gibt es nicht.“ und drei Wegen: App öffnen, Zur Startseite, Mehr zu Dayclear, dazu Rechtliches.
- **Kleinerer Offline-Cache:** Der Service Worker lädt große, selten gebrauchte Brocken nicht mehr vorab: `libheif-js` (3,18 MB), PDF-Worker (1,27 MB), `pdf` (444 KB), `LearnTrainer` (334 KB), `lazy.css` (215 KB) und `jsQR` (130 KB). Sie werden bei Bedarf geladen; eigene App-Assets werden nach dem ersten Online-Öffnen per `CacheFirst` (`dayclear-lazy-assets`) im Runtime-Cache gehalten. OCR-Dateien unter `/daily/app/ocr/` bleiben außen vor.
- **Neuer Web-Build:** `scripts/build-public-web.mjs` (in `package.json` als `build:web`): löscht `dist`, kopiert `public/` nach `dist` (ohne die alten privaten `icons/tagesklar-*`) und schreibt `site/home/index.html` als `dist/index.html`. Der private Build bleibt unverändert.
- **Neue Tests:** `server/tests/round38.test.mjs` mit 5 Tests (Meta/Canonical/OG/Twitter je Seite inklusive Titel- und Beschreibungs-Eindeutigkeit, Sitemap/robots/JSON-LD/FAQ-Spiegelung, ICO-Aufbau und Icon-Ecken, Manifest/Seitentitel/Icons, 404 und interne Links). Bestehende Tests (R12, R37, `legal`, `localOcr`) wurden an die öffentliche Struktur angepasst, ohne ihre Prüfabsicht zu verlieren.

## 2. Teilen-Vorschau

| Seite | Vorschau-Titel | Vorschau-Text (OG/Twitter) |
| --- | --- | --- |
| `/daily/` | Dayclear – Schule einfach im Griff | Stundenplan, Aufgaben, Karteikarten und Prüfungsmodus an einem Ort. Ohne Konto. Deine Eingaben bleiben auf deinem Gerät. |
| `/daily/start/` | Dayclear: Dein Schulalltag an einem Ort | Stundenplan, Aufgaben, Karteikarten und Prüfungsmodus für Schülerinnen und Schüler. Ohne Konto. Deine Eingaben bleiben auf deinem Gerät. |
| `/daily/app/` | Dayclear App – Aufgaben, Stundenplan und Lernen | Stundenplan, Aufgaben, Karteikarten und Prüfungsmodus in Dayclear. Ohne Konto. Deine Eingaben bleiben auf deinem Gerät. |
| Rechtliches (5 Seiten) | Jeweiliger Seitentitel, z. B. „Impressum \| Dayclear“ | Jeweilige Beschreibung, z. B. „Impressum von Dayclear: Anbieter und Kontakt.“ |

- **Bild:** `https://phil089669.github.io/daily/start/assets/og-dayclear.jpg`, JPEG, 1200 × 630, 57.484 B; für OG und Twitter identisch, mit `og:image:width/height`, `og:image:type` und `og:image:alt`. Zusätzlich `og:url` = kanonische Adresse und `twitter:card=summary_large_image`.
- **Belege:** `docs/screenshots/round38/22-og-bild-1200x630.jpg`; `20-teilen-vorschau-whatsapp.png` und `21-teilen-vorschau-x.png` sind aus den echten Meta-Angaben und dem echten OG-Bild gerenderte Vorschau-Mocks (kein Screenshot aus WhatsApp/X); `23-icons-groessen.png` zeigt die echten Icon-Dateien in ihren Größen.
- **Ehrlich zu Instagram und TikTok:** Beide zeigen bei Links in normalen Beiträgen keine Link-Karte mit Bild, Titel und Text; sie verlinken Beiträge nicht klickbar. Die OG-/Twitter-Angaben decken WhatsApp, X, iMessage und weitere Crawler ab, die Open Graph oder Twitter Cards auswerten. Für Instagram/TikTok bleibt nur der Link in Bio, Story-Link-Sticker oder Text; daran ändern Meta-Angaben nichts.

## 3. Google und Bing: Titel, Beschreibung, kanonische Adressen

| Adresse | Titel | Beschreibung (Meta) |
| --- | --- | --- |
| `https://phil089669.github.io/daily/` | Dayclear – Schule einfach im Griff | Dayclear bringt Stundenplan, Aufgaben, Karteikarten und Prüfungsmodus an einem Ort. Ohne Konto. Deine Eingaben bleiben auf deinem Gerät. |
| `…/daily/start/` | Dayclear: Dein Schulalltag an einem Ort | Dayclear ist die App für Schülerinnen und Schüler: Stundenplan, Aufgaben, Karteikarten und Prüfungsmodus an einem Ort. Deine Eingaben bleiben auf deinem Gerät. |
| `…/daily/app/` | Dayclear App – Aufgaben, Stundenplan und Lernen | Stundenplan, Aufgaben, Karteikarten und Prüfungsmodus in Dayclear. Ohne Konto. Deine Eingaben bleiben auf deinem Gerät. |
| `…/daily/app/rechtliches/` | Rechtliches \| Dayclear | Rechtliche Angaben zu Dayclear auf einen Blick: Impressum, Datenschutz, AGB und Widerruf. |
| `…/rechtliches/impressum/` | Impressum \| Dayclear | Impressum von Dayclear: Anbieter und Kontakt. |
| `…/rechtliches/datenschutz/` | Datenschutz \| Dayclear | Datenschutzerklärung von Dayclear: welche Daten auf deinem Gerät bleiben und wann Daten übertragen werden. |
| `…/rechtliches/agb/` | AGB \| Dayclear | Allgemeine Geschäftsbedingungen für kostenpflichtige Angebote von Dayclear. |
| `…/rechtliches/widerruf/` | Widerruf \| Dayclear | Widerrufsbelehrung und Muster-Widerrufsformular für Dayclear. |

- Jede Seite hat genau eine `<link rel="canonical">` auf sich selbst (absolute URL), `lang="de"`, eigene Beschreibung und eigene OG-/Twitter-Angaben; die Startseite und Start haben `robots=index,follow`, die 404-Seite `noindex,nofollow`.
- **Sitemap:** `https://phil089669.github.io/daily/sitemap.xml` mit genau den acht oben genannten URLs, `lastmod` 2026-12-25, keine 404- oder OCR-Seiten.
- **robots.txt:** `https://phil089669.github.io/daily/robots.txt` mit `User-agent: *`, `Allow: /daily/`, `Disallow: /daily/404.html`, `Disallow: /daily/app/ocr/`, `Sitemap: https://phil089669.github.io/daily/sitemap.xml`. Kein `Disallow: /daily/` und kein `Disallow: /daily/app/` mehr; alle Regeln liegen unter `/daily/`.
- **Protokollgrenze bei robots.txt (wichtig für Google/Bing):** Crawler lesen eine Robots-Datei nur am Ursprung (`https://phil089669.github.io/robots.txt`). Diese Adresse liefert **404**, weil der Ursprung nicht zu diesem Projekt-Repository gehört; `/daily/robots.txt` liefert 200, wird aber nicht als Robots-Datei ausgewertet. Die Vorgabe „robots.txt nur unter `/daily/`“ ist damit formal erfüllt; die Sitemap muss zusätzlich in der **Google Search Console** und den **Bing Webmaster Tools** eingereicht werden (siehe Abschnitt 9).
- **Strukturierte Daten:** Startseite: `@graph` mit `WebSite` und `WebApplication` (Name „Dayclear“, URL `https://phil089669.github.io/daily/app/`, Preis 0, Angebot). Start: `WebApplication` und `FAQPage` mit sieben Fragen; die Fragen sind per Test und im Browser gegen die sieben sichtbaren `<details>`-FAQ abgeglichen. Die App-Seite selbst hat wegen ihrer strikten CSP keine Inline-JSON-LD-Blöcke; die strukturierten Angaben stehen auf Startseite und Start, die App ist über `WebApplication.url` verknüpft.

## 4. Icon und Tab

- **Favicon:** `/daily/favicon.ico` mit drei PNG-Einträgen (16, 32, 48), dazu `/daily/favicon-16x16.png`, `favicon-32x32.png`, `favicon-48x48.png`, `favicon.png`. Kein Standard-Browser-Icon, kein Platzhalter; die Ecken der Icons sind auf dem dunklen Hintergrund (`#060708`, RGB ≈ 6/7/8) geprüft.
- **Apple-Touch-Icon:** `/daily/apple-touch-icon.png` 180 × 180; in der App zusätzlich `/daily/app/icons/dayclear-icon-180.png`.
- **App-Icons:** `/daily/app/icons/dayclear-icon-48.png`, `-192.png`, `-512.png`, `-1024.png`, `dayclear-icon-maskable-512.png`; Favicons der App unter `/daily/app/icons/`.
- **Manifest:** `/daily/app/manifest.webmanifest` mit `name: "Dayclear – Schule einfach im Griff"`, `short_name: "Dayclear"`, `description`, `theme_color: "#060708"`, `background_color: "#060708"`, `display: "standalone"`, `start_url: "/daily/app/"`, `scope: "/daily/app/"`, `id: "/daily/app/"`, `lang: "de"` und Icon 48/192/512/1024/maskable 512. App-Seitentitel und `apple-mobile-web-app-title` „Dayclear“ passen dazu.
- **Startfarben:** App und Manifest `#060708`; die helle öffentliche Startseite, Start und 404 nutzen `#f4f2ed` passend zu ihrem Seitenhintergrund.

## 5. 404 und interne Links

- `public/404.html` ist 6,7 KB groß, ohne Skript und ohne externe Abhängigkeiten, `noindex,nofollow`, mit `Seite nicht gefunden | Dayclear`, der Überschrift „Diese Seite gibt es nicht.“ und den Schaltflächen „App öffnen“ (`/daily/app/`), „Zur Startseite“ (`/daily/`) und „Mehr zu Dayclear“ (`/daily/start/`) sowie dem Link zur Rechtliches-Übersicht und den vier Rechtsseiten im Fuß.
- **Live:** Eine fehlende Adresse unter `/daily/` liefert **HTTP 404** und genau diese Seite (`.dc-tmp/live38.mjs`: `/daily/r38-gibt-es-nicht-xyz/` → 404, 6.717 Zeichen, Überschrift und drei Wege gefunden); auch mobil 390 px ohne Überlauf. `/daily/404.html` ist direkt mit 200 erreichbar.
- **Interne Links:** 17 Ziele auf Startseite, 404, Start und Rechtliches lokal erreichbar (keine 4xx/5xx); 17 Icon-/OG-Dateien liefern echte Bilder; auf der Live-Startseite sind alle internen Links erreichbar. Keine Weiterleitungen ins Leere, kein toter Anker, kein `href="#"`.
- **Hinweis lokal:** Der laufende Vorschau-Server hat eine SPA-Auffangregel und beantwortet unbekannte Pfade mit der Startseite und HTTP 200; die 404-Seite liegt lokal unter `/daily/404.html`. Auf GitHub Pages greift die echte 404-Behandlung (oben live geprüft).

## 6. Tempo ehrlich gemessen

**Methode:** `.dc-tmp/r38-perf.mjs` startet einen eigenen lokalen Server mit Gzip (Level 6, `no-store`) über `dist/` und misst mit Playwright-Chromium jeweils einen Lauf: **Handy-Netz** = 390 × 844, DPR 2, 4× CPU-Bremse, 1,6 Mbit/s Download, 750 kbit/s Upload, 150 ms Latenz (langsame Verbindung); **Desktop** = 1280 × 900 ohne Drosselung. Angegeben sind FCP / LCP / load in ms, Anzahl Anfragen und Transfergröße (gzip). Vorher = R37-Build, Nachher = R38-Build. Das ist eine kontrollierte Einzelmessung, kein Lighthouse-Feldtest; kleine Abweichungen von wenigen Millisekunden sind Messrauschen.

| Adresse | Messung | Vorher (R37) | Nachher (R38) |
| --- | --- | --- | --- |
| `/daily/` | Handy-Netz FCP / LCP / load | 840 / 1448 / 1641 ms | **452 / 612 / 595 ms** |
| `/daily/` | Handy-Anfragen / Transfer | 13 / 172,8 KiB | **3 / 43,5 KiB** |
| `/daily/` | Desktop FCP / LCP / load; Anfragen / Transfer | 40 / 128 / 83 ms; 13 / 172,8 KiB | **56 / 56 / 44 ms; 3 / 43,5 KiB** |
| `/daily/start/` | Handy-Netz FCP / LCP / load; Anfragen / Transfer | 688 / 704 / 677 ms; 5 / 65,9 KiB | 680 / 696 / 679 ms; 5 / 66,3 KiB |
| `/daily/start/` | Desktop FCP / LCP / load; Anfragen / Transfer | 72 / 72 / 16 ms; 8 / 140,8 KiB | 76 / 76 / 63 ms; 8 / 141,2 KiB |
| `/daily/app/` | Handy-Netz FCP / LCP / load; Anfragen / Transfer | 1116 / 1448 / 1300 ms; 7 / 151,5 KiB | 1140 / 1452 / 1345 ms; 7 / 151,9 KiB |
| `/daily/app/` | Desktop FCP / LCP / load; Anfragen / Transfer | 48 / 84 / 57 ms; 7 / 151,5 KiB | 88 / 88 / 52 ms; 7 / 151,9 KiB |

- **Was sich wirklich verbessert hat:** Die Adresse `/daily/` war vorher die alte Tagesklar-Wurzel (13 Anfragen, 172,8 KiB, LCP 1448 ms mobil) und ist jetzt die neue öffentliche Dayclear-Startseite (3 Anfragen, 43,5 KiB, LCP 612 ms mobil; –75 % Transfer, –58 % LCP). Start bleibt praktisch gleich (dieselbe Seite, nur Meta/JSON-LD dazu). Die App wird beim ersten Öffnen nicht schneller: Der Startpfad ist unverändert (7 Anfragen, ~152 KiB); die Verbesserung liegt im Offline-Cache, der beim ersten Besuch installiert wird. Die Desktop-Abweichung bei der App (LCP 84 → 88 ms) ist Rauschen, keine behauptete Beschleunigung.
- **Was beim ersten Öffnen geladen wird (nachher):**
  - Startseite mobil: 3 Anfragen, 43,5 KiB – HTML (~4,2 KiB), Favicon 32 (1,2 KiB), Screenshot `start/assets/app-heute.webp` (38,1 KiB).
  - App mobil: 7 Anfragen, 151,9 KiB – HTML (1,9 KiB), `app/boot.css` (1,2 KiB), Manrope-Schrift (24,3 KiB), `app/assets/index-uEEX0c8a.js` (69,8 KiB gzip / 213,0 KiB roh), `app/assets/index-BYQfYPls.css` (51,5 KiB gzip / 310,0 KiB roh), `registerSW.js` (0,4 KiB), `publicMotion` (2,9 KiB); zusammen 561,2 KiB dekodiert. Kein `libheif`, kein PDF-Worker, kein OCR, kein `LearnTrainer`, kein `jsQR` beim ersten Öffnen.
  - Start: 5 Anfragen, 66,3 KiB mobil (Desktop 8 Anfragen, 141,2 KiB).
- **Service-Worker-Cache (Precache):** vorher **159 Einträge, 7,42 MiB (7.779.834 B)**; nachher **155 Einträge, 2,12 MiB (2.223.627 B)** = **–5,56 MiB / –71,4 %**. Der Build meldet 155 Einträge / 2169,85 KiB. Aus dem Precache entfernt: `libheif-js` (3.178.307 B roh), `pdf.worker.min-*.mjs` (1.271.915 B), `pdf` (444.099 B), `LearnTrainer` (334.412 B), `lazy-*.css` (214.849 B), `jsQR` (129.934 B). Diese Dateien werden nur bei Bedarf geladen; die neuen Regeln cachen ausschließlich eigene `/daily/app/assets/*.(js|mjs|css)` per `CacheFirst` nach Online-Nutzung. OCR bleibt ungecacht.
- **Größte Dateien im Build danach (roh, `dist/app/assets/`):** `libheif-js-C3fORh5A.js` 3.178.307 B (nur bei HEIC-Bildern), `pdf.worker.min-CIqJB0yW.mjs` 1.271.915 B (nur bei PDF-Import), `pdf-C29Kh7HW.js` 444.099 B, `LearnTrainer-CocDevtM.js` 334.412 B (nur im Prüfungstrainer), `index-BYQfYPls.css` 317.396 B, `index-uEEX0c8a.js` 218.142 B, `lazy-Cd44YmL9.css` 214.849 B, `jsQR-CrEJEFfx.js` 129.934 B (nur QR-Import), `publicBrowserAi-If1gOy8j.js` 87.049 B, `learn-eHdYQJCE.css` 63.860 B. Die größten Brocken sind damit aus dem Startpfad und aus dem Precache heraus.
- **Offline bleibt funktioniert:** Der Offline-Test öffnet den Prüfungstrainer einmal online (dabei wird `LearnTrainer` per Runtime-Cache gehalten) und lädt die App danach offline neu; 157 Cache-Einträge, 19/19 Prüfungen grün.

## 7. Prüfungen und Ergebnis

| Prüfung | Umfang | Ergebnis |
| --- | --- | --- |
| `npm test` | 643 Tests, davon 5 neue in `round38.test.mjs` | **643/643 bestanden, 0 Fehler** (7,5 s) |
| Runde-38-Tests | Meta/OG/Twitter je Seite, Sitemap/robots/JSON-LD/FAQ, Icons/Manifest, 404/Links | **5/5 bestanden** |
| Öffentliche Browserprüfung (`r38-public.mjs`) | 9 Seiten × Desktop 1280 + Mobil 390: Meta, Canonical, OG/Twitter, Überlauf, Konsole; axe auf 9 Seiten; JSON-LD; 17 Linkziele; 17 Icon-/OG-Dateien; Manifest; 404; Teilen-Mocks; Screenshots | **148/148 Prüfungen, 0 Fehler**: 0 axe-/Kontrastverstöße, 0 px Überlauf, 0 Konsolenfehler, 17/17 Linkziele, 17/17 Icon-/OG-Dateien |
| App-Browser-Regression (`r38-browser.mjs`, Chromium) | Desktop dunkel/hell 1280×900, Tablet 820×1180, Mobil 390×844 und 320×640, Tastatur; axe, Kontrast, Überlauf | **151/151 Prüfungen, 0 Fehler**: 0 axe-Verstöße, 0 Kontrastfunde, 0 px Überlauf, 0 Konsolenfehler |
| Druck (`r38-print.mjs`, Chromium) | A4-Druckbild mit geöffneter Vorschau, Klasse 5 Mathematik, 20 Aufgaben | **14/14 Prüfungen, 0 Fehler**; PDF 4 Seiten, 1.960.788 B (`docs/screenshots/round38/print/chromium/uebungsbestand.pdf`) |
| Offline (`r38-offline.mjs`, Chromium) | Service Worker, Cache, Offline-Neuladen, Filter, Simulation | **19/19 Prüfungen, 0 Fehler**, 157 Cache-Einträge (155 Precache + 2 Runtime) |
| Live-Probe (`live38.mjs`) | 8 Seiten Meta/Canonical/OG, JSON-LD, robots, Sitemap + Ziele, 404-Status, OG-Bild, 16 Icons, Manifest, Browser Desktop/Mobil/Tablet (820), App, 404 | **71/71 Prüfungen, 0 Fehler, 0 Konsolenfehler**; 404 liefert HTTP 404; OG-Bild 1200×630; 6 Live-Bilder |
| Live-Hashes (`live38-hash.mjs`) | 192 Dateien in `dist/` gegen live | **191 bytegleich, 0 Fehler**; 1 Abweichung nur in der Precache-Reihenfolge (`app/sw.js`, gleiche Menge 155/155) |
| Screenshots | `docs/screenshots/round38/` | **44 Dateien**: Startseite Desktop/Vollseite/Tablet/Mobil, Start Desktop/Mobil, App, Rechtliches (5), 404 Desktop/Tablet/Mobil, Teilen-Vorschau WhatsApp/X, OG-Bild, Icon-Größen, App-Regression (14), Druck (PNG+PDF), Offline (2), Live (6) |
| `app/src/App.jsx` | Zeilenlimit | unverändert **1190 Zeilen** (< 1200) |
| Build (`npm run build:web`, dann `split-dayclear-css.mjs`, `npm run build:app`) | Workspace und Klon | Exit 0; `app/assets/index-uEEX0c8a.js` 218.142 B, `app/assets/index-BYQfYPls.css` 317.396 B, `app/sw.js` 9.808 B, **155 Precache-Einträge (2169,85 KiB)**; `dist/index.html` = neue Startseite |

**Screenshots (Auswahl):** `01-startseite-desktop.png`, `01-startseite-desktop-full.png`, `09-startseite-tablet-820.png`, `13-startseite-mobil-390.png`, `02-start-desktop.png`, `14-start-mobil-390.png`, `03-app-desktop.png`, `04-rechtliches-uebersicht.png` bis `08-rechtliches-widerruf.png`, `10-404-desktop.png`, `11-404-mobil-390.png`, `12-404-tablet-820.png`, `20-teilen-vorschau-whatsapp.png`, `21-teilen-vorschau-x.png`, `22-og-bild-1200x630.jpg`, `23-icons-groessen.png`, `offline/`, `print/chromium/` und `live/live-01-startseite-desktop.png` bis `live-06-404-mobil-390.png`.

## 8. Befunde und Fixes in dieser Runde

| Befund | Fix | Beleg |
| --- | --- | --- |
| Beim Sichtprüfen wirkte das Etikett „Fehler 404“ auf der neuen 404-Seite zu technisch für eine freundliche Seite. | Etikett auf „Seite nicht gefunden“ geändert; Überschrift, Text und drei Wege bleiben. | 404-Screenshots lokal und live; `round38.test.mjs`; Live-Probe 404. |
| Beim Prüfen der Precache-Liste fiel eine zusätzliche `.js`-Kopie des PDF-Workers auf; das Ausschlussmuster erfasste nur `.mjs`. | `assets/pdf.worker.min-*.js` zusätzlich in `globIgnores`; R38-Test prüft das Muster. | `app/vite.config.js`; Precache 155 Einträge / 2169,85 KiB; Live-Hash `app/sw.js` 155/155. |
| Die alte Wurzel `/daily/` war noch die private Tagesklar-Seite (13 Anfragen, 172,8 KiB, LCP 1448 ms mobil). | Neuer öffentlicher Web-Build schreibt die ruhige Dayclear-Startseite nach `dist/index.html`; private Builds bleiben unberührt. | Tempo-Tabelle; `npm run build:web`; Live-Titel „Dayclear – Schule einfach im Griff“. |
| Bestehende Tests erzwangen alte Annahmen: R12 (0 `<script>`, alte robots-/Sitemap-Regeln, 20-KiB-Budget, altes Icon), `legal` (absolute URLs pauschal verboten), `localOcr` (`runtimeCaching: []`), R37 (nur alte Landing-Links). | Tests auf die neue öffentliche Struktur umgestellt, Prüfabsicht erhalten: R12 erlaubt JSON-LD und prüft neue robots-/Sitemap-Regeln sowie 26-KiB-Budget; `legal` erlaubt nur eigene Kanonisch-/OG-Adressen und prüft `<a href>`; `localOcr` prüft den auf eigene App-Assets begrenzten Runtime-Cache; R37 prüft die neuen `/daily/`-Icon-Links. | `npm test` 643/643; R38 5/5; `legal.test.mjs`, `round12.test.mjs`, `localOcr.test.mjs`, `round37.test.mjs`. |
| In der App-Seite steht fast kein sichtbarer Text im HTML (SPA) und `<html>` trägt Attribute; der erste R38-Testentwurf war hier zu streng. | Sichttext-Prüfung gilt für die statischen Seiten; Sprachprüfung akzeptiert Attribute; Manifest-Beschreibung ohne Zeilenumbruch-Annahme. | `round38.test.mjs` 5/5. |

## 9. Offene Punkte (bewusst nicht geändert)

- **robots.txt am Ursprung / Sitemap einreichen:** `/daily/robots.txt` ist die geforderte Datei unter `/daily/` (HTTP 200), aber der Ursprung `https://phil089669.github.io/robots.txt` ist 404 und liegt außerhalb dieses Projekt-Repos. Google und Bing lesen Robots-Regeln nur am Ursprung; deshalb die Sitemap `https://phil089669.github.io/daily/sitemap.xml` in der Google Search Console und in den Bing Webmaster Tools einreichen. Die 404-Seite trägt zusätzlich `noindex,nofollow`; die OCR-Dateien sind keine HTML-Seiten. Falls Dayclear später unter einer eigenen Domain oder als Root-Seite läuft, kann dort eine Root-`robots.txt` mit denselben Regeln liegen.
- **Instagram/TikTok:** Keine Link-Karten in normalen Beiträgen; OG/Twitter decken WhatsApp, X, iMessage und andere Crawler ab. Die Vorschaubilder sind Mocks aus echten Meta-Daten und dem echten OG-Bild, keine Screenshots der jeweiligen Apps.
- **Rechtstexte:** Die Platzhalter „– bitte ergänzen –“ in Impressum, Datenschutz, AGB und Widerruf (Name, Anschrift, E-Mail) sind rechtliche Angaben und bleiben unangetastet. Sie müssen vor dem öffentlichen Start mit echten Angaben gefüllt werden; `legal.test.mjs` prüft weiter, dass die Seiten vorhanden und ehrlich sind.
- **Strukturierte Daten der App:** Die CSP der App blockiert Inline-JSON-LD; `WebApplication` und `FAQPage` stehen deshalb auf Startseite und Start, die App ist über `WebApplication.url` verlinkt.
- **Lokaler Vorschau-Server:** Er hat eine SPA-Auffangregel (unbekannte Pfade → Startseite, HTTP 200) und bleibt unverändert laufen; die echte 404-Antwort mit HTTP 404 ist live geprüft, die 404-Seite lokal unter `/daily/404.html`.
- **Messgrenzen:** Eine Einzelmessung je Profil mit gedrosseltem Chromium, kein Feldtest und kein Lighthouse; die App-Verbesserung ist der Offline-Cache, nicht die Startzeit. Die private Tagesklar-Variante bleibt unverändert.

## 10. Deployment und Live-Nachweis

- **Code-Commit:** `a545c7d` („Achtunddreißigster Durchgang: Teilen, Suche, Icons, 404 und Tempo“) auf `main`; 78 Dateien, 1.856 Einfügungen, 98 Löschungen.
- **GitHub Actions:** Lauf [51833919558](https://github.com/Phil089669/daily/actions/runs/51833919558) zu `a545c7dfa3a5225a684ebf5faf13eb7bf79ff7c0`: **success** (build in 1m1s mit `npm test`, `npm run build:web`, `npm run build:app`, Pages-Upload; deploy in 8s).
- **Live-Probe (`.dc-tmp/live38.mjs`, 71/71, 0 Fehler, 0 Konsolenfehler):**
  - Acht Seiten mit HTTP 200, eindeutigen Titeln und Beschreibungen, korrekter kanonischer Adresse und vollständigen OG-/Twitter-Angaben; OG-Bild live als JPEG 1200×630 mit 57.484 B.
  - Startseite: JSON-LD `WebSite` + `WebApplication` (Name, URL `/daily/app/`, Preis 0); Start: `FAQPage` mit 7 Fragen = 7 sichtbare FAQ, dazu `WebApplication`; robots.txt und Sitemap.xml mit 8 Zielen, alle Ziele HTTP 200.
  - Fehlende Adresse `/daily/r38-gibt-es-nicht-xyz/`: **HTTP 404**, Seite „Seite nicht gefunden | Dayclear“, `noindex,nofollow`, Links zu App, Startseite und Start; Desktop, Tablet 820 und Mobil 390 px ohne Überlauf.
  - Manifest live: Name, Kurzname, Farben `#060708`, Start/Scope `/daily/app/`, Icons 48/192/512/1024/maskable; 16 Icon-Dateien mit echten PNG-/ICO-Größen; App mit Titel, Canonical und theme-color.
  - Browser live: Startseite Desktop/Mobil/Tablet 820 ohne Überlauf, alle internen Links erreichbar; Start 7 FAQ sichtbar = JSON-LD; App mit Seed dunkel ohne Überlauf; 404 Desktop/Tablet 820/Mobil.
  - **robots.txt:** `/daily/robots.txt` liefert live 200 mit den erwarteten Regeln; `/robots.txt` am Ursprung liefert live 404 (Protokollgrenze, siehe Abschnitte 3 und 9).
  - **Live-Bilder:** `docs/screenshots/round38/live/live-01-startseite-desktop.png`, `live-02-startseite-mobil-390.png`, `live-03-start.png`, `live-04-app.png`, `live-05-404-desktop.png`, `live-06-404-mobil-390.png`.
- **Live-Hashes (`.dc-tmp/live38-hash.mjs`, `.dc-tmp/live38-hashes.log`):** 192 Dateien geprüft, **191 bytegleich, 0 Fehler**; 1 Abweichung nur in der Precache-Reihenfolge von `app/sw.js` (155/155 gleiche Mengen, `setsEqual=true`). `index.html`, `start/index.html`, `app/index.html`, `app/assets/index-uEEX0c8a.js`, `app/assets/index-BYQfYPls.css` und `app/sw.js` sind live bestätigt.
- **Lokale Vorschau:** Der Vorschau-Server `http://127.0.0.1:4175/daily/` läuft weiter und liefert den R38-Build: `/daily/` neue Startseite, `/daily/app/` neue App (`assets/index-uEEX0c8a.js`), `/daily/404.html` die 404-Seite; der Server wurde nicht beendet.
- **Nachzug (Tests und Bericht):** `server/tests/localOcr.test.mjs` prüft jetzt genau eine Runtime-Cache-Regel und schließt fremde URLs im Block aus; die Live-Probe wurde um je eine Tablet-820-Prüfung für Startseite und 404 erweitert (71/71) und der robots-Hinweis sowie die Protokollgrenze in den Bericht aufgenommen. Am ausgelieferten Build ändert das nichts; die Live-Hashes nach `a545c7d` bleiben gültig.
- **Doku-Nachzug:** Dieser Bericht, die Live-Bilder und die Screenshots unter `docs/screenshots/round38/` liegen im anschließenden Doku-Commit auf `main`.
