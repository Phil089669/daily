/**
 * Runde 21: Harte Aufrufgrenzen für die Browser-KI (Kostenbremse).
 *
 * Counts every provider call on this device per local calendar day and per
 * calendar month. The limits are fixed and derive from the plan cost model in
 * src/lib/aiPlans.js: 8 calls/day (fair daily limit) and 248 calls/month
 * (the arithmetic maximum of 8 calls/day over 31 days, so the daily limit
 * always applies first). The default cost cap of 8 US-Dollar per month stays
 * in addition. Calls that fail before a provider request (missing key, invalid
 * input) are refunded by the service wrapper. Nothing here is secret; the AI
 * key lives in its own encrypted vault and is never part of this data.
 */
import { demoIsolatedKey } from './demoMode.js';
import { AI_FAIR_DAILY_CALLS } from '../../src/lib/aiPlans.js';

export const AI_BUDGET_KEY = demoIsolatedKey('dayclear.ai.budget.v1');
export const AI_DAILY_CALL_LIMIT = AI_FAIR_DAILY_CALLS;
export const AI_MONTHLY_CALL_LIMIT = AI_FAIR_DAILY_CALLS * 31;
export const AI_DEFAULT_MONTHLY_USD = 8;
export const AI_BUDGET_DAYS_KEPT = 62;
export const AI_BUDGET_MONTHS_KEPT = 12;

const DAY_RE = /^\d{4}-\d{2}-\d{2}$/;
const MONTH_RE = /^\d{4}-\d{2}$/;

const pad = (value) => String(value).padStart(2, '0');
const safeDate = (now) => {
  const date = now instanceof Date ? new Date(now.getTime()) : new Date(now);
  return Number.isNaN(date.getTime()) ? new Date() : date;
};

export function aiDayKey(now = new Date()) {
  const date = safeDate(now);
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;
}

export function aiMonthKey(now = new Date()) {
  const date = safeDate(now);
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}`;
}

export function emptyAiBudget() {
  return { version: 1, days: {}, months: {} };
}

function cleanCounter(value) {
  const number = Number(value);
  if (!Number.isFinite(number) || number < 0) return 0;
  return Math.min(1000000, Math.floor(number));
}

export function normalizeAiBudget(raw, now = new Date()) {
  const source = raw && typeof raw === 'object' && !Array.isArray(raw) ? raw : {};
  const daySource = source.days && typeof source.days === 'object' && !Array.isArray(source.days) ? source.days : {};
  const monthSource =
    source.months && typeof source.months === 'object' && !Array.isArray(source.months) ? source.months : {};
  const days = {};
  for (const key of Object.keys(daySource).filter((name) => DAY_RE.test(name)).sort().slice(-AI_BUDGET_DAYS_KEPT)) {
    const calls = cleanCounter(daySource[key]?.calls);
    if (calls > 0) days[key] = { calls };
  }
  const months = {};
  for (const key of Object.keys(monthSource)
    .filter((name) => MONTH_RE.test(name))
    .sort()
    .slice(-AI_BUDGET_MONTHS_KEPT)) {
    const calls = cleanCounter(monthSource[key]?.calls);
    if (calls > 0) months[key] = { calls };
  }
  return { version: 1, days, months };
}

export function readAiBudget(storage, now = new Date()) {
  try {
    const raw = storage?.getItem(AI_BUDGET_KEY);
    if (!raw) return emptyAiBudget();
    return normalizeAiBudget(JSON.parse(raw), now);
  } catch {
    return emptyAiBudget();
  }
}

export function writeAiBudget(budget, storage, now = new Date()) {
  try {
    storage?.setItem(AI_BUDGET_KEY, JSON.stringify(normalizeAiBudget(budget, now)));
    return true;
  } catch {
    return false;
  }
}

export function budgetSummary(raw, now = new Date()) {
  const date = safeDate(now);
  const day = aiDayKey(date);
  const month = aiMonthKey(date);
  const budget = normalizeAiBudget(raw, date);
  const dailyCalls = cleanCounter(budget.days[day]?.calls);
  const monthlyCalls = cleanCounter(budget.months[month]?.calls);
  const dailyRemaining = Math.max(0, AI_DAILY_CALL_LIMIT - dailyCalls);
  const monthlyRemaining = Math.max(0, AI_MONTHLY_CALL_LIMIT - monthlyCalls);
  return {
    day,
    month,
    dailyLimit: AI_DAILY_CALL_LIMIT,
    dailyCalls,
    dailyRemaining,
    dailyExhausted: dailyCalls >= AI_DAILY_CALL_LIMIT,
    dailyPercent: Math.min(100, Math.round((dailyCalls / AI_DAILY_CALL_LIMIT) * 100)),
    monthlyLimit: AI_MONTHLY_CALL_LIMIT,
    monthlyCalls,
    monthlyRemaining,
    monthlyExhausted: monthlyCalls >= AI_MONTHLY_CALL_LIMIT,
    monthlyPercent: Math.min(100, Math.round((monthlyCalls / AI_MONTHLY_CALL_LIMIT) * 100)),
  };
}

/**
 * Reserves one provider call. Denies when the daily or monthly hard cap is
 * reached. Callers must refund only when no provider request was sent.
 */
export function reserveAiCall(raw, now = new Date()) {
  const date = safeDate(now);
  const budget = normalizeAiBudget(raw, date);
  const summary = budgetSummary(budget, date);
  if (summary.dailyExhausted) {
    return { allowed: false, reason: 'daily_limit', budget, summary };
  }
  if (summary.monthlyExhausted) {
    return { allowed: false, reason: 'monthly_limit', budget, summary };
  }
  const day = aiDayKey(date);
  const month = aiMonthKey(date);
  budget.days[day] = { calls: cleanCounter(budget.days[day]?.calls) + 1 };
  budget.months[month] = { calls: cleanCounter(budget.months[month]?.calls) + 1 };
  const next = normalizeAiBudget(budget, date);
  return { allowed: true, reason: '', budget: next, summary: budgetSummary(next, date) };
}

/** Gives one reserved call back after a local pre-flight error. */
export function refundAiCall(raw, now = new Date()) {
  const date = safeDate(now);
  const budget = normalizeAiBudget(raw, date);
  const day = aiDayKey(date);
  const month = aiMonthKey(date);
  if (budget.days[day]) {
    const nextCalls = Math.max(0, cleanCounter(budget.days[day].calls) - 1);
    if (nextCalls > 0) budget.days[day] = { calls: nextCalls };
    else delete budget.days[day];
  }
  if (budget.months[month]) {
    const nextCalls = Math.max(0, cleanCounter(budget.months[month].calls) - 1);
    if (nextCalls > 0) budget.months[month] = { calls: nextCalls };
    else delete budget.months[month];
  }
  const next = normalizeAiBudget(budget, date);
  return { budget: next, summary: budgetSummary(next, date) };
}

export function aiCallLimitMessage(summary) {
  if (!summary) return '';
  if (summary.dailyExhausted) {
    return `Aufrufgrenze erreicht: Heute wurden ${summary.dailyCalls} von ${summary.dailyLimit} KI-Aufrufen verbraucht. Morgen sind wieder ${summary.dailyLimit} Aufrufe frei. Es wurde kein KI-Aufruf mehr an den Anbieter geschickt; alles andere in Dayclear bleibt nutzbar.`;
  }
  if (summary.monthlyExhausted) {
    return `Aufrufgrenze erreicht: In diesem Monat wurden ${summary.monthlyCalls} von ${summary.monthlyLimit} KI-Aufrufen verbraucht. Ab dem nächsten Monat sind wieder ${summary.monthlyLimit} Aufrufe frei. Es wurde kein KI-Aufruf mehr an den Anbieter geschickt; alles andere in Dayclear bleibt nutzbar.`;
  }
  return '';
}
