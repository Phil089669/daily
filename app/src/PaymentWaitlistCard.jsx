import { useMemo, useState } from 'react';
import { BellRing, Copy, Mail } from 'lucide-react';
import {
  PAYMENT_WAITLIST_MAX,
  PAYMENT_WAITLIST_RECIPIENT_NOTE,
  buildPaymentWaitlistMailto,
  cleanWaitlistContact,
} from './payment.js';

async function copyText(text) {
  try {
    if (navigator.clipboard?.writeText) {
      await navigator.clipboard.writeText(text);
      return true;
    }
  } catch {
    // Fallback unten: ältere Browser oder verweigerte Zwischenablage.
  }
  try {
    const area = document.createElement('textarea');
    area.value = text;
    area.setAttribute('readonly', '');
    area.className = 'dc-waitlist__clipboard';
    document.body.appendChild(area);
    area.select();
    const ok = document.execCommand('copy');
    area.remove();
    return ok;
  } catch {
    return false;
  }
}

/**
 * Honest payment waitlist without a server: prepares a mail draft with no
 * recipient address and lets the user copy the same text. Nothing is stored,
 * nothing is sent automatically, and nothing can be bought here.
 */
export default function PaymentWaitlistCard() {
  const [contact, setContact] = useState('');
  const [notice, setNotice] = useState('');
  const mail = useMemo(() => buildPaymentWaitlistMailto({ contact }), [contact]);
  const remaining = PAYMENT_WAITLIST_MAX - contact.length;

  const handleCopy = async () => {
    const ok = await copyText(mail.body);
    setNotice(
      ok
        ? 'Text kopiert. Du kannst ihn in einer Mail an Phil einfügen und selbst absenden.'
        : 'Kopieren ging in diesem Browser nicht. Markiere den Text im Feld und kopiere ihn von Hand.',
    );
  };

  return (
    <section className="card glass dc-waitlist" aria-labelledby="waitlist-title" data-waitlist>
      <div className="dc-waitlist__head">
        <span className="icon-tile icon-tile--sm tone-amber" aria-hidden="true">
          <BellRing size={18} />
        </span>
        <div>
          <h3 id="waitlist-title">Bescheid geben, wenn es losgeht</h3>
          <p>
            Die Bezahlung ist noch nicht angeschlossen. Dayclear bleibt bis dahin kostenlos
            nutzbar. Wenn du eine Nachricht bekommen möchtest, sobald es losgeht, öffne den
            Mail-Entwurf oder kopiere den Text.
          </p>
        </div>
      </div>

      <label className="dc-waitlist__field" htmlFor="waitlist-contact">
        <span>Deine E-Mail oder Nachricht (optional)</span>
        <input
          id="waitlist-contact"
          type="text"
          inputMode="email"
          autoComplete="email"
          maxLength={PAYMENT_WAITLIST_MAX}
          value={contact}
          placeholder="z. B. name@beispiel.de oder: Bitte für Pro melden"
          onChange={(event) => {
            setContact(cleanWaitlistContact(event.target.value));
            if (notice) setNotice('');
          }}
          data-waitlist-contact
        />
        <small className="dc-waitlist__count" aria-live="polite">
          {remaining} Zeichen frei
        </small>
      </label>

      <div className="dc-waitlist__actions">
        <a
          className="btn btn--primary btn--sm"
          href={mail.href}
          data-waitlist-mailto
        >
          <Mail size={15} aria-hidden="true" />
          Bescheid geben, wenn es losgeht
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

      <p className="dc-waitlist__note" data-waitlist-recipient-note>
        {PAYMENT_WAITLIST_RECIPIENT_NOTE}
      </p>
      {notice ? (
        <p className="dc-waitlist__notice" role="status" data-waitlist-notice>
          {notice}
        </p>
      ) : null}
    </section>
  );
}
