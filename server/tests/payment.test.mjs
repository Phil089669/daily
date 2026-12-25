import { readAppSource } from './appSource.mjs';
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import path from 'node:path';
import {
  ACCOUNT_DELETED_MESSAGE,
  BILLING_STORAGE_KEY,
  CANCEL_CONFIRMATION,
  CANCEL_EXPLANATION,
  CANCEL_LABEL,
  CANCEL_NOW_LABEL,
  CONSENT_AGB_TEXT,
  CONSENT_IMMEDIATE_TEXT,
  MISSING_AGB_MESSAGE,
  MISSING_BOTH_MESSAGE,
  MISSING_IMMEDIATE_MESSAGE,
  PAYMENT_ABORT_MESSAGE,
  PAYMENT_CONNECTED,
  WITHDRAW_CONFIRMATION,
  WITHDRAW_EXPLANATION,
  WITHDRAW_LABEL,
  abortPreviewPayment,
  buildCheckoutPreview,
  checkoutReadiness,
  createPurchaseGuard,
  deleteBillingAccount,
  emptyBillingState,
  formatUtc,
  initialConsents,
  loadBillingState,
  normalizeEmail,
  paymentPreviewAvailable,
  paymentPreviewRequested,
  planTermOptions,
  recordContractAction,
  saveBillingEmail,
  startCheckoutPreview,
  utcIso,
} from '../../app/src/payment.js';

const root = process.cwd();
const source = (file) => readFileSync(path.join(root, file), 'utf8');

function memoryStorage(initial = {}) {
  const map = new Map(Object.entries(initial));
  return {
    map,
    getItem: (key) => (map.has(key) ? map.get(key) : null),
    setItem: (key, value) => map.set(key, String(value)),
    removeItem: (key) => map.delete(key),
  };
}

const fixedNow = new Date('2026-12-22T21:07:30.000Z');

test('Bezahlbereich: beide Kästchen starten leer und die Rechtstexte sind exakt', () => {
  assert.deepEqual(initialConsents(), { agb: false, immediate: false });
  assert.equal(CONSENT_AGB_TEXT, 'Ich stimme den AGB und der Widerrufsbelehrung zu.');
  assert.equal(
    CONSENT_IMMEDIATE_TEXT,
    'Ich verlange, dass Dayclear sofort beginnt, und mir ist bekannt, dass mein Widerrufsrecht damit endet.',
  );
  assert.equal(WITHDRAW_LABEL, 'Vertrag widerrufen');
  assert.equal(CANCEL_LABEL, 'Verträge hier kündigen');
  assert.equal(CANCEL_NOW_LABEL, 'Jetzt kündigen');
  assert.equal(PAYMENT_CONNECTED, false, 'ohne echten Anbieter bleibt die Zahlung unverbunden');
});

test('Bezahlbereich: Kaufknopf bleibt gesperrt, bis beide Kästchen gesetzt sind, und nennt in einem Satz die Lücke', () => {
  const none = checkoutReadiness({ agb: false, immediate: false });
  assert.deepEqual(none, { ready: false, missing: MISSING_BOTH_MESSAGE });
  const onlyImmediate = checkoutReadiness({ agb: false, immediate: true });
  assert.deepEqual(onlyImmediate, { ready: false, missing: MISSING_AGB_MESSAGE });
  const onlyAgb = checkoutReadiness({ agb: true, immediate: false });
  assert.deepEqual(onlyAgb, { ready: false, missing: MISSING_IMMEDIATE_MESSAGE });
  assert.deepEqual(checkoutReadiness({ agb: true, immediate: true }), { ready: true, missing: '' });

  for (const message of [MISSING_BOTH_MESSAGE, MISSING_AGB_MESSAGE, MISSING_IMMEDIATE_MESSAGE]) {
    assert.match(message, /^(Bitte|Es)[^.!?]*\.$/, 'genau ein Satz unter dem Knopf');
  }

  const refused = buildCheckoutPreview({ planId: 'limited', agb: true, immediate: false });
  assert.equal(refused.ok, false);
  assert.equal(refused.error, MISSING_IMMEDIATE_MESSAGE);
});

test('Bezahlbereich: Vorschau enthält Plan, Preis, Laufzeit und beide Häkchen, ohne Zahlung', () => {
  const monthly = buildCheckoutPreview({
    planId: 'limited',
    term: 'monthly',
    agb: true,
    immediate: true,
    email: '  Test.Person@Example.DE ',
    now: fixedNow,
  });
  assert.equal(monthly.ok, true);
  assert.equal(monthly.preview.planId, 'limited');
  assert.equal(monthly.preview.planName, 'Limited');
  assert.equal(monthly.preview.priceLabel, '1,49 € im Monat');
  assert.equal(monthly.preview.termLabel, 'Monatlich');
  assert.equal(monthly.preview.agbConsent, true);
  assert.equal(monthly.preview.immediateConsent, true);
  assert.equal(monthly.preview.email, 'test.person@example.de', 'E-Mail wird klein gespeichert');
  assert.equal(monthly.preview.createdAt, '2026-12-22T21:07:30.000Z');
  assert.equal(monthly.preview.paymentConnected, false);

  const options = planTermOptions('pro');
  assert.deepEqual(
    options.map((entry) => [entry.id, entry.label, entry.priceLabel]),
    [
      ['monthly', 'Monatlich', '4,99 € im Monat'],
      ['yearly', 'Jährlich', '39,99 € im Jahr'],
    ],
  );
  const yearly = buildCheckoutPreview({
    planId: 'pro',
    term: 'yearly',
    agb: true,
    immediate: true,
    now: fixedNow,
  });
  assert.equal(yearly.ok, true);
  assert.equal(yearly.preview.termLabel, 'Jährlich');
  assert.equal(yearly.preview.priceLabel, '39,99 € im Jahr');
  assert.equal(planTermOptions('free').length, 0);
  const unlimitedOptions = planTermOptions('unlimited');
  assert.deepEqual(
    unlimitedOptions.map((entry) => [entry.id, entry.label, entry.priceLabel]),
    [
      ['monthly', 'Monatlich', '19,99 € im Monat'],
      ['yearly', 'Jährlich', '149,99 € im Jahr'],
    ],
  );
  assert.equal(planTermOptions('all').length, 1);
});

test('Bezahlbereich: Doppeltipp auf den Kaufknopf löst nur einmal aus', () => {
  const guard = createPurchaseGuard();
  assert.equal(guard.tryStart(), true);
  assert.equal(guard.tryStart(), false);
  assert.equal(guard.tryStart(), false);
  assert.equal(guard.locked, true);
  guard.reset();
  assert.equal(guard.tryStart(), true);
  assert.equal(guard.tryStart(), false);

  const ui = source('app/src/PaymentPreview.jsx');
  assert.match(ui, /createPurchaseGuard\(\)/);
  assert.match(ui, /guardRef\.current\.tryStart\(\)/);
  assert.match(ui, /if \(!guardRef\.current\.tryStart\(\)\) return;/);
  assert.match(ui, /startCheckoutPreview\(/);
});

test('Bezahlbereich: E-Mail klein, Zeiten in UTC, Konto selbst löschbar', () => {
  assert.equal(normalizeEmail('  Foo.Bar@Example.COM '), 'foo.bar@example.com');
  assert.equal(normalizeEmail(null), '');
  assert.equal(utcIso(fixedNow), '2026-12-22T21:07:30.000Z');
  assert.equal(formatUtc('2026-12-22T21:07:30.000Z'), '22.12.2026, 21:07 UTC');

  const storage = memoryStorage();
  const started = startCheckoutPreview(storage, {
    planId: 'pro',
    term: 'yearly',
    agb: true,
    immediate: true,
    email: '  Foo.Bar@Example.COM ',
    now: fixedNow,
  });
  assert.equal(started.ok, true);
  assert.equal(started.preview.email, 'foo.bar@example.com');
  const storedRaw = storage.getItem(BILLING_STORAGE_KEY);
  const stored = JSON.parse(storedRaw);
  assert.equal(stored.email, 'foo.bar@example.com');
  assert.equal(stored.updatedAt, '2026-12-22T21:07:30.000Z');
  assert.match(stored.updatedAt, /Z$/);
  assert.equal(stored.events.at(-1).at, '2026-12-22T21:07:30.000Z');
  assert.equal(stored.subscriptionStatus, 'preview');

  const afterEmail = saveBillingEmail(storage, '  NEU@Example.DE ', new Date('2026-12-22T21:08:00Z'));
  assert.equal(afterEmail.email, 'neu@example.de');
  assert.equal(afterEmail.updatedAt, '2026-12-22T21:08:00.000Z');
  assert.equal(loadBillingState(storage).email, 'neu@example.de');

  const deleted = deleteBillingAccount(storage);
  assert.deepEqual(deleted, emptyBillingState());
  assert.equal(storage.getItem(BILLING_STORAGE_KEY), null);
  assert.equal(loadBillingState(storage).email, '');
  assert.equal(loadBillingState(storage).events.length, 0);
  assert.match(ACCOUNT_DELETED_MESSAGE, /gelöscht/);
});

test('Bezahlbereich: Widerruf und Kündigung mit Erklärung, Bestätigung und UTC-Zeit', () => {
  assert.match(WITHDRAW_EXPLANATION, /ohne Angabe von Gründen/);
  assert.match(CANCEL_EXPLANATION, /ohne Support/);
  assert.match(WITHDRAW_CONFIRMATION, /Widerruf vermerkt/);
  assert.match(CANCEL_CONFIRMATION, /Kündigung vermerkt/);

  const storage = memoryStorage();
  const withdrawn = recordContractAction(storage, 'withdraw', {
    planId: 'limited',
    now: fixedNow,
  });
  assert.equal(withdrawn.status, 'withdrawn');
  assert.equal(withdrawn.at, '2026-12-22T21:07:30.000Z');
  assert.equal(withdrawn.atLabel, '22.12.2026, 21:07 UTC');
  assert.equal(withdrawn.message, WITHDRAW_CONFIRMATION);
  assert.equal(JSON.parse(storage.getItem(BILLING_STORAGE_KEY)).events.at(-1).type, 'withdraw');
  assert.match(JSON.parse(storage.getItem(BILLING_STORAGE_KEY)).events.at(-1).at, /Z$/);

  const cancelled = recordContractAction(storage, 'cancel', {
    planId: 'limited',
    now: new Date('2026-12-22T21:10:00Z'),
  });
  assert.equal(cancelled.status, 'cancelled');
  assert.equal(cancelled.message, CANCEL_CONFIRMATION);
  assert.equal(cancelled.atLabel, '22.12.2026, 21:10 UTC');
  assert.equal(recordContractAction(storage, 'unknown'), null);
});

test('Bezahlbereich: abgebrochene Zahlung lässt den Plan unverändert und nennt einen Satz', () => {
  const storage = memoryStorage();
  const started = startCheckoutPreview(storage, {
    planId: 'pro',
    agb: true,
    immediate: true,
    now: fixedNow,
  });
  assert.equal(started.ok, true);

  const aborted = abortPreviewPayment(storage, {
    currentPlanId: 'limited',
    now: new Date('2026-12-22T21:09:00Z'),
  });
  assert.equal(aborted.planId, 'limited', 'aktueller Plan bleibt unverändert');
  assert.equal(aborted.changed, false);
  assert.equal(aborted.message, PAYMENT_ABORT_MESSAGE);
  assert.equal(aborted.at, '2026-12-22T21:09:00.000Z');
  assert.equal(aborted.atLabel, '22.12.2026, 21:09 UTC');
  assert.match(PAYMENT_ABORT_MESSAGE, /^[^.!?]*[.!?]$/, 'genau ein Satz zum Abbruch');
  assert.match(PAYMENT_ABORT_MESSAGE, /Plan bleibt unverändert/);
  const stored = JSON.parse(storage.getItem(BILLING_STORAGE_KEY));
  assert.equal(stored.subscriptionStatus, 'none');
  assert.equal(stored.selectedPlanId, '', 'abgebrochener Plan bleibt nicht als Auswahl hängen');
  assert.equal(stored.events.at(-1).type, 'payment-aborted');
  assert.match(stored.events.at(-1).at, /Z$/);
});

test('Bezahlbereich: Vorschau ist nur im Entwicklungsmodus mit Schalter erreichbar', () => {
  assert.equal(paymentPreviewRequested('?zahlung=vorschau'), true);
  assert.equal(paymentPreviewRequested('?foo=1&zahlung=vorschau'), true);
  assert.equal(paymentPreviewRequested('?zahlung=ja'), false);
  assert.equal(paymentPreviewRequested(''), false);
  assert.equal(paymentPreviewAvailable(false, '?zahlung=vorschau'), false);
  assert.equal(paymentPreviewAvailable(true, '?zahlung=vorschau'), true);

  const app = readAppSource();
  assert.match(app, /import\.meta\.env\.DEV === true \|\| import\.meta\.env\.VITE_PAYMENT_PREVIEW === '1'/);
  assert.match(app, /IS_PUBLIC_APP && paymentPreviewAvailable\(previewFlag, window\.location\.search\)/);
  assert.doesNotMatch(app, /paymentPreviewAvailable\(true/, 'Vorschau nie fest eingeschaltet');

  const pro = source('app/src/ProView.jsx');
  assert.match(pro, /PAYMENT_CONNECTED === true \|\| paymentPreview === true/);
  assert.match(pro, /Noch nicht buchbar – Bezahlung in Vorbereitung/);
  assert.match(pro, /Dayclear ist gerade kostenlos nutzbar/);
  assert.equal(pro.includes('Kaufen'), false, 'keine Kauf-Schaltfläche in den Plänen');
  assert.match(pro, /<SubscriptionArea currentPlanId=\{currentPlanId\} \/>/);
});

test('Bezahlbereich: Oberfläche erfüllt Kästchen, Links, Barrierefreiheit und genaue Beschriftungen', () => {
  const ui = source('app/src/PaymentPreview.jsx');
  assert.match(ui, /<input\s*\n\s*id="pay-agb"\s*\n\s*type="checkbox"\s*\n\s*checked=\{agb\}/);
  assert.match(ui, /<input\s*\n\s*id="pay-immediate"\s*\n\s*type="checkbox"\s*\n\s*checked=\{immediate\}/);
  assert.match(ui, /useState\(false\);\s*\n\s*const \[immediate, setImmediate\] = useState\(false\)/);
  assert.doesNotMatch(ui, /defaultChecked/);
  assert.match(ui, /const \[agb, setAgb\] = useState\(false\);/);
  assert.match(ui, /legalHref\('agb'\)/);
  assert.match(ui, /legalHref\('widerruf'\)/);
  assert.match(ui, />\s*AGB\s*<\/a>/);
  assert.match(ui, />\s*Widerrufsbelehrung\s*<\/a>/);
  assert.match(ui, />\s*Widerrufsrecht\s*<\/a>/);
  assert.match(ui, /disabled=\{!readiness\.ready\}/);
  assert.match(ui, /aria-describedby="pay-missing"/);
  assert.match(ui, /id="pay-missing"[\s\S]{0,180}role="status"[\s\S]{0,80}aria-live="polite"/);
  assert.match(ui, /role="alert"/);
  assert.match(ui, /aria-live="polite"/);
  assert.match(ui, /data-checkout-preview="1"/);
  assert.match(ui, /Bestätigung vor dem Kauf/);
  assert.match(ui, /<dt>Plan<\/dt>/);
  assert.match(ui, /<dt>Preis<\/dt>/);
  assert.match(ui, /<dt>Laufzeit<\/dt>/);
  assert.match(ui, /data-consent-summary="agb"/);
  assert.match(ui, /data-consent-summary="immediate"/);
  assert.match(ui, /\{WITHDRAW_LABEL\}/);
  assert.match(ui, /\{CANCEL_LABEL\}/);
  assert.match(ui, /\{CANCEL_NOW_LABEL\}/);
  assert.match(ui, /Abo-Bereich/);
  assert.match(ui, /Konto löschen/);
  assert.match(ui, /Konto wirklich löschen/);
  assert.match(ui, /Zahlung abbrechen/);
  assert.match(ui, /onChange=\{\(event\) => setEmail\(normalizeEmail\(event\.target\.value\)\)\}/);
  assert.match(ui, /onChange=\{\(event\) => setEmailDraft\(normalizeEmail\(event\.target\.value\)\)\}/);

  // Real checkboxes stay native, so Tab and Space work; the label is the full hit row.
  const css = source('app/src/public.css');
  assert.match(css, /\.pay-consent\s*\{[\s\S]*?min-height:\s*52px/);
  assert.match(css, /\.pay-consent input\s*\{[\s\S]*?width:\s*28px;[\s\S]*?height:\s*28px/);
  assert.match(css, /\.pay-consent:focus-within/);
  assert.match(css, /\.pay-field input:focus-visible/);
});

test('Bezahlbereich: Rechtsseiten der Kästchen sind die bestehenden Seiten', () => {
  const ui = source('app/src/PaymentPreview.jsx');
  const agbLinks = [...ui.matchAll(/legalHref\('agb'\)/g)];
  const widerrufLinks = [...ui.matchAll(/legalHref\('widerruf'\)/g)];
  assert.ok(agbLinks.length >= 1, 'AGB-Link fehlt');
  assert.ok(widerrufLinks.length >= 2, 'Widerrufsbelehrung und Widerrufsrecht brauchen Links');
});
