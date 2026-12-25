# Runde 26 – Bewegungsbericht, Messwerte und Prüfnachweis

**Prüfgerät:** Windows, lokaler Build (`http://127.0.0.1:4175/daily/app/`), Playwright mit Chromium, Firefox und WebKit; Messung von R25 gegen R26 auf derselben Maschine. Stand der Prüfung: 25.12.2026.

## Inhalt

1. Was neu ist
2. Vorher/Nachher-Messung (A/B, 9 Paare)
3. Prüfläufe
4. Geprüfte Übergänge im Detail
5. Screenshots, PDFs und WebM-Aufnahmen
6. Deploy und Live-Nachweis

## 1. Was neu ist

- **Kurze, weiche Bewegung (max. 260 ms):** Seitenwechsel 260 ms, Karten 190 ms mit Staffel 24/48 ms (Ende max. 238 ms), Dialog 200 ms, Popover 160 ms, Toasts 200 ms, Intro 240 ms, Fortschritt 240 ms (Closure-Ring 260 ms), neue Aufgabe 220 ms, Abhaken 180 ms, Zahlen 240 ms. Alles mit `cubic-bezier(0.22, 0.8, 0.24, 1)`.
- **Zahlen zählen hoch:** Kennzahlen in „Wöchentlich“, Ringmitte und Kacheln zählen beim Erscheinen (auch offscreen per `IntersectionObserver`) bis zum exakten Endwert; höchstens 4 gleichzeitig; deutsche Pluralform bleibt korrekt („1 Tag“).
- **Abhaken sichtbar:** Häkchen zeichnet sich 180 ms, bevor die Aufgabe als erledigt gebucht wird; danach wandert sie nach „Erledigt“.
- **Einschieben:** Neue Aufgabenzeilen schieben sich in 220 ms auf ihre Höhe (WAAPI + CSS), höchstens 3 gleichzeitig.
- **Ruhig bei wenig Leistung:** App-Schalter „Bewegung reduzieren“, System `prefers-reduced-motion` und Low-Power-Erkennung (`hardwareConcurrency ≤ 2`, `deviceMemory ≤ 2`, `saveData`, `2g`/`slow-2g`) stoppen Zählungen, Verzögerungen und Deko-Animationen; Low-Power behält nur einen 140-ms-Stage-Fade.
- **Tempo:** Kein Stage-Effekt beim ersten Bild, Zugriffsprüfung per `useMemo` nur einmal, Tagesblick per `useMemo` je Minute, Einstellungs-Vorladen erst 2,2 s nach Start, Manrope-latin-Schrift per Preload im Head vor dem Startskript.
- **Premium-Details:** Einheitliche Linie/Ecke/Schatten für Karten, Listen, Kacheln und „Heute“-Kern; globale Fokusringe (dunkel 18,76:1, hell 11,37:1, hoher Kontrast 3 px); 320-px-Regeln für Abstände, Umbruch, Löschen-Knopf, Ein-Spalten-Wochenraster und Dialoge.
- **Auch bestehende Übergänge ≤ 260 ms:** `.view` animiert nicht mehr doppelt (vorher 300 ms), die Dock-Linse gleitet in 220 ms (Low-Power 140 ms), der Schalter-Daumen in 200 ms. Umschalten auf „Bewegung reduzieren“ stoppt laufende Zählungen, Einschübe und wartendes Abhaken sofort; System-Reduzierung schaltet alle Animationen und Transitionen ab.

## 2. Vorher/Nachher-Messung (A/B, 9 Paare)

**Aufbau:** Chromium **1366 × 900**; R25 aus einem eigenen, frisch gebauten Arbeitsbaum des R25-Commits `6ad912e` (Port 4186), R26 aus dem finalen Build (Port 4175). 9 abwechselnde Paare, Cache aus, Service Worker blockiert, Seed 20; Messpunkte: Paint-/LCP-/Longtask-Observer, `performance.mark('dayclear:ready')` und ein rAF-Tracker für „sichtbar fertig“ (Opacity ≥ 0,999 und Transform der Vorfahren zur Ruhe). Zusätzlich derselbe Lauf mit 4×-CPU-Drosselung über das DevTools-Protokoll. Angegeben sind Mediane der 9 Läufe je Variante; Rohwerte lokal in `.dc-tmp/r26-ab.json`.

### Ohne Drosselung

| Messwert | R25 | R26 | Änderung |
| --- | ---: | ---: | ---: |
| FCP | 160 ms | **152 ms** | −8 ms (−5 %) |
| LCP (größter sichtbarer Inhalt) | 172 ms | **160 ms** | −12 ms (−7 %) |
| Sichtbar fertig (Opacity/Transform zur Ruhe) | 394,6 ms | **112,8 ms** | −281,8 ms (−71 %) |
| Inhalt im DOM sichtbar (`topRendered`) | 117,7 ms | **108,8 ms** | −8,9 ms (−8 %) |
| App bereit (`dayclear:ready`) | 128,5 ms | **123,1 ms** | −5,4 ms (−4 %) |
| Start-TBT bis bereit | 40 ms | **25 ms** | −15 ms (−38 %) |
| Längster Long Task | 90 ms | **75 ms** | −15 ms (−17 %) |
| CLS | 0 | **0** | 0 |

Gepaarte Mediane: „sichtbar fertig“ −291 ms (R26 in 9/9 Paaren schneller), LCP −24 ms (7/9), FCP −24 ms (7/9), `topRendered` −16 ms (8/9), App bereit −15 ms (7/9), Start-TBT −18 ms (9/9).

### Mit 4×-CPU-Drosselung

| Messwert | R25 | R26 | Änderung |
| --- | ---: | ---: | ---: |
| FCP | 644 ms | **564 ms** | −80 ms (−12 %) |
| LCP | 652 ms | **584 ms** | −68 ms (−10 %) |
| Sichtbar fertig (Opacity/Transform zur Ruhe) | 951,7 ms | **519,0 ms** | −432,7 ms (−45 %) |
| Inhalt im DOM sichtbar (`topRendered`) | 565,5 ms | **498,5 ms** | −67,0 ms (−12 %) |
| App bereit | 790,5 ms | **569,9 ms** | −220,6 ms (−28 %) |
| Start-TBT | 549 ms | **376 ms** | −173 ms (−32 %) |
| TBT gesamt (Ladebeginn bis 1,4 s nach `ready`) | 563 ms | **378 ms** | −185 ms (−33 %) |
| Längster Long Task | 517 ms | **426 ms** | −91 ms (−18 %) |
| CLS | 0 | **0** | 0 |

Gepaarte Mediane CPU4: „sichtbar fertig“ −398 ms (9/9), LCP −72 ms (9/9), FCP −52 ms (7/9), `topRendered` −72 ms (9/9), App bereit −212 ms (9/9), Start-TBT −164 ms (9/9), TBT gesamt −164 ms (9/9).

**Ehrliche Einordnung:** Der größte Gewinn ist die erste Anzeige selbst: R25 blendet die Seite erst per 260-ms-Stage-Effekt ein (vollständig sichtbar nach 394,6 ms), R26 zeigt sie sofort (112,8 ms, −71 %; mit 4×-Drosselung 951,7 → 519,0 ms, −45 %). LCP, FCP, App bereit und TBT verbessern sich moderater (LCP −7 bis −10 %, App bereit −4 bis −28 %, Start-TBT −32 bis −38 %). Die Bündel wurden nicht kleiner: App-JS 70.222 → 70.387 Bytes gzip (+165 B), App-CSS 43.343 → 44.866 Bytes gzip (+1.523 B), dazu 2.662 Bytes gzip Motion-Chunk nach dem ersten Bild; die 24,5-KB-Schrift wurde vorher ohnehin geladen, jetzt nur per Preload früher. Der Gewinn kommt aus dem entfernten Stage-/View-Starteffekt, der vorgeladenen Schrift, der späten Hintergrundarbeit und den vermiedenen Doppelberechnungen. Alle 18 Messläufe hatten CLS 0 (keine Layoutsprünge).

## 3. Prüfläufe

| Lauf | Umfang | Ergebnis |
| --- | --- | --- |
| `npm test` | 523 Tests, davon 9 neue in `round26.test.mjs` | **523/523 bestanden**, 0 Fehler |
| Motion Chromium (`r26-motion.mjs chromium`) | 47 Prüfungen, 28 Screenshots | **47/47**, 0 App-Fehler, 0 Überläufe |
| Motion Firefox (`r26-motion.mjs firefox`) | 47 Prüfungen, 28 Screenshots | **47/47**, 0 App-Fehler, 0 Überläufe |
| Motion WebKit (`r26-motion.mjs webkit`) | 47 Prüfungen, 28 Screenshots | **47/47**, 0 App-Fehler, 0 Überläufe; Testwerkzeug-CSP `harnessCsp: 28` wie R25 getrennt |
| Browser Chromium (`r26-browsers.mjs`) | 71 Prüfungen, 13 Ansichten | **71/71**, 0 App-Fehler, 0 Kontrastfunde, 0 Überläufe; `harnessNetwork: 5` erwartet |
| Browser Firefox (`r26-browsers.mjs`) | 71 Prüfungen, 13 Ansichten | **71/71**, 0 App-Fehler, 0 Kontrastfunde, 0 Überläufe |
| Browser WebKit (`r26-browsers.mjs`) | 70 Prüfungen, 13 Ansichten | **70/70**, 0 App-Fehler, 0 Kontrastfunde, 0 Überläufe; `harnessCsp: 12`, `harnessNetwork: 3` getrennt |
| Kontrast/Tablet (`r26-contrast.mjs`) | 4 Checks, 28 Kontrast-Ansichten, 6 Tablet-Ansichten | **34 Ansichten**, 0 Kontrastfunde, 0 Fehler, 0 Überläufe |
| Offline (`r26-offline.mjs`) | 19 Prüfungen je Browser | **Chromium 19/19, Firefox 19/19, WebKit 19/19**; `netErrors` 2/1/2 erwartet; WebKit `harnessCsp: 6` |
| Druck (`r26-print.mjs`) | Chromium 28, Firefox 34, WebKit 25 Prüfungen | **28/28, 34/34, 25/25**, 0 Fehler; WebKit `harnessCsp: 3` |
| Zusatzprüfung (`r26-audit-check.mjs`) | 7 Laufzeitprüfungen (Dock-Linse, View, Umschalten während Zählung/Abhaken, Low-Power, System) | **7/7 bestanden**, 0 Fehler |
| PDF-Nachprüfung (`r26-pdf.py`) | 9 PDFs (3 je Engine) | **9/9 bestanden**, `FAILURES: keine` |
| Übergänge (`r26-transitions.mjs`) | Playwright-Video, dunkel und hell | **2 WebM**, VP9, 25 fps, ca. 6 s, 1,77 MB und 1,76 MB |
| Live (`live26.mjs`, `live26-hash.mjs`) | Landing, Seed-App, R26-Motion und 320 px gegen `https://phil089669.github.io/daily/` | **bestanden**, 0 Konsolen-/Seitenfehler, 0 Fremd-Requests im App-Kontext; 247 Live-Dateien: 245 bytegleich, 2 Service Worker nur in der Reihenfolge anders (`setsEqual=true`), 0 Fehler; 10 Live-PNG |

Der Kontrastscanner prüft Text und Icons gegen den effektiven Hintergrund (inklusive Verlaufsecken) mit WCAG-Schwellen 4,5:1 für Text und 3:1 für große Schrift/Icons.

## 4. Geprüfte Übergänge im Detail

- **Start:** erste Stage ohne Animation (`dc-stage--`), Karten `animation-name: none`; Seitenwechsel danach Stage 0,26 s `cubic-bezier(0.22, 0.8, 0.24, 1)`, Karten 0,19 s + Staffel max. 0,238 s.
- **Zahlen:** Weekly-Zählung mit Zwischenwerten (z. B. 0 → 1 → 2 → 3, „1 Tag“) und exaktem Endwert; Ring-Zählung (z. B. 0 % → 2 % → 12 % → 50 %), `data-dc-counted="1"`, höchstens 4 gleichzeitig.
- **Aufgabe:** Einschub 0,22 s + Statistik; Abhaken sichtbar 0,18 s/0,17 s (Kasten `dc-r26-check-pop`, Hakenstrich `dc-r26-check-draw`), danach verschwindet die Zeile aus „Offen“ und steht abgehakt in „Erledigt“.
- **Dialog/Popover/Toast:** Dialog 0,2 s, Backdrop 0,18 s, Popover 0,16 s, Toasts 0,2 s; Fokusringe dunkel 18,76:1, hell 11,37:1, Check 14,45:1.
- **Reduziert:** System `prefers-reduced-motion` (keine Animationen, keine Zählung, keine Verzögerung, Transitions 1e-06 s), App-Schalter an/aus (`data-dc-motion=reduce`, `stats.mode=reduce`), Low-Power (`hardwareConcurrency=2`: nur Stage-Fade 0,14 s, Karten `none`, `countUps: 0`, `inserts: 0`, `checkDelays: 0`).
- **320 px:** Heute, Aufgaben, Wöchentlich, Stundenplan, Einstellungen, Dialog und Datums-Popover in dunkel und hell ohne Dokument-Überlauf und ohne abgeschnittene Elemente.

## 5. Screenshots, PDFs und WebM-Aufnahmen

- `motion/`: **84 PNG** (28 je Engine: Start dunkel/hell, Aufgaben, Einschub, Abhaken, „Erledigt“, Wöchentlich mit Zählung, Dialog, Popover, 320-px-Ansichten, reduziert, Low-Power, Fokusringe u. a.).
- `chromium/`, `firefox/`, `webkit/`: je **13 PNG** aus den Browserläufen.
- `contrast/`: **28 PNG** (hell, dunkel, hoher Kontrast hell/dunkel); `tablet/`: **6 PNG** (820 × 1180 und 1180 × 820).
- `offline/`: **18 PNG** (6 je Browser); `print/`: **9 PDFs** und **18 PNG** (Druckbild und gerenderte Seite je Engine und Plan).
- `transitions/`: **2 WebM** – `round26-uebergaenge-dunkel.webm` (1.692.121 Bytes) und `round26-uebergaenge-hell.webm` (1.789.421 Bytes), echte Playwright-Aufnahmen (1280 × 720, 25 fps) mit Weekly-Zählung, Dialog, Aufgaben-Einschub, Abhaken und Heute.
- `live/`: **10 PNG** nach dem Deploy (`live-start.png`, `live-start-plans.png`, `live-start-faq.png`, `live-plans.png`, `live-waitlist.png`, `live-wishes.png`, `live-keytest.png`, `live-motion-weekly.png`, `live-reduce.png`, `live-320.png`).
- Zusammen **203 PNG, 9 PDFs und 2 WebM** unter `docs/screenshots/round26/`.

## 6. Deploy und Live-Nachweis

- **Commits auf `main`:** **`0623468`** (R26-Grundstand, 215 Dateien; Lauf **`51719543498`**, success), **`1dd6fb9`** (Doku-Nachzug mit Live-Werten und Live-PNGs, 12 Dateien; Lauf **`51720344261`**, success), finaler Code-Commit **`433a1c8`** „Sechsundzwanzigster Durchgang: Dock-Linse, View und laufende Effekte auf R26-Tempo bringen“ (90 Dateien, 169 Einfügungen, 73 Löschungen; Lauf **`51723669831`**: `npm ci`, `npm test` 523/523, `npm run build:web`, `npm run build:app`, Pages-Upload und Deploy – **completed success**).
- **Live-Hashes (nach `433a1c8`):** 247 Dateien aus dem vollständigen lokalen Build gegen `https://phil089669.github.io/daily/` geladen: **245 bytegleich, 0 Fehler**, 2 Service Worker nur in der Precache-Reihenfolge anders (`sw.js` 65/65, `app/sw.js` 153/153, `setsEqual=true`). App-Index `5b84919…`, `app/assets/index-BLUcF3ai.js` `88d1083…`, `app/assets/index-CgMx0BxG.css` `f0408ec…`, `app/assets/publicMotion-nCy1kAWN.js` `b23508b…`, Root-Index `488800e…`, `assets/index-DbXoomoe.js` `ceebe9e…`, `assets/index-DTzeuQjU.css` `dd7c9de…`, `start/index.html` `3d6f81a…`. Der Schrift-Preload steht live im App-Index und ist bytegleich.
- **Live-Probe (Chromium gegen `https://phil089669.github.io/daily/`, `.dc-tmp/live26.mjs`, `.dc-tmp/live26-probe.json`, nach `433a1c8`):** **0 Konsolenfehler, 0 Seitenfehler, 0 Fremd-Requests** im App-Kontext. Landing: 5 Plankarten, Free-Hinweis, „noch nicht buchbar“, 0 Kaufbuttons, FAQ Warteliste/Daten mit Cloudflare-Worker, `community.json` mit leerem `waitlistEndpoint`. Seed-App: 5 Pläne, 4 Status „Noch nicht buchbar – Bezahlung in Vorbereitung“, 0 Kaufbuttons; Warteliste `offline` ohne Sende-Knopf, Mail-Entwurf ohne Empfänger, Zwischenablage; Wunschkasten `offline` mit 2 Wünschen, Export `dayclear-wuensche-2026-12-25.txt` (457 Zeichen) ohne `@`; Selbsttest mit Kostenhinweis, Anleitung und Link, kein Schlüssel gespeichert, kein echter KI-Aufruf. **R26 live:** Schrift-Preload vorhanden; `data-dc-motion-ready="1"`, Modus `full`; erste Stage ohne Animation, erste Karte `animation-name: none`; „Wöchentlich“ mit `dc-r26-card-in` und echter Zählung (0 → 1 → 2, `countUps: 1`, Endtexte „2“, „0 Min.“, „0 von 7“, „1 Tag“, `data-dc-counted="1"`); Dialog `dc-r26-dialog-in` 0,2 s; App-Schalter „Bewegung reduzieren“ → `data-dc-motion="reduce"`, `mode: reduce`, Transition 0 s, danach keine Stage-/Kartenanimation und keine Zählung (`skipped: 4`); 320 px hell: Heute `overflow: 0` und 12 px Abstand, Wöchentlich `overflow: 0` mit einer Spalte. **10 Live-PNG** unter `live/`; zusammen **203 PNG, 9 PDFs, 2 WebM**.
- **Hinweis für Phil:** Der Service Worker aktualisiert sich beim nächsten Öffnen der Live-App selbst (`autoUpdate`, `cleanupOutdatedCaches`); wer die Seite direkt nach dem Deploy offen hatte, lädt einmal neu. Die Live-Werte in diesem Abschnitt und die erneuerten Live-PNG werden in einem eigenen Doku-Commit nachgeschoben und mit `gh run watch --exit-status` geprüft.
