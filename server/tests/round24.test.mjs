import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, existsSync } from 'node:fs';
import path from 'node:path';
import {
  PAYMENT_CONNECTED,
  PAYMENT_FREE_NOTE,
  PAYMENT_WAITLIST_RECIPIENT_NOTE,
  PAYMENT_WAITLIST_SUBJECT,
  buildPaymentWaitlistMailto,
  cleanWaitlistContact,
  formatPaymentWaitlistCopy,
} from '../../app/src/payment.js';
import {
  AI_PLANS,
  AI_PLAN_BY_ID,
} from '../../src/lib/aiPlans.js';
import {
  WISH_EXPORT_PREFIX,
  WISH_MAIL_MAX_CHARS,
  addWish,
  buildWishListMailto,
  buildWishListText,
  buildWishMailto,
  formatWishDate,
} from '../../app/src/wishes.js';

const root = process.cwd();
const read = (relative) => readFileSync(path.join(root, relative), 'utf8');
const NOW = new Date(2026, 11, 24, 12, 0, 0);

test('Runde 24: Bezahlung bleibt ehrlich, Pläne sind nicht kaufbar und die Warteliste erfindet keine Adresse', () => {
  assert.equal(PAYMENT_CONNECTED, false, 'ohne echten Anbieter bleibt die Zahlung unverbunden');
  assert.match(PAYMENT_FREE_NOTE, /Dayclear ist kostenlos nutzbar/);
  assert.match(PAYMENT_FREE_NOTE, /Bezahlung ist nicht angeschlossen/);
  assert.match(PAYMENT_FREE_NOTE, /keine Kosten/);

  // Waitlist mail draft: no recipient, nothing sent or stored, honest note.
  const cleaned = cleanWaitlistContact('  name@beispiel.de\u0000\n bitte melden  ');
  assert.equal(cleaned, 'name@beispiel.de bitte melden');
  assert.equal(cleanWaitlistContact('x'.repeat(500)).length, 200);
  const mail = buildPaymentWaitlistMailto({ contact: 'name@beispiel.de', now: NOW });
  assert.match(mail.href, /^mailto:\?subject=/);
  assert.equal(/^mailto:[^?]+@/.test(mail.href), false, 'keine erfundene Empfängeradresse');
  assert.match(decodeURIComponent(mail.href), /Dayclear: Bei Interesse an der Bezahlung/);
  assert.match(mail.body, /bitte melde dich bei mir, wenn die Bezahlung in Dayclear startet/);
  assert.match(mail.body, /Kontakt: name@beispiel\.de/);
  assert.match(mail.body, /Erstellt am 24\.12\.2026 mit Dayclear\./);
  assert.equal(/Notiert|gespeichert|angemeldet/i.test(mail.body), false, 'Mail-Entwurf behauptet keine Speicherung');
  const withoutContact = buildPaymentWaitlistMailto({ now: NOW });
  assert.match(withoutContact.body, /Kontakt: \(bitte selbst eintragen\)/);
  assert.match(PAYMENT_WAITLIST_SUBJECT, /Bei Interesse/);
  assert.match(PAYMENT_WAITLIST_RECIPIENT_NOTE, /keine hinterlegte Empfängeradresse/);
  assert.match(PAYMENT_WAITLIST_RECIPIENT_NOTE, /absenden musst du die Mail selbst/);
  assert.equal(formatPaymentWaitlistCopy({ contact: 'x', now: NOW }), withoutContact.body.replace('(bitte selbst eintragen)', 'x'));

  // Plan texts say "geplant" instead of implying a current purchase.
  for (const plan of AI_PLANS.filter((entry) => entry.priceMonthlyCents > 0)) {
    assert.equal(plan.includes.some((line) => /zahlbar/.test(line)), false, plan.name);
  }
  assert.ok(AI_PLAN_BY_ID.pro.includes.some((line) => /Monatlich oder jährlich geplant/.test(line)));
  assert.ok(AI_PLAN_BY_ID.unlimited.includes.some((line) => /Monatlich oder jährlich geplant/.test(line)));

  const pro = read('app/src/ProView.jsx');
  assert.match(pro, /\{PAYMENT_FREE_NOTE\}/);
  assert.equal(pro.includes('kostenlos nutzbar.'), false, 'Free-Hinweis steht nur einmal über PAYMENT_FREE_NOTE');
  assert.equal(pro.includes("'Leistungen ansehen'"), false, 'keine wörtlichen Hochkommas um Leistungen ansehen');
  assert.match(pro, /^\s*Leistungen ansehen$/m);
  assert.match(pro, /Bezahlung nicht angeschlossen/);
  assert.equal(pro.includes('in Vorbereitung'), false);
  assert.equal(pro.includes('noch nicht buchbar'), false);
  assert.equal(pro.includes('Kaufen'), false, 'keine Kauf-Schaltfläche oder Kauf-Aufforderung in den Plänen');
  assert.match(pro, /canOpenCheckout \? <CheckoutLegalNotice/);
  assert.match(pro, /<PaymentWaitlistCard \/>/);
  assert.match(pro, /Prüfung auf diesem Gerät/);
  assert.match(pro, /keine serverseitige Prüfung/);

  const waitlist = read('app/src/PaymentWaitlistCard.jsx');
  assert.match(waitlist, /Bei Interesse melden/);
  assert.match(waitlist, /data-waitlist-mailto/);
  assert.match(waitlist, /data-waitlist-copy/);
  assert.match(waitlist, /PAYMENT_WAITLIST_RECIPIENT_NOTE/);
  assert.equal(/localStorage|sessionStorage|fetch\(|XMLHttpRequest|sendBeacon/.test(waitlist), false, 'Warteliste speichert und sendet nichts');

  const landing = read('public/start/index.html');
  assert.match(landing, /Dayclear ist kostenlos nutzbar/);
  assert.equal(landing.includes('noch nicht buchbar'), false);
  assert.match(landing, /Kann ich mich für die Bezahlung vormerken lassen\?/);
  // Runde 25: Die Landing nennt die angeschlossene Warteliste und sagt ehrlich,
  // dass es keine automatische Benachrichtigung gibt.
  assert.match(landing, /automatische\s+Benachrichtigung\s+gibt es nicht/);
  assert.match(landing, /Mail-Entwurf/);
  assert.match(landing, /mailto|Mail-Entwurf/);
});

test('Runde 24: Wunschkasten exportiert alle Wünsche als Datei und kürzt lange Mail-Entwürfe ehrlich', () => {
  let book = [];
  book = addWish(book, { text: 'Wochenübersicht für offene Aufgaben mit Fächern, Fälligkeit und klarer Reihenfolge', category: 'planung' }, 1000).wishes;
  book = addWish(book, { text: 'Dunkles Druckblatt mit ruhigen Kontrasten und klaren Linien für alle Seiten', category: 'bedienung' }, 2000).wishes;
  const text = buildWishListText(book, NOW);
  assert.match(text, /^Dayclear-Wunschliste/);
  assert.match(text, /Stand: 24\.12\.2026/);
  assert.match(text, /Wünsche: 2/);
  assert.match(text, /1\. (Planung & Kalender|Bedienung & Aussehen)/);
  assert.match(text, /2\. (Planung & Kalender|Bedienung & Aussehen)/);
  assert.match(text, /Wochenübersicht für offene Aufgaben/);
  assert.match(text, /Dunkles Druckblatt/);
  assert.match(text, /Empfängeradresse im Mailprogramm eintragen/);
  assert.match(text, /keine hinterlegte Adresse und keinen Server/);
  assert.equal(text.includes('@'), false, 'Export enthält keine erfundene Adresse');
  assert.match(formatWishDate(1000), /^01\.01\.1970$/);
  assert.equal(formatWishDate('kaputt'), 'ohne Datum');
  assert.match(buildWishListText([], NOW), /Noch keine Wünsche gespeichert/);

  const mail = buildWishListMailto(book, { maxChars: WISH_MAIL_MAX_CHARS });
  assert.match(mail.href, /^mailto:\?subject=/);
  assert.equal(/^mailto:[^?]+@/.test(mail.href), false, 'keine Empfängeradresse im Mail-Entwurf');
  assert.equal(mail.truncated, false);
  assert.equal(mail.included, 2);
  assert.equal(mail.total, 2);
  const decoded = decodeURIComponent(mail.href);
  assert.match(decoded, /Wochenübersicht für offene Aufgaben mit Fächern/);
  assert.match(decoded, /Dunkles Druckblatt/);
  assert.match(decoded, /Bitte Empfänger im Mailprogramm eintragen/);

  // Long lists are shortened; the export file stays complete.
  const short = buildWishListMailto(book, { maxChars: 400 });
  assert.equal(short.truncated, true);
  assert.ok(short.body.length <= 650, 'gekürzter Entwurf bleibt benutzbar');
  assert.match(short.body, /… gekürzt:/);
  assert.match(short.body, /exportierten Datei/);
  assert.ok(short.included < 2);
  assert.equal(short.total, 2);
  assert.match(decodeURIComponent(short.href), /^mailto:\?subject=Dayclear-Wünsche&body=Hallo Phil/);

  // Per-wish mail draft still has no recipient and keeps the hint.
  const one = buildWishMailto(book[0]);
  assert.match(one, /^mailto:\?subject=/);
  assert.match(decodeURIComponent(one), /keine Adresse hinterlegt/);
  assert.equal(WISH_EXPORT_PREFIX, 'dayclear-wuensche');

  const section = read('app/src/settings/WishesSection.jsx');
  assert.match(section, /buildWishListText/);
  assert.match(section, /buildWishListMailto/);
  assert.match(section, /data-wishes-export/);
  assert.match(section, /data-wishes-mailto-all/);
  assert.match(section, /data-wishes-copy-all/);
  assert.match(section, /data-wishes-mailto-truncated/);
  assert.match(section, /downloadWishFile/);
  assert.match(section, /WISH_EXPORT_PREFIX/);
  assert.match(section, /Liste exportieren \(\.txt\)/);
  assert.match(section, /WISH_SEND_NOTE/);
  assert.match(section, /keine hinterlegte Adresse und keinen automatischen Versand/);
  assert.match(section, /Wunsch speichern/);
  assert.match(section, /if \(persist\(removeWish\(wishes, wish\.id\)\)\) \{\s*setNotice\('Wunsch entfernt\.'\);/);
  assert.ok(section.indexOf('setWishes(next);') > section.indexOf('if (!saved)'));
});

test('Runde 24: Sicherheit und Planprüfung werden ohne falsche Versprechen dokumentiert', () => {
  const legal = read('app/src/settings/LegalSection.jsx');
  assert.equal(legal.includes('bei uns sicher'), false, 'kein pauschales Sicherheitsversprechen');
  assert.match(legal, /nicht verschlüsselt/);
  assert.match(legal, /wer Zugriff auf\s+dein Gerät oder dein Browserprofil hat/);
  assert.match(legal, /keine serverseitige\s+Planprüfung/);
  assert.match(legal, /Dayclear ist kostenlos nutzbar/);
  assert.match(legal, /Bezahlung ist nicht\s+angeschlossen/);
  assert.match(legal, /Pläne zeigen Preise und Grenzen/);

  const payDoc = 'docs/ZAHLUNG-VORBEREITUNG.md';
  const secDoc = 'docs/SICHERHEIT-PLANPRUEFUNG.md';
  assert.equal(existsSync(path.join(root, payDoc)), true);
  assert.equal(existsSync(path.join(root, secDoc)), true);
  const pay = read(payDoc);
  assert.match(pay, /Dayclear ist \*\*gerade kostenlos nutzbar\*\*/);
  assert.match(pay, /PAYMENT_CONNECTED = false/);
  assert.match(pay, /keine automatische Warteliste/);
  assert.match(pay, /POST \/api\/billing\/checkout-session/);
  assert.match(pay, /POST \/api\/billing\/webhook/);
  assert.match(pay, /POST \/api\/ai\/authorize/);
  assert.match(pay, /PAYMENT_PROVIDER_SECRET_KEY/);
  assert.match(pay, /Kein Zahlungsanbieter ausgewählt oder angeschlossen/);
  assert.match(pay, /keine empfängeradresse|Empfängeradresse/i);
  assert.match(pay, /Widerrufsbelehrung/);
  assert.match(pay, /Minderjährige/);
  const sec = read(secDoc);
  assert.match(sec, /keine serverseitige\s+Planprüfung/i);
  assert.match(sec, /Keine serverseitige Durchsetzung/);
  assert.match(sec, /localStorage/);
  assert.match(sec, /8 Anbieteraufrufe pro Tag/);
  assert.match(sec, /248 pro Monat/);
  assert.match(sec, /AES-GCM/);
  assert.match(sec, /nicht exportierbarer `CryptoKey`/);
  assert.match(sec, /POST \/api\/ai\/authorize/);
  assert.match(sec, /Manipulierte lokale Daten/);

  const css = read('app/src/publicPolish.css');
  assert.ok(css.includes('/* Runde 24: ehrlicher Bezahlstatus'));
  assert.ok(css.includes('.dc-waitlist'));
  assert.ok(css.includes("html[data-design='dayclear'][data-dc-theme='light'] .dc-waitlist"));
  assert.ok(css.includes("html[data-design='dayclear'][data-dc-theme='light'] .pro-plan__state"));
});
