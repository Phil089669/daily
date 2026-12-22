/**
 * Trading logic for Tagesklar: trades, PnL, calendar, statistics and Kraken merge.
 * Pure functions only, so the same code runs in the browser and in tests.
 * All PnL values are in USD and exclude fees unless noted in the trade.
 */

import { toDateKey } from './dates.js';

export const TRADE_MARKETS = [
  { id: 'future', label: 'Futures', short: 'Future', tone: 'blue' },
  { id: 'coin', label: 'Meme Coins', short: 'Coin', tone: 'amber' },
];

export const MARKET_LABELS = { future: 'Futures', coin: 'Meme Coins' };
export const MARKET_SHORT = { future: 'Future', coin: 'Coin' };
export const MARKET_FILTERS = [
  { id: 'all', label: 'Alle' },
  { id: 'future', label: 'Futures' },
  { id: 'coin', label: 'Meme Coins' },
];
export const DIRECTIONS = [
  { id: 'long', label: 'Long' },
  { id: 'short', label: 'Short' },
];
export const STRATEGY_SUGGESTIONS = [
  'Breakout',
  'Pullback',
  'Momentum',
  'Trendfolge',
  'Range',
  'Scalp',
  'News',
  'Gegenbewegung',
];
export const SOURCE_LABELS = {
  manual: 'Von Hand',
  'kraken-spot': 'Kraken Spot',
  'kraken-futures': 'Kraken Futures',
};
export const SYMBOL_SUGGESTIONS = [
  'BTC/USD',
  'ETH/USD',
  'SOL/USD',
  'PEPE/USD',
  'DOGE/USD',
  'SHIB/USD',
  'WIF/USD',
  'BONK/USD',
];
export const WEEKDAYS = ['Mo', 'Di', 'Mi', 'Do', 'Fr', 'Sa', 'So'];

const MAX_TRADES = 5000;
const MAX_BALANCES = 100;
const PNL_EPSILON = 0.004;
const round2 = (value) => {
  const number = Number(value);
  if (!Number.isFinite(number)) return 0;
  const rounded = Math.sign(number) * Math.round((Math.abs(number) + Number.EPSILON) * 100) / 100;
  return Object.is(rounded, -0) ? 0 : rounded;
};
const round1 = (value) => {
  const number = Number(value);
  if (!Number.isFinite(number)) return 0;
  return Math.round((number + Number.EPSILON) * 10) / 10;
};
const pad2 = (value) => String(value).padStart(2, '0');

function cleanText(value, maxLength) {
  return String(value ?? '')
    .replace(/\r\n?/g, '\n')
    .replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f]/g, '')
    .trim()
    .slice(0, maxLength);
}

function cleanLine(value, maxLength) {
  return cleanText(value, maxLength).replace(/\s+/g, ' ');
}

function cleanTimestamp(value, fallback) {
  if (typeof value === 'string' && value.length <= 40 && !Number.isNaN(Date.parse(value))) {
    return value;
  }
  return fallback;
}

export function parseNumeric(value) {
  if (typeof value === 'number') return value;
  const raw = String(value ?? '').trim().replace(/\s+/g, '').replace(',', '.');
  if (!raw) return NaN;
  return Number(raw);
}

export function isValidDateKey(value) {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(String(value ?? ''));
  if (!match) return false;
  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);
  const date = new Date(year, month - 1, day, 12);
  return date.getFullYear() === year && date.getMonth() === month - 1 && date.getDate() === day;
}

export function createTradeId() {
  const random =
    typeof globalThis.crypto?.randomUUID === 'function'
      ? globalThis.crypto.randomUUID()
      : `${Date.now()}-${Math.random().toString(36).slice(2, 10)}`;
  return `trade-${random}`;
}

export function emptyTrading() {
  return {
    trades: [],
    krakenAccount: {
      futuresPortfolioValue: null,
      futuresUnrealizedPnl: null,
      futuresCurrency: 'USD',
      spotBalances: [],
      updatedAt: null,
    },
  };
}

function finiteOrNull(value) {
  if (value === null || value === undefined || value === '') return null;
  if (typeof value === 'boolean') return null;
  const number = Number(value);
  return Number.isFinite(number) ? number : null;
}

export function normalizeSpotBalances(raw) {
  if (!Array.isArray(raw)) return [];
  const result = [];
  for (const item of raw) {
    if (!item || typeof item !== 'object') continue;
    const asset = cleanLine(item.asset, 16).toUpperCase();
    const amount = Number(item.amount);
    if (!asset || !Number.isFinite(amount) || amount <= 0) continue;
    result.push({ asset, amount });
    if (result.length >= MAX_BALANCES) break;
  }
  return result;
}

export function normalizeTrading(raw) {
  const fallbackTime = new Date().toISOString();
  const trades = [];
  const seenIds = new Set();
  const rawTrades = Array.isArray(raw?.trades) ? raw.trades : [];
  for (const item of rawTrades) {
    if (!item || typeof item !== 'object') continue;
    const market = item.market === 'coin' ? 'coin' : item.market === 'future' ? 'future' : '';
    const direction = item.direction === 'short' ? 'short' : item.direction === 'long' ? 'long' : '';
    const symbol = cleanLine(item.symbol, 24).toUpperCase();
    const entry = Number(item.entry);
    const size = Number(item.size);
    if (!market || !direction || !symbol || !isValidDateKey(item.date)) continue;
    if (!Number.isFinite(entry) || entry <= 0 || !Number.isFinite(size) || size <= 0) continue;
    const exitRaw = item.exit;
    const hasExit = exitRaw !== null && exitRaw !== undefined && String(exitRaw).trim() !== '';
    const exit = hasExit ? Number(exitRaw) : null;
    if (hasExit && (!Number.isFinite(exit) || exit <= 0)) continue;
    const source = ['manual', 'kraken-spot', 'kraken-futures'].includes(item.source)
      ? item.source
      : 'manual';
    let id = cleanLine(item.id, 80);
    if (!id || seenIds.has(id)) {
      if (id && seenIds.has(id)) continue;
      id = createTradeId();
    }
    seenIds.add(id);
    const createdAt = cleanTimestamp(item.createdAt, fallbackTime);
    trades.push({
      id,
      market,
      direction,
      symbol,
      entry,
      exit,
      size,
      date: item.date,
      strategy: cleanLine(item.strategy, 60),
      note: cleanText(item.note, 1000),
      reason: cleanText(item.reason, 800),
      source,
      externalId: source === 'manual' ? '' : cleanLine(item.externalId, 120),
      createdAt,
      updatedAt: cleanTimestamp(item.updatedAt, createdAt),
    });
    if (trades.length >= MAX_TRADES) break;
  }

  const account = raw?.krakenAccount && typeof raw.krakenAccount === 'object' ? raw.krakenAccount : {};
  const currency = cleanLine(account.futuresCurrency, 8).toUpperCase() || 'USD';
  return {
    trades,
    krakenAccount: {
      futuresPortfolioValue: finiteOrNull(account.futuresPortfolioValue),
      futuresUnrealizedPnl: finiteOrNull(account.futuresUnrealizedPnl),
      futuresCurrency: currency,
      spotBalances: normalizeSpotBalances(account.spotBalances),
      updatedAt: typeof account.updatedAt === 'string' && account.updatedAt ? account.updatedAt : null,
    },
  };
}

/** Closed PnL in USD; null for open trades (no exit). */
export function tradePnl(trade) {
  if (!trade || trade.exit === null || trade.exit === undefined) return null;
  const entry = Number(trade.entry);
  const exit = Number(trade.exit);
  const size = Number(trade.size);
  if (!Number.isFinite(entry) || !Number.isFinite(exit) || !Number.isFinite(size)) return null;
  const difference = trade.direction === 'short' ? entry - exit : exit - entry;
  return round2(difference * size);
}

export function pnlTone(value) {
  if (value === null || value === undefined || value === '') return 'is-flat';
  const number = Number(value);
  if (!Number.isFinite(number)) return 'is-flat';
  if (number > PNL_EPSILON) return 'is-win';
  if (number < -PNL_EPSILON) return 'is-loss';
  return 'is-flat';
}

export function filterTradesByMarket(trades, market = 'all') {
  const list = Array.isArray(trades) ? trades : [];
  if (market === 'future' || market === 'coin') return list.filter((trade) => trade.market === market);
  return list.slice();
}

export function sortTradesByDate(trades, { ascending = false } = {}) {
  const factor = ascending ? 1 : -1;
  return [...trades].sort((a, b) => {
    const byDate = String(a.date).localeCompare(String(b.date));
    if (byDate !== 0) return byDate * factor;
    const byCreated = String(a.createdAt || '').localeCompare(String(b.createdAt || ''));
    if (byCreated !== 0) return byCreated * factor;
    return String(a.id).localeCompare(String(b.id)) * factor;
  });
}

export function summarizeTrades(trades, market = 'all') {
  const list = filterTradesByMarket(trades, market);
  const closed = list.filter((trade) => tradePnl(trade) !== null);
  const open = list.filter((trade) => tradePnl(trade) === null);
  let pnl = 0;
  let wins = 0;
  let losses = 0;
  for (const trade of closed) {
    const result = tradePnl(trade);
    pnl += result;
    if (result > PNL_EPSILON) wins += 1;
    else if (result < -PNL_EPSILON) losses += 1;
  }
  return {
    count: list.length,
    closedCount: closed.length,
    openCount: open.length,
    pnl: round2(pnl),
    wins,
    losses,
    winRate: closed.length ? round1((wins / closed.length) * 100) : null,
  };
}

export function marketBreakdown(trades) {
  return TRADE_MARKETS.map((market) => ({
    ...market,
    ...summarizeTrades(trades, market.id),
  }));
}

// ---------------------------------------------------------------------------
// PnL calendar
// ---------------------------------------------------------------------------

export function monthKeyOf(dateKey) {
  return String(dateKey || '').slice(0, 7);
}

export function isValidMonthKey(value) {
  const match = /^(\d{4})-(\d{2})$/.exec(String(value ?? ''));
  if (!match) return false;
  const month = Number(match[2]);
  return month >= 1 && month <= 12;
}

export function shiftMonthKey(monthKey, delta) {
  const match = /^(\d{4})-(\d{2})$/.exec(String(monthKey ?? ''));
  if (!match) return '';
  const date = new Date(Number(match[1]), Number(match[2]) - 1 + Number(delta || 0), 1, 12);
  return `${date.getFullYear()}-${pad2(date.getMonth() + 1)}`;
}

export function formatMonthLabel(monthKey) {
  const match = /^(\d{4})-(\d{2})$/.exec(String(monthKey ?? ''));
  if (!match) return '';
  const date = new Date(Number(match[1]), Number(match[2]) - 1, 1, 12);
  return new Intl.DateTimeFormat('de-DE', { month: 'long', year: 'numeric' }).format(date);
}

export function buildPnlCalendar(trades, monthKey, market = 'all', today = toDateKey(new Date())) {
  if (!isValidMonthKey(monthKey)) return null;
  const [year, month] = monthKey.split('-').map(Number);
  const daysInMonth = new Date(year, month, 0, 12).getDate();
  const firstWeekday = new Date(year, month - 1, 1, 12).getDay();
  const startOffset = (firstWeekday + 6) % 7; // Monday first
  const cellCount = Math.ceil((startOffset + daysInMonth) / 7) * 7;

  const list = filterTradesByMarket(trades, market);
  const byDate = new Map();
  for (const trade of list) {
    if (!byDate.has(trade.date)) byDate.set(trade.date, []);
    byDate.get(trade.date).push(trade);
  }

  const cells = [];
  for (let index = 0; index < cellCount; index += 1) {
    const dayNumber = index - startOffset + 1;
    if (dayNumber < 1 || dayNumber > daysInMonth) {
      cells.push(null);
      continue;
    }
    const date = `${monthKey}-${pad2(dayNumber)}`;
    const dayTrades = sortTradesByDate(byDate.get(date) || [], { ascending: false });
    let pnl = 0;
    let closedCount = 0;
    let openCount = 0;
    for (const trade of dayTrades) {
      const result = tradePnl(trade);
      if (result === null) openCount += 1;
      else {
        closedCount += 1;
        pnl += result;
      }
    }
    const rounded = round2(pnl);
    cells.push({
      date,
      day: dayNumber,
      pnl: rounded,
      closedCount,
      openCount,
      tradeCount: dayTrades.length,
      trades: dayTrades,
      hasTrades: dayTrades.length > 0,
      hasResult: closedCount > 0,
      tone: closedCount === 0 ? 'none' : rounded > PNL_EPSILON ? 'win' : rounded < -PNL_EPSILON ? 'loss' : 'flat',
      isToday: date === today,
    });
  }

  const weeks = [];
  for (let index = 0; index < cells.length; index += 7) {
    const days = cells.slice(index, index + 7);
    let pnl = 0;
    let closedCount = 0;
    let openCount = 0;
    let tradeDays = 0;
    for (const cell of days) {
      if (!cell) continue;
      pnl += cell.hasResult ? cell.pnl : 0;
      closedCount += cell.closedCount;
      openCount += cell.openCount;
      if (cell.tradeCount > 0) tradeDays += 1;
    }
    const rounded = round2(pnl);
    weeks.push({
      days,
      pnl: rounded,
      closedCount,
      openCount,
      tradeDays,
      hasResult: closedCount > 0,
      tone: closedCount === 0 ? 'none' : rounded > PNL_EPSILON ? 'win' : rounded < -PNL_EPSILON ? 'loss' : 'flat',
    });
  }

  let monthPnl = 0;
  let closedCount = 0;
  let openCount = 0;
  let tradeDays = 0;
  let winDays = 0;
  let lossDays = 0;
  for (const cell of cells) {
    if (!cell) continue;
    if (cell.hasResult) {
      monthPnl += cell.pnl;
      closedCount += cell.closedCount;
      if (cell.tone === 'win') winDays += 1;
      else if (cell.tone === 'loss') lossDays += 1;
    }
    openCount += cell.openCount;
    if (cell.tradeCount > 0) tradeDays += 1;
  }
  const roundedMonth = round2(monthPnl);
  return {
    monthKey,
    weeks,
    monthPnl: roundedMonth,
    closedCount,
    openCount,
    tradeDays,
    winDays,
    lossDays,
    tone: closedCount === 0 ? 'none' : roundedMonth > PNL_EPSILON ? 'win' : roundedMonth < -PNL_EPSILON ? 'loss' : 'flat',
  };
}

export function tradesForDate(trades, date, market = 'all') {
  return sortTradesByDate(
    filterTradesByMarket(trades, market).filter((trade) => trade.date === date),
    { ascending: false },
  );
}

export function daySummary(trades, date, market = 'all') {
  const list = tradesForDate(trades, date, market);
  let pnl = 0;
  let closedCount = 0;
  let openCount = 0;
  for (const trade of list) {
    const result = tradePnl(trade);
    if (result === null) openCount += 1;
    else {
      closedCount += 1;
      pnl += result;
    }
  }
  return { date, trades: list, pnl: round2(pnl), closedCount, openCount };
}

// ---------------------------------------------------------------------------
// Statistics
// ---------------------------------------------------------------------------

export function computeTradingStats(trades) {
  const list = filterTradesByMarket(trades, 'all');
  const closed = list.filter((trade) => tradePnl(trade) !== null);
  const open = list.filter((trade) => tradePnl(trade) === null);

  const results = sortTradesByDate(closed, { ascending: true }).map((trade) => ({
    trade,
    pnl: tradePnl(trade),
  }));

  let grossProfit = 0;
  let grossLoss = 0;
  let wins = 0;
  let losses = 0;
  let breakeven = 0;
  let longestWinStreak = 0;
  let longestLossStreak = 0;
  let currentWinStreak = 0;
  let currentLossStreak = 0;
  const daily = new Map();
  const strategies = new Map();

  for (const { trade, pnl } of results) {
    if (pnl > PNL_EPSILON) {
      wins += 1;
      grossProfit += pnl;
      currentWinStreak += 1;
      currentLossStreak = 0;
      if (currentWinStreak > longestWinStreak) longestWinStreak = currentWinStreak;
    } else if (pnl < -PNL_EPSILON) {
      losses += 1;
      grossLoss += Math.abs(pnl);
      currentLossStreak += 1;
      currentWinStreak = 0;
      if (currentLossStreak > longestLossStreak) longestLossStreak = currentLossStreak;
    } else {
      breakeven += 1;
      currentWinStreak = 0;
      currentLossStreak = 0;
    }

    const day = daily.get(trade.date) || { date: trade.date, pnl: 0, count: 0 };
    day.pnl += pnl;
    day.count += 1;
    daily.set(trade.date, day);

    const strategyName = cleanLine(trade.strategy, 60) || 'Ohne Strategie';
    const strategy = strategies.get(strategyName) || {
      strategy: strategyName,
      count: 0,
      wins: 0,
      pnl: 0,
    };
    strategy.count += 1;
    if (pnl > PNL_EPSILON) strategy.wins += 1;
    strategy.pnl += pnl;
    strategies.set(strategyName, strategy);
  }

  const grossProfitRounded = round2(grossProfit);
  const grossLossRounded = round2(grossLoss);
  const netPnl = round2(grossProfitRounded - grossLossRounded);
  const avgWin = wins ? round2(grossProfitRounded / wins) : null;
  const avgLoss = losses ? round2(-(grossLossRounded / losses)) : null;
  const winRate = closed.length ? round1((wins / closed.length) * 100) : null;
  const profitFactor = grossLossRounded > 0 ? round2(grossProfitRounded / grossLossRounded) : null;
  const avgWinLossRatio =
    avgWin !== null && avgLoss !== null && Math.abs(avgLoss) > 0
      ? round2(avgWin / Math.abs(avgLoss))
      : null;

  const dailyEntries = [...daily.values()]
    .map((day) => ({ ...day, pnl: round2(day.pnl) }))
    .sort((a, b) => a.date.localeCompare(b.date));
  let bestDay = null;
  let worstDay = null;
  for (const day of dailyEntries) {
    if (!bestDay || day.pnl > bestDay.pnl) bestDay = day;
    if (!worstDay || day.pnl < worstDay.pnl) worstDay = day;
  }

  const byStrategy = [...strategies.values()]
    .map((entry) => ({
      strategy: entry.strategy,
      count: entry.count,
      winRate: entry.count ? round1((entry.wins / entry.count) * 100) : null,
      avgPnl: entry.count ? round2(entry.pnl / entry.count) : 0,
      pnl: round2(entry.pnl),
    }))
    .sort((a, b) => b.pnl - a.pnl || b.count - a.count || a.strategy.localeCompare(b.strategy, 'de'));

  return {
    totalCount: list.length,
    closedCount: closed.length,
    openCount: open.length,
    wins,
    losses,
    breakeven,
    winRate,
    grossProfit: grossProfitRounded,
    grossLoss: grossLossRounded,
    netPnl,
    avgWin,
    avgLoss,
    profitFactor,
    avgWinLossRatio,
    bestDay,
    worstDay,
    longestWinStreak,
    longestLossStreak,
    byStrategy,
    daily: dailyEntries,
  };
}

// ---------------------------------------------------------------------------
// Form validation
// ---------------------------------------------------------------------------

export function validateTradeInput(draft) {
  const errors = [];
  const market = draft?.market === 'coin' ? 'coin' : draft?.market === 'future' ? 'future' : '';
  const direction = draft?.direction === 'short' ? 'short' : draft?.direction === 'long' ? 'long' : '';
  const symbol = cleanLine(draft?.symbol, 24).toUpperCase();
  const entry = parseNumeric(draft?.entry);
  const exitRaw = draft?.exit;
  const exitEmpty = exitRaw === null || exitRaw === undefined || String(exitRaw).trim() === '';
  const exit = exitEmpty ? null : parseNumeric(exitRaw);
  const size = parseNumeric(draft?.size);
  const date = String(draft?.date ?? '').trim();
  const strategy = cleanLine(draft?.strategy, 60);
  const note = cleanText(draft?.note, 1000);
  const reason = cleanText(draft?.reason, 800);

  if (!market) errors.push('Bitte wähle einen Markt (Futures oder Meme Coins).');
  if (!symbol) errors.push('Bitte gib ein Symbol an, z. B. BTC/USD oder PEPE/USD.');
  if (!direction) errors.push('Bitte wähle Long oder Short.');
  if (!Number.isFinite(entry) || entry <= 0) errors.push('Der Einstieg muss eine Zahl größer als 0 sein.');
  if (!exitEmpty && (!Number.isFinite(exit) || exit <= 0)) {
    errors.push('Der Ausstieg muss eine Zahl größer als 0 sein. Leer lassen für einen offenen Trade.');
  }
  if (!Number.isFinite(size) || size <= 0) errors.push('Die Größe muss eine Zahl größer als 0 sein.');
  if (!isValidDateKey(date)) errors.push('Bitte wähle ein gültiges Datum.');

  if (errors.length) return { error: errors[0], errors };
  return {
    error: null,
    errors: [],
    value: { market, symbol, direction, entry, exit, size, date, strategy, note, reason },
  };
}

// ---------------------------------------------------------------------------
// Kraken merge
// ---------------------------------------------------------------------------

export function countKrakenImport(source, payload) {
  const trades = Array.isArray(payload?.trades) ? payload.trades : [];
  const openCount = trades.filter((trade) => trade.exit === null || trade.exit === undefined).length;
  return {
    source,
    count: trades.length,
    closedCount: trades.length - openCount,
    openCount,
    balances: Array.isArray(payload?.balances) ? payload.balances.length : 0,
  };
}

export function mergeKrakenTrades(currentTrades, importedTrades, source, nowIso = new Date().toISOString()) {
  const current = normalizeTrading({ trades: currentTrades }).trades;
  if (source !== 'kraken-spot' && source !== 'kraken-futures') return current;
  const defaultStrategy = source === 'kraken-spot' ? 'Kraken Spot' : 'Kraken Futures';
  const incomingRaw = Array.isArray(importedTrades) ? importedTrades : [];
  const incoming = normalizeTrading({
    trades: incomingRaw.map((item) => ({
      ...(item && typeof item === 'object' ? item : {}),
      source,
      strategy: item?.strategy || defaultStrategy,
      externalId: item?.externalId ? String(item.externalId) : '',
    })),
  }).trades.filter((trade) => trade.source === source && trade.externalId);

  const existingByExternal = new Map();
  for (const trade of current) {
    if (trade.source === source && trade.externalId) existingByExternal.set(trade.externalId, trade);
  }
  const incomingExternalIds = new Set(incoming.map((trade) => trade.externalId));
  const nextIncoming = incoming.map((trade) => {
    const existing = existingByExternal.get(trade.externalId);
    return {
      ...trade,
      id: existing?.id || createTradeId(),
      strategy: existing ? existing.strategy : trade.strategy,
      note: existing ? existing.note : trade.note,
      reason: existing ? existing.reason : trade.reason,
      createdAt: existing?.createdAt || nowIso,
      updatedAt: nowIso,
    };
  });

  const kept = current.filter((trade) => {
    if (trade.source !== source || !trade.externalId) return true;
    if (incomingExternalIds.has(trade.externalId)) return false;
    // Closed imports stay as history; open imports come fresh from Kraken.
    return trade.exit !== null;
  });

  return [...kept, ...nextIncoming];
}

export function clearKrakenAccount(currentTrading, source) {
  const current = normalizeTrading(currentTrading);
  if (source !== 'spot' && source !== 'futures') return current;
  const account = { ...current.krakenAccount };
  if (source === 'spot') account.spotBalances = [];
  else {
    account.futuresPortfolioValue = null;
    account.futuresUnrealizedPnl = null;
  }
  return normalizeTrading({ ...current, krakenAccount: account });
}

export function applyKrakenSync(currentTrading, payload = {}, nowIso = new Date().toISOString()) {
  const current = normalizeTrading(currentTrading);
  let trades = current.trades;
  let spot = null;
  let futures = null;

  if (payload.spot && typeof payload.spot === 'object') {
    spot = countKrakenImport('spot', payload.spot);
    trades = mergeKrakenTrades(trades, payload.spot.trades, 'kraken-spot', nowIso);
  }
  if (payload.futures && typeof payload.futures === 'object') {
    futures = countKrakenImport('futures', payload.futures);
    trades = mergeKrakenTrades(trades, payload.futures.trades, 'kraken-futures', nowIso);
  }

  const account = { ...current.krakenAccount };
  let accountTouched = false;
  if (payload.spot && Array.isArray(payload.spot.balances)) {
    account.spotBalances = normalizeSpotBalances(payload.spot.balances);
    accountTouched = true;
  }
  if (payload.futures && payload.futures.account && typeof payload.futures.account === 'object') {
    const source = payload.futures.account;
    const portfolio = finiteOrNull(source.portfolioValue);
    const pnl = finiteOrNull(source.pnl);
    const currency = cleanLine(source.currency, 8).toUpperCase() || 'USD';
    account.futuresPortfolioValue = portfolio;
    account.futuresUnrealizedPnl = pnl;
    account.futuresCurrency = currency;
    accountTouched = true;
  }
  if (accountTouched) account.updatedAt = nowIso;

  return {
    trading: normalizeTrading({ trades, krakenAccount: account }),
    spot,
    futures,
  };
}

// ---------------------------------------------------------------------------
// Formatting
// ---------------------------------------------------------------------------

const moneyFormatter = new Intl.NumberFormat('de-DE', {
  minimumFractionDigits: 2,
  maximumFractionDigits: 2,
});
const priceFormatterHigh = new Intl.NumberFormat('de-DE', {
  minimumFractionDigits: 2,
  maximumFractionDigits: 4,
});
const priceFormatterLow = new Intl.NumberFormat('de-DE', {
  minimumFractionDigits: 2,
  maximumFractionDigits: 8,
});
const quantityFormatter = new Intl.NumberFormat('de-DE', {
  maximumFractionDigits: 8,
});
const percentFormatter = new Intl.NumberFormat('de-DE', {
  minimumFractionDigits: 0,
  maximumFractionDigits: 1,
});
const compactFormatter = new Intl.NumberFormat('de-DE', { maximumFractionDigits: 1 });
const compactWholeFormatter = new Intl.NumberFormat('de-DE', { maximumFractionDigits: 0 });

function formatUnsignedMoney(abs) {
  return `${moneyFormatter.format(abs)} $`;
}

export function formatMoney(value, { signed = false } = {}) {
  if (value === null || value === undefined || value === '') return '–';
  const number = Number(value);
  if (!Number.isFinite(number)) return '–';
  const rounded = round2(number);
  const abs = Math.abs(rounded);
  if (abs < 0.005) return signed ? `0,00 $` : formatUnsignedMoney(0);
  const sign = rounded < 0 ? '−' : signed ? '+' : '';
  return `${sign}${formatUnsignedMoney(abs)}`;
}

export function formatMoneyShort(value, { showCurrency = true } = {}) {
  if (value === null || value === undefined || value === '') return '–';
  const number = Number(value);
  if (!Number.isFinite(number)) return '–';
  const rounded = round2(number);
  const abs = Math.abs(rounded);
  const unit = showCurrency ? ' $' : '';
  if (abs < 0.005) return `0${unit}`;
  const sign = rounded < 0 ? '−' : '+';
  if (abs >= 1000) return `${sign}${compactFormatter.format(abs / 1000)}k${unit}`;
  if (abs >= 100) return `${sign}${compactWholeFormatter.format(abs)}${unit}`;
  if (Number.isInteger(abs)) return `${sign}${abs}${unit}`;
  return `${sign}${moneyFormatter.format(abs)}${unit}`;
}

export function formatPrice(value) {
  if (value === null || value === undefined || value === '') return '–';
  const number = Number(value);
  if (!Number.isFinite(number)) return '–';
  const abs = Math.abs(number);
  const formatter = abs >= 1 ? priceFormatterHigh : priceFormatterLow;
  return formatter.format(number);
}

export function formatQuantity(value) {
  if (value === null || value === undefined || value === '') return '–';
  const number = Number(value);
  if (!Number.isFinite(number)) return '–';
  return quantityFormatter.format(number);
}

export function formatPercent(value) {
  if (value === null || value === undefined || value === '') return '–';
  const number = Number(value);
  if (!Number.isFinite(number)) return '–';
  return `${percentFormatter.format(number)} %`;
}

export function formatRatio(value) {
  if (value === null || value === undefined || value === '') return '–';
  const number = Number(value);
  if (!Number.isFinite(number)) return '–';
  return new Intl.NumberFormat('de-DE', { minimumFractionDigits: 2, maximumFractionDigits: 2 }).format(number);
}

export function formatDateTime(iso) {
  if (!iso) return '–';
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return '–';
  return new Intl.DateTimeFormat('de-DE', {
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  }).format(date);
}

/** Dates for the overview list: last seven days with trades, newest first. */
export function recentTradingDays(trades, limit = 7) {
  const map = new Map();
  for (const trade of filterTradesByMarket(trades, 'all')) {
    const result = tradePnl(trade);
    if (result === null) continue;
    const day = map.get(trade.date) || { date: trade.date, pnl: 0, count: 0 };
    day.pnl += result;
    day.count += 1;
    map.set(trade.date, day);
  }
  return [...map.values()]
    .map((day) => ({ ...day, pnl: round2(day.pnl) }))
    .sort((a, b) => b.date.localeCompare(a.date))
    .slice(0, Math.max(1, limit));
}

