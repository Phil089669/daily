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

const pad2 = (value) => String(value).padStart(2, '0');
const localDateKey = (date) =>
  `${date.getFullYear()}-${pad2(date.getMonth() + 1)}-${pad2(date.getDate())}`;

const SPOT_KEY = 'spot-api-key-1234567890ABCD';
const SPOT_SECRET_BYTES = Buffer.from('spot-private-secret-bytes-1234567890');
const SPOT_SECRET = SPOT_SECRET_BYTES.toString('base64');
const FUTURES_KEY = 'futures-api-key-1234567890WXYZ';
const FUTURES_SECRET_BYTES = Buffer.from('futures-api-secret-bytes-1234567890');
const FUTURES_SECRET = FUTURES_SECRET_BYTES.toString('base64');
const BASE_TIME_MS = new Date(2026, 11, 15, 10, 0, 0).getTime();

function jsonResponse(status, payload) {
  return { ok: status >= 200 && status < 300, status, json: async () => payload };
}

function defaultSpotTrades() {
  const t = Math.floor(BASE_TIME_MS / 1000);
  return {
    'buy-pepe': { pair: 'PEPEUSD', type: 'buy', vol: '1000', price: '0.000010', time: t },
    'sell-pepe': { pair: 'PEPEUSD', type: 'sell', vol: '600', price: '0.000014', time: t + 3600 },
    'buy-btc': { pair: 'XXBTZUSD', type: 'buy', vol: '0.01', price: '60000', time: t + 7200 },
  };
}

function defaultFuturesFills() {
  const t = BASE_TIME_MS;
  return [
    { fill_id: 'f1', symbol: 'PF_XBTUSD', side: 'buy', size: 2, price: 60000, fillTime: new Date(t).toISOString() },
    { fill_id: 'f2', symbol: 'PF_XBTUSD', side: 'buy', size: 1, price: 63000, fillTime: new Date(t + 60000).toISOString() },
    { fill_id: 'f3', symbol: 'PF_XBTUSD', side: 'sell', size: 2, price: 64000, fillTime: new Date(t + 120000).toISOString() },
  ];
}

const krakenMock = {
  calls: [],
  spotAuthFail: false,
  futuresAuthFail: false,
  networkFail: false,
  spotBalances: null,
  spotTrades: null,
  futuresAccounts: null,
  futuresFills: null,
  reset() {
    this.calls = [];
    this.spotAuthFail = false;
    this.futuresAuthFail = false;
    this.networkFail = false;
    this.spotBalances = { ZUSD: '250.50', XXBT: '0.01000000', PEPE: '1000.00000000', ZERO: '0' };
    this.spotTrades = defaultSpotTrades();
    this.futuresAccounts = {
      flex: { portfolioValue: '5000.25', pnl: '-42.5', balanceValue: '5042.75' },
    };
    this.futuresFills = defaultFuturesFills();
    this.spotTradePages = null;
    this.futuresFillPages = null;
  },
};

/** Attrappe for Kraken Spot and Futures; checks the signatures on every call. */
async function fakeKrakenFetch(url, options = {}) {
  const target = String(url);
  const pathname = new URL(target).pathname;
  const method = options.method || 'GET';
  const headers = options.headers || {};
  const rawQuery = target.includes('?') ? target.slice(target.indexOf('?') + 1) : '';
  const bodyParams =
    method === 'POST' ? Object.fromEntries(new URLSearchParams(String(options.body || ''))) : null;
  krakenMock.calls.push({
    url: target,
    path: pathname,
    method,
    apiKey: headers['API-Key'] || headers.APIKey || null,
    query: rawQuery,
    params: bodyParams,
  });
  if (krakenMock.networkFail) throw new TypeError('fetch failed');

  if (target.startsWith('https://api.kraken.com/')) {
    if (pathname !== '/0/private/Balance' && pathname !== '/0/private/TradesHistory') {
      return jsonResponse(404, { error: ['not found'] });
    }
    if (method !== 'POST') return jsonResponse(405, { error: ['method'] });
    const body = String(options.body || '');
    const params = new URLSearchParams(body);
    const nonce = params.get('nonce') || '';
    const expected = signSpotRequest(pathname, body, nonce, SPOT_SECRET);
    if (headers['API-Key'] !== SPOT_KEY || headers['API-Sign'] !== expected) {
      return jsonResponse(200, { error: ['EAPI:Invalid signature'] });
    }
    if (krakenMock.spotAuthFail) return jsonResponse(200, { error: ['EAPI:Invalid key'] });
    if (pathname === '/0/private/Balance') {
      return jsonResponse(200, { error: [], result: krakenMock.spotBalances });
    }
    if (krakenMock.spotTradePages) {
      const cursor = params.get('cursor') || '';
      const page = krakenMock.spotTradePages[cursor] || { trades: {} };
      return jsonResponse(200, {
        error: [],
        result: {
          trades: page.trades || {},
          count: Object.keys(page.trades || {}).length,
          ...(page.next ? { cursor: { next: page.next } } : {}),
        },
      });
    }
    return jsonResponse(200, { error: [], result: { trades: krakenMock.spotTrades } });
  }

  if (target.startsWith('https://futures.kraken.com/')) {
    if (pathname !== '/derivatives/api/v3/accounts' && pathname !== '/derivatives/api/v3/fills') {
      return jsonResponse(404, { error: 'not found' });
    }
    if (method !== 'GET') return jsonResponse(405, { error: 'method' });
    const endpointPath = pathname.replace(/^\/derivatives/, '');
    const nonce = headers.Nonce || '';
    const expected = signFuturesRequest(endpointPath, rawQuery, nonce, FUTURES_SECRET);
    if (headers.APIKey !== FUTURES_KEY || headers.Authent !== expected) {
      return jsonResponse(401, { error: 'authentication failed' });
    }
    if (krakenMock.futuresAuthFail) return jsonResponse(401, { error: 'authentication failed' });
    if (endpointPath === '/api/v3/accounts') {
      return jsonResponse(200, { result: 'success', accounts: krakenMock.futuresAccounts });
    }
    if (krakenMock.futuresFillPages) {
      const lastFillTime = new URL(target).searchParams.get('lastFillTime') || '';
      return jsonResponse(200, {
        result: 'success',
        fills: krakenMock.futuresFillPages[lastFillTime] || [],
      });
    }
    return jsonResponse(200, { result: 'success', fills: krakenMock.futuresFills });
  }

  return jsonResponse(500, { error: 'unexpected host' });
}

let tmpRoot;
let testDataDir;
let testAppServer;
let testBase;

function listen(server) {
  return new Promise((resolve, reject) => {
    server.once('error', reject);
    server.listen(0, '127.0.0.1', () => resolve(server.address().port));
  });
}

async function api(pathname, { method = 'GET', body, headers = {} } = {}) {
  const response = await fetch(`${testBase}${pathname}`, {
    method,
    headers: {
      ...(body !== undefined ? { 'Content-Type': 'application/json' } : {}),
      ...headers,
    },
    body: body !== undefined ? JSON.stringify(body) : undefined,
  });
  let data = null;
  try {
    data = await response.json();
  } catch {
    data = null;
  }
  return { status: response.status, data, text: JSON.stringify(data) };
}

before(async () => {
  tmpRoot = await fs.mkdtemp(path.join(os.tmpdir(), 'tagesklar-trading-'));
  testDataDir = path.join(tmpRoot, 'data');
  testAppServer = createAppServer({
    dataDir: testDataDir,
    distDir: path.join(tmpRoot, 'dist'),
    apiOnly: true,
    krakenFetch: fakeKrakenFetch,
  });
  const port = await listen(testAppServer);
  testBase = `http://127.0.0.1:${port}`;
});

after(async () => {
  await new Promise((resolve) => testAppServer.close(resolve));
  await fs.rm(tmpRoot, { recursive: true, force: true });
});

beforeEach(async () => {
  krakenMock.reset();
  await fs.rm(testDataDir, { recursive: true, force: true });
});

test('Kraken: Signaturen und öffentlicher Status halten Schlüssel geheim', () => {
  const postData = 'nonce=1700000000000&type=all&trades=true';
  const spot = signSpotRequest('/0/private/TradesHistory', postData, '1700000000000', SPOT_SECRET);
  const expectedSpot = crypto
    .createHmac('sha512', SPOT_SECRET_BYTES)
    .update(
      Buffer.concat([
        Buffer.from('/0/private/TradesHistory'),
        crypto.createHash('sha256').update(`1700000000000${postData}`).digest(),
      ]),
    )
    .digest('base64');
  assert.equal(spot, expectedSpot);

  const futures = signFuturesRequest('/api/v3/accounts', '', '42', FUTURES_SECRET);
  const hash = crypto.createHash('sha256').update('' + '42' + '/api/v3/accounts').digest('hex');
  const expectedFutures = crypto
    .createHmac('sha512', FUTURES_SECRET_BYTES)
    .update(hash)
    .digest('base64');
  assert.equal(futures, expectedFutures);
  assert.notEqual(signFuturesRequest('/api/v3/fills', '', '42', FUTURES_SECRET), futures);

  const publicState = publicKrakenState({
    spot: { apiKey: SPOT_KEY, privateKey: SPOT_SECRET, connectedAt: '2026-12-22T10:00:00.000Z', lastStatus: 'ok' },
    futures: { apiKey: FUTURES_KEY, apiSecret: FUTURES_SECRET },
  });
  assert.equal(publicState.spot.apiKeyHint, '••••ABCD');
  assert.equal(publicState.futures.apiKeyHint, '••••WXYZ');
  assert.equal(publicState.storageFile, 'server/.data/kraken.json');
  const text = JSON.stringify(publicState);
  for (const secret of [SPOT_KEY, SPOT_SECRET, FUTURES_KEY, FUTURES_SECRET]) {
    assert.equal(text.includes(secret), false);
  }
});

test('Kraken: Balances, Futures-Konto, Paarnamen und Spot-Round-Trips', () => {
  assert.equal(prettyPair('XXBTZUSD'), 'BTC/USD');
  assert.equal(prettyPair('PEPEUSD'), 'PEPE/USD');
  assert.equal(prettyPair('XDGUSD'), 'DOGE/USD');
  assert.deepEqual(
    normalizeBalances({ ZUSD: '123.45', XXBT: '0.50000000', PEPE: '1000', ZERO: '0', NEG: '-3' }),
    [
      { asset: 'BTC', amount: 0.5 },
      { asset: 'PEPE', amount: 1000 },
      { asset: 'USD', amount: 123.45 },
    ],
  );
  assert.deepEqual(normalizeBalances(null), []);

  const flex = summarizeFuturesAccount({
    accounts: { flex: { portfolioValue: '5000.25', pnl: '-42.5', balanceValue: '5042.75' } },
  });
  assert.deepEqual(
    [flex.portfolioValue, flex.pnl, flex.currency, flex.source],
    [5000.25, -42.5, 'USD', 'flex'],
  );
  const margin = summarizeFuturesAccount({
    accounts: { fi: { type: 'marginAccount', currency: 'usd', auxiliary: { pv: 1100.5, pnl: 20.25 } } },
  });
  assert.equal(margin.portfolioValue, 1100.5);
  assert.equal(margin.pnl, 20.25);
  assert.equal(summarizeFuturesAccount({ accounts: {} }).portfolioValue, null);

  const t = Math.floor(BASE_TIME_MS / 1000);
  const trades = buildSpotTrades({
    'buy-1': { pair: 'PEPEUSD', type: 'buy', vol: '100', price: '0.00001', time: t },
    'buy-2': { pair: 'PEPEUSD', type: 'buy', vol: '100', price: '0.00002', time: t + 60 },
    'sell-1': { pair: 'PEPEUSD', type: 'sell', vol: '150', price: '0.00003', time: t + 120 },
    'sell-orphan': { pair: 'DOGEUSD', type: 'sell', vol: '5', price: '0.2', time: t + 10 },
  });
  const closed = trades.filter((trade) => trade.exit !== null);
  const open = trades.filter((trade) => trade.exit === null);
  assert.equal(closed.length, 1);
  assert.equal(open.length, 1);
  assert.equal(closed[0].externalId, 'kraken-spot-sell-1');
  assert.equal(closed[0].market, 'coin');
  assert.equal(closed[0].direction, 'long');
  assert.equal(closed[0].symbol, 'PEPE/USD');
  assert.equal(closed[0].source, 'kraken-spot');
  assert.equal(closed[0].entry, 0.000015);
  assert.equal(closed[0].exit, 0.00003);
  assert.equal(closed[0].size, 150);
  assert.equal(closed[0].date, localDateKey(new Date((t + 120) * 1000)));
  assert.equal(closed[0].note, '', 'Import legt keine Systemnotiz als Nutzernotiz an');
  assert.equal(closed[0].reason, '');
  assert.equal(open[0].externalId, 'kraken-spot-open-PEPEUSD');
  assert.equal(open[0].note, '');
  assert.equal(open[0].exit, null);
  assert.equal(open[0].entry, 0.000015);
  assert.equal(open[0].size, 50);
  assert.equal(open[0].date, localDateKey(new Date(t * 1000)));
});

test('Kraken: Futures-Fills werden zu Long-, Short- und gedrehten Positionen', () => {
  const t = BASE_TIME_MS;
  const trades = buildFuturesTrades({
    result: 'success',
    fills: [
      { fill_id: 'f1', symbol: 'PF_XBTUSD', side: 'buy', size: 2, price: 60000, fillTime: new Date(t).toISOString() },
      { fill_id: 'f2', symbol: 'PF_XBTUSD', side: 'sell', size: 3, price: 64000, fillTime: new Date(t + 60000).toISOString() },
      { fill_id: 'f3', symbol: 'PF_ETHUSD', side: 'sell', size: 2, price: 3000, fillTime: new Date(t + 120000).toISOString() },
      { fill_id: 'f4', symbol: 'PF_ETHUSD', side: 'buy', size: 1, price: 2800, fillTime: new Date(t + 180000).toISOString() },
    ],
  });
  const closed = trades.filter((trade) => trade.exit !== null);
  const open = trades.filter((trade) => trade.exit === null);
  assert.equal(closed.length, 2);
  assert.equal(open.length, 2);

  const btcClose = closed.find((trade) => trade.symbol === 'BTC/USD');
  assert.equal(btcClose.direction, 'long');
  assert.equal(btcClose.entry, 60000);
  assert.equal(btcClose.exit, 64000);
  assert.equal(btcClose.size, 2);
  assert.equal(btcClose.market, 'future');
  assert.equal(btcClose.source, 'kraken-futures');
  assert.equal(btcClose.date, localDateKey(new Date(t + 60000)));
  assert.equal(btcClose.note, '', 'Import legt keine Systemnotiz als Nutzernotiz an');
  assert.equal(btcClose.reason, '');

  const ethClose = closed.find((trade) => trade.symbol === 'ETH/USD');
  assert.equal(ethClose.direction, 'short');
  assert.equal(ethClose.entry, 3000);
  assert.equal(ethClose.exit, 2800);
  assert.equal(ethClose.size, 1);
  assert.equal(ethClose.externalId, 'kraken-futures-f4');

  const btcOpen = open.find((trade) => trade.symbol === 'BTC/USD');
  assert.equal(btcOpen.direction, 'short');
  assert.equal(btcOpen.entry, 64000);
  assert.equal(btcOpen.size, 1);
  assert.equal(btcOpen.exit, null);
  assert.equal(btcOpen.externalId, 'kraken-futures-open-PF_XBTUSD');
  assert.equal(btcOpen.date, localDateKey(new Date(t + 60000)));

  const ethOpen = open.find((trade) => trade.symbol === 'ETH/USD');
  assert.equal(ethOpen.direction, 'short');
  assert.equal(ethOpen.entry, 3000);
  assert.equal(ethOpen.size, 1);
  assert.equal(ethOpen.externalId, 'kraken-futures-open-PF_ETHUSD');

  const averaged = buildFuturesTrades([
    { fill_id: 'a', symbol: 'PF_SOLUSD', side: 'buy', size: 1, price: 10, fillTime: new Date(t).toISOString() },
    { fill_id: 'b', symbol: 'PF_SOLUSD', side: 'buy', size: 1, price: 20, fillTime: new Date(t + 1000).toISOString() },
    { fill_id: 'c', symbol: 'PF_SOLUSD', side: 'sell', size: 1, price: 30, fillTime: new Date(t + 2000).toISOString() },
  ]);
  assert.equal(averaged.length, 2);
  assert.equal(averaged[0].entry, 15);
  assert.equal(averaged[0].exit, 30);
  assert.equal(averaged[0].size, 1);
  assert.equal(averaged[1].exit, null);
  assert.equal(averaged[1].entry, 15);
  assert.equal(averaged[1].size, 1);
});

test('Kraken: Spot- und Futures-Historie werden seitenweise vollständig geladen', async () => {
  const defaultSpot = defaultSpotTrades();
  krakenMock.spotTradePages = {
    '': { trades: { 'sell-pepe': defaultSpot['sell-pepe'] }, next: 'cursor-2' },
    'cursor-2': {
      trades: { 'buy-pepe': defaultSpot['buy-pepe'], 'buy-btc': defaultSpot['buy-btc'] },
    },
  };
  let res = await api('/api/trading/kraken/spot/connect', {
    method: 'POST',
    body: { apiKey: SPOT_KEY, privateKey: SPOT_SECRET },
  });
  assert.equal(res.status, 200);
  assert.equal(res.data.spot.trades.length, 3);
  assert.equal(res.data.spot.truncated, false);
  const historyCalls = krakenMock.calls.filter((call) => call.path === '/0/private/TradesHistory');
  assert.equal(historyCalls.length, 2);
  assert.equal(historyCalls[0].params.with_cursor, 'true');
  assert.equal(historyCalls[0].params.limit, '100');
  assert.equal(historyCalls[0].params.cursor, undefined);
  assert.equal(historyCalls[1].params.cursor, 'cursor-2');
  assert.equal(historyCalls[1].params.with_cursor, 'true');
  assert.equal(historyCalls[1].params.limit, '100');

  krakenMock.reset();
  const base = Date.parse('2026-12-16T00:00:00.000Z');
  const pageOne = [];
  for (let index = 0; index < 100; index += 1) {
    const side = index % 2 === 1 ? 'buy' : 'sell';
    pageOne.push({
      fill_id: `eth-${index}`,
      symbol: 'PF_ETHUSD',
      side,
      size: 1,
      price: side === 'buy' ? 100 : 101,
      fillTime: new Date(base - index * 60000).toISOString(),
    });
  }
  const oldest = pageOne[pageOne.length - 1].fillTime;
  const pageTwo = [
    {
      fill_id: 'btc-old-buy',
      symbol: 'PF_XBTUSD',
      side: 'buy',
      size: 1,
      price: 1000,
      fillTime: '2026-12-14T10:00:00.000Z',
    },
    {
      fill_id: 'btc-old-sell',
      symbol: 'PF_XBTUSD',
      side: 'sell',
      size: 1,
      price: 1200,
      fillTime: '2026-12-14T11:00:00.000Z',
    },
  ];
  krakenMock.futuresFillPages = { '': pageOne, [oldest]: pageTwo };
  res = await api('/api/trading/kraken/futures/connect', {
    method: 'POST',
    body: { apiKey: FUTURES_KEY, apiSecret: FUTURES_SECRET },
  });
  assert.equal(res.status, 200);
  assert.equal(res.data.futures.trades.length, 51);
  assert.equal(res.data.state.futures.counts.trades, 51);
  assert.equal(res.data.state.futures.counts.openTrades, 0);
  const btc = res.data.futures.trades.find((trade) => trade.symbol === 'BTC/USD');
  assert.equal(btc.entry, 1000);
  assert.equal(btc.exit, 1200);
  assert.equal(btc.note, '');
  const ethTrades = res.data.futures.trades.filter((trade) => trade.symbol === 'ETH/USD');
  assert.equal(ethTrades.length, 50);
  assert.ok(ethTrades.every((trade) => trade.exit !== null && trade.size === 1));
  const fillCalls = krakenMock.calls.filter((call) => call.path === '/derivatives/api/v3/fills');
  assert.equal(fillCalls.length, 2);
  assert.equal(fillCalls[0].query, '');
  assert.equal(fillCalls[1].query, new URLSearchParams({ lastFillTime: oldest }).toString());
  assert.equal(
    krakenMock.calls.filter((call) => call.path === '/derivatives/api/v3/accounts').length,
    1,
  );
});

test('Kraken-Routen: Status, Verbinden, Abgleichen, Geheimhaltung und Trennen', async () => {
  let res = await api('/api/trading/kraken');
  assert.equal(res.status, 200);
  assert.equal(res.data.ok, true);
  assert.deepEqual(
    [res.data.state.spot, res.data.state.futures, res.data.state.storageFile],
    [null, null, 'server/.data/kraken.json'],
  );

  res = await api('/api/trading/kraken/sync', { method: 'POST', body: { source: 'all' } });
  assert.equal(res.status, 400);
  assert.equal(res.data.code, 'kraken_not_connected');

  res = await api('/api/trading/kraken/spot/connect', {
    method: 'POST',
    body: { apiKey: SPOT_KEY, privateKey: SPOT_SECRET },
  });
  assert.equal(res.status, 200);
  assert.equal(res.data.ok, true);
  assert.equal(res.data.state.spot.connected, true);
  assert.equal(res.data.state.spot.apiKeyHint, '••••ABCD');
  assert.equal(res.data.state.spot.lastStatus, 'ok');
  assert.deepEqual(res.data.state.spot.counts, { trades: 3, openTrades: 2, balances: 3 });
  assert.equal(res.data.spot.trades.length, 3);
  assert.equal(res.data.spot.balances.length, 3);
  for (const secret of [SPOT_KEY, SPOT_SECRET]) {
    assert.equal(res.text.includes(secret), false);
  }

  const filePath = path.join(testDataDir, 'kraken.json');
  const stored = JSON.parse(await fs.readFile(filePath, 'utf8'));
  assert.equal(stored.spot.apiKey, SPOT_KEY);
  assert.equal(stored.spot.privateKey, SPOT_SECRET);
  assert.equal(stored.futures, null);
  if (process.platform !== 'win32') {
    assert.equal((await fs.stat(filePath)).mode & 0o777, 0o600);
  }

  res = await api('/api/trading/kraken');
  assert.equal(res.text.includes(SPOT_KEY), false);
  assert.equal(res.text.includes(SPOT_SECRET), false);
  assert.equal(res.data.state.spot.apiKeyHint, '••••ABCD');

  const allowedPaths = new Set([
    '/0/private/Balance',
    '/0/private/TradesHistory',
    '/derivatives/api/v3/accounts',
    '/derivatives/api/v3/fills',
  ]);
  assert.ok(krakenMock.calls.length >= 2);
  assert.ok(krakenMock.calls.every((call) => allowedPaths.has(call.path)));
  assert.ok(krakenMock.calls.every((call) => call.path.startsWith('/0/private/') && call.method === 'POST'));

  res = await api('/api/trading/kraken/futures/connect', {
    method: 'POST',
    body: { apiKey: FUTURES_KEY, apiSecret: FUTURES_SECRET },
  });
  assert.equal(res.status, 200);
  assert.equal(res.data.state.futures.connected, true);
  assert.equal(res.data.state.futures.apiKeyHint, '••••WXYZ');
  assert.deepEqual(res.data.state.futures.counts, {
    trades: 2,
    openTrades: 1,
    portfolioValue: 5000.25,
  });
  assert.equal(res.data.futures.account.portfolioValue, 5000.25);
  assert.equal(res.data.futures.account.pnl, -42.5);
  assert.equal(res.data.futures.trades.length, 2);
  for (const secret of [FUTURES_KEY, FUTURES_SECRET, SPOT_KEY, SPOT_SECRET]) {
    assert.equal(res.text.includes(secret), false);
  }
  const futuresCalls = krakenMock.calls.filter((call) => call.path.startsWith('/derivatives/'));
  assert.deepEqual(
    futuresCalls.map((call) => [call.method, call.path]).sort(),
    [
      ['GET', '/derivatives/api/v3/accounts'],
      ['GET', '/derivatives/api/v3/fills'],
    ],
  );
  assert.ok(krakenMock.calls.every((call) => allowedPaths.has(call.path)));

  const beforeAll = krakenMock.calls.length;
  res = await api('/api/trading/kraken/sync', { method: 'POST', body: { source: 'all' } });
  assert.equal(res.status, 200);
  assert.equal(res.data.spot.trades.length, 3);
  assert.equal(res.data.futures.trades.length, 2);
  assert.equal(krakenMock.calls.length - beforeAll, 4);
  assert.equal(res.data.state.spot.lastStatus, 'ok');
  assert.equal(res.data.state.futures.lastStatus, 'ok');

  const beforeSpot = krakenMock.calls.length;
  res = await api('/api/trading/kraken/sync', { method: 'POST', body: { source: 'spot' } });
  assert.equal(res.status, 200);
  assert.equal(krakenMock.calls.length - beforeSpot, 2);
  assert.equal(res.data.futures, undefined);
  assert.equal(res.data.spot.balances.length, 3);

  res = await api('/api/trading/kraken/spot', { method: 'DELETE' });
  assert.equal(res.status, 200);
  assert.equal(res.data.state.spot, null);
  assert.equal(res.data.state.futures.connected, true);
  const afterDisconnect = JSON.parse(await fs.readFile(filePath, 'utf8'));
  assert.equal(afterDisconnect.spot, null);
  assert.equal(afterDisconnect.futures.apiKey, FUTURES_KEY);

  const beforeRejected = krakenMock.calls.length;
  res = await api('/api/trading/kraken/sync', { method: 'POST', body: { source: 'spot' } });
  assert.equal(res.status, 400);
  assert.equal(res.data.code, 'kraken_not_connected');
  assert.equal(krakenMock.calls.length, beforeRejected);

  res = await api('/api/trading/kraken/futures', { method: 'DELETE' });
  assert.equal(res.status, 200);
  assert.equal(res.data.state.futures, null);
  res = await api('/api/trading/kraken');
  assert.equal(res.data.state.spot, null);
  assert.equal(res.data.state.futures, null);
  const emptyFile = JSON.parse(await fs.readFile(filePath, 'utf8'));
  assert.equal(emptyFile.spot, null);
  assert.equal(emptyFile.futures, null);
});

test('Kraken-Routen: Validierung, Auth-Fehler, Netzwerkfehler und Herkunftsschutz', async () => {
  let res = await api('/api/trading/kraken/spot/connect', { method: 'POST', body: {} });
  assert.equal(res.status, 400);
  assert.equal(res.data.code, 'validation');
  assert.equal(krakenMock.calls.length, 0);

  res = await api('/api/trading/kraken/spot/connect', {
    method: 'POST',
    body: { apiKey: SPOT_KEY, privateKey: 'not base64!!' },
  });
  assert.equal(res.status, 400);
  assert.equal(res.data.code, 'validation');
  assert.equal(krakenMock.calls.length, 0);

  res = await api('/api/trading/kraken/futures/connect', {
    method: 'POST',
    body: { apiKey: 'x', apiSecret: FUTURES_SECRET },
  });
  assert.equal(res.status, 400);
  assert.equal(res.data.code, 'validation');
  assert.equal(krakenMock.calls.length, 0);

  res = await api('/api/trading/kraken/spot/connect', {
    method: 'POST',
    headers: { Origin: 'https://evil.example' },
    body: { apiKey: SPOT_KEY, privateKey: SPOT_SECRET },
  });
  assert.equal(res.status, 403);
  assert.equal(res.data.code, 'forbidden');
  assert.equal(krakenMock.calls.length, 0);

  krakenMock.spotAuthFail = true;
  res = await api('/api/trading/kraken/spot/connect', {
    method: 'POST',
    body: { apiKey: SPOT_KEY, privateKey: SPOT_SECRET },
  });
  assert.equal(res.status, 400);
  assert.equal(res.data.code, 'kraken_auth');
  assert.match(res.data.error, /abgelehnt/);
  assert.equal(res.text.includes(SPOT_KEY), false);
  assert.equal(res.text.includes(SPOT_SECRET), false);
  assert.equal((await api('/api/trading/kraken')).data.state.spot, null);
  await assert.rejects(fs.readFile(path.join(testDataDir, 'kraken.json'), 'utf8'));
  krakenMock.spotAuthFail = false;

  krakenMock.futuresAuthFail = true;
  res = await api('/api/trading/kraken/futures/connect', {
    method: 'POST',
    body: { apiKey: FUTURES_KEY, apiSecret: FUTURES_SECRET },
  });
  assert.equal(res.status, 400);
  assert.equal(res.data.code, 'kraken_auth');
  assert.equal(res.text.includes(FUTURES_KEY), false);
  assert.equal(res.text.includes(FUTURES_SECRET), false);
  assert.equal((await api('/api/trading/kraken')).data.state.futures, null);
  krakenMock.futuresAuthFail = false;

  krakenMock.networkFail = true;
  res = await api('/api/trading/kraken/spot/connect', {
    method: 'POST',
    body: { apiKey: SPOT_KEY, privateKey: SPOT_SECRET },
  });
  assert.equal(res.status, 502);
  assert.equal(res.data.code, 'kraken_network');
  assert.match(res.data.error, /nicht erreichbar/);
  krakenMock.networkFail = false;

  res = await api('/api/trading/kraken/futures/connect', {
    method: 'POST',
    body: { apiKey: FUTURES_KEY, apiSecret: FUTURES_SECRET },
  });
  assert.equal(res.status, 200);

  krakenMock.networkFail = true;
  res = await api('/api/trading/kraken/sync', { method: 'POST', body: { source: 'futures' } });
  assert.equal(res.status, 502);
  assert.equal(res.data.code, 'kraken_network');
  assert.equal(res.data.state.futures.lastStatus, 'error');
  assert.ok(res.data.state.futures.lastError.length > 0);
  assert.equal(res.data.state.futures.connected, true);
  assert.equal(res.data.state.futures.apiKeyHint, '••••WXYZ');
  assert.equal(res.text.includes(FUTURES_SECRET), false);
  const stored = JSON.parse(await fs.readFile(path.join(testDataDir, 'kraken.json'), 'utf8'));
  assert.equal(stored.futures.apiKey, FUTURES_KEY);
  assert.equal(stored.futures.apiSecret, FUTURES_SECRET);
  krakenMock.networkFail = false;

  res = await api('/api/trading/kraken/sync', { method: 'POST', body: { source: 'futures' } });
  assert.equal(res.status, 200);
  assert.equal(res.data.state.futures.lastStatus, 'ok');
  assert.equal(res.data.state.futures.lastError, null);
});
