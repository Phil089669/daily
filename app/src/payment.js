/**
 * Payment area rules for the public Dayclear app.
 *
 * Pure module (no React, no DOM) shared by the checkout preview UI, the
 * subscription area and Node tests. Payment is not connected yet: nothing in
 * here charges money or switches a plan.
 */
import { AI_PLAN_BY_ID, formatEuroCents } from '../../src/lib/aiPlans.js';
import { demoIsolatedKey } from './demoMode.js';

/** Flip only when a real payment provider is connected. */
export const PAYMENT_CONNECTED = false;

export const BILLING_STORAGE_KEY = demoIsolatedKey('dayclear.billing.v1');

export const CONSENT_AGB_TEXT = 'Ich stimme den AGB und der Widerrufsbelehrung zu.';
export const CONSENT_IMMEDIATE_TEXT =
  'Ich verlange, dass Dayclear sofort beginnt, und mir ist bekannt, dass mein Widerrufsrecht damit endet.';

export const WITHDRAW_LABEL = 'Vertrag widerrufen';
export const CANCEL_LABEL = 'Verträge hier kündigen';
export const CANCEL_NOW_LABEL = 'Jetzt kündigen';

export const MISSING_BOTH_MESSAGE = 'Bitte setze noch beide Häkchen.';
export const MISSING_AGB_MESSAGE = 'Bitte stimme den AGB und der Widerrufsbelehrung zu.';
export const MISSING_IMMEDIATE_MESSAGE =
  'Bitte bestätige, dass Dayclear sofort beginnen soll und dein Widerrufsrecht damit endet.';

/** One sentence: what happened and that the plan did not change. */
export const PAYMENT_ABORT_MESSAGE =
  'Die Zahlung wurde abgebrochen, dein Plan bleibt unverändert.';

export const WITHDRAW_EXPLANATION =
  'Du kannst deinen Vertrag ohne Angabe von Gründen widerrufen. In dieser Vorschau wird der Widerruf nur vermerkt; es wird keine Zahlung ausgelöst oder erstattet.';
export const CANCEL_EXPLANATION =
  'Hier kündigst du deine Verträge selbst, ohne Support. In dieser Vorschau wird die Kündigung nur vermerkt; es wird keine Zahlung ausgelöst.';

export const WITHDRAW_CONFIRMATION =
  'Widerruf vermerkt. Dein Vertrag wird in dieser Vorschau als widerrufen geführt.';
export const CANCEL_CONFIRMATION =
  'Kündigung vermerkt. Dein Vertrag wird in dieser Vorschau als gekündigt geführt.';

export const ACCOUNT_DELETED_MESSAGE =
  'Dein Konto in der Zahlungsvorschau wurde mitsamt E-Mail und Vermerken gelöscht.';

const MAX_EMAIL_LENGTH = 254;
const MAX_EVENTS = 50;
const EVENT_TYPES = new Set([
  'checkout-preview',
  'email-saved',
  'withdraw',
  'cancel',
  'payment-aborted',
]);

function safeDate(now) {
  const date = now instanceof Date ? new Date(now.getTime()) : new Date(now);
  return Number.isNaN(date.getTime()) ? new Date() : date;
}

/** ISO timestamp in UTC (always ends with "Z"). */
export function utcIso(now = new Date()) {
  return safeDate(now).toISOString();
}

/** German display of a stored timestamp, always in UTC. */
export function formatUtc(value) {
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return '';
  const iso = date.toISOString();
  return `${iso.slice(8, 10)}.${iso.slice(5, 7)}.${iso.slice(0, 4)}, ${iso.slice(11, 16)} UTC`;
}

/** E-mail addresses are stored trimmed and lowercase. */
export function normalizeEmail(value = '') {
  return String(value ?? '')
    .trim()
    .toLowerCase()
    .slice(0, MAX_EMAIL_LENGTH);
}

/** Preview is reachable only with the explicit dev query flag. */
export function paymentPreviewRequested(search = '') {
  try {
    return new URLSearchParams(String(search || '')).get('zahlung') === 'vorschau';
  } catch {
    return false;
  }
}

/** Production builds never open the hidden payment preview. */
export function paymentPreviewAvailable(isDev = false, search = '') {
  return isDev === true && paymentPreviewRequested(search);
}

/** Both boxes start empty and must be checked by hand. */
export function initialConsents() {
  return { agb: false, immediate: false };
}

/**
 * Buy button state and the one sentence below it that says what is missing.
 * Only the two checkboxes decide whether the button is unlocked.
 */
export function checkoutReadiness({ agb = false, immediate = false } = {}) {
  const agbChecked = agb === true;
  const immediateChecked = immediate === true;
  if (agbChecked && immediateChecked) {
    return { ready: true, missing: '' };
  }
  if (!agbChecked && !immediateChecked) {
    return { ready: false, missing: MISSING_BOTH_MESSAGE };
  }
  if (!agbChecked) {
    return { ready: false, missing: MISSING_AGB_MESSAGE };
  }
  return { ready: false, missing: MISSING_IMMEDIATE_MESSAGE };
}

/** Monthly and, where offered, yearly price options for a paid plan. */
export function planTermOptions(planId) {
  const plan = AI_PLAN_BY_ID[planId];
  if (!plan || !(plan.priceMonthlyCents > 0)) return [];
  const options = [
    Object.freeze({
      id: 'monthly',
      label: 'Monatlich',
      priceCents: plan.priceMonthlyCents,
      priceLabel: `${formatEuroCents(plan.priceMonthlyCents)} im Monat`,
    }),
  ];
  if (plan.priceYearlyCents != null && plan.priceYearlyCents > 0) {
    options.push(
      Object.freeze({
        id: 'yearly',
        label: 'Jährlich',
        priceCents: plan.priceYearlyCents,
        priceLabel: `${formatEuroCents(plan.priceYearlyCents)} im Jahr`,
      }),
    );
  }
  return options;
}

export function planTermOption(planId, term = 'monthly') {
  const options = planTermOptions(planId);
  return options.find((option) => option.id === term) || options[0] || null;
}

/**
 * Builds the confirmation preview data. Refuses without both consents and
 * never starts a payment.
 */
export function buildCheckoutPreview({
  planId,
  term = 'monthly',
  agb = false,
  immediate = false,
  email = '',
  now = new Date(),
} = {}) {
  const plan = AI_PLAN_BY_ID[planId];
  const offer = plan ? planTermOption(plan.id, term) : null;
  if (!plan || !offer) {
    return { ok: false, error: 'Dieser Plan kann nicht gekauft werden.' };
  }
  const readiness = checkoutReadiness({ agb, immediate });
  if (!readiness.ready) {
    return { ok: false, error: readiness.missing };
  }
  return {
    ok: true,
    preview: {
      planId: plan.id,
      planName: plan.name,
      term: offer.id,
      termLabel: offer.label,
      priceCents: offer.priceCents,
      priceLabel: offer.priceLabel,
      agbConsent: true,
      immediateConsent: true,
      email: normalizeEmail(email),
      createdAt: utcIso(now),
      paymentConnected: PAYMENT_CONNECTED,
    },
  };
}

/** A double tap on the buy button must trigger only once. */
export function createPurchaseGuard() {
  let locked = false;
  return {
    get locked() {
      return locked;
    },
    tryStart() {
      if (locked) return false;
      locked = true;
      return true;
    },
    reset() {
      locked = false;
    },
  };
}

export function emptyBillingState() {
  return {
    version: 1,
    email: '',
    selectedPlanId: '',
    term: 'monthly',
    subscriptionStatus: 'none',
    updatedAt: null,
    events: [],
  };
}

function validPlanId(value) {
  return typeof value === 'string' && AI_PLAN_BY_ID[value] ? value : '';
}

function validTerm(value) {
  return value === 'yearly' ? 'yearly' : 'monthly';
}

function validStatus(value) {
  return value === 'preview' || value === 'withdrawn' || value === 'cancelled'
    ? value
    : 'none';
}

function isoOrNull(value) {
  if (typeof value !== 'string') return null;
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? null : date.toISOString();
}

function normalizeEvent(event) {
  if (!event || typeof event !== 'object' || !EVENT_TYPES.has(event.type)) return null;
  const at = isoOrNull(event.at);
  if (!at) return null;
  return {
    type: event.type,
    at,
    planId: validPlanId(event.planId),
    term: validTerm(event.term),
  };
}

/** Reads the local preview/billing record; malformed data falls back to empty. */
export function loadBillingState(storage) {
  try {
    const raw = storage?.getItem?.(BILLING_STORAGE_KEY);
    if (!raw) return emptyBillingState();
    const parsed = JSON.parse(raw);
    if (!parsed || typeof parsed !== 'object') return emptyBillingState();
    const events = Array.isArray(parsed.events)
      ? parsed.events
          .slice(-MAX_EVENTS)
          .map(normalizeEvent)
          .filter(Boolean)
      : [];
    return {
      version: 1,
      email: normalizeEmail(typeof parsed.email === 'string' ? parsed.email : ''),
      selectedPlanId: validPlanId(parsed.selectedPlanId),
      term: validTerm(parsed.term),
      subscriptionStatus: validStatus(parsed.subscriptionStatus),
      updatedAt: isoOrNull(parsed.updatedAt),
      events,
    };
  } catch {
    return emptyBillingState();
  }
}

function persistBillingState(storage, state) {
  try {
    storage?.setItem?.(BILLING_STORAGE_KEY, JSON.stringify(state));
  } catch {
    // Blocked storage: preview still works in memory, nothing is sent anywhere.
  }
  return state;
}

/**
 * Opens the confirmation preview and records the consent with a UTC time.
 * The actual app plan (quota) is never changed here.
 */
export function startCheckoutPreview(storage, input = {}) {
  const result = buildCheckoutPreview(input);
  if (!result.ok) return result;
  const preview = result.preview;
  const current = loadBillingState(storage);
  const email = preview.email || current.email;
  const next = {
    ...current,
    email,
    selectedPlanId: preview.planId,
    term: preview.term,
    subscriptionStatus: 'preview',
    updatedAt: preview.createdAt,
    events: [
      ...current.events,
      {
        type: 'checkout-preview',
        at: preview.createdAt,
        planId: preview.planId,
        term: preview.term,
      },
    ].slice(-MAX_EVENTS),
  };
  persistBillingState(storage, next);
  return { ...result, preview: { ...preview, email }, state: next };
}

export function saveBillingEmail(storage, email, now = new Date()) {
  const at = utcIso(now);
  const current = loadBillingState(storage);
  const clean = normalizeEmail(email);
  const next = {
    ...current,
    email: clean,
    updatedAt: at,
    events: [
      ...current.events,
      {
        type: 'email-saved',
        at,
        planId: current.selectedPlanId,
        term: current.term,
      },
    ].slice(-MAX_EVENTS),
  };
  return persistBillingState(storage, next);
}

/** Records a withdrawal or cancellation with a UTC timestamp. */
export function recordContractAction(storage, kind, { planId = '', now = new Date() } = {}) {
  if (kind !== 'withdraw' && kind !== 'cancel') return null;
  const at = utcIso(now);
  const current = loadBillingState(storage);
  const next = {
    ...current,
    selectedPlanId: validPlanId(planId) || current.selectedPlanId,
    subscriptionStatus: kind === 'withdraw' ? 'withdrawn' : 'cancelled',
    updatedAt: at,
    events: [
      ...current.events,
      {
        type: kind,
        at,
        planId: validPlanId(planId) || current.selectedPlanId,
        term: current.term,
      },
    ].slice(-MAX_EVENTS),
  };
  persistBillingState(storage, next);
  return {
    state: next,
    at,
    atLabel: formatUtc(at),
    status: next.subscriptionStatus,
    message: kind === 'withdraw' ? WITHDRAW_CONFIRMATION : CANCEL_CONFIRMATION,
  };
}

export const PAYMENT_WAITLIST_MAX = 200;
export const PAYMENT_WAITLIST_SUBJECT = 'Dayclear: Bescheid geben, wenn die Bezahlung startet';
export const PAYMENT_WAITLIST_RECIPIENT_NOTE =
  'Dayclear hat keine hinterlegte Empfängeradresse und keinen Server. Der Knopf öffnet nur einen Mail-Entwurf. Trag die Empfängeradresse im Mailprogramm ein; absenden musst du die Mail selbst.';
export const PAYMENT_FREE_NOTE =
  'Dayclear ist gerade kostenlos nutzbar. Eine Bezahlung ist noch nicht möglich; es entstehen keine Kosten.';

/** Trims optional waitlist contact text and strips control characters. */
export function cleanWaitlistContact(value = '') {
  return String(value ?? '')
    .replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, PAYMENT_WAITLIST_MAX);
}

/** Plain text for the waitlist mail draft or clipboard. */
export function formatPaymentWaitlistCopy({ contact = '', now = new Date() } = {}) {
  const date = safeDate(now);
  const day = `${String(date.getDate()).padStart(2, '0')}.${String(date.getMonth() + 1).padStart(2, '0')}.${date.getFullYear()}`;
  const clean = cleanWaitlistContact(contact);
  return [
    'Hallo Phil,',
    '',
    'bitte gib mir Bescheid, wenn die Bezahlung in Dayclear startet.',
    '',
    clean ? `Kontakt: ${clean}` : 'Kontakt: (bitte selbst eintragen)',
    `Notiert am ${day} auf diesem Gerät.`,
    '',
    'Gesendet aus Dayclear. Die Nachricht wird nicht automatisch verschickt.',
  ].join('\n');
}

/**
 * Prepared mail draft without a recipient address. Nothing is stored or sent;
 * the user adds the recipient in their mail program and sends it themselves.
 */
export function buildPaymentWaitlistMailto(input = {}) {
  const body = formatPaymentWaitlistCopy(input);
  return {
    href: `mailto:?subject=${encodeURIComponent(PAYMENT_WAITLIST_SUBJECT)}&body=${encodeURIComponent(body)}`,
    subject: PAYMENT_WAITLIST_SUBJECT,
    body,
  };
}

/**
 * Simulates an aborted payment: the current plan stays exactly as it was, and
 * one sentence says what happened.
 */
export function abortPreviewPayment(storage, { currentPlanId = 'free', now = new Date() } = {}) {
  const at = utcIso(now);
  const planId = validPlanId(currentPlanId) || 'free';
  const current = loadBillingState(storage);
  const next = {
    ...current,
    selectedPlanId: '',
    subscriptionStatus: 'none',
    updatedAt: at,
    events: [
      ...current.events,
      {
        type: 'payment-aborted',
        at,
        planId: current.selectedPlanId || planId,
        term: current.term,
      },
    ].slice(-MAX_EVENTS),
  };
  persistBillingState(storage, next);
  return {
    planId,
    changed: false,
    message: PAYMENT_ABORT_MESSAGE,
    at,
    atLabel: formatUtc(at),
  };
}

/** Lets the user delete their own billing account data without support. */
export function deleteBillingAccount(storage) {
  try {
    storage?.removeItem?.(BILLING_STORAGE_KEY);
  } catch {
    // Blocked storage: nothing to remove.
  }
  return emptyBillingState();
}
