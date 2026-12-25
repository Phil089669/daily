import { Camera, Info, ShieldCheck } from 'lucide-react';
import CardHead from '../../../src/components/CardHead.jsx';
import { legalHref } from '../legal.js';
import { formatModuleList, moduleLabels } from '../modules.js';

export default function LegalSection({
  selectedModules,
  learningSelected,
  schoolSelected,
}) {
  return (
    <>
      <section className="card glass settings-section" aria-labelledby="about-title">
        <CardHead
          icon={Info}
          tone="teal"
          titleId="about-title"
          title="Über Dayclear"
          subtitle="Was die App kann und wo deine Daten bleiben."
        />

        <div className="settings-row">
          <div className="settings-row__text">
            <strong>Was Dayclear kann</strong>
            <p>
              Deine gewählten Bereiche: {formatModuleList(moduleLabels(selectedModules))}. Dazu
              Profil, Erinnerungen, Sicherung und optionale KI. Du kannst Rolle und Module unter
              „Bereiche“ jederzeit ändern. Termine, Klausuren und Stundenplan kannst du in Dayclear
              unter Kalender als ICS-Datei oder ICS-Link importieren (Vorschau vor dem Übernehmen,
              alles auf dem Gerät). Eine direkte WebUntis-Anmeldung mit Zugangsdaten gibt es nur in
              der PC-App, nicht in Dayclear.
            </p>
          </div>
        </div>

        <div className="settings-row">
          <span className="icon-tile icon-tile--sm tone-teal" aria-hidden="true">
            <ShieldCheck size={17} />
          </span>
          <div className="settings-row__text">
            <strong>Datenschutz in einfachen Worten</strong>
            <p>
              Deine Einträge bleiben in diesem Browser auf diesem Gerät. Dayclear hat kein Konto
              und keinen dauerhaften Server für deine Einträge. Sie sind dort nicht verschlüsselt;
              wer Zugriff auf dein Gerät oder dein Browserprofil hat, kann sie sehen. Warteliste
              und Wunschkasten sind standardmäßig nicht angeschlossen. Ist die Warteliste
              eingerichtet, gehen nur die Daten an den Cloudflare-Worker, die du dort selbst
              absendest (E-Mail, Nachricht, Wunschtext, Kategorie, Zeitpunkt). An die KI geht nur der Text
              oder das Foto, das du in ein KI-Feld eingibst oder auswählst – direkt an deinen
              KI-Anbieter. Zusätzliche Einträge wie{' '}
              {schoolSelected ? 'Klasse oder Projekte' : 'Projekte oder Aufgaben'} werden nicht
              mitgeschickt. Dein KI-Schlüssel wird auf diesem Gerät verschlüsselt abgelegt und
              verlässt es nur als Anfrage an deinen Anbieter; das schützt nicht vor Zugriff auf
              dein Gerät. Dayclear hat keine Werbung, kein Tracking und verkauft keine Daten.
            </p>
          </div>
        </div>

        <div className="settings-row">
          <span className="icon-tile icon-tile--sm tone-amber" aria-hidden="true">
            <Camera size={17} />
          </span>
          <div className="settings-row__text">
            <strong>Fotos und PDFs nur zur Auswertung</strong>
            <p>
              Fotos und PDFs bleiben in deinem Browser und werden nur für die Auswertung verwendet. Materialien bleiben in diesem Browser, damit du sie
              später wieder ansehen kannst. In die Sicherungsdatei kommen Fotos und PDFs nicht hinein.
              Prüfungsinhalte aus dem Prüfungsmodus (Aufgaben und Antworten) stehen nicht in der
              Sicherungsdatei; darin stehen nur die Ergebnisse. Dein Lernplan mit Prüfungsdaten,
              Themen, Tageseinteilung und erledigten Einheiten bleibt in diesem Browser und ist in
              der Sicherungsdatei enthalten.
            </p>
          </div>
        </div>

        <div className="settings-row">
          <div className="settings-row__text">
            <strong>Wo deine Daten liegen</strong>
            <p>
              Deine Einträge bleiben in diesem Browser auf diesem Gerät. Es gibt kein Konto und
              keine Anmeldung. Für ein anderes Gerät lädst du in den Einstellungen eine
              Sicherungsdatei herunter und liest sie dort wieder ein. Fotos und PDFs werden nicht
              in der Sicherung gespeichert. Prüfungsinhalte aus dem Prüfungsmodus werden auch
              nicht gesichert; in der Sicherung stehen nur die Ergebnisse. Dein Lernplan
              (Prüfungsdaten, Themen, Tageseinteilung und erledigte Einheiten) ist in der Sicherung
              enthalten.
            </p>
          </div>
        </div>

        <div className="settings-row">
          <div className="settings-row__text">
            <strong>KI nur mit eigenem Schlüssel</strong>
            <p>
              {learningSelected
                ? 'Die KI ist freiwillig. Mit deinem eigenen Schlüssel gehen Anfragen direkt von diesem Browser an deinen KI-Anbieter; der Schlüssel bleibt in diesem Browser. Ohne Schlüssel funktionieren Aufgaben, Stundenplan (auch von Hand), eigene Karteikarten und alle Bereiche ohne KI. Foto-Erkennung, Aufgaben erzeugen, Quiz- und Probeklausur-Auswertung sowie KI-Lernzettel brauchen einen Schlüssel.'
                : 'Die KI ist freiwillig. Mit deinem eigenen Schlüssel gehen Anfragen direkt von diesem Browser an deinen KI-Anbieter; der Schlüssel bleibt in diesem Browser. Ohne Schlüssel funktionieren Aufgaben, Projekte, Termine und alle Bereiche ohne KI. Foto-Erkennung, Aufgaben und Projektvorschläge erzeugen braucht einen Schlüssel.'}
            </p>
          </div>
        </div>

        <div className="settings-row">
          <div className="settings-row__text">
            <strong>Keine Werbung, kein Verkauf</strong>
            <p>
              Dayclear ist gerade kostenlos nutzbar und braucht kein Konto. Eine Bezahlung ist
              noch nicht angeschlossen; die angezeigten Pläne sind noch nicht buchbar. Es gibt
              keine Werbung und kein Tracking. Ohne KI und ohne dass du selbst etwas an Warteliste
              oder Wunschkasten sendest, bekommen wir keine Daten von dir.
            </p>
          </div>
        </div>

        <div className="settings-row">
          <div className="settings-row__text">
            <strong>Plan und KI-Grenzen auf diesem Gerät</strong>
            <p>
              Der aktuelle Plan, der Monatszähler und die Tagesgrenze werden im Browser auf diesem
              Gerät gespeichert und geprüft. Es gibt noch keine Anmeldung und keine serverseitige
              Planprüfung. Mit Zugriff auf das Gerät oder die Browserdaten lassen sich diese
              Grenzen ändern. Die KI läuft mit deinem eigenen Schlüssel direkt beim Anbieter; die
              Pläne sind deshalb keine Abrechnung durch Dayclear.
            </p>
          </div>
        </div>

      </section>

      <section className="card glass settings-section" aria-labelledby="legal-links-title">
        <CardHead
          icon={Info}
          tone="teal"
          titleId="legal-links-title"
          title="Rechtstexte"
          subtitle="Impressum, Datenschutz, AGB und Widerruf."
        />
        <div className="dc-settings-legal-links">
          <a href={legalHref('impressum')}>Impressum</a>
          <a href={legalHref('datenschutz')}>Datenschutz</a>
          <a href={legalHref('agb')}>AGB</a>
          <a href={legalHref('widerruf')}>Widerruf</a>
        </div>
      </section>
      </>
  );
}
