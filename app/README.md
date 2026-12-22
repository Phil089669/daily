# Öffentliche Tagesklar-App

Diese App ist für alle Schüler gedacht und läuft parallel zu Phils privater Version.

## Trennung

- **Eigener Ordner:** `app/` enthält den eigenen Einstieg (`index.html`, `src/main.jsx`), die öffentliche Einrichtung, die öffentliche Navigation und die öffentlichen Einstellungen. Gebaut wird mit `npm run build:app` und `app/vite.config.js`.
- **Eigene Seite:** Veröffentlicht unter `https://phil089669.github.io/daily/app/`. Die private Version bleibt unter `https://phil089669.github.io/daily/`.
- **Eigener Service Worker und eigenes Manifest:** Der öffentliche Build erzeugt `dist/app/sw.js` mit dem Scope `/daily/app/`. Der private Service Worker überspringt Navigationen unter `/app/` und kann die öffentliche Seite deshalb nicht übernehmen.
- **Eigene Speicher-Schlüssel:** Der öffentliche Build setzt `__TAGESKLAR_VARIANT__ = "public"`. Alle lokalen Schlüssel beginnen mit `tagesklar.public.` (Store, Einstellungen, Sicherungsstatus, Timer, Erinnerungsprotokoll, KI-Schlüssel, Wiederherstellungs-Hinweis). Die Foto-Datenbank heißt `tagesklar.public.learn-files`. Die private App behält ihre bisherigen Schlüssel (`tagesklar.*`, `tagesklar-learn-files`) unverändert.
- **Eigene Sicherungen:** Öffentliche Sicherungen tragen die Kennung `tagesklar-public`; private Sicherungen werden in der öffentlichen App abgelehnt und umgekehrt.
- **Gemeinsamer Code:** Allgemeine Ansichten und reine Rechenlogik kommen aus `src/`. Öffentliche Texte und Optionen liegen in `app/src/`. Die Weiche `src/lib/appVariant.js` ist zur Bauzeit fest verdrahtet; private Builds behalten das Verhalten der privaten App.

## Öffentliche Einrichtung

Klasse 5 bis 13, optional Bundesland, Schulart und Abschlussart (Hauptschulabschluss, Realschule, Abitur), freie Fächerwahl mit üblichen Vorschlägen und beliebig viele Prüfungstermine. Es sind keine Daten oder Fächer von Phil fest eingebaut.

## Nicht enthalten

Trading, Quellen/WebUntis/Kalender-Abgleich, Geräte-Abgleich, Anmeldung/Konto und Beispieldaten.
