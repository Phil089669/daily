# Runde 23 – Browser- und Kontrastbericht

**Prüfgerät:** Chromium (Playwright) auf Windows, 1280 × 900 (Desktop) und 390 × 844 (Mobil), helles Theme, lokaler Build (`http://127.0.0.1:4175/daily/app/` und `/daily/start/`).

## Prüfläufe

- **`.dc-tmp/r23-check.mjs`:** 78 Prüfungen, 0 Fehler, 0 Kontrastfunde, 0 horizontale Überläufe, 0 Konsolenfehler/Seitenfehler.
  - Intro: ein Schritt, „Starte direkt.“, optionale Aufgabe, Überspringen; Beispiel-Testlauf aufklappbar, klar als Beispiel/ohne Schlüssel/0 Aktionen gekennzeichnet, Hinweis auf eigenen Schlüssel; erster Task landet in der App; kein Budget/Schlüssel verbraucht, keine Gemini-Anfrage.
  - Einstellungen: KI-Tab mit Testlauf, „Schlüssel eintragen“ springt ins Schlüsselfeld; Kachel Wunschkasten; Wunsch anlegen (Kategorie), Anzeige, Kopieren über echte Zwischenablage, Mail-Entwurf ohne Empfängeradresse, Persistenz nach Neuladen, Entfernen; kein Netzwerkversand des Wunsches.
  - Aktives Unlimited (gespeicherter Zustand): Einstellungen und KI-Tab zeigen „Keine Monatsgrenze in der App“ und nicht „aufgebraucht“; ohne Schlüssel erscheint nur der Schlüsselhinweis, kein Kontingentfehler.
  - Pläne-Seite: fünf Karten, neue Preise, Unlimited-Karte und aufgeklappte Erklärung („Dayclear bezahlt keine KI“, „keine unbegrenzten Gratis-Aufrufe“, 8 Aufrufe/Tag).
  - Landing: fünf Pläne, neue Preise, Unlimited ehrlich erklärt, FAQ, keine Verläufe.
- **`.dc-tmp/r23-views.mjs after`:** 94 Views (Desktop + Mobil quer durch die App, inkl. Einstellungen, KI-Tabs, Suche, Prüfungssimulation, Rechtliches): 0 Kontrastfunde, 0 Fehler, 0 Überläufe.
- **Kontrastwert:** Der Scanner prüft Text und Icons gegen den effektiven Hintergrund (inkl. Verlaufsecken) mit WCAG-Schwellen 4,5:1 (Text) bzw. 3:1 (große Schrift/Icons).

## Screenshots

- `desktop/` und `mobile/`: 18 PNG je Größe aus dem R23-Lauf (Intro, Intro-Beispiel, Einstellungen-Übersicht, Wunschkasten leer/gefüllt, KI-Plan, KI-Beispiel, KI-Schlüssel, KI-Unlimited, Pläne, Pläne-Karten, Pläne-Erklärung, Landing, Landing-Pläne, Landing-FAQ).
- `regression/{desktop,mobile}/`: 94 PNG aus dem breiten Kontrastlauf (bestehende Ansichten, unverändert grün).

## Live-Nachweis (Deploy)

- Commit `57fdccb` auf `main`, GitHub-Actions-Lauf `51672412893` (Build und Deploy) erfolgreich.
- Live-Hashes: 240 Dateien geprüft, 238 MATCH, 0 Fehler, 2 ORDER-ONLY (beide Service-Worker mit gleicher Eintragsmenge 65/65 und 147/147).
- Live-Probe im echten Browser gegen `https://phil089669.github.io/daily/`: Landing mit 5 Plänen und neuen Preisen, Ein-Schritt-Intro mit Gratis-Testlauf, erster Task gespeichert, Unlimited „Keine Monatsgrenze in der App“, Wunschkasten mit Kopieren und Mail-Entwurf ohne Adresse, Testlauf ohne Gemini-Anfrage, Fokus auf dem Schlüsselfeld; 0 Konsolenfehler/Seitenfehler.
- `live/`: 10 PNG (`live-start`, `live-start-plans`, `live-start-faq`, `live-intro`, `live-intro-sample`, `live-nach-intro`, `live-wishes`, `live-unlimited`, `live-ai-sample`, `live-ai-key`), zusammen mit Desktop, Mobil und Regression 140 PNG unter `round23/`.

## Ergebnis

Die neuen Abläufe funktionieren im echten Browser, das helle Theme ist in den geprüften Ansichten kontraststark und ohne Überlauf. Nicht geprüft: echte KI-Antworten mit Schlüssel, echtes Bezahlverfahren, Firefox/WebKit, echte Geräte.
