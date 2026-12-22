import test, { before, after, beforeEach } from 'node:test';
import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import os from 'node:os';
import path from 'node:path';
import { promises as fs } from 'node:fs';
import { createAppServer } from '../app.mjs';
import {
  buildFuturesTrades,
  buildSpotTrades,
  normalizeBalances,
  prettyPair,
  publicKrakenState,
  signFuturesRequest,
  signSpotRequest,
  summarizeFuturesAccount,
} from '../lib/kraken.mjs';
import {
  applyKrakenSync,
  buildPnlCalendar,
  clearKrakenAccount,
  computeTradingStats,
  daySummary,
  emptyTrading,
  filterTradesByMarket,
  formatMoney,
  formatMoneyShort,
  formatPercent,
  formatPrice,
  formatQuantity,
  formatRatio,
  marketBreakdown,
  mergeKrakenTrades,
  monthKeyOf,
  normalizeTrading,
  shiftMonthKey,
  summarizeTrades,
  tradePnl,
  validateTradeInput,
} from '../../src/lib/trading.js';
import { clearAllContent, createSampleState, createSampleTrading } from '../../src/data/sampleData.js';

const pad2 = (value) => String(value).padStart(2, '0');
const localDateKey = (date) =>
  `${date.getFullYear()}-${pad2(date.getMonth() + 1)}-${pad2(date.getDate())}`;

function jsonResponse(status, payload) {
  return { ok: status >= 200 && status < 300, status, json: async () => payload };
}

function makeTrade(overrides = {}) {
  return {
    id: overrides.id || `t-${Math.random().toString(36).slice(2, 9)}`,
    market: 'future',
    direction: 'long',
    symbol: 'BTC/USD',
    entry: 100,
    exit: 110,
    size: 1,
    date: '2026-12-01',
    strategy: 'Breakout',
    note: '',
    reason: '',
    source: 'manual',
    externalId: '',
    createdAt: '2026-12-01T10:00:00.000Z',
    updatedAt: '2026-12-01T10:00:00.000Z',
    ...overrides,
  };
}

// ---------------------------------------------------------------------------
// Client logic: normalization, PnL, filters
// ---------------------------------------------------------------------------

test('Trading: normalizeTrading füllt Fehlendes und verwirft Ungültiges', () => {
  assert.deepEqual(normalizeTrading(null), emptyTrading());

  const trading = normalizeTrading({
    trades: [
      makeTrade({ id: 'ok-1', symbol: ' btc/usd ', exit: '112.5', note: '  Notiz  ', strategy: ' Breakout ' }),
      makeTrade({ id: 'ok-open', market: 'coin', symbol: 'PEPE/USD', exit: '', direction: 'short', entry: 0.0002, size: 100000 }),
      makeTrade({ id: 'bad-market', market: 'stock' }),
      makeTrade({ id: 'bad-direction', direction: 'sideways' }),
      makeTrade({ id: 'bad-symbol', symbol: '   ' }),
      makeTrade({ id: 'bad-date', date: '2026-02-30' }),
      makeTrade({ id: 'bad-entry', entry: 0 }),
      makeTrade({ id: 'bad-size', size: -1 }),
      makeTrade({ id: 'bad-exit', exit: 'abc' }),
      makeTrade({ id: 'ok-1', symbol: 'DUPLIKAT' }),
      { id: 'no-object' },
    ],
    krakenAccount: {
      futuresPortfolioValue: '1234.5',
      futuresUnrealizedPnl: '-12',
      futuresCurrency: 'usd',
      spotBalances: [
        { asset: 'usd', amount: '50' },
        { asset: 'PEPE', amount: 0 },
        { asset: '', amount: 1 },
      ],
      updatedAt: '2026-12-20T12:00:00.000Z',
    },
  });

  assert.deepEqual(
    trading.trades.map((trade) => [trade.id, trade.market, trade.direction, trade.symbol, trade.exit, trade.source]),
    [
      ['ok-1', 'future', 'long', 'BTC/USD', 112.5, 'manual'],
      ['ok-open', 'coin', 'short', 'PEPE/USD', null, 'manual'],
    ],
  );
  assert.equal(trading.trades[0].note, 'Notiz');
  assert.equal(trading.trades[0].strategy, 'Breakout');
  assert.equal(trading.trades[1].exit, null);
  assert.equal(trading.krakenAccount.futuresPortfolioValue, 1234.5);
  assert.equal(trading.krakenAccount.futuresUnrealizedPnl, -12);
  assert.equal(trading.krakenAccount.futuresCurrency, 'USD');
  assert.deepEqual(trading.krakenAccount.spotBalances, [{ asset: 'USD', amount: 50 }]);

  const noAccount = normalizeTrading({
    trades: [],
    krakenAccount: { futuresPortfolioValue: null, futuresUnrealizedPnl: null, spotBalances: [] },
  });
  assert.equal(noAccount.krakenAccount.futuresPortfolioValue, null, 'null darf nicht zu 0 werden');
  assert.equal(noAccount.krakenAccount.futuresUnrealizedPnl, null);
  assert.equal(normalizeTrading(emptyTrading()).krakenAccount.futuresPortfolioValue, null);
  assert.equal(normalizeTrading(emptyTrading()).krakenAccount.futuresUnrealizedPnl, null);
});

test('Trading: PnL je Trade für Long, Short und offene Trades', () => {
  assert.equal(tradePnl(makeTrade({ direction: 'long', entry: 100, exit: 110, size: 2 })), 20);
  assert.equal(tradePnl(makeTrade({ direction: 'short', entry: 100, exit: 90, size: 3 })), 30);
  assert.equal(tradePnl(makeTrade({ direction: 'short', entry: 100, exit: 105, size: 2 })), -10);
  assert.equal(tradePnl(makeTrade({ exit: null })), null);
  assert.equal(tradePnl(makeTrade({ exit: null, direction: 'short' })), null);
  assert.equal(tradePnl(makeTrade({ entry: 0.000012, exit: 0.0000142, size: 200000000 })), 440);

  const list = [
    makeTrade({ id: 'f1', market: 'future', exit: 110, entry: 100, size: 1 }),
    makeTrade({ id: 'f2', market: 'future', direction: 'short', entry: 100, exit: 105, size: 2 }),
    makeTrade({ id: 'f3', market: 'future', exit: null }),
    makeTrade({ id: 'c1', market: 'coin', exit: 110, entry: 100, size: 2 }),
  ];
  assert.equal(summarizeTrades(list, 'all').pnl, 20);
  assert.equal(summarizeTrades(list, 'future').pnl, 0);
  assert.equal(summarizeTrades(list, 'future').openCount, 1);
  assert.equal(summarizeTrades(list, 'coin').pnl, 20);
  assert.equal(summarizeTrades(list, 'coin').winRate, 100);
  assert.equal(filterTradesByMarket(list, 'coin').length, 1);

  const markets = marketBreakdown(list);
  assert.deepEqual(
    markets.map((market) => [market.id, market.label, market.closedCount, market.openCount, market.pnl]),
    [
      ['future', 'Futures', 2, 1, 0],
      ['coin', 'Meme Coins', 1, 0, 20],
    ],
  );
});

// ---------------------------------------------------------------------------
// Client logic: calendar
// ---------------------------------------------------------------------------

test('Trading: PnL-Kalender zeigt Tagesergebnisse, Wochen- und Monatssummen', () => {
  const trades = [
    makeTrade({ id: 'a', entry: 100, exit: 110, size: 1, date: '2026-12-01' }),
    makeTrade({ id: 'b', market: 'coin', symbol: 'PEPE/USD', entry: 10, exit: 9, size: 2, date: '2026-12-01' }),
    makeTrade({ id: 'c', direction: 'short', entry: 50, exit: 45, size: 1, date: '2026-12-02' }),
    makeTrade({ id: 'd', market: 'coin', symbol: 'DOGE/USD', entry: 1, exit: 0.5, size: 1, date: '2026-12-03' }),
    makeTrade({ id: 'e', entry: 10, exit: 10, size: 1, date: '2026-12-04' }),
    makeTrade({ id: 'f', market: 'coin', symbol: 'WIF/USD', exit: null, date: '2026-12-05' }),
    makeTrade({ id: 'g', entry: 100, exit: 130, size: 1, date: '2027-01-02' }),
  ];

  const calendar = buildPnlCalendar(trades, '2026-12', 'all', '2026-12-22');
  assert.equal(calendar.monthKey, '2026-12');
  assert.equal(calendar.weeks.length, 5);
  assert.equal(calendar.weeks[0].days[0], null, '1. Dezember 2026 ist ein Dienstag, Montag bleibt leer');
  assert.equal(calendar.weeks[0].days[1].date, '2026-12-01');
  assert.equal(calendar.weeks[0].days[1].pnl, 8);
  assert.equal(calendar.weeks[0].days[1].tone, 'win');
  assert.equal(calendar.weeks[0].days[1].closedCount, 2);
  assert.equal(calendar.weeks[0].days[1].trades.length, 2);
  assert.equal(calendar.weeks[0].days[2].tone, 'win');
  assert.equal(calendar.weeks[0].days[3].tone, 'loss');
  assert.equal(calendar.weeks[0].days[4].tone, 'flat');
  assert.equal(calendar.weeks[0].days[4].hasResult, true);
  assert.equal(calendar.weeks[0].days[5].tone, 'none');
  assert.equal(calendar.weeks[0].days[5].openCount, 1);
  assert.equal(calendar.weeks[0].days[5].hasResult, false);
  const allCells = calendar.weeks.flatMap((week) => week.days);
  assert.equal(allCells.find((cell) => cell?.date === '2026-12-22').isToday, true);
  assert.equal(allCells.filter((cell) => cell?.isToday).length, 1);

  const weekOne = calendar.weeks[0];
  assert.equal(weekOne.pnl, 12.5);
  assert.equal(weekOne.tone, 'win');
  assert.equal(weekOne.closedCount, 5);
  assert.equal(weekOne.openCount, 1);
  assert.equal(calendar.weeks[1].pnl, 0);
  assert.equal(calendar.weeks[1].tone, 'none');
  assert.equal(calendar.monthPnl, 12.5);
  assert.equal(calendar.closedCount, 5);
  assert.equal(calendar.openCount, 1);
  assert.equal(calendar.winDays, 2);
  assert.equal(calendar.lossDays, 1);
  assert.equal(calendar.tradeDays, 5);
  assert.equal(calendar.tone, 'win');

  const futureOnly = buildPnlCalendar(trades, '2026-12', 'future', '2026-12-22');
  assert.equal(futureOnly.monthPnl, 15);
  assert.equal(futureOnly.openCount, 0);
  assert.equal(futureOnly.weeks[0].days[1].closedCount, 1);

  assert.equal(buildPnlCalendar(trades, '2026-13', 'all'), null);
  assert.equal(shiftMonthKey('2026-12', 1), '2027-01');
  assert.equal(shiftMonthKey('2027-01', -1), '2026-12');
  assert.equal(shiftMonthKey('2026-12', 2), '2027-02');
  assert.equal(monthKeyOf('2026-12-22'), '2026-12');

  const day = daySummary(trades, '2026-12-01', 'all');
  assert.equal(day.pnl, 8);
  assert.equal(day.closedCount, 2);
  assert.equal(day.trades.length, 2);
  assert.equal(daySummary(trades, '2026-12-05', 'all').openCount, 1);
  assert.equal(daySummary(trades, '2026-12-05', 'all').closedCount, 0);
  assert.equal(daySummary(trades, '2026-12-01', 'coin').pnl, -2);
});

// ---------------------------------------------------------------------------
// Client logic: statistics
// ---------------------------------------------------------------------------

test('Trading: Statistik berechnet Trefferquote, Durchschnitte, Serien und Gruppen', () => {
  const trades = [
    makeTrade({ id: 't1', date: '2026-12-01', entry: 100, exit: 110, size: 1, strategy: 'Breakout' }),
    makeTrade({ id: 't2', date: '2026-12-01', direction: 'short', entry: 100, exit: 90, size: 1, strategy: 'Breakout' }),
    makeTrade({ id: 't3', date: '2026-12-02', entry: 100, exit: 95, size: 2, strategy: 'Pullback' }),
    makeTrade({ id: 't4', date: '2026-12-03', market: 'coin', symbol: 'PEPE/USD', entry: 100, exit: 85, size: 1, strategy: '' }),
    makeTrade({ id: 't5', date: '2026-12-04', market: 'coin', symbol: 'PEPE/USD', entry: 100, exit: 100, size: 1, strategy: 'Breakout' }),
    makeTrade({ id: 't6', date: '2026-12-05', market: 'coin', symbol: 'PEPE/USD', entry: 100, exit: 108, size: 1, strategy: 'Breakout' }),
    makeTrade({ id: 't7', date: '2026-12-06', market: 'coin', symbol: 'PEPE/USD', exit: null, strategy: 'Breakout' }),
  ];
  const stats = computeTradingStats(trades);

  assert.equal(stats.totalCount, 7);
  assert.equal(stats.closedCount, 6);
  assert.equal(stats.openCount, 1);
  assert.equal(stats.wins, 3);
  assert.equal(stats.losses, 2);
  assert.equal(stats.breakeven, 1);
  assert.equal(stats.winRate, 50);
  assert.equal(stats.grossProfit, 28);
  assert.equal(stats.grossLoss, 25);
  assert.equal(stats.netPnl, 3);
  assert.equal(stats.avgWin, 9.33);
  assert.equal(stats.avgLoss, -12.5);
  assert.equal(stats.profitFactor, 1.12);
  assert.equal(stats.avgWinLossRatio, 0.75);
  assert.equal(stats.longestWinStreak, 2);
  assert.equal(stats.longestLossStreak, 2);
  assert.deepEqual(
    [stats.bestDay.date, stats.bestDay.pnl, stats.bestDay.count],
    ['2026-12-01', 20, 2],
  );
  assert.deepEqual(
    [stats.worstDay.date, stats.worstDay.pnl, stats.worstDay.count],
    ['2026-12-03', -15, 1],
  );
  assert.equal(stats.daily.length, 5);

  assert.deepEqual(
    stats.byStrategy.map((entry) => [entry.strategy, entry.count, entry.winRate, entry.avgPnl, entry.pnl]),
    [
      ['Breakout', 4, 75, 7, 28],
      ['Pullback', 1, 0, -10, -10],
      ['Ohne Strategie', 1, 0, -15, -15],
    ],
  );

  const empty = computeTradingStats([makeTrade({ id: 'open', exit: null })]);
  assert.equal(empty.closedCount, 0);
  assert.equal(empty.winRate, null);
  assert.equal(empty.avgWin, null);
  assert.equal(empty.avgLoss, null);
  assert.equal(empty.profitFactor, null);
  assert.equal(empty.avgWinLossRatio, null);
  assert.equal(empty.bestDay, null);
  assert.equal(empty.worstDay, null);
  assert.equal(empty.longestWinStreak, 0);
  assert.deepEqual(empty.byStrategy, []);
});

// ---------------------------------------------------------------------------
// Client logic: form validation, merge, formatting
// ---------------------------------------------------------------------------

test('Trading: validateTradeInput prüft Pflichtfelder und offene Trades', () => {
  const open = validateTradeInput({
    market: 'coin',
    direction: 'short',
    symbol: ' pepe/usd ',
    entry: '0,000012',
    exit: '',
    size: '50000000',
    date: '2026-12-22',
    strategy: ' Breakout ',
    note: ' Notiz ',
    reason: ' Grund ',
  });
  assert.equal(open.error, null);
  assert.deepEqual(open.value, {
    market: 'coin',
    symbol: 'PEPE/USD',
    direction: 'short',
    entry: 0.000012,
    exit: null,
    size: 50000000,
    date: '2026-12-22',
    strategy: 'Breakout',
    note: 'Notiz',
    reason: 'Grund',
  });

  const missingSymbol = validateTradeInput({ market: 'future', direction: 'long', entry: '1', size: '1', date: '2026-12-22' });
  assert.match(missingSymbol.error, /Symbol/);
  assert.ok(missingSymbol.errors.length >= 1);

  const badEntry = validateTradeInput({ market: 'future', direction: 'long', symbol: 'BTC', entry: '0', size: '1', date: '2026-12-22' });
  assert.match(badEntry.error, /Einstieg/);

  const badExit = validateTradeInput({ market: 'future', direction: 'long', symbol: 'BTC', entry: '10', exit: '-5', size: '1', date: '2026-12-22' });
  assert.match(badExit.error, /Ausstieg/);

  const badSize = validateTradeInput({ market: 'future', direction: 'long', symbol: 'BTC', entry: '10', size: '0', date: '2026-12-22' });
  assert.match(badSize.error, /Größe/);

  const badDate = validateTradeInput({ market: 'future', direction: 'long', symbol: 'BTC', entry: '10', size: '1', date: '2026-12-32' });
  assert.match(badDate.error, /Datum/);

  const closed = validateTradeInput({
    market: 'future',
    direction: 'long',
    symbol: 'eth/usd',
    entry: '3000',
    exit: '3100,5',
    size: '0,5',
    date: '2026-12-20',
  });
  assert.equal(closed.error, null);
  assert.equal(closed.value.exit, 3100.5);
  assert.equal(closed.value.size, 0.5);
  assert.equal(closed.value.note, '');
});

test('Trading: Kraken-Import führt zusammen und behält manuelle Trades und Notizen', () => {
  const current = [
    makeTrade({ id: 'manual-1', symbol: 'BTC/USD', note: 'Handel', source: 'manual' }),
    makeTrade({
      id: 'imp-open-old',
      source: 'kraken-spot',
      externalId: 'kraken-spot-open-WIFUSD',
      symbol: 'WIF/USD',
      exit: null,
      date: '2026-12-10',
    }),
    makeTrade({
      id: 'imp-closed-old',
      source: 'kraken-spot',
      externalId: 'kraken-spot-old-sell',
      symbol: 'DOGE/USD',
      exit: 0.4,
      entry: 0.3,
      date: '2026-12-05',
    }),
    makeTrade({
      id: 'imp-1',
      source: 'kraken-spot',
      externalId: 'kraken-spot-sell-1',
      symbol: 'PEPE/USD',
      entry: 0.00001,
      exit: 0.000012,
      size: 1000,
      date: '2026-12-11',
      strategy: 'Meine Strategie',
      note: 'Meine Notiz',
      reason: 'Mein Grund',
    }),
  ];
  const incoming = [
    {
      externalId: 'kraken-spot-sell-1',
      market: 'coin',
      symbol: 'PEPE/USD',
      direction: 'long',
      entry: 0.00001,
      exit: 0.000013,
      size: 1000,
      date: '2026-12-11',
      strategy: 'Kraken Spot',
      note: 'Import-Notiz',
      reason: '',
      source: 'kraken-spot',
    },
    {
      externalId: 'kraken-spot-sell-2',
      market: 'coin',
      symbol: 'BONK/USD',
      direction: 'long',
      entry: 0.00002,
      exit: 0.000025,
      size: 5000,
      date: '2026-12-12',
      strategy: 'Kraken Spot',
      note: '',
      reason: '',
      source: 'kraken-spot',
    },
    {
      externalId: 'kraken-spot-open-WIFUSD',
      market: 'coin',
      symbol: 'WIF/USD',
      direction: 'long',
      entry: 2.9,
      exit: null,
      size: 600,
      date: '2026-12-10',
      strategy: 'Kraken Spot',
      note: '',
      reason: '',
      source: 'kraken-spot',
    },
  ];

  const merged = mergeKrakenTrades(current, incoming, 'kraken-spot', '2026-12-22T12:00:00.000Z');
  const byExternal = Object.fromEntries(
    merged.filter((trade) => trade.externalId).map((trade) => [trade.externalId, trade]),
  );
  assert.ok(merged.some((trade) => trade.id === 'manual-1'));
  assert.ok(merged.some((trade) => trade.externalId === 'kraken-spot-old-sell'), 'alte geschlossene Importe bleiben');
  assert.equal(merged.length, 5);
  assert.equal(byExternal['kraken-spot-open-WIFUSD'].id, 'imp-open-old', 'offene Importe behalten ihre ID');
  assert.equal(merged.filter((trade) => trade.externalId === 'kraken-spot-open-WIFUSD').length, 1);
  assert.equal(byExternal['kraken-spot-sell-1'].id, 'imp-1');
  assert.equal(byExternal['kraken-spot-sell-1'].exit, 0.000013);
  assert.equal(byExternal['kraken-spot-sell-1'].strategy, 'Meine Strategie');
  assert.equal(byExternal['kraken-spot-sell-1'].note, 'Meine Notiz');
  assert.equal(byExternal['kraken-spot-sell-1'].reason, 'Mein Grund');
  assert.equal(byExternal['kraken-spot-sell-1'].updatedAt, '2026-12-22T12:00:00.000Z');
  assert.equal(byExternal['kraken-spot-sell-2'].strategy, 'Kraken Spot');
  assert.equal(byExternal['kraken-spot-sell-2'].note, '');
  assert.equal(byExternal['kraken-spot-open-WIFUSD'].entry, 2.9);
  assert.equal(byExternal['kraken-spot-open-WIFUSD'].size, 600);

  // Deliberately empty user fields must stay empty on the next sync.
  const clearedExisting = merged.map((trade) =>
    trade.externalId === 'kraken-spot-sell-1'
      ? { ...trade, strategy: '', note: '', reason: '' }
      : trade,
  );
  const afterClear = mergeKrakenTrades(
    clearedExisting,
    incoming,
    'kraken-spot',
    '2026-12-22T12:30:00.000Z',
  );
  const cleared = afterClear.find((trade) => trade.externalId === 'kraken-spot-sell-1');
  assert.equal(cleared.strategy, '', 'geleerte Strategie bleibt leer');
  assert.equal(cleared.note, '', 'geleerte Notiz bleibt leer');
  assert.equal(cleared.reason, '', 'geleerter Grund bleibt leer');

  // A spot sync must not drop futures imports.
  const withFutures = [
    ...merged,
    makeTrade({ id: 'fut-open', source: 'kraken-futures', externalId: 'kraken-futures-open-PF_XBTUSD', exit: null }),
  ];
  const afterSpot = mergeKrakenTrades(withFutures, incoming, 'kraken-spot', '2026-12-22T13:00:00.000Z');
  assert.ok(afterSpot.some((trade) => trade.id === 'fut-open'));

  const applied = applyKrakenSync(
    { trades: current, krakenAccount: emptyTrading().krakenAccount },
    {
      spot: { trades: incoming, balances: [{ asset: 'USD', amount: 250.5 }] },
      futures: {
        trades: [
          {
            externalId: 'kraken-futures-f1',
            market: 'future',
            symbol: 'BTC/USD',
            direction: 'long',
            entry: 60000,
            exit: 64000,
            size: 1,
            date: '2026-12-15',
            strategy: 'Kraken Futures',
            source: 'kraken-futures',
          },
        ],
        account: { portfolioValue: 5000.25, pnl: -42.5, currency: 'USD' },
      },
    },
    '2026-12-22T14:00:00.000Z',
  );
  assert.equal(applied.spot.count, 3);
  assert.equal(applied.futures.count, 1);
  assert.equal(applied.trading.trades.some((trade) => trade.externalId === 'kraken-futures-f1'), true);
  assert.deepEqual(applied.trading.krakenAccount.spotBalances, [{ asset: 'USD', amount: 250.5 }]);
  assert.equal(applied.trading.krakenAccount.futuresPortfolioValue, 5000.25);
  assert.equal(applied.trading.krakenAccount.futuresUnrealizedPnl, -42.5);
  assert.equal(applied.trading.krakenAccount.updatedAt, '2026-12-22T14:00:00.000Z');

  const afterSpotClear = clearKrakenAccount(applied.trading, 'spot');
  assert.deepEqual(afterSpotClear.krakenAccount.spotBalances, []);
  assert.equal(afterSpotClear.krakenAccount.futuresPortfolioValue, 5000.25);
  assert.equal(afterSpotClear.trades.length, applied.trading.trades.length);
  const afterFuturesClear = clearKrakenAccount(afterSpotClear, 'futures');
  assert.equal(afterFuturesClear.krakenAccount.futuresPortfolioValue, null);
  assert.equal(afterFuturesClear.krakenAccount.futuresUnrealizedPnl, null);
  assert.equal(afterFuturesClear.trades.length, applied.trading.trades.length);
});

test('Trading: Formate für Geld, Preise und Prozent', () => {
  assert.equal(formatMoney(1234.5, { signed: true }), '+1.234,50 $');
  assert.equal(formatMoney(-1234.5, { signed: true }), '−1.234,50 $');
  assert.equal(formatMoney(1234.5), '1.234,50 $');
  assert.equal(formatMoney(-5), '−5,00 $');
  assert.equal(formatMoney(0, { signed: true }), '0,00 $');
  assert.equal(formatMoney(null), '–');
  assert.equal(formatMoneyShort(1500), '+1,5k $');
  assert.equal(formatMoneyShort(-2000), '−2k $');
  assert.equal(formatMoneyShort(150), '+150 $');
  assert.equal(formatMoneyShort(12.5), '+12,50 $');
  assert.equal(formatMoneyShort(12.5, { showCurrency: false }), '+12,50');
  assert.equal(formatMoneyShort(-2000, { showCurrency: false }), '−2k');
  assert.equal(formatMoneyShort(0), '0 $');
  assert.equal(formatPrice(0.000012), '0,000012');
  assert.equal(formatPrice(61200.5), '61.200,50');
  assert.equal(formatQuantity(50000000), '50.000.000');
  assert.equal(formatPercent(52.5), '52,5 %');
  assert.equal(formatPercent(null), '–');
  assert.equal(formatRatio(2.345), '2,35');
  assert.equal(formatRatio(null), '–');
});

test('Trading: Beispieldaten und Zurücksetzen sind stimmig', () => {
  const state = createSampleState(new Date('2026-12-22T12:00:00.000Z'));
  const trading = normalizeTrading(state.trading);
  assert.equal(trading.krakenAccount.futuresPortfolioValue, null);
  assert.equal(trading.krakenAccount.futuresUnrealizedPnl, null);
  assert.equal(trading.trades.length, state.trading.trades.length);
  assert.ok(trading.trades.some((trade) => trade.market === 'future'));
  assert.ok(trading.trades.some((trade) => trade.market === 'coin'));
  assert.ok(trading.trades.some((trade) => trade.exit === null));
  assert.ok(trading.trades.some((trade) => trade.exit !== null && tradePnl(trade) > 0));
  assert.ok(trading.trades.some((trade) => trade.exit !== null && tradePnl(trade) < 0));
  assert.ok(trading.trades.every((trade) => trade.strategy && trade.reason && trade.note));
  assert.equal(trading.trades.every((trade) => trade.source === 'manual'), true);
  assert.equal(new Set(trading.trades.map((trade) => trade.id)).size, trading.trades.length);

  const sampleOnly = createSampleTrading(new Date('2026-12-22T12:00:00.000Z'));
  assert.ok(sampleOnly.trades.length > 0);

  const cleared = clearAllContent(state, new Date('2026-12-23T12:00:00.000Z'));
  assert.deepEqual(cleared.trading, emptyTrading());
  assert.equal(cleared.meta.sampleData, false);
});
