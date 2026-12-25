import { useEffect, useMemo, useState } from 'react';
import { BellRing, Copy, Mail, Send } from 'lucide-react';
import {
  PAYMENT_WAITLIST_MAX,
  PAYMENT_WAITLIST_RECIPIENT_NOTE,
  buildPaymentWaitlistMailto,
  cleanWaitlistContact,
} from './payment.js';
import { WAITLIST_EMAIL_MAX, cleanWaitlistEmail, loadCommunityConfig, submitWaitlist } from './community.js';
import { copyToClipboard } from './clipboard.js';
import CopySelection from './CopySelection.jsx';

/**
 * Honest payment waitlist.
 *
 * With a configured Cloudflare worker endpoint the button really sends the
 * email address and shows a clear answer for every case (stored, duplicate,
 * rate limited, invalid, network or server error). Without an endpoint nothing
 * is sent: the button opens a prepared mail draft without a recipient and says
 * so. Copying shows the exact text in a selected field when the clipboard is
 * not available.
 */
export default function PaymentWaitlistCard() {
  const [config, setConfig] = useState({ status: 'loading', endpoint: '' });
  const [contact, setContact] = useState('');
  const [notice, setNotice] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const [copyState, setCopyState] = useState({ text: '', open: false });
  const online = config.status === 'ready' && Boolean(config.endpoint);
  const mail = useMemo(() => buildPaymentWaitlistMailto({ contact }), [contact]);
  const maxLength = online ? WAITLIST_EMAIL_MAX : PAYMENT_WAITLIST_MAX;
  const remaining = Math.max(0, maxLength - contact.length);

  useEffect(() => {
    let alive = true;
    loadCommunityConfig().then((result) => {
      if (!alive) return;
      if (result.ok) setConfig({ status: 'ready', endpoint: result.waitlistEndpoint || '' });
      else setConfig({ status: 'failed', endpoint: '' });
    });
    return () => {
      alive = false;
    };
  }, []);

  const handleSubmit = async () => {
    if (busy || !online) return;
    setBusy(true);
    setNotice('');
    setError('');
    try {
      const result = await submitWaitlist({ email: contact, endpoint: config.endpoint });
      if (result.ok) {
        setNotice(
          result.duplicate
            ? result.message
            : `${result.message} Phil sieht deinen Eintrag und schreibt dir, wenn es losgeht; eine automatische Bestätigungsmail gibt es nicht.`,
        );
      } else {
        setError(result.error);
      }
    } catch {
      setError('Die Anfrage konnte nicht ausgeführt werden. Es wurde nichts gesendet. Nutze den Mail-Entwurf oder kopiere den Text.');
    } finally {
      setBusy(false);
    }
  };

  const handleCopy = async () => {
    setError('');
    const result = await copyToClipboard(mail.body);
    setCopyState({ text: mail.body, open: !result.ok });
    setNotice(
      result.ok
        ? 'Text kopiert. Du kannst ihn in einer Mail an Phil einfügen und selbst absenden.'
        : 'Kopieren ging in diesem Browser nicht. Der Text ist unten ausgewählt – kopiere ihn mit Strg+C oder Cmd+C.',
    );
  };

  return (
    <section className="card glass dc-waitlist" aria-labelledby="waitlist-title" data-waitlist data-waitlist-mode={online ? 'online' : config.status === 'loading' ? 'loading' : config.status === 'failed' ? 'failed' : 'offline'}>
      <div className="dc-waitlist__head">
        <span className="icon-tile icon-tile--sm tone-amber" aria-hidden="true">
          <BellRing size={18} />
        </span>
        <div>
          <h3 id="waitlist-title">Bescheid geben, wenn es losgeht</h3>
          <p>
            Die Bezahlung ist noch nicht angeschlossen. Dayclear bleibt bis dahin kostenlos
            nutzbar. {online
              ? 'Der Knopf trägt deine E-Mail in die Warteliste ein.'
              : 'Wenn du eine Nachricht bekommen möchtest, sobald es losgeht, öffne den Mail-Entwurf oder kopiere den Text.'}
          </p>
        </div>
      </div>

      {config.status === 'loading' ? (
        <p className="dc-waitlist__note" role="status" data-waitlist-status>
          Warteliste wird geprüft …
        </p>
      ) : null}

      {config.status === 'failed' ? (
        <p className="dc-waitlist__note" role="status" data-waitlist-config-error>
          Die Warteliste konnte nicht geprüft werden (z. B. offline). Es wird nichts gesendet;
          nutze den Mail-Entwurf oder kopiere den Text.
        </p>
      ) : null}

      {online ? (
        <p className="dc-waitlist__note" data-waitlist-mode-note>
          Die Warteliste ist angeschlossen. „In die Warteliste eintragen“ sendet deine E-Mail an
          den Cloudflare-Worker von Phil. Gespeichert werden E-Mail und Zeitpunkt; eine Mail an
          dich wird nicht automatisch verschickt.
        </p>
      ) : null}

      <label className="dc-waitlist__field" htmlFor="waitlist-contact">
        <span>{online ? 'Deine E-Mail-Adresse' : 'Deine E-Mail oder Nachricht (optional)'}</span>
        <input
          id="waitlist-contact"
          type={online ? 'email' : 'text'}
          inputMode="email"
          autoComplete="email"
          maxLength={online ? WAITLIST_EMAIL_MAX : PAYMENT_WAITLIST_MAX}
          value={contact}
          placeholder={online ? 'name@beispiel.de' : 'z. B. name@beispiel.de oder: Bitte für Pro melden'}
          onChange={(event) => {
            const raw = event.target.value;
            setContact(online ? cleanWaitlistEmail(raw) : cleanWaitlistContact(raw));
            if (notice) setNotice('');
            if (error) setError('');
          }}
          data-waitlist-contact
        />
        <small className="dc-waitlist__count" aria-live="polite">
          {remaining} Zeichen frei
        </small>
      </label>

      <div className="dc-waitlist__actions">
        {online ? (
          <button
            type="button"
            className="btn btn--primary btn--sm"
            onClick={handleSubmit}
            disabled={busy}
            data-waitlist-submit
          >
            <Send size={15} aria-hidden="true" />
            {busy ? 'Wird gesendet …' : 'In die Warteliste eintragen'}
          </button>
        ) : null}
        <a
          className={`btn ${online ? 'btn--soft' : 'btn--primary'} btn--sm`}
          href={mail.href}
          data-waitlist-mailto
        >
          <Mail size={15} aria-hidden="true" />
          {online ? 'Mail-Entwurf statt Warteliste' : 'Bescheid geben, wenn es losgeht'}
        </a>
        <button
          type="button"
          className="btn btn--soft btn--sm"
          onClick={handleCopy}
          data-waitlist-copy
        >
          <Copy size={15} aria-hidden="true" />
          Text kopieren
        </button>
      </div>

      {online ? (
        <p className="dc-waitlist__note" data-waitlist-fallback-note>
          „Mail-Entwurf statt Warteliste“ und „Text kopieren“ bleiben als Ersatzweg ohne Server:
          Der Mail-Entwurf hat keine Empfängeradresse, absenden musst du selbst.
        </p>
      ) : (
        <p className="dc-waitlist__note" data-waitlist-recipient-note>
          {PAYMENT_WAITLIST_RECIPIENT_NOTE} Es ist keine Warteliste angeschlossen: Es wird nichts
          an einen Server gesendet.
        </p>
      )}

      {error ? (
        <p className="dc-waitlist__notice dc-waitlist__notice--error" role="alert" data-waitlist-error>
          {error}
        </p>
      ) : null}
      {notice ? (
        <p className="dc-waitlist__notice" role="status" data-waitlist-notice>
          {notice}
        </p>
      ) : null}
      <CopySelection text={copyState.text} open={copyState.open} />
    </section>
  );
}
