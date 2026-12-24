import './css/lazy.css';
import { useEffect, useRef, useState } from 'react';
import {
  ArrowLeft,
  Check,
  CircleAlert,
  CreditCard,
  Info,
  ShieldCheck,
  Trash2,
} from 'lucide-react';
import { AI_PLAN_BY_ID } from '../../src/lib/aiPlans.js';
import { legalHref } from './legal.js';
import {
  ACCOUNT_DELETED_MESSAGE,
  CANCEL_EXPLANATION,
  CANCEL_LABEL,
  CANCEL_NOW_LABEL,
  WITHDRAW_EXPLANATION,
  WITHDRAW_LABEL,
  abortPreviewPayment,
  checkoutReadiness,
  createPurchaseGuard,
  deleteBillingAccount,
  emptyBillingState,
  formatUtc,
  loadBillingState,
  normalizeEmail,
  planTermOptions,
  recordContractAction,
  saveBillingEmail,
  startCheckoutPreview,
} from './payment.js';

function billingStorage() {
  try {
    return window.localStorage;
  } catch {
    return null;
  }
}

function stopLabelToggle(event) {
  event.stopPropagation();
}

/** Consent sentence 1 with links to AGB and Widerrufsbelehrung. */
function ConsentAgbText() {
  return (
    <>
      Ich stimme den{' '}
      <a href={legalHref('agb')} onClick={stopLabelToggle}>
        AGB
      </a>{' '}
      und der{' '}
      <a href={legalHref('widerruf')} onClick={stopLabelToggle}>
        Widerrufsbelehrung
      </a>{' '}
      zu.
    </>
  );
}

/** Consent sentence 2 with a link to the Widerrufsrecht page. */
function ConsentImmediateText() {
  return (
    <>
      Ich verlange, dass Dayclear sofort beginnt, und mir ist bekannt, dass mein{' '}
      <a href={legalHref('widerruf')} onClick={stopLabelToggle}>
        Widerrufsrecht
      </a>{' '}
      damit endet.
    </>
  );
}

function actionCopy(action) {
  if (action === 'withdraw') {
    return {
      label: WITHDRAW_LABEL,
      explanation: WITHDRAW_EXPLANATION,
      confirmLabel: 'Widerruf bestätigen',
      kind: 'withdraw',
    };
  }
  return {
    label: action === 'cancelNow' ? CANCEL_NOW_LABEL : CANCEL_LABEL,
    explanation: CANCEL_EXPLANATION,
    confirmLabel: 'Kündigung bestätigen',
    kind: 'cancel',
  };
}

/**
 * Short explanation plus confirmation for withdrawal and cancellation.
 * Reachable without support; records a UTC timestamp in the local preview.
 */
export function ContractActionView({ action, planId = '', onBack }) {
  const copy = actionCopy(action);
  const [result, setResult] = useState(null);
  const headingRef = useRef(null);

  useEffect(() => {
    headingRef.current?.focus();
  }, []);

  const confirm = () => {
    const outcome = recordContractAction(billingStorage(), copy.kind, {
      planId,
      now: new Date(),
    });
    if (outcome) setResult(outcome);
  };

  return (
    <section className="pay-card glass" aria-labelledby="pay-action-title">
      <button type="button" className="btn btn--ghost btn--sm pay-back" onClick={onBack}>
        <ArrowLeft size={15} aria-hidden="true" />
        Zurück
      </button>
      <div className="pro-section-head">
        <h2 id="pay-action-title" tabIndex={-1} ref={headingRef}>
          {copy.label}
        </h2>
      </div>

      {result ? (
        <div className="pay-result" role="status" aria-live="polite" aria-atomic="true">
          <p>{result.message}</p>
          <p className="pay-small">Vermerkt am {result.atLabel}.</p>
          <button type="button" className="btn btn--soft btn--sm" onClick={onBack}>
            Zurück
          </button>
        </div>
      ) : (
        <>
          <p className="pay-explain">{copy.explanation}</p>
          <p className="pay-hint">Es wird keine echte Zahlung ausgelöst.</p>
          <div className="pay-actions">
            <button type="button" className="btn btn--primary" onClick={confirm}>
              {copy.confirmLabel}
            </button>
            <button type="button" className="btn btn--ghost" onClick={onBack}>
              Abbrechen
            </button>
          </div>
        </>
      )}
    </section>
  );
}

/**
 * "Abo-Bereich": withdrawal and cancellation are always reachable without
 * support, the e-mail is stored lowercase, and the account can be deleted.
 */
export function SubscriptionArea({ currentPlanId = 'free' }) {
  const storage = billingStorage();
  const [billing, setBilling] = useState(() => loadBillingState(storage));
  const [emailDraft, setEmailDraft] = useState(() => billing.email || '');
  const [action, setAction] = useState(null);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [notice, setNotice] = useState('');
  const currentPlan = AI_PLAN_BY_ID[currentPlanId] || AI_PLAN_BY_ID.free;

  if (action) {
    return (
      <div className="pay-subscription-wrap">
        <ContractActionView
          action={action}
          planId={billing.selectedPlanId || currentPlanId}
          onBack={() => {
            setAction(null);
            setBilling(loadBillingState(storage));
          }}
        />
      </div>
    );
  }

  const saveEmail = () => {
    const next = saveBillingEmail(storage, emailDraft, new Date());
    setBilling(next);
    setEmailDraft(next.email);
    setNotice(next.email ? 'E-Mail gespeichert.' : 'E-Mail entfernt.');
  };

  const removeAccount = () => {
    deleteBillingAccount(storage);
    setBilling(emptyBillingState());
    setEmailDraft('');
    setConfirmDelete(false);
    setNotice(ACCOUNT_DELETED_MESSAGE);
  };

  const lastEvent = billing.events.length ? billing.events[billing.events.length - 1] : null;
  const eventLabel = lastEvent
    ? {
        'checkout-preview': 'Vorschau geöffnet',
        'email-saved': 'E-Mail gespeichert',
        withdraw: 'Widerruf',
        cancel: 'Kündigung',
        'payment-aborted': 'Zahlung abgebrochen',
      }[lastEvent.type] || ''
    : '';

  return (
    <section className="pro-explain glass pay-subscription" aria-labelledby="abo-title">
      <div className="pro-section-head">
        <h3 id="abo-title">Abo-Bereich</h3>
        <p>Verträge selbst verwalten, ohne Support. In der Vorschau wird keine Zahlung ausgelöst.</p>
      </div>

      <p className="pay-current">
        Aktueller Plan auf diesem Gerät: <strong>{currentPlan.name}</strong>
      </p>

      <div className="pay-actions">
        <button type="button" className="btn btn--soft btn--sm" onClick={() => setAction('withdraw')}>
          {WITHDRAW_LABEL}
        </button>
        <button type="button" className="btn btn--soft btn--sm" onClick={() => setAction('cancel')}>
          {CANCEL_LABEL}
        </button>
        <button type="button" className="btn btn--soft btn--sm" onClick={() => setAction('cancelNow')}>
          {CANCEL_NOW_LABEL}
        </button>
      </div>

      <div className="pay-account">
        <h4>Konto &amp; E-Mail</h4>
        <div className="pay-field">
          <label htmlFor="abo-email">E-Mail</label>
          <input
            id="abo-email"
            type="email"
            inputMode="email"
            autoComplete="email"
            value={emailDraft}
            onChange={(event) => setEmailDraft(normalizeEmail(event.target.value))}
            onBlur={(event) => setEmailDraft(normalizeEmail(event.target.value))}
          />
          <p className="pay-hint">E-Mail-Adressen werden klein gespeichert.</p>
        </div>

        <div className="pay-actions">
          <button type="button" className="btn btn--ghost btn--sm" onClick={saveEmail}>
            E-Mail speichern
          </button>
          {confirmDelete ? (
            <>
              <button type="button" className="btn btn--danger btn--sm" onClick={removeAccount}>
                <Trash2 size={14} aria-hidden="true" />
                Konto wirklich löschen
              </button>
              <button
                type="button"
                className="btn btn--ghost btn--sm"
                onClick={() => setConfirmDelete(false)}
              >
                Abbrechen
              </button>
            </>
          ) : (
            <button
              type="button"
              className="btn btn--ghost btn--sm"
              onClick={() => setConfirmDelete(true)}
            >
              Konto löschen
            </button>
          )}
        </div>

        {notice ? (
          <p className="pay-result" role="status" aria-live="polite" aria-atomic="true">
            {notice}
          </p>
        ) : null}

        {lastEvent ? (
          <p className="pay-hint">
            Letzter Vermerk: {eventLabel} am {formatUtc(lastEvent.at)}.
          </p>
        ) : null}
      </div>
    </section>
  );
}

/**
 * Confirmation preview before any purchase. There is no real payment here:
 * the buy button only opens this preview, and the provider hooks in later.
 */
export default function CheckoutPreview({ planId, currentPlanId = 'free', onBack }) {
  const plan = AI_PLAN_BY_ID[planId] || AI_PLAN_BY_ID.limited;
  const offers = planTermOptions(plan.id);
  const storage = billingStorage();
  const [term, setTerm] = useState(() => offers[0]?.id || 'monthly');
  const [agb, setAgb] = useState(false);
  const [immediate, setImmediate] = useState(false);
  const [email, setEmail] = useState(() => loadBillingState(storage).email || '');
  const [preview, setPreview] = useState(null);
  const [error, setError] = useState('');
  const [action, setAction] = useState(null);
  const [abortInfo, setAbortInfo] = useState(null);
  const guardRef = useRef(null);
  if (!guardRef.current) guardRef.current = createPurchaseGuard();

  const readiness = checkoutReadiness({ agb, immediate });
  const offer = offers.find((entry) => entry.id === term) || offers[0];
  const currentPlan = AI_PLAN_BY_ID[currentPlanId] || AI_PLAN_BY_ID.free;

  const handleEmailBlur = (event) => setEmail(normalizeEmail(event.target.value));

  const handleBuy = () => {
    if (!readiness.ready) {
      setError(readiness.missing);
      return;
    }
    if (!guardRef.current.tryStart()) return;
    const result = startCheckoutPreview(storage, {
      planId: plan.id,
      term,
      agb,
      immediate,
      email,
      now: new Date(),
    });
    if (!result.ok) {
      guardRef.current.reset();
      setError(result.error || 'Die Bestätigungs-Vorschau konnte nicht geöffnet werden.');
      return;
    }
    setError('');
    setAbortInfo(null);
    setPreview(result.preview);
  };

  const handleBackToForm = () => {
    guardRef.current.reset();
    setPreview(null);
    setAbortInfo(null);
    setAction(null);
  };

  const handleAbort = () => {
    const info = abortPreviewPayment(storage, {
      currentPlanId,
      now: new Date(),
    });
    setAbortInfo(info);
  };

  if (action) {
    return (
      <div className="view pro-view pay-view">
        <ContractActionView
          action={action}
          planId={preview?.planId || plan.id}
          onBack={() => setAction(null)}
        />
      </div>
    );
  }

  if (preview) {
    return (
      <div className="view pro-view pay-view">
        <button type="button" className="btn btn--ghost btn--sm pay-back" onClick={onBack}>
          <ArrowLeft size={15} aria-hidden="true" />
          Zurück zu den Plänen
        </button>

        <section
          className="pro-hero glass pay-card"
          aria-labelledby="pay-preview-title"
          data-checkout-preview="1"
        >
          <span className="pill pill--accent">
            <ShieldCheck size={13} aria-hidden="true" />
            Bestätigungs-Vorschau
          </span>
          <h2 id="pay-preview-title">Bestätigung vor dem Kauf</h2>
          <p className="pro-hero__lead">
            Prüfe deinen Plan und deine Häkchen. Es wird noch keine Zahlung ausgelöst; hier greift
            später der Zahlungsanbieter.
          </p>

          <dl className="pay-summary">
            <div>
              <dt>Plan</dt>
              <dd>{preview.planName}</dd>
            </div>
            <div>
              <dt>Preis</dt>
              <dd>{preview.priceLabel}</dd>
            </div>
            <div>
              <dt>Laufzeit</dt>
              <dd>{preview.termLabel}</dd>
            </div>
            {preview.email ? (
              <div>
                <dt>E-Mail</dt>
                <dd>{preview.email}</dd>
              </div>
            ) : null}
          </dl>

          <div className="pay-consents">
            <h3>Deine beiden Häkchen</h3>
            <ul>
              <li data-consent-summary="agb">
                <span className="pay-check-mark" aria-hidden="true">
                  <Check size={16} />
                </span>
                <span>
                  <span className="pay-sr">Häkchen gesetzt: </span>
                  <ConsentAgbText />
                </span>
              </li>
              <li data-consent-summary="immediate">
                <span className="pay-check-mark" aria-hidden="true">
                  <Check size={16} />
                </span>
                <span>
                  <span className="pay-sr">Häkchen gesetzt: </span>
                  <ConsentImmediateText />
                </span>
              </li>
            </ul>
          </div>

          {abortInfo ? (
            <p className="pay-abort" role="alert">
              {abortInfo.message}
            </p>
          ) : null}

          <div className="pay-payment-placeholder">
            <div className="pro-section-head">
              <h3>Zahlung</h3>
              <p>Der Zahlungsanbieter ist noch nicht angeschlossen.</p>
            </div>
            <div className="pay-actions">
              <button type="button" className="btn btn--soft" disabled aria-disabled="true">
                Zahlung starten – in Vorbereitung
              </button>
              <button type="button" className="btn btn--ghost btn--sm" onClick={handleAbort}>
                Zahlung abbrechen
              </button>
            </div>
          </div>

          <div className="pay-contract-links">
            <div className="pro-section-head">
              <h3>Widerruf und Kündigung</h3>
              <p>Jederzeit selbst erreichbar, ohne Support.</p>
            </div>
            <div className="pay-actions">
              <button
                type="button"
                className="btn btn--soft btn--sm"
                onClick={() => setAction('withdraw')}
              >
                {WITHDRAW_LABEL}
              </button>
              <button
                type="button"
                className="btn btn--soft btn--sm"
                onClick={() => setAction('cancel')}
              >
                {CANCEL_LABEL}
              </button>
            </div>
          </div>

          <div className="pay-actions">
            <button
              type="button"
              className="btn btn--ghost btn--sm"
              onClick={handleBackToForm}
            >
              Angaben ändern
            </button>
          </div>
        </section>
      </div>
    );
  }

  return (
    <div className="view pro-view pay-view">
      <button type="button" className="btn btn--ghost btn--sm pay-back" onClick={onBack}>
        <ArrowLeft size={15} aria-hidden="true" />
        Zurück zu den Plänen
      </button>

      <section className="pro-hero glass pay-card" aria-labelledby="pay-checkout-title">
        <span className="pill pill--accent">
          <CreditCard size={13} aria-hidden="true" />
          Zahlung · Vorschau
        </span>
        <h2 id="pay-checkout-title">Kauf vorbereiten</h2>
        <p className="pro-hero__lead">
          Keine echte Zahlung: Der Kaufknopf zeigt nur die Bestätigungs-Vorschau. Bezahlt wird erst,
          wenn der Zahlungsanbieter angeschlossen ist.
        </p>

        <dl className="pay-summary">
          <div>
            <dt>Plan</dt>
            <dd>{plan.name}</dd>
          </div>
          <div>
            <dt>Preis</dt>
            <dd>{offer?.priceLabel}</dd>
          </div>
          <div>
            <dt>Aktueller Plan</dt>
            <dd>{currentPlan.name}</dd>
          </div>
        </dl>

        {offers.length > 1 ? (
          <fieldset className="pay-term">
            <legend>Laufzeit</legend>
            <div className="pay-term__options">
              {offers.map((entry) => (
                <label key={entry.id} className="pay-term__option">
                  <input
                    type="radio"
                    name="pay-term"
                    value={entry.id}
                    checked={term === entry.id}
                    onChange={() => setTerm(entry.id)}
                  />
                  <span>
                    {entry.label}: {entry.priceLabel}
                  </span>
                </label>
              ))}
            </div>
          </fieldset>
        ) : (
          <p className="pay-term-fixed">
            Laufzeit: <strong>{offer?.label}</strong>
          </p>
        )}

        <div className="pay-field">
          <label htmlFor="pay-email">E-Mail (optional)</label>
          <input
            id="pay-email"
            type="email"
            inputMode="email"
            autoComplete="email"
            value={email}
            onChange={(event) => setEmail(normalizeEmail(event.target.value))}
            onBlur={handleEmailBlur}
          />
          <p className="pay-hint">Für Rückfragen. Wir speichern sie klein.</p>
        </div>

        <div className="pay-consents">
          <h3>Zustimmung</h3>
          <label className="pay-consent" htmlFor="pay-agb" data-consent="agb">
            <input
              id="pay-agb"
              type="checkbox"
              checked={agb}
              onChange={(event) => setAgb(event.target.checked)}
            />
            <span className="pay-consent__text">
              <ConsentAgbText />
            </span>
          </label>
          <label className="pay-consent" htmlFor="pay-immediate" data-consent="immediate">
            <input
              id="pay-immediate"
              type="checkbox"
              checked={immediate}
              onChange={(event) => setImmediate(event.target.checked)}
            />
            <span className="pay-consent__text">
              <ConsentImmediateText />
            </span>
          </label>
        </div>

        {error ? (
          <p className="pay-abort" role="alert">
            <CircleAlert size={15} aria-hidden="true" />
            {error}
          </p>
        ) : null}

        <div className="pay-buy">
          <button
            type="button"
            className="btn btn--primary pay-buy__button"
            disabled={!readiness.ready}
            aria-disabled={!readiness.ready}
            aria-describedby="pay-missing"
            data-buy-button="checkout"
            onClick={handleBuy}
          >
            Kaufen
          </button>
          <p
            id="pay-missing"
            className="pay-missing"
            role="status"
            aria-live="polite"
            aria-atomic="true"
          >
            {readiness.missing}
          </p>
        </div>

        <div className="pay-note">
          <Info size={15} aria-hidden="true" />
          <p>
            Mit dem Kauf stimmst du den AGB und der Widerrufsbelehrung zu. Die Häkchen bleiben bis
            zum Anhaken leer.
          </p>
        </div>

        <div className="pay-contract-links">
          <div className="pro-section-head">
            <h3>Widerruf und Kündigung</h3>
            <p>Jederzeit selbst erreichbar, ohne Support.</p>
          </div>
          <div className="pay-actions">
            <button
              type="button"
              className="btn btn--soft btn--sm"
              onClick={() => setAction('withdraw')}
            >
              {WITHDRAW_LABEL}
            </button>
            <button
              type="button"
              className="btn btn--soft btn--sm"
              onClick={() => setAction('cancel')}
            >
              {CANCEL_LABEL}
            </button>
          </div>
        </div>
      </section>
    </div>
  );
}
