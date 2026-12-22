/**
 * Dayclear plans and the monthly AI action quota.
 *
 * Pure module (no React, no DOM) shared by the UI, the local quota gate,
 * storage normalization, backups and Node tests. All plan numbers live in
 * AI_PLANS below so prices, limits and the low-quota warning change in one place.
 */

export const AI_PLANS = Object.freeze([
  Object.freeze({
    id: 'free',
    name: 'Frei',
    priceMonthlyCents: 0,
    priceYearlyCents: null,
    actionsPerMonth: 3,
    fairUse: false,
    summary: 'Alles ohne KI und ein kleines Probe-Paket für KI.',
    includes: Object.freeze([
      'Alle Funktionen ohne KI',
      'Eigene Lernzettel, Karteikarten und Quizze anlegen',
      'Gespeicherte Materialien ansehen, wiederholen und teilen',
      'KI-Aktionen als Probe-Paket',
    ]),
  }),
  Object.freeze({
    id: 'limited',
    name: 'Limited',
    priceMonthlyCents: 149,
    priceYearlyCents: null,
    actionsPerMonth: 30,
    fairUse: false,
    summary: 'Für regelmäßiges Lernen mit KI.',
    includes: Object.freeze([
      'Alles aus Frei',
      'KI für Lernzettel, Karteikarten, Quizze, Probeklausuren und Prüfungstrainer',
      'Materialtext aus Fotos auslesen und Antworten bewerten lassen',
      'Aufgaben und Projekte aus Text erstellen',
    ]),
  }),
  Object.freeze({
    id: 'pro',
    name: 'Pro',
    priceMonthlyCents: 299,
    priceYearlyCents: 2499,
    actionsPerMonth: 300,
    fairUse: false,
    summary: 'Für mehrere Fächer und längere Prüfungsphasen.',
    includes: Object.freeze([
      'Alles aus Limited',
      'Mehr KI-Aktionen für mehrere Fächer',
      'Monatlich oder jährlich zahlbar',
    ]),
  }),
  Object.freeze({
    id: 'all',
    name: 'Alles',
    priceMonthlyCents: 699,
    priceYearlyCents: null,
    actionsPerMonth: 1500,
    fairUse: true,
    summary: 'Für sehr intensives Lernen mit KI.',
    includes: Object.freeze([
      'Alles aus Pro',
      'Alle Funktionen',
      'Fair Use für sehr intensives Lernen',
    ]),
  }),
]);

export const DEFAULT_AI_PLAN_ID = 'free';
export const AI_ACTION_COST = 1;
export const PLAN_LOW_REMAINING = 5;
export const MAX_LOCAL_ACTIONS_USED = 1000000;

export const AI_PLAN_BY_ID = Object.freeze(
  Object.fromEntries(AI_PLANS.map((plan) => [plan.id, plan])),
);

const MONTH_PATTERN = /^\d{4}-(0[1-9]|1[0-2])$/;
const MONTH_NAMES = [
  'Januar',
  'Februar',
  'März',
  'April',
  'Mai',
  'Juni',
  'Juli',
  'August',
  'September',
  'Oktober',
  'November',
  'Dezember',
];

const pad = (value) => String(value).padStart(2, '0');

function safeDate(now) {
  const date = now instanceof Date ? new Date(now.getTime()) : new Date(now);
  return Number.isNaN(date.getTime()) ? new Date() : date;
}

function dateLabel(date) {
  return `${pad(date.getDate())}.${pad(date.getMonth() + 1)}.${date.getFullYear()}`;
}

/** Calendar month on this device, e.g. "2026-12". */
export function monthKey(now = new Date()) {
  const date = safeDate(now);
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}`;
}

/** Month label, last valid day and first day of the next month. */
export function quotaPeriod(now = new Date()) {
  const date = safeDate(now);
  const year = date.getFullYear();
  const monthIndex = date.getMonth();
  const lastDay = new Date(year, monthIndex + 1, 0);
  const nextMonth = new Date(year, monthIndex + 1, 1);
  return {
    month: `${year}-${pad(monthIndex + 1)}`,
    monthLabel: `${MONTH_NAMES[monthIndex]} ${year}`,
    validUntilLabel: dateLabel(lastDay),
    resetLabel: dateLabel(nextMonth),
  };
}

export function formatActionsCount(value) {
  const number = Math.max(0, Math.round(Number(value) || 0));
  return new Intl.NumberFormat('de-DE').format(number);
}

export function formatEuroCents(cents) {
  if (!Number.isFinite(cents)) return '';
  if (cents === 0) return '0 €';
  return `${(cents / 100).toFixed(2).replace('.', ',')} €`;
}

export function formatPlanPriceLine(plan) {
  if (!plan) return '';
  if (plan.priceMonthlyCents === 0) return 'Kostenlos';
  const monthly = `${formatEuroCents(plan.priceMonthlyCents)} im Monat`;
  if (plan.priceYearlyCents == null) return monthly;
  return `${monthly} oder ${formatEuroCents(plan.priceYearlyCents)} im Jahr`;
}

export function formatPlanActionLine(plan) {
  if (!plan) return '';
  const count = formatActionsCount(plan.actionsPerMonth);
  const noun = plan.actionsPerMonth === 1 ? 'Aktion' : 'Aktionen';
  return `${count} KI-${noun} pro Monat${plan.fairUse ? ' (Fair Use)' : ''}`;
}

export function planName(planId) {
  return AI_PLAN_BY_ID[planId]?.name || AI_PLAN_BY_ID[DEFAULT_AI_PLAN_ID].name;
}

/**
 * Normalizes stored quota data. A new calendar month resets the used count
 * automatically; an unknown plan falls back to "Frei".
 */
export function normalizeAiQuota(value, now = new Date()) {
  const period = quotaPeriod(now);
  const source = value && typeof value === 'object' && !Array.isArray(value) ? value : {};
  const planId =
    typeof source.planId === 'string' && AI_PLAN_BY_ID[source.planId]
      ? source.planId
      : DEFAULT_AI_PLAN_ID;
  const sourceMonth =
    typeof source.month === 'string' && MONTH_PATTERN.test(source.month) ? source.month : '';
  const rawUsed = Number(source.used);
  const used = Number.isFinite(rawUsed)
    ? Math.max(0, Math.min(MAX_LOCAL_ACTIONS_USED, Math.floor(rawUsed)))
    : 0;
  if (sourceMonth !== period.month) {
    return { planId, month: period.month, used: 0 };
  }
  return { planId, month: period.month, used };
}

/** Read-only view for UI and tests: plan, used, remaining, low/exhausted, dates. */
export function quotaSummary(value, now = new Date()) {
  const period = quotaPeriod(now);
  const quota = normalizeAiQuota(value, now);
  const plan = AI_PLAN_BY_ID[quota.planId];
  const limit = plan.actionsPerMonth;
  const used = quota.used;
  const remaining = Math.max(0, limit - used);
  const exhausted = remaining <= 0;
  return {
    planId: quota.planId,
    plan,
    month: quota.month,
    used,
    limit,
    remaining,
    exhausted,
    low: !exhausted && remaining <= PLAN_LOW_REMAINING,
    lowThreshold: PLAN_LOW_REMAINING,
    percentUsed: limit > 0 ? Math.min(100, Math.round((used / limit) * 100)) : 100,
    monthLabel: period.monthLabel,
    validUntilLabel: period.validUntilLabel,
    resetLabel: period.resetLabel,
  };
}

/**
 * Local decision point: allows or denies one AI action and returns the next
 * quota. The app calls this only through src/lib/aiActionGate.js so a real
 * server check can replace that gate later without touching UI components.
 */
export function authorizeLocalAiAction(value, { now = new Date(), cost = AI_ACTION_COST } = {}) {
  const safeCost = Number.isInteger(cost) && cost > 0 ? cost : AI_ACTION_COST;
  const summary = quotaSummary(value, now);
  const quota = normalizeAiQuota(value, now);
  if (summary.remaining < safeCost) {
    return {
      allowed: false,
      reason: 'quota_exhausted',
      cost: safeCost,
      quota,
      summary,
    };
  }
  const nextQuota = { ...quota, used: quota.used + safeCost };
  return {
    allowed: true,
    reason: '',
    cost: safeCost,
    quota: nextQuota,
    summary: quotaSummary(nextQuota, now),
  };
}

/** Gives one action back when the AI request failed before an answer arrived. */
export function refundLocalAiAction(value, { now = new Date(), month = '', cost = AI_ACTION_COST } = {}) {
  const safeCost = Number.isInteger(cost) && cost > 0 ? cost : AI_ACTION_COST;
  const period = quotaPeriod(now);
  const quota = normalizeAiQuota(value, now);
  const targetMonth = typeof month === 'string' && MONTH_PATTERN.test(month) ? month : period.month;
  if (quota.month !== targetMonth) return quota;
  return { ...quota, used: Math.max(0, quota.used - safeCost) };
}

export function quotaExhaustedMessage(summary) {
  const reset = summary?.resetLabel
    ? ` Neue Aktionen gibt es ab ${summary.resetLabel}`
    : ' Neue Aktionen gibt es im nächsten Monat';
  return `Alle KI-Aktionen für diesen Monat sind aufgebraucht.${reset} oder mit einem größeren Plan. Deine gespeicherten Materialien kannst du weiter ansehen, wiederholen und teilen.`;
}

export function quotaLowMessage(summary) {
  if (!summary || !summary.low) return '';
  const noun = summary.remaining === 1 ? 'Aktion' : 'Aktionen';
  return `Noch ${formatActionsCount(summary.remaining)} ${noun} in diesem Monat. Mehr Aktionen gibt es mit Dayclear Pro.`;
}
