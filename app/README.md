# Öffentliche Dayclear-App

Diese App ist für alle Schüler gedacht und läuft parallel zu Phils privater Version.

## Trennung

- **Eigener Ordner:** `app/` enthält den eigenen Einstieg (`index.html`, `src/main.jsx`), die öffentliche Einrichtung, die Einführung, die öffentliche Navigation, das schwebende Dock und die öffentlichen Einstellungen. Gebaut wird mit `npm run build:app` und `app/vite.config.js`.
- **Eigene Seite:** Veröffentlicht unter `https://phil089669.github.io/daily/app/`. Die private Version bleibt unter `https://phil089669.github.io/daily/`.
- **Eigener Service Worker, eigenes Manifest und eigene Icons:** Der öffentliche Build erzeugt `dist/app/sw.js` mit dem Scope `/daily/app/` und nutzt `app/public/icons/dayclear-*`. Der private Service Worker überspringt Navigationen unter `/app/` und kann die öffentliche Seite deshalb nicht übernehmen. Die Icons entstehen mit `node app/scripts/make-dayclear-icons.mjs`.
- **Eigene Speicher-Schlüssel:** Der öffentliche Build setzt `__TAGESKLAR_VARIANT__ = "public"`. Alle lokalen Schlüssel beginnen mit `dayclear.` (Store, Einstellungen, Sicherungsstatus, Timer, Erinnerungsprotokoll, KI-Schlüssel, Wiederherstellungs-Hinweis). Die Foto-Datenbank heißt `dayclear.learn-files`. Die private App behält ihre bisherigen Schlüssel (`tagesklar.*`, `tagesklar-learn-files`) unverändert.
- **Datenübernahme:** Beim Start kopiert `migrateDayclearStorage` einmalig alte öffentliche Schlüssel (`tagesklar.public.*`) nach `dayclear.*`, ohne private Schlüssel anzufassen. Vorhandene neue Werte gewinnen; alte Schlüssel werden erst nach erfolgreicher Kopie entfernt. Alte öffentliche Fotos werden aus `tagesklar.public.learn-files` in `dayclear.learn-files` übernommen. Wer bereits eingerichtet ist, bekommt automatisch den Einführungs-Hinweis `dayclear.intro.v1 = 1` und sieht die Einführung nicht.
- **Eigene Sicherungen:** Neue öffentliche Sicherungen tragen die Kennung `dayclear-public` und den Dateinamen `dayclear-sicherung-YYYY-MM-DD-HHMM.json`. Alte öffentliche Sicherungen mit `tagesklar-public` werden weiterhin gelesen; private Sicherungen werden in der öffentlichen App abgelehnt und umgekehrt.
- **Marke:** Die öffentliche App heißt überall Dayclear. Gemeinsame Komponenten werden nur für den öffentlichen Build über das Vite-Plugin `dayclearBrand` umbenannt; die private Version bleibt unverändert.
- **Gemeinsamer Code:** Allgemeine Ansichten und reine Rechenlogik kommen aus `src/`. Öffentliche Texte und Optionen liegen in `app/src/`.

## Oberfläche

Ein ruhiges dunkles Silber-Design ohne Design-Auswahl, ohne flüssigen Hintergrund und ohne farbige Verläufe. Die schwebende Glas-Pille unten wird beim Scrollen kompakter, schiebt beim Wechsel eine silberne Linse zum aktiven Symbol und blendet die Beschriftung ein. Wischen nach links/rechts wechselt den Bereich. Bei `prefers-reduced-motion` sind alle Animationen aus.

## Öffentliche Einrichtung

Klasse 5 bis 13, optional Bundesland, Schulart und Abschlussart (Hauptschulabschluss, Realschule, Abitur), freie Fächerwahl mit üblichen Vorschlägen und beliebig viele Prüfungstermine. Es sind keine Daten oder Fächer von Phil fest eingebaut. Nach der Einrichtung folgt eine vierseitige Einführung (Heute, Lernen, Aufgaben, Einstellungen), die übersprungen werden kann und nur einmal erscheint.

## Nicht enthalten

Trading, Quellen/WebUntis/Kalender-Abgleich, Geräte-Abgleich, Anmeldung/Konto, Design-Auswahl und Beispieldaten.
