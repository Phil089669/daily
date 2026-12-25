import { useId } from 'react';
import { CircleCheckBig, Download, Smartphone } from 'lucide-react';
import { IS_PUBLIC_APP } from '../lib/appVariant.js';

function detectPlatform() {
  if (typeof navigator === 'undefined') return 'desktop';
  const ua = navigator.userAgent || '';
  const iOS =
    /iPad|iPhone|iPod/i.test(ua) ||
    (navigator.platform === 'MacIntel' && Number(navigator.maxTouchPoints) > 1);
  if (iOS) return 'ios';
  if (/Android/i.test(ua)) return 'android';
  return 'desktop';
}

/**
 * Installation guide for Dayclear (private: Tagesklar) as a PWA. Uses the
 * browser's install prompt when available; otherwise shows short, calm steps
 * for the current device. Nothing is published or sent anywhere.
 */
export default function InstallCard({ canInstall = false, onInstall, installed = false }) {
  const titleId = useId();
  const platform = detectPlatform();
  const appName = IS_PUBLIC_APP ? 'Dayclear' : 'Tagesklar';

  return (
    <section className="install-card glass" aria-labelledby={titleId}>
      <span className="icon-tile tone-teal" aria-hidden="true">
        <Smartphone size={20} />
      </span>
      <div className="install-card__text">
        <div className="install-card__head">
          <h3 id={titleId}>{appName} als App auf dem Handy</h3>
          {installed ? (
            <span className="pill pill--accent install-card__badge">
              <CircleCheckBig size={13} aria-hidden="true" />
              Installiert
            </span>
          ) : null}
        </div>

        {installed ? (
          <p>
            {appName} läuft als App auf diesem Gerät. Erinnerungen erlaubst du oben in den
            Einstellungen; sie kommen, solange die App geöffnet oder im Hintergrund offen ist.
          </p>
        ) : canInstall ? (
          <p>
            Installiere {appName} als App auf diesem Gerät. Danach startet sie im Vollbild ohne
            Adressleiste und funktioniert auch ohne Netz.
          </p>
        ) : platform === 'ios' ? (
          <>
            <p>So kommt {appName} aufs iPhone:</p>
            <ol className="install-steps">
              <li>{appName} in Safari öffnen.</li>
              <li>Das Teilen-Symbol antippen.</li>
              <li>„Zum Home-Bildschirm“ wählen und „Hinzufügen“ antippen.</li>
            </ol>
          </>
        ) : platform === 'android' ? (
          <>
            <p>So kommt {appName} aufs Android-Handy:</p>
            <ol className="install-steps">
              <li>{appName} in Chrome öffnen.</li>
              <li>Das Menü (⋮) antippen.</li>
              <li>„App installieren“ wählen und bestätigen.</li>
            </ol>
          </>
        ) : (
          <>
            <p>So installierst du {appName} auf dem PC oder Tablet:</p>
            <ol className="install-steps">
              <li>{appName} in Chrome oder Edge öffnen.</li>
              <li>Im Browser-Menü „App installieren“ wählen.</li>
              <li>Die Installation bestätigen.</li>
            </ol>
          </>
        )}

        {!installed ? (
          <p className="install-card__hint">
            Einmal installiert, startet {appName} im Vollbild ohne Adressleiste und auch ohne Netz.
            Deine Daten bleiben auf diesem Gerät gespeichert.
          </p>
        ) : null}
      </div>

      {canInstall && !installed ? (
        <button type="button" className="btn btn--primary install-card__btn" onClick={onInstall}>
          <Download size={17} aria-hidden="true" />
          App installieren
        </button>
      ) : null}
    </section>
  );
}
