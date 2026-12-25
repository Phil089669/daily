import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, existsSync } from 'node:fs';
import path from 'node:path';
import {
  AI_FAIR_DAILY_CALLS,
  AI_FAIR_MONTHLY_MAX_CALLS,
  AI_PLANS,
  AI_PLAN_BY_ID,
  AI_WORST_CASE_ACTION_CENTS,
  UNLIMITED_REMAINING,
  authorizeLocalAiAction,
  formatPlanActionLine,
  quotaExhaustedMessage,
  quotaLowMessage,
  quotaSummary,
} from '../../src/lib/aiPlans.js';
import {
  buildSampleTrial,
  SAMPLE_MATERIAL,
  SAMPLE_TRIAL_LABEL,
  SAMPLE_TRIAL_NOTE,
} from '../../app/src/sampleTrial.js';
import {
  WISH_CATEGORIES,
  WISH_LIST_MAX,
  WISH_PRIVACY_NOTE,
  WISH_STORAGE_KEY,
  addWish,
  buildWishMailto,
  cleanWishText,
  formatWishForCopy,
  loadWishes,
  removeWish,
  saveWishes,
  wishCategoryLabel,
} from '../../app/src/wishes.js';
import { AI_DAILY_CALL_LIMIT, AI_MONTHLY_CALL_LIMIT, AI_DEFAULT_MONTHLY_USD } from '../../app/src/aiBudget.js';
import { AI_PRICING } from '../../src/lib/browserAi.js';
import { examQuotaCheck } from '../../app/src/examMode.js';

const root = process.cwd();
const read = (relative) => readFileSync(path.join(root, relative), 'utf8');
const NOW = new Date(2026, 11, 24, 12, 0, 0);

function memoryStorage(initial = {}) {
  const map = new Map(Object.entries(initial));
  return {
    map,
    getItem: (key) => (map.has(key) ? map.get(key) : null),
    setItem: (key, value) => map.set(key, String(value)),
    removeItem: (key) => map.delete(key),
  };
}

test('Runde 23: Preise, Unlimited und die Limit-Datei decken den schlimmsten Fall', () => {
  assert.deepEqual(
    AI_PLANS.map((plan) => [plan.name, plan.priceMonthlyCents, plan.priceYearlyCents]),
    [
      ['Frei', 0, null],
      ['Limited', 149, null],
      ['Pro', 499, 3999],
      ['Alles', 999, null],
      ['Unlimited', 1999, 14999],
    ],
  );
  assert.equal(AI_PLAN_BY_ID.unlimited.actionsPerMonth, null);
  assert.equal(AI_PLAN_BY_ID.unlimited.fairUse, true);
  assert.equal(AI_PLAN_BY_ID.unlimited.priceMonthlyCents > AI_PLAN_BY_ID.all.priceMonthlyCents, true);
  assert.equal(AI_PLAN_BY_ID.unlimited.priceYearlyCents > AI_PLAN_BY_ID.pro.priceYearlyCents, true);
  assert.match(AI_PLAN_BY_ID.unlimited.summary, /ohne Monatsgrenze in der App/);
  assert.match(AI_PLAN_BY_ID.unlimited.summary, /eigenen Schlüssel/);
  assert.match(AI_PLAN_BY_ID.unlimited.summary, /faire Tagesgrenze/);
  assert.match(AI_PLAN_BY_ID.unlimited.summary, /damit niemand draufzahlt/);
  assert.equal(
    formatPlanActionLine(AI_PLAN_BY_ID.unlimited),
    'Keine Monatsgrenze in der App · eigener KI-Schlüssel oder faire Tagesgrenze',
  );
  assert.ok(AI_PLAN_BY_ID.unlimited.includes.some((line) => /eigenen Schlüssel/.test(line)));
  assert.ok(AI_PLAN_BY_ID.unlimited.includes.some((line) => /Tagesgrenze/.test(line)));

  // Tages- und Monatsgrenze der App entsprechen der Kostenrechnung.
  assert.equal(AI_DAILY_CALL_LIMIT, AI_FAIR_DAILY_CALLS);
  assert.equal(AI_MONTHLY_CALL_LIMIT, AI_FAIR_MONTHLY_MAX_CALLS);
  assert.equal(AI_DAILY_CALL_LIMIT, 8);
  assert.equal(AI_MONTHLY_CALL_LIMIT, 248);
  assert.equal(AI_DEFAULT_MONTHLY_USD, 8);
  assert.equal(AI_WORST_CASE_ACTION_CENTS, 5);

  // Jeder bezahlte Plan bleibt monatlich und jährlich unter dem Preis.
  for (const plan of AI_PLANS.filter((entry) => entry.priceMonthlyCents > 0 && entry.actionsPerMonth != null)) {
    assert.ok(plan.actionsPerMonth * AI_WORST_CASE_ACTION_CENTS < plan.priceMonthlyCents, plan.name);
    if (plan.priceYearlyCents != null) {
      assert.ok(plan.actionsPerMonth * 12 * AI_WORST_CASE_ACTION_CENTS < plan.priceYearlyCents, plan.name);
    }
  }
  assert.ok(AI_FAIR_DAILY_CALLS * 31 * AI_WORST_CASE_ACTION_CENTS < AI_PLAN_BY_ID.unlimited.priceMonthlyCents);
  assert.ok(AI_FAIR_DAILY_CALLS * 366 * AI_WORST_CASE_ACTION_CENTS < AI_PLAN_BY_ID.unlimited.priceYearlyCents);

  // Kostenmodell gegen die echte Preisliste in browserAi.js prüfen.
  const standardPrice = AI_PRICING.find((entry) => entry.model === 'gemini-3.8-flash');
  assert.ok(standardPrice, 'Standardmodell Gemini 3.8 Flash fehlt in AI_PRICING');
  const worstCaseUsd = (31000 / 1_000_000) * standardPrice.inputPerM + (6000 / 1_000_000) * standardPrice.outputPerM;
  assert.equal(Math.ceil(worstCaseUsd * 100), AI_WORST_CASE_ACTION_CENTS);
  const browserAiSource = read('src/lib/browserAi.js');
  assert.match(browserAiSource, /const MAX_SOURCE_CHARS = 36000;/);
  assert.match(browserAiSource, /maxTokens: 6000/);

  // Unlimited lässt in der App alles zu, zählt nur mit und meldet keinen Rest.
  const quota = quotaSummary({ planId: 'unlimited', month: '2026-12', used: 900 }, NOW);
  assert.equal(quota.unlimited, true);
  assert.equal(quota.limit, null);
  assert.equal(quota.remaining, UNLIMITED_REMAINING);
  assert.equal(Number.isFinite(quota.remaining), true);
  assert.equal(quota.remaining <= 0, false);
  assert.equal(quota.exhausted, false);
  assert.equal(quota.low, false);
  assert.equal(quotaLowMessage(quota), '');
  assert.equal(quotaExhaustedMessage(quota), '');
  // Die Prüfungen der App (Lernen, Prüfung, Fotos) bleiben mit Unlimited offen.
  assert.equal(Boolean(quota && quota.remaining <= 0), false);
  assert.equal(quota && quota.remaining < 6, false);
  assert.equal(Number.isFinite(quota.remaining) && quota.remaining >= 2, true);
  const examCheck = examQuotaCheck(quota, { reserveGrading: true });
  assert.equal(examCheck.ok, true);
  assert.equal(examCheck.missing, 0);
  let current = { planId: 'unlimited', month: '2026-12', used: 900 };
  for (let index = 0; index < 500; index += 1) {
    const decision = authorizeLocalAiAction(current, { now: NOW });
    assert.equal(decision.allowed, true);
    assert.equal(decision.summary.remaining <= 0, false);
    current = decision.quota;
  }
  assert.equal(current.used, 1400);
  assert.match(read('app/src/ExamMode.jsx'), /Keine Monatsgrenze/);

  // Die Anzeige in den Komponenten kennt den Unlimited-Fall.
  const planUi = read('src/components/AiPlanUi.jsx');
  assert.match(planUi, /Keine Monatsgrenze in der App/);
  assert.match(planUi, /quota\.unlimited/);
  assert.match(planUi, /keine Monatsgrenze/);
  const pro = read('app/src/ProView.jsx');
  assert.match(pro, /Fünf Pläne/);
  assert.match(pro, /Die fünf Pläne/);
  assert.match(pro, /Unlimited ehrlich erklärt/);
  assert.match(pro, /Dayclear bezahlt keine KI/);
});

test('Runde 23: Gratis-Testlauf ist festes Beispielmaterial ohne Schlüssel und ohne Aktion', () => {
  const trial = buildSampleTrial();
  assert.equal(trial.actionCost, 0);
  assert.equal(trial.requiresKey, false);
  assert.equal(trial.material, SAMPLE_MATERIAL);
  assert.ok(trial.cards.length >= 3);
  assert.ok(trial.cards.every((card) => card.front.length > 4 && card.back.length > 10));
  assert.match(SAMPLE_TRIAL_LABEL, /mitgeliefertem Beispielmaterial/);
  assert.match(SAMPLE_TRIAL_NOTE, /kein Schlüssel/);
  assert.match(SAMPLE_TRIAL_NOTE, /0 Aktionen/);
  assert.ok(SAMPLE_MATERIAL.text.length > 120);

  // Reine Funktionen, kein Netzwerk, kein Speicherzugriff, kein Schlüssel.
  const source = read('app/src/sampleTrial.js');
  assert.doesNotMatch(source, /fetch\(|localStorage|sessionStorage|apiKey|x-goog-api-key/);
  const card = read('app/src/SampleTrialCard.jsx');
  assert.match(card, /data-sample-trial/);
  assert.match(card, /data-sample-trial-toggle/);
  assert.match(card, /data-sample-trial-result/);
  assert.match(card, /Beispiel/);
  assert.match(card, /kein Schlüssel/);
  assert.match(card, /0 Aktionen/);
  assert.match(card, /So geht es mit deinem eigenen Schlüssel weiter/);
  assert.match(card, /Google-Gemini-Schlüssel/);
  assert.match(card, /Einstellungen → KI → Schlüssel/);
  assert.doesNotMatch(card, /fetch\(|localStorage|sessionStorage/);
  assert.match(card, /onOpenKey/);

  const intro = read('app/src/IntroSlides.jsx');
  assert.match(intro, /<SampleTrialCard compact \/>/);
  const settings = read('app/src/PublicSettingsView.jsx');
  assert.match(settings, /<SampleTrialCard compact onOpenKey=\{openAiKeyTab\} \/>/);
  assert.match(settings, /const openAiKeyTab = \(\) => \{/);
});

test('Runde 23: Wunschkasten speichert nur lokal, mit Kategorien, Kopieren und Mail-Entwurf ohne Adresse', () => {
  assert.ok(WISH_CATEGORIES.length >= 4);
  assert.equal(wishCategoryLabel('lernplan'), 'Sonstiges');
  assert.equal(wishCategoryLabel('lernen'), 'Lernen & Karten');
  assert.equal(cleanWishText('  Neue\n\nIdee\u0007  '), 'Neue Idee');
  assert.equal(cleanWishText('x'.repeat(700)).length, 500);
  assert.match(WISH_PRIVACY_NOTE, /nur in diesem Browser auf diesem Gerät/);
  assert.match(WISH_PRIVACY_NOTE, /keinen Server/);
  assert.match(WISH_PRIVACY_NOTE, /Sicherung und Geräte-Sync enthalten sie nicht/);

  const storage = memoryStorage();
  assert.deepEqual(loadWishes(storage), []);
  assert.equal(saveWishes([], storage), true);
  assert.equal(storage.getItem(WISH_STORAGE_KEY), '[]');

  let result = addWish([], { text: '  Wochenübersicht für offene Aufgaben  ', category: 'planung' }, 1000);
  assert.equal(result.ok, true);
  assert.equal(result.wish.text, 'Wochenübersicht für offene Aufgaben');
  assert.equal(result.wish.category, 'planung');
  assert.equal(result.wishes.length, 1);
  assert.equal(saveWishes(result.wishes, storage), true);
  assert.deepEqual(loadWishes(storage), result.wishes);

  result = addWish(result.wishes, { text: '', category: 'lernen' }, 2000);
  assert.equal(result.ok, false);
  assert.match(result.error, /schreibe zuerst/);
  result = addWish(result.wishes, { text: 'Zweiter Wunsch', category: 'unbekannt' }, 2001);
  assert.equal(result.ok, true);
  assert.equal(result.wish.category, 'sonstiges');
  assert.equal(result.wishes[0].text, 'Zweiter Wunsch');
  assert.equal(result.wishes.length, 2);

  const copyText = formatWishForCopy(result.wishes[0]);
  assert.match(copyText, /^Dayclear-Wunsch \(Sonstiges\)/);
  assert.match(copyText, /Zweiter Wunsch/);
  const mailto = buildWishMailto(result.wishes[0]);
  assert.ok(mailto.startsWith('mailto:?subject='));
  assert.equal(mailto.includes('@'), false, 'keine erfundene Empfängeradresse');
  assert.match(decodeURIComponent(mailto), /Bitte Empfänger im Mailprogramm eintragen/);
  assert.match(decodeURIComponent(mailto), /Zweiter Wunsch/);

  const afterRemove = removeWish(result.wishes, result.wishes[0].id);
  assert.equal(afterRemove.length, 1);
  assert.equal(removeWish([], 'x').length, 0);

  // Kaputte oder fremde Speicherdaten führen zu einer leeren Liste.
  const broken = memoryStorage({ [WISH_STORAGE_KEY]: '{kaputt' });
  assert.deepEqual(loadWishes(broken), []);
  const foreign = memoryStorage({
    [WISH_STORAGE_KEY]: JSON.stringify([
      { id: 'a', text: 'Gültig', category: 'ki', createdAt: 5, extra: 'x' },
      { id: 'b', text: '   ', category: 'ki', createdAt: 6 },
      null,
    ]),
  });
  assert.deepEqual(loadWishes(foreign), [{ id: 'a', text: 'Gültig', category: 'ki', createdAt: 5 }]);
  assert.equal(WISH_LIST_MAX > 1, true);

  // Ohne Speicher meldet der Wunschkasten ehrlich, dass nichts gespeichert wurde.
  const blocked = { getItem: () => null, setItem: () => { throw new Error('voll'); } };
  assert.equal(saveWishes(result.wishes, blocked), false);

  const section = read('app/src/settings/WishesSection.jsx');
  assert.match(section, /Wunsch speichern/);
  assert.match(section, /Kopieren/);
  assert.match(section, /Mail-Entwurf/);
  assert.match(section, /data-wishes-privacy/);
  assert.match(section, /Meine Wünsche/);
  assert.match(section, /Entfernen/);
  // Runde 25: Kopieren und der ehrliche Auswahl-Ersatzweg leben im gemeinsamen Helfer.
  const clipboard = read('app/src/clipboard.js');
  assert.match(clipboard, /navigator\.clipboard/);
  assert.match(clipboard, /execCommand\('copy'\)/);
  assert.match(section, /copyToClipboard/);
  assert.match(section, /CopySelection/);
  assert.match(section, /Die Liste bleibt wie zuletzt gespeichert/);
  assert.match(section, /if \(persist\(removeWish\(wishes, wish\.id\)\)\) \{\s*setNotice\('Wunsch entfernt\.'\);/);
  assert.ok(section.indexOf('setWishes(next);') > section.indexOf('if (!saved)'), 'State erst nach erfolgreichem Speichern setzen');
  // IDs kollidieren auch nach Entfernen und gleicher Millisekunde nicht.
  const one = addWish([], { text: 'A', category: 'ki' }, 5000);
  const two = addWish(one.wishes, { text: 'B', category: 'ki' }, 5000);
  assert.notEqual(one.wish.id, two.wish.id);
  const three = addWish([two.wishes[0]], { text: 'C', category: 'ki' }, 5000);
  assert.notEqual(two.wish.id, three.wish.id);
  const settings = read('app/src/PublicSettingsView.jsx');
  assert.match(settings, /id: 'wishes', title: 'Wunschkasten'/);
  assert.match(settings, /const WishesSection = lazy\(\(\) => import\('\.\/settings\/WishesSection\.jsx'\)\)/);
  assert.match(settings, /section === 'wishes' \? <WishesSection \/>/);
  assert.equal(existsSync(path.join(root, 'app/src/settings/WishesSection.jsx')), true);
});

test('Runde 23: Einstieg, Feinschliff und helle Theme-Optik sind eingebunden', () => {
  const intro = read('app/src/IntroSlides.jsx');
  const introCss = read('app/src/css/introRound23.css');
  const polish = read('app/src/publicPolish.css');
  const main = read('app/src/main.jsx');
  const app = read('app/src/App.jsx');
  const landingCss = read('public/start/assets/landing.css');
  const landingHtml = read('public/start/index.html');

  assert.match(intro, /data-intro-step="start"/);
  assert.match(intro, /Starte direkt\./);
  assert.match(intro, /optional/);
  assert.match(intro, /Überspringen/);
  assert.doesNotMatch(intro, /dc-intro-name|dc-intro-grade|dc-intro__dots|PUBLIC_GRADES/);
  assert.match(intro, /Schreib eine Aufgabe für heute oder schau dir ein Beispiel an/);
  assert.match(main, /import '\.\/publicPolish\.css';/);
  assert.ok(main.indexOf("import './publicPolish.css';") > main.indexOf("import './publicContrast.css';"));
  assert.ok(introCss.includes("html[data-design='dayclear'][data-dc-theme='light'] .dc-intro"));
  assert.match(introCss, /background: #f4f2ed/);
  assert.ok(polish.includes("html[data-design='dayclear'][data-dc-theme='light'] .dc-sample"));
  assert.ok(polish.includes("html[data-design='dayclear'][data-dc-theme='light'] .dc-wishes"));
  assert.ok(landingCss.includes('grid-template-columns: repeat(5, minmax(0, 1fr))'));
  assert.equal(landingCss.includes('radial-gradient'), false, 'Hero ohne Verlauf');
  assert.equal(/background:\s*linear-gradient/.test(landingCss), false, 'keine Verläufe auf der Startseite');
  assert.match(landingHtml, /Unlimited/);
  assert.match(landingHtml, /19,99 €/);
  assert.match(landingHtml, /149,99 €/);
  assert.ok(app.split('\n').length < 1200, 'App.jsx bleibt unter 1200 Zeilen');
  assert.equal(app.includes('saveIntroProfile'), false);
});
