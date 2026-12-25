import { readAppSource } from './appSource.mjs';
import test from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import {
  AI_ACTION_COST,
  AI_FAIR_DAILY_CALLS,
  AI_FAIR_MONTHLY_MAX_CALLS,
  AI_PLANS,
  AI_WORST_CASE_ACTION_CENTS,
  AI_PLAN_BY_ID,
  DEFAULT_AI_PLAN_ID,
  MAX_LOCAL_ACTIONS_USED,
  PLAN_LOW_REMAINING,
  UNLIMITED_REMAINING,
  authorizeLocalAiAction,
  formatActionsCount,
  formatEuroCents,
  formatPlanActionLine,
  formatPlanPriceLine,
  monthKey,
  normalizeAiQuota,
  planName,
  quotaExhaustedMessage,
  quotaLowMessage,
  quotaPeriod,
  quotaSummary,
  refundLocalAiAction,
} from '../../src/lib/aiPlans.js';
import {
  authorizeAiAction,
  createAiQuotaQueue,
  refundAiAction,
} from '../../src/lib/aiActionGate.js';
import { resolveNavigation, rolePreset } from '../../app/src/modules.js';

const NOW = new Date(2026, 11, 22, 12, 0, 0);
const CURRENT_MONTH = monthKey(NOW);

test('KI-Pläne: fünf Pläne mit den vereinbarten Zahlen, Preisen und Leistungen', () => {
  assert.equal(AI_PLANS.length, 5);
  assert.deepEqual(
    AI_PLANS.map((plan) => plan.id),
    ['free', 'limited', 'pro', 'all', 'unlimited'],
  );
  assert.equal(DEFAULT_AI_PLAN_ID, 'free');
  assert.equal(AI_ACTION_COST, 1);
  assert.equal(PLAN_LOW_REMAINING, 5);

  assert.deepEqual(
    AI_PLANS.map((plan) => [plan.id, plan.name, plan.actionsPerMonth, plan.priceMonthlyCents]),
    [
      ['free', 'Frei', 3, 0],
      ['limited', 'Limited', 25, 149],
      ['pro', 'Pro', 60, 499],
      ['all', 'Alles', 180, 999],
      ['unlimited', 'Unlimited', null, 1999],
    ],
  );
  assert.equal(AI_PLAN_BY_ID.free.priceYearlyCents, null);
  assert.equal(AI_PLAN_BY_ID.limited.priceYearlyCents, null);
  assert.equal(AI_PLAN_BY_ID.pro.priceYearlyCents, 3999);
  assert.equal(AI_PLAN_BY_ID.all.priceYearlyCents, null);
  assert.equal(AI_PLAN_BY_ID.unlimited.priceYearlyCents, 14999);
  assert.equal(AI_PLAN_BY_ID.free.fairUse, false);
  assert.equal(AI_PLAN_BY_ID.pro.fairUse, false);
  assert.equal(AI_PLAN_BY_ID.all.fairUse, true);
  assert.equal(AI_PLAN_BY_ID.unlimited.fairUse, true);

  assert.equal(formatEuroCents(0), '0 €');
  assert.equal(formatEuroCents(149), '1,49 €');
  assert.equal(formatPlanPriceLine(AI_PLAN_BY_ID.free), 'Kostenlos');
  assert.equal(formatPlanPriceLine(AI_PLAN_BY_ID.limited), '1,49 € im Monat');
  assert.equal(
    formatPlanPriceLine(AI_PLAN_BY_ID.pro),
    '4,99 € im Monat oder 39,99 € im Jahr',
  );
  assert.equal(formatPlanPriceLine(AI_PLAN_BY_ID.all), '9,99 € im Monat');
  assert.equal(
    formatPlanPriceLine(AI_PLAN_BY_ID.unlimited),
    '19,99 € im Monat oder 149,99 € im Jahr',
  );
  const limits = ' · Höchstens 8 KI-Aufrufe pro Tag und 248 im Monat';
  assert.equal(formatPlanActionLine(AI_PLAN_BY_ID.free), `3 KI-Aktionen pro Monat${limits}`);
  assert.equal(formatPlanActionLine(AI_PLAN_BY_ID.limited), `25 KI-Aktionen pro Monat${limits}`);
  assert.equal(formatPlanActionLine(AI_PLAN_BY_ID.pro), `60 KI-Aktionen pro Monat${limits}`);
  assert.equal(
    formatPlanActionLine(AI_PLAN_BY_ID.all),
    `180 KI-Aktionen pro Monat (Fair Use)${limits}`,
  );
  assert.equal(
    formatPlanActionLine(AI_PLAN_BY_ID.unlimited),
    'Keine Monatsgrenze in der App · eigener KI-Schlüssel · Höchstens 8 KI-Aufrufe pro Tag und 248 im Monat',
  );
  assert.equal(planName('unbekannt'), 'Frei');
  assert.ok(AI_PLANS.every((plan) => plan.includes.length >= 3));

  // Limit-Datei: der schlimmste Fall pro Nutzer bleibt unter dem Preis.
  assert.equal(AI_WORST_CASE_ACTION_CENTS, 5);
  assert.equal(AI_FAIR_DAILY_CALLS, 8);
  assert.equal(AI_FAIR_MONTHLY_MAX_CALLS, 248);
  for (const plan of AI_PLANS.filter(
    (entry) => entry.priceMonthlyCents > 0 && entry.actionsPerMonth != null,
  )) {
    const worstMonth = plan.actionsPerMonth * AI_WORST_CASE_ACTION_CENTS;
    assert.ok(
      worstMonth < plan.priceMonthlyCents,
      `${plan.name}: Monatskosten ${worstMonth} ct muessen unter ${plan.priceMonthlyCents} ct liegen`,
    );
    if (plan.priceYearlyCents != null) {
      assert.ok(
        worstMonth * 12 < plan.priceYearlyCents,
        `${plan.name}: Jahreskosten ${worstMonth * 12} ct muessen unter ${plan.priceYearlyCents} ct liegen`,
      );
    }
  }
  assert.ok(AI_FAIR_MONTHLY_MAX_CALLS * AI_WORST_CASE_ACTION_CENTS < AI_PLAN_BY_ID.unlimited.priceMonthlyCents);
  assert.ok(
    AI_FAIR_DAILY_CALLS * 366 * AI_WORST_CASE_ACTION_CENTS <
      AI_PLAN_BY_ID.unlimited.priceYearlyCents,
    'Unlimited: auch 366 Tage mit 8 Aufrufen bleiben unter dem Jahrespreis',
  );
});

test('KI-Kontingent: Normalisierung, ungültige Werte und Plan-Fallback', () => {
  const fallback = normalizeAiQuota(undefined, NOW);
  assert.deepEqual(fallback, { planId: 'free', month: CURRENT_MONTH, used: 0 });
  assert.deepEqual(normalizeAiQuota(null, NOW), fallback);
  assert.deepEqual(normalizeAiQuota('kaputt', NOW), fallback);
  assert.deepEqual(normalizeAiQuota({ planId: 'gold', month: '2026-12', used: 7 }, NOW), {
    planId: 'free',
    month: CURRENT_MONTH,
    used: 7,
  });
  assert.deepEqual(normalizeAiQuota({ planId: 'pro', month: '2026-12', used: 7.9 }, NOW), {
    planId: 'pro',
    month: CURRENT_MONTH,
    used: 7,
  });
  assert.deepEqual(normalizeAiQuota({ planId: 'limited', month: '2026-12', used: -4 }, NOW), {
    planId: 'limited',
    month: CURRENT_MONTH,
    used: 0,
  });
  assert.deepEqual(normalizeAiQuota({ planId: 'limited', month: '2026-12', used: 'viel' }, NOW), {
    planId: 'limited',
    month: CURRENT_MONTH,
    used: 0,
  });
  assert.deepEqual(
    normalizeAiQuota({ planId: 'all', month: '2026-12', used: 1e12, extra: 'x' }, NOW),
    { planId: 'all', month: CURRENT_MONTH, used: MAX_LOCAL_ACTIONS_USED },
  );
  assert.deepEqual(
    normalizeAiQuota({ planId: 'free', month: '2026-13', used: 2 }, NOW),
    { planId: 'free', month: CURRENT_MONTH, used: 0 },
  );
});

test('Monatswechsel: neuer Monat setzt den Zähler zurück und alte Materialien bleiben nutzbar', () => {
  assert.equal(monthKey(new Date(2026, 11, 31, 23, 59)), '2026-12');
  assert.equal(monthKey(new Date(2027, 0, 1, 0, 0)), '2027-01');

  const december = quotaPeriod(new Date(2026, 11, 22, 12));
  assert.equal(december.month, '2026-12');
  assert.equal(december.monthLabel, 'Dezember 2026');
  assert.equal(december.validUntilLabel, '31.12.2026');
  assert.equal(december.resetLabel, '01.01.2027');

  const februaryLeap = quotaPeriod(new Date(2028, 1, 10, 12));
  assert.equal(februaryLeap.month, '2028-02');
  assert.equal(februaryLeap.validUntilLabel, '29.02.2028');
  assert.equal(februaryLeap.resetLabel, '01.03.2028');

  const usedUp = { planId: 'limited', month: '2026-12', used: 25 };
  const before = quotaSummary(usedUp, new Date(2026, 11, 31, 23, 59));
  assert.equal(before.remaining, 0);
  assert.equal(before.exhausted, true);

  const afterRaw = normalizeAiQuota(usedUp, new Date(2027, 0, 1, 0, 1));
  assert.deepEqual(afterRaw, { planId: 'limited', month: '2027-01', used: 0 });
  const after = quotaSummary(usedUp, new Date(2027, 0, 1, 0, 1));
  assert.equal(after.month, '2027-01');
  assert.equal(after.used, 0);
  assert.equal(after.limit, 25);
  assert.equal(after.remaining, 25);
  assert.equal(after.exhausted, false);
  assert.equal(after.validUntilLabel, '31.01.2027');

  // A carried-over counter from an old month cannot block a new action.
  const carried = { planId: 'free', month: '2026-12', used: 3 };
  const decision = authorizeLocalAiAction(carried, { now: new Date(2027, 0, 1, 8) });
  assert.equal(decision.allowed, true);
  assert.deepEqual(decision.quota, { planId: 'free', month: '2027-01', used: 1 });

  // Material and learning data are not touched by the quota reset.
  const state = {
    learning: { subjects: [{ id: 's1', name: 'Mathematik' }] },
    aiQuota: carried,
  };
  const nextState = { ...state, aiQuota: normalizeAiQuota(state.aiQuota, new Date(2027, 0, 1)) };
  assert.deepEqual(nextState.learning, state.learning);
  assert.equal(nextState.aiQuota.used, 0);
});

test('Grenzen: 3, 25, 60 und 180 Aktionen werden exakt eingehalten, Unlimited hat keine Monatsgrenze', () => {
  const limits = [
    ['free', 3],
    ['limited', 25],
    ['pro', 60],
    ['all', 180],
  ];
  for (const [planId, limit] of limits) {
    let quota = { planId, month: CURRENT_MONTH, used: 0 };
    const start = quotaSummary(quota, NOW);
    assert.equal(start.limit, limit, planId);
    assert.equal(start.remaining, limit, planId);

    for (let index = 0; index < limit; index += 1) {
      const decision = authorizeLocalAiAction(quota, { now: NOW });
      assert.equal(decision.allowed, true, `${planId}: Aktion ${index + 1}`);
      assert.equal(decision.cost, 1);
      assert.equal(decision.quota.used, index + 1);
      assert.equal(decision.summary.remaining, limit - index - 1);
      quota = decision.quota;
    }

    const exhausted = quotaSummary(quota, NOW);
    assert.equal(exhausted.remaining, 0, planId);
    assert.equal(exhausted.exhausted, true, planId);
    assert.equal(exhausted.used, limit, planId);
    assert.equal(exhausted.percentUsed, 100, planId);

    const denied = authorizeLocalAiAction(quota, { now: NOW });
    assert.equal(denied.allowed, false, planId);
    assert.equal(denied.reason, 'quota_exhausted', planId);
    assert.deepEqual(denied.quota, quota, `${planId}: abgelehnte Aktion verändert den Zähler nicht`);
  }

  let unlimited = { planId: 'unlimited', month: CURRENT_MONTH, used: 0 };
  const start = quotaSummary(unlimited, NOW);
  assert.equal(start.unlimited, true);
  assert.equal(start.limit, null);
  assert.equal(start.remaining, UNLIMITED_REMAINING);
  assert.equal(Number.isFinite(start.remaining), true);
  assert.equal(start.remaining <= 0, false, 'bestehende remaining <= 0-Pruefungen duerfen Unlimited nicht blockieren');
  assert.equal(start.exhausted, false);
  assert.equal(start.low, false);
  for (let index = 0; index < 400; index += 1) {
    const decision = authorizeLocalAiAction(unlimited, { now: NOW });
    assert.equal(decision.allowed, true, `unlimited: Aktion ${index + 1}`);
    assert.equal(decision.summary.unlimited, true);
    assert.equal(decision.summary.exhausted, false);
    unlimited = decision.quota;
  }
  assert.equal(unlimited.used, 400);
  assert.equal(quotaSummary(unlimited, NOW).remaining, UNLIMITED_REMAINING);
});

test('Hinweise: freundlich bei 5 und bei 0 Rest, mit Weg zum Planwechsel', () => {
  const limitedFive = quotaSummary({ planId: 'pro', month: CURRENT_MONTH, used: 55 }, NOW);
  assert.equal(limitedFive.remaining, 5);
  assert.equal(limitedFive.low, true);
  assert.equal(limitedFive.exhausted, false);
  assert.match(quotaLowMessage(limitedFive), /Noch 5 Aktionen in diesem Monat/);
  assert.match(quotaLowMessage(limitedFive), /Dayclear Pro/);

  const plenty = quotaSummary({ planId: 'pro', month: CURRENT_MONTH, used: 54 }, NOW);
  assert.equal(plenty.remaining, 6);
  assert.equal(plenty.low, false);
  assert.equal(quotaLowMessage(plenty), '');

  const oneLeft = quotaSummary({ planId: 'free', month: CURRENT_MONTH, used: 2 }, NOW);
  assert.equal(oneLeft.low, true);
  assert.match(quotaLowMessage(oneLeft), /Noch 1 Aktion in diesem Monat/);

  const unlimitedHint = quotaSummary({ planId: 'unlimited', month: CURRENT_MONTH, used: 50 }, NOW);
  assert.equal(unlimitedHint.unlimited, true);
  assert.equal(quotaLowMessage(unlimitedHint), '');
  assert.equal(quotaExhaustedMessage(unlimitedHint), '');

  const zero = quotaSummary({ planId: 'free', month: CURRENT_MONTH, used: 3 }, NOW);
  assert.equal(zero.remaining, 0);
  assert.equal(zero.low, false);
  assert.equal(zero.exhausted, true);
  assert.equal(quotaLowMessage(zero), '');
  const exhaustedText = quotaExhaustedMessage(zero);
  assert.match(exhaustedText, /Alle KI-Aktionen für diesen Monat sind aufgebraucht/);
  assert.match(exhaustedText, /Neue Aktionen gibt es ab 01\.01\.2027/);
  assert.match(exhaustedText, /gespeicherten Materialien kannst du weiter ansehen, wiederholen und teilen/);
});

test('Rückgabe: fehlgeschlagene Anfragen geben genau eine Aktion zurück', () => {
  const used = { planId: 'limited', month: CURRENT_MONTH, used: 4 };
  const refunded = refundLocalAiAction(used, { now: NOW, month: CURRENT_MONTH });
  assert.deepEqual(refunded, { planId: 'limited', month: CURRENT_MONTH, used: 3 });

  const zero = { planId: 'limited', month: CURRENT_MONTH, used: 0 };
  assert.deepEqual(refundLocalAiAction(zero, { now: NOW, month: CURRENT_MONTH }), {
    planId: 'limited',
    month: CURRENT_MONTH,
    used: 0,
  });

  // A refund from the old month must not reduce the new month's counter.
  const january = new Date(2027, 0, 1, 0, 5);
  const stale = refundLocalAiAction(
    { planId: 'limited', month: '2026-12', used: 12 },
    { now: january, month: '2026-12' },
  );
  assert.deepEqual(stale, { planId: 'limited', month: '2027-01', used: 0 });
});

test('Austauschbares Gate: authorizeAiAction und refundAiAction sind async und erlauben/lehnen ab', async () => {
  const empty = { planId: 'free', month: CURRENT_MONTH, used: 0 };
  const first = authorizeAiAction(empty, { now: NOW, kind: 'notes' });
  assert.equal(typeof first.then, 'function');
  const decided = await first;
  assert.equal(decided.allowed, true);
  assert.equal(decided.quota.used, 1);

  const last = await authorizeAiAction({ planId: 'free', month: CURRENT_MONTH, used: 2 }, { now: NOW });
  assert.equal(last.allowed, true);
  assert.equal(last.quota.used, 3);

  const blocked = await authorizeAiAction(last.quota, { now: NOW, kind: 'quiz-grade' });
  assert.equal(blocked.allowed, false);
  assert.equal(blocked.reason, 'quota_exhausted');
  assert.equal(blocked.summary.remaining, 0);

  const refunded = await refundAiAction(last.quota, { now: NOW, month: CURRENT_MONTH });
  assert.deepEqual(refunded, { planId: 'free', month: CURRENT_MONTH, used: 2 });
});

test('Gleichzeitige Aktionen: die Warteschlange reserviert und gibt nacheinander frei', async () => {
  const now = NOW;
  const queue = createAiQuotaQueue({ planId: 'free', month: CURRENT_MONTH, used: 0 });
  const three = await Promise.all([
    queue.reserve('notes', now),
    queue.reserve('cards', now),
    queue.reserve('quiz', now),
  ]);
  assert.deepEqual(
    three.map((decision) => decision.quota.used),
    [1, 2, 3],
  );
  await assert.rejects(
    queue.reserve('mock', now),
    (error) => error.code === 'quota_exhausted' && error.decision.summary.remaining === 0,
  );
  assert.deepEqual(queue.getQuota(), { planId: 'free', month: CURRENT_MONTH, used: 3 });

  const oneLeft = createAiQuotaQueue({ planId: 'free', month: CURRENT_MONTH, used: 2 });
  const settled = await Promise.allSettled([
    oneLeft.reserve('notes', now),
    oneLeft.reserve('cards', now),
  ]);
  assert.equal(settled[0].status, 'fulfilled');
  assert.equal(settled[1].status, 'rejected');
  assert.equal(settled[1].reason.code, 'quota_exhausted');
  assert.equal(oneLeft.getQuota().used, 3);

  const mixed = createAiQuotaQueue({ planId: 'limited', month: CURRENT_MONTH, used: 0 });
  const first = await mixed.reserve('notes', now);
  const secondPromise = mixed.reserve('cards', now);
  const afterRefund = await mixed.release(first, now);
  const second = await secondPromise;
  assert.equal(first.quota.used, 1);
  assert.equal(second.quota.used, 2);
  assert.equal(afterRefund.used, 1);
  assert.equal(mixed.getQuota().used, 1);
});

test('Zählung im Code: jede KI-Aktion läuft durch zentrale Zählstelle und zeigt Kosten am Knopf', () => {
  const root = process.cwd();
  const read = (file) => readFileSync(path.join(root, file), 'utf8');

  const app = readAppSource();
  assert.match(app, /const runAiAction = async \(kind, task\)/);
  assert.match(app, /import \{ createAiQuotaQueue \} from '(?:\.\.\/)+src\/lib\/aiActionGate\.js'/);
  assert.match(app, /createAiQuotaQueue\(state\.aiQuota\)/);
  assert.match(app, /queue\.reserve\(kind/);
  assert.match(app, /queue\.release\(reserved/);
  assert.match(app, /throw new SourceApiError\([\s\S]*?'quota_exhausted'/);
  assert.equal((app.match(/onRunAiAction=\{runAiAction\}/g) || []).length >= 2, true);
  assert.match(app, /src\/views\/LearnView\.jsx/, 'App nutzt die echte LearnView unter src/views');
  const liveLearn = read('src/views/LearnView.jsx');
  assert.match(liveLearn, /import \{ PlanStatusCard \} from '\.\.\/components\/AiPlanUi\.jsx'/);
  assert.match(liveLearn, /<PlanStatusCard[\s\S]*?quota=\{quota\}/);
  assert.equal((liveLearn.match(/quota=\{quota\}/g) || []).length >= 7, true);
  assert.equal((liveLearn.match(/onRunAiAction=\{onRunAiAction\}/g) || []).length >= 6, true);
  for (const component of [
    'LearnMaterials',
    'LearnNotes',
    'LearnCards',
    'LearnTrainer',
    'LearnQuiz',
    'LearnMockExam',
  ]) {
    const start = liveLearn.indexOf(`<${component}`);
    assert.ok(start >= 0, `LearnView rendert ${component}`);
    const snippet = liveLearn.slice(start, liveLearn.indexOf('/>', start) + 2);
    assert.match(snippet, /quota=\{quota\}/, `${component} bekommt das Kontingent`);
    assert.match(snippet, /onRunAiAction=\{onRunAiAction\}/, `${component} zählt zentral`);
  }

  const gate = read('src/lib/aiActionGate.js');
  assert.match(gate, /authorizeLocalAiAction/);
  assert.match(gate, /refundLocalAiAction/);
  assert.match(gate, /export function createAiQuotaQueue/);
  assert.doesNotMatch(gate, /learnApi|aiApi/);

  const actionFiles = [
    ['src/components/learn/LearnNotes.jsx', ["onRunAiAction('notes'"]],
    ['src/components/learn/LearnCards.jsx', ["onRunAiAction('cards'"]],
    ['src/components/learn/LearnQuiz.jsx', ["onRunAiAction('quiz'", "onRunAiAction('quiz-grade'"]],
    ['src/components/learn/LearnMockExam.jsx', ["onRunAiAction('mock'", "onRunAiAction('mock-grade'"]],
    [
      'src/components/learn/LearnTrainer.jsx',
      ["onRunAiAction('trainer'", "onRunAiAction('trainer-grade'"],
    ],
    ['src/components/learn/LearnMaterials.jsx', ["onRunAiAction('extract'"]],
    ['src/components/AiPanel.jsx', ["onRunAiAction('assistant'"]],
  ];
  for (const [file, markers] of actionFiles) {
    const source = read(file);
    for (const marker of markers) {
      assert.ok(source.includes(marker), `${file} zählt ${marker}`);
    }
    assert.ok(source.includes('AiCost'), `${file} zeigt die Kosten am KI-Knopf`);
    assert.ok(
      source.includes('quotaBlocked') || source.includes('quota?.exhausted'),
      `${file} hat einen Hinweis bei 0 Aktionen`,
    );
    assert.ok(source.includes('Dayclear Pro ansehen'), `${file} führt bei 0 zum Planwechsel`);
  }

  // Every direct KI API call in the components sits inside an onRunAiAction wrapper.
  const apiCalls = [
    ['src/components/learn/LearnNotes.jsx', /learnApi\.generateNotes\(/g],
    ['src/components/learn/LearnCards.jsx', /learnApi\.generateCards\(/g],
    ['src/components/learn/LearnQuiz.jsx', /learnApi\.(generateQuiz|gradeQuizAnswer)\(/g],
    ['src/components/learn/LearnMockExam.jsx', /learnApi\.(generateMockExam|gradeMockExam)\(/g],
    ['src/components/learn/LearnTrainer.jsx', /learnApi\.(generateMockExam|gradeMockExam)\(/g],
    ['src/components/learn/LearnMaterials.jsx', /learnApi\.extractText\(/g],
    ['src/components/AiPanel.jsx', /aiApi\.generate\(/g],
  ];
  for (const [file, pattern] of apiCalls) {
    const source = read(file);
    assert.match(source, pattern, `${file} ruft die KI auf`);
    const wrappers = source.match(/onRunAiAction \? onRunAiAction\(/g) || [];
    const calls = source.match(pattern) || [];
    assert.ok(
      wrappers.length >= calls.length,
      `${file}: jeder KI-Aufruf (${calls.length}) ist an die zentrale Zählung gebunden (${wrappers.length})`,
    );
  }

  // Replays in "Meine Materialien" get no quota props: Quiz self-check and Mock replay stay free.
  const library = read('src/components/learn/LearnLibrary.jsx');
  assert.match(library, /<QuizSession[\s\S]*?onClose=\{\(\) => setQuizSession\(null\)\}/);
  assert.match(library, /<MockSession[\s\S]*?\breplay\b[\s\S]*?onClose=\{\(\) => setMockSession\(null\)\}/);
  assert.equal(library.includes('onRunAiAction'), false);

  const quiz = read('src/components/learn/LearnQuiz.jsx');
  assert.match(quiz, /if \(selfCheck\) \{[\s\S]*?setStatus\('self'\);\s*return;\s*\}/);
  assert.match(quiz, /selfCheck \? <AiCost free \/> : <AiCost quota=\{quota\} \/>/);
  assert.match(quiz, /Wiederholung ohne KI – kostet keine Aktion/);
  // Wrong-question review is a free self-check replay, not a new KI grading run.
  assert.match(quiz, /mode: 'review',\s*selfCheck: true/);
  assert.ok(
    (quiz.match(/<AiCost free \/>/g) || []).length >= 3,
    'Wiederholungsbuttons und Selbstkontrolle tragen „kostet keine Aktion“',
  );

  const notes = read('src/components/learn/LearnNotes.jsx');
  assert.ok(
    (notes.match(/<AiCost quota=\{quota\} \/>/g) || []).length >= 3,
    'Lernzettel: Toolbar, Modal und Empty-State zeigen die Kosten',
  );

  const mock = read('src/components/learn/LearnMockExam.jsx');
  assert.match(mock, /if \(replay\) \{[\s\S]*?setPhase\('result'\);\s*return;\s*\}/);
  assert.match(mock, /replay \? <AiCost free \/> : <AiCost quota=\{quota\} \/>/);
  assert.match(mock, /Wiederholung ohne KI – kostet keine Aktion/);
  assert.match(mock, /disabled=\{!replay && quotaBlocked\}/);
  assert.match(read('src/components/learn/LearnTrainer.jsx'), /disabled=\{quotaBlocked\}/);

  const planUi = read('src/components/AiPlanUi.jsx');
  assert.match(planUi, /kostet \$\{formatActionsCount\(cost\)\} von \$\{formatActionsCount\(quota\.remaining\)\}/);
  assert.match(planUi, /keine Aktion mehr übrig/);
  assert.match(planUi, /Ansehen, Wiederholen, Wiederverwenden und Teilen kosten keine Aktion/);

  // Dayclear Pro page: five cards from AI_PLANS, no buy buttons while payment is off.
  const pro = read('app/src/ProView.jsx');
  assert.match(pro, /AI_PLANS\.map/);
  assert.match(pro, /Bezahlung nicht angeschlossen/);
  assert.match(pro, /\{PAYMENT_FREE_NOTE\}/);
  assert.equal(pro.includes('in Vorbereitung'), false);
  assert.equal(pro.includes('noch nicht buchbar'), false);
  assert.equal(pro.includes('Kaufen'), false);
  assert.match(pro, /Eigener KI-Schlüssel/);

  // Settings show the plan card without a Pro upsell; Pro lives on the
  // explicit Plans page and on Today only while there is no learning content.
  const settings = read('app/src/PublicSettingsView.jsx');
  assert.match(settings, /<PlanStatusCard/);
  assert.doesNotMatch(settings, /onOpenPro/);
  assert.match(settings, /<PlanStatusCard quota=\{quota\} \/>/);
  assert.match(settings, /quota=\{quota\}/);

  // Navigation knows the plans page.
  assert.deepEqual(resolveNavigation(rolePreset('schueler'), 'plans'), { view: 'plans', tab: '' });
  assert.deepEqual(resolveNavigation([], 'plans'), { view: 'plans', tab: '' });
});

test('Dayclear Sichern und Importieren: KI-Kontingent bleibt erhalten und wird bereinigt', () => {
  const root = process.cwd();
  const url = (file) => pathToFileURL(path.join(root, file)).href;
  const script = `
    globalThis.__TAGESKLAR_VARIANT__ = 'public';
    const store = await import(${JSON.stringify(url('src/data/store.js'))});
    const data = await import(${JSON.stringify(url('src/data/sampleData.js'))});
    const backupApi = await import(${JSON.stringify(url('src/lib/backup.js'))});
    const plans = await import(${JSON.stringify(url('src/lib/aiPlans.js'))});
    const memory = (initial = {}) => {
      const map = new Map(Object.entries(initial));
      return {
        map,
        getItem: (key) => (map.has(key) ? map.get(key) : null),
        setItem: (key, value) => map.set(key, String(value)),
        removeItem: (key) => map.delete(key),
      };
    };
    const now = new Date();
    const month = plans.monthKey(now);
    const state = data.createEmptyState(now);
    state.meta.onboardingDone = true;
    state.meta.ownerName = 'Phil';
    state.learning.subjects.push({ id: 's1', name: 'Mathematik' });
    state.learning.materials.push({
      id: 'm1',
      subjectId: 's1',
      title: 'Ableitungen',
      kind: 'text',
      text: 'Eine Ableitung beschreibt die Steigung.',
      createdAt: now.toISOString(),
      updatedAt: now.toISOString(),
    });
    state.aiQuota = { planId: 'limited', month, used: 7, evil: 'drop-me' };
    const prepared = store.prepareImportedState(state);
    const source = memory({
      'dayclear.store.v1': JSON.stringify(prepared),
      'dayclear.settings.v1': JSON.stringify({}),
    });
    const backup = backupApi.buildBackup({ storage: source, now });
    const info = backupApi.describeBackup(backup);
    const target = memory();
    backupApi.applyBackupLocal(JSON.parse(JSON.stringify(backup)), target);
    const restored = JSON.parse(target.getItem('dayclear.store.v1'));

    const oldBackup = JSON.parse(JSON.stringify(backup));
    oldBackup.data.store.aiQuota = { planId: 'gold', month: '1999-01', used: 99999999, extra: 'x' };
    const validatedOld = backupApi.validateBackup(oldBackup);
    const currentBackup = JSON.parse(JSON.stringify(backup));
    currentBackup.data.store.aiQuota = { planId: 'limited', month, used: 7, evil: 'drop' };
    const validatedCurrent = backupApi.validateBackup(currentBackup);

    console.log(JSON.stringify({
      month,
      backupApp: backup.app,
      backupQuota: backup.data.store.aiQuota,
      restoredQuota: restored.aiQuota,
      restoredSubject: restored.learning.subjects[0]?.name,
      restoredMaterial: restored.learning.materials[0]?.title,
      infoPlan: info.counts.plan,
      infoUsed: info.counts.aiActionsUsed,
      infoLimit: info.counts.aiActionsLimit,
      oldQuota: validatedOld.data.store.aiQuota,
      currentQuota: validatedCurrent.data.store.aiQuota,
    }));
  `;
  const stdout = execFileSync(process.execPath, ['--input-type=module', '-e', script], {
    encoding: 'utf8',
  });
  const result = JSON.parse(stdout.trim().split('\n').pop());
  assert.equal(result.backupApp, 'dayclear-public');
  assert.deepEqual(result.backupQuota, { planId: 'limited', month: result.month, used: 7 });
  assert.deepEqual(result.restoredQuota, { planId: 'limited', month: result.month, used: 7 });
  assert.equal(result.restoredSubject, 'Mathematik');
  assert.equal(result.restoredMaterial, 'Ableitungen');
  assert.equal(result.infoPlan, 'Limited');
  assert.equal(result.infoUsed, 7);
  assert.equal(result.infoLimit, 25);
  // Wrong plan falls back to Frei, old month resets to 0, unknown fields are dropped.
  assert.deepEqual(result.oldQuota, { planId: 'free', month: result.month, used: 0 });
  assert.deepEqual(result.currentQuota, { planId: 'limited', month: result.month, used: 7 });
});

test('Private Version bleibt unverändert: kein KI-Kontingent im Zustand und in der Sicherung', () => {
  const root = process.cwd();
  const url = (file) => pathToFileURL(path.join(root, file)).href;
  const script = `
    const store = await import(${JSON.stringify(url('src/data/store.js'))});
    const data = await import(${JSON.stringify(url('src/data/sampleData.js'))});
    const backupApi = await import(${JSON.stringify(url('src/lib/backup.js'))});
    const now = new Date();
    const state = data.createEmptyState(now);
    const prepared = store.prepareImportedState(state);
    const map = new Map([
      ['tagesklar.store.v1', JSON.stringify(prepared)],
      ['tagesklar.settings.v1', JSON.stringify({})],
    ]);
    const storage = {
      getItem: (key) => (map.has(key) ? map.get(key) : null),
      setItem: (key, value) => map.set(key, String(value)),
      removeItem: (key) => map.delete(key),
    };
    const backup = backupApi.buildBackup({ storage, now });
    const info = backupApi.describeBackup(backup);
    console.log(JSON.stringify({
      hasQuota: Object.prototype.hasOwnProperty.call(prepared, 'aiQuota'),
      backupQuota: Object.prototype.hasOwnProperty.call(backup.data.store, 'aiQuota'),
      backupApp: backup.app,
      planInCounts: Object.prototype.hasOwnProperty.call(info.counts, 'plan'),
      aiActionsInCounts: Object.prototype.hasOwnProperty.call(info.counts, 'aiActionsUsed'),
    }));
  `;
  const stdout = execFileSync(process.execPath, ['--input-type=module', '-e', script], {
    encoding: 'utf8',
  });
  const result = JSON.parse(stdout.trim().split('\n').pop());
  assert.equal(result.hasQuota, false);
  assert.equal(result.backupQuota, false);
  assert.equal(result.backupApp, 'tagesklar');
  assert.equal(result.planInCounts, false);
  assert.equal(result.aiActionsInCounts, false);
});
