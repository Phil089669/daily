/**
 * Optional read-only Kraken connection for the local Tagesklar server.
 * Only balance and trade history endpoints are called. There are no order,
 * transfer or withdrawal calls in this file. API keys are stored only in
 * <dataDir>/kraken.json (server/.data/kraken.json) and never returned to the browser.
 */

import crypto from 'node:crypto';
import { promises as fs } from 'node:fs';
import path from 'node:path';

const SPOT_BASE = 'https://api.kraken.com';
const FUTURES_BASE = 'https://futures.kraken.com/derivatives/api/v3';
const REQUEST_TIMEOUT_MS = 15000;
const MAX_TRADES = 3000;
// Every page holds up to 100 fills; the cap keeps the local import bounded.
const MAX_HISTORY_PAGES = 30;
const pad2 = (value) => String(value).padStart(2, '0');

export class KrakenError extends Error {
  constructor(status, message, code = 'kraken_error', extra = {}) {
    super(message);
    this.name = 'KrakenError';
    this.status = status;
    this.code = code;
    this.extra = extra;
  }
}

const nowIso = () => new Date().toISOString();

function localDateKey(date) {
  return `${date.getFullYear()}-${pad2(date.getMonth() + 1)}-${pad2(date.getDate())}`;
}

function roundNumber(value, digits) {
  const factor = 10 ** digits;
  const number = Number(value);
  if (!Number.isFinite(number)) return 0;
  return Math.round(number * factor) / factor;
}

function finiteNumber(value) {
  if (value === null || value === undefined || value === '') return null;
  const number = Number(value);
  return Number.isFinite(number) ? number : null;
}

// ---------------------------------------------------------------------------
// Credentials file
// ---------------------------------------------------------------------------

function emptyCredentials() {
  return { version: 1, spot: null, futures: null };
}

function normalizeEntry(raw, kind) {
  if (!raw || typeof raw !== 'object' || !raw.apiKey) return null;
  const secretKey = kind === 'spot' ? 'privateKey' : 'apiSecret';
  if (!raw[secretKey]) return null;
  return {
    apiKey: String(raw.apiKey),
    [secretKey]: String(raw[secretKey]),
    connectedAt: typeof raw.connectedAt === 'string' ? raw.connectedAt : null,
    lastSyncAt: typeof raw.lastSyncAt === 'string' ? raw.lastSyncAt : null,
    lastStatus: raw.lastStatus === 'ok' || raw.lastStatus === 'error' ? raw.lastStatus : null,
    lastError: typeof raw.lastError === 'string' ? raw.lastError.slice(0, 400) : null,
    counts: raw.counts && typeof raw.counts === 'object' ? { ...raw.counts } : null,
  };
}

function normalizeStore(raw) {
  return {
    version: 1,
    spot: normalizeEntry(raw?.spot, 'spot'),
    futures: normalizeEntry(raw?.futures, 'futures'),
  };
}

function maskApiKey(apiKey) {
  const key = String(apiKey || '');
  const tail = key.slice(-4);
  return tail ? `••••${tail}` : '••••';
}

function publicEntry(entry) {
  if (!entry) return null;
  return {
    connected: true,
    apiKeyHint: maskApiKey(entry.apiKey),
    connectedAt: entry.connectedAt,
    lastSyncAt: entry.lastSyncAt,
    lastStatus: entry.lastStatus || (entry.lastSyncAt ? 'ok' : 'idle'),
    lastError: entry.lastError || null,
    counts: entry.counts || null,
  };
}

export function publicKrakenState(data) {
  const normalized = normalizeStore(data);
  return {
    spot: publicEntry(normalized.spot),
    futures: publicEntry(normalized.futures),
    storageFile: 'server/.data/kraken.json',
  };
}

function createCredentialStore(dataDir) {
  const filePath = path.join(dataDir, 'kraken.json');

  async function read() {
    try {
      const raw = await fs.readFile(filePath, 'utf8');
      return normalizeStore(JSON.parse(raw));
    } catch (error) {
      if (error?.code === 'ENOENT' || error instanceof SyntaxError) return emptyCredentials();
      throw error;
    }
  }

  async function write(data) {
    await fs.mkdir(dataDir, { recursive: true });
    const temp = `${filePath}.${process.pid}.${Date.now()}.tmp`;
    await fs.writeFile(temp, JSON.stringify(normalizeStore(data), null, 2), { mode: 0o600 });
    await fs.rename(temp, filePath);
    try {
      await fs.chmod(filePath, 0o600);
    } catch {
      // Windows may not support POSIX modes; the file still stays in the local data folder.
    }
  }

  return {
    filePath,
    read,
    async update(mutator) {
      const draft = await read();
      const result = await mutator(draft);
      await write(draft);
      return result;
    },
  };
}

// ---------------------------------------------------------------------------
// Request signing
// ---------------------------------------------------------------------------

export function signSpotRequest(pathname, postData, nonce, privateKeyBase64) {
  const secret = Buffer.from(String(privateKeyBase64).replace(/\s+/g, ''), 'base64');
  const sha256 = crypto.createHash('sha256').update(`${nonce}${postData}`).digest();
  const hmac = crypto.createHmac('sha512', secret);
  hmac.update(Buffer.concat([Buffer.from(String(pathname)), sha256]));
  return hmac.digest('base64');
}

export function signFuturesRequest(endpointPath, postData, nonce, apiSecretBase64) {
  const secret = Buffer.from(String(apiSecretBase64).replace(/\s+/g, ''), 'base64');
  const sha256 = crypto.createHash('sha256').update(`${postData}${nonce}${endpointPath}`).digest('hex');
  const hmac = crypto.createHmac('sha512', secret).update(sha256).digest('base64');
  return hmac;
}

// ---------------------------------------------------------------------------
// Value helpers and pair / asset names
// ---------------------------------------------------------------------------

const ASSET_MAP = {
  XXBT: 'BTC',
  XBT: 'BTC',
  XETH: 'ETH',
  XXRP: 'XRP',
  XLTC: 'LTC',
  XDG: 'DOGE',
  ZUSD: 'USD',
  ZEUR: 'EUR',
  ZGBP: 'GBP',
  ZJPY: 'JPY',
  ZCAD: 'CAD',
  ZAUD: 'AUD',
  ZCHF: 'CHF',
};

export function prettyAsset(code) {
  const raw = String(code ?? '').trim().toUpperCase();
  if (!raw) return '';
  if (ASSET_MAP[raw]) return ASSET_MAP[raw];
  if (/^[XZ][A-Z]{3}$/.test(raw)) return raw.slice(1);
  return raw;
}

function quoteName(code) {
  const raw = String(code ?? '').toUpperCase();
  if (raw.startsWith('Z') && raw.length === 4) return raw.slice(1);
  return raw;
}

export function prettyPair(pair) {
  const raw = String(pair ?? '').trim().toUpperCase().replace(/[^A-Z0-9]/g, '');
  if (!raw) return '';
  const quotes = ['USDT', 'USDC', 'ZUSD', 'ZEUR', 'ZGBP', 'ZJPY', 'USD', 'EUR', 'GBP', 'JPY'];
  for (const quote of quotes) {
    if (raw.length > quote.length && raw.endsWith(quote)) {
      const base = raw.slice(0, -quote.length);
      return `${prettyAsset(base)}/${quoteName(quote)}`;
    }
  }
  return raw;
}

function prettyFuturesSymbol(symbol) {
  const raw = String(symbol ?? '').trim().toUpperCase();
  if (!raw) return '';
  const withoutPrefix = raw.replace(/^(PF|FI|FF|FV)_/, '');
  const parts = withoutPrefix.split('_');
  return prettyPair(parts[0] || withoutPrefix) || raw;
}

function isUsdQuote(pair) {
  const raw = String(pair ?? '').toUpperCase();
  const quotes = ['USDT', 'USDC', 'ZUSD', 'USD'];
  return quotes.some((quote) => raw.length > quote.length && raw.endsWith(quote));
}

export function normalizeBalances(balanceResult) {
  const source =
    balanceResult && typeof balanceResult === 'object' && balanceResult.result && typeof balanceResult.result === 'object'
      ? balanceResult.result
      : balanceResult;
  if (!source || typeof source !== 'object') return [];
  const balances = [];
  for (const [code, value] of Object.entries(source)) {
    const amount = Number(value);
    if (!Number.isFinite(amount) || amount <= 0) continue;
    const asset = prettyAsset(code);
    if (!asset) continue;
    balances.push({ asset, amount: roundNumber(amount, 8) });
  }
  balances.sort((a, b) => a.asset.localeCompare(b.asset));
  return balances.slice(0, 100);
}

export function summarizeFuturesAccount(accountsResponse) {
  const accounts =
    accountsResponse?.accounts && typeof accountsResponse.accounts === 'object'
      ? accountsResponse.accounts
      : accountsResponse && typeof accountsResponse === 'object' && !accountsResponse.result
        ? accountsResponse
        : {};
  const flex = accounts.flex && typeof accounts.flex === 'object' ? accounts.flex : null;
  if (flex) {
    return {
      portfolioValue: finiteNumber(flex.portfolioValue ?? flex.balanceValue),
      pnl: finiteNumber(flex.pnl ?? flex.totalUnrealized),
      balanceValue: finiteNumber(flex.balanceValue),
      currency: 'USD',
      source: 'flex',
    };
  }
  // Margin accounts: only USD-denominated accounts can be added without FX rates.
  let portfolioValue = 0;
  let pnl = 0;
  let found = false;
  for (const [key, account] of Object.entries(accounts)) {
    if (!account || typeof account !== 'object') continue;
    if (key === 'flex' || account.type === 'flex') continue;
    const currency = String(account.currency || '').toLowerCase();
    if (currency !== 'usd') continue;
    const value = finiteNumber(account.auxiliary?.pv);
    const unrealized = finiteNumber(account.pnl ?? account.auxiliary?.pnl);
    if (value === null && unrealized === null) continue;
    found = true;
    portfolioValue += value ?? 0;
    pnl += unrealized ?? 0;
  }
  if (!found) {
    return { portfolioValue: null, pnl: null, balanceValue: null, currency: 'USD', source: 'none' };
  }
  return {
    portfolioValue: roundNumber(portfolioValue, 2),
    pnl: roundNumber(pnl, 2),
    balanceValue: roundNumber(portfolioValue - pnl, 2),
    currency: 'USD',
    source: 'margin',
  };
}

// ---------------------------------------------------------------------------
// Trade history -> local trades
// ---------------------------------------------------------------------------

/**
 * Builds long spot round-trips from Kraken TradesHistory fills (FIFO per pair,
 * average entry cost). A sell closes part of the open buy position.
 */
export function buildSpotTrades(tradesHistory) {
  const rawTrades =
    tradesHistory?.trades && typeof tradesHistory.trades === 'object'
      ? tradesHistory.trades
      : tradesHistory && typeof tradesHistory === 'object'
        ? tradesHistory
        : {};
  const fills = [];
  for (const [tradeId, fill] of Object.entries(rawTrades)) {
    if (!fill || typeof fill !== 'object') continue;
    const volume = finiteNumber(fill.vol);
    let price = finiteNumber(fill.price);
    const cost = finiteNumber(fill.cost);
    if ((price === null || price <= 0) && cost !== null && volume && volume > 0) price = cost / volume;
    const timeMs = Number(fill.time) * 1000;
    const side = String(fill.type || '').toLowerCase();
    if (!volume || volume <= 0 || !price || price <= 0) continue;
    if (!Number.isFinite(timeMs) || timeMs <= 0) continue;
    if (side !== 'buy' && side !== 'sell') continue;
    fills.push({
      tradeId: String(tradeId),
      pair: String(fill.pair || ''),
      side,
      volume,
      price,
      timeMs,
    });
  }
  fills.sort((a, b) => a.timeMs - b.timeMs || a.tradeId.localeCompare(b.tradeId));

  const positions = new Map();
  const closed = [];
  const open = [];

  for (const fill of fills) {
    if (!fill.pair || !isUsdQuote(fill.pair)) continue;
    const symbol = prettyPair(fill.pair);
    if (!symbol) continue;
    const fillDate = localDateKey(new Date(fill.timeMs));
    const position = positions.get(fill.pair);

    if (fill.side === 'buy') {
      if (!position) {
        positions.set(fill.pair, {
          qty: fill.volume,
          cost: fill.price * fill.volume,
          openedAtMs: fill.timeMs,
          openedDate: fillDate,
        });
      } else {
        position.qty += fill.volume;
        position.cost += fill.price * fill.volume;
      }
      continue;
    }

    if (!position || position.qty <= 0) continue;
    const matched = Math.min(position.qty, fill.volume);
    const averageEntry = position.cost / position.qty;
    closed.push({
      externalId: `kraken-spot-${fill.tradeId}`,
      market: 'coin',
      symbol,
      direction: 'long',
      entry: roundNumber(averageEntry, 8),
      exit: roundNumber(fill.price, 8),
      size: roundNumber(matched, 8),
      date: fillDate,
      strategy: 'Kraken Spot',
      note: '',
      reason: '',
      source: 'kraken-spot',
      openedAt: new Date(position.openedAtMs).toISOString(),
      closedAt: new Date(fill.timeMs).toISOString(),
    });
    position.qty -= matched;
    position.cost -= averageEntry * matched;
    if (position.qty <= 1e-12) positions.delete(fill.pair);
  }

  for (const [pair, position] of positions) {
    if (position.qty <= 1e-12 || !isUsdQuote(pair)) continue;
    const symbol = prettyPair(pair);
    if (!symbol) continue;
    open.push({
      externalId: `kraken-spot-open-${pair}`,
      market: 'coin',
      symbol,
      direction: 'long',
      entry: roundNumber(position.cost / position.qty, 8),
      exit: null,
      size: roundNumber(position.qty, 8),
      date: position.openedDate,
      strategy: 'Kraken Spot',
      note: '',
      reason: '',
      source: 'kraken-spot',
      openedAt: new Date(position.openedAtMs).toISOString(),
      closedAt: null,
    });
  }

  return [...closed, ...open].slice(0, MAX_TRADES);
}

/**
 * Builds futures round-trips from Kraken Futures fills. A fill in the opposite
 * direction closes part or all of the position; excess size flips the position.
 */
export function buildFuturesTrades(fillsResponse) {
  const rawFills = Array.isArray(fillsResponse)
    ? fillsResponse
    : Array.isArray(fillsResponse?.fills)
      ? fillsResponse.fills
      : Array.isArray(fillsResponse?.result?.fills)
        ? fillsResponse.result.fills
        : [];
  const fills = [];
  rawFills.forEach((fill, index) => {
    if (!fill || typeof fill !== 'object') return;
    const size = finiteNumber(fill.size);
    const price = finiteNumber(fill.price);
    const timeValue = typeof fill.fillTime === 'string' ? Date.parse(fill.fillTime) : Number(fill.fillTime);
    const side = String(fill.side || '').toLowerCase();
    const symbol = String(fill.symbol || '').trim().toUpperCase();
    if (!symbol || !size || size <= 0 || !price || price <= 0) return;
    if (!Number.isFinite(timeValue) || timeValue <= 0) return;
    if (side !== 'buy' && side !== 'sell') return;
    fills.push({
      fillId: String(fill.fill_id ?? fill.fillId ?? `fill-${index}`),
      symbol,
      side,
      size,
      price,
      timeMs: timeValue,
      order: index,
    });
  });
  fills.sort((a, b) => a.timeMs - b.timeMs || a.order - b.order);

  const positions = new Map();
  const closed = [];
  const open = [];

  for (const fill of fills) {
    const signedSize = fill.side === 'buy' ? fill.size : -fill.size;
    const fillDate = localDateKey(new Date(fill.timeMs));
    const position = positions.get(fill.symbol);

    if (!position || Math.abs(position.qty) < 1e-12) {
      positions.set(fill.symbol, {
        qty: signedSize,
        averageEntry: fill.price,
        openedAtMs: fill.timeMs,
      });
      continue;
    }

    if (Math.sign(position.qty) === Math.sign(signedSize)) {
      const totalSize = Math.abs(position.qty) + fill.size;
      position.averageEntry =
        (position.averageEntry * Math.abs(position.qty) + fill.price * fill.size) / totalSize;
      position.qty += signedSize;
      continue;
    }

    const closeSize = Math.min(Math.abs(position.qty), fill.size);
    closed.push({
      externalId: `kraken-futures-${fill.fillId}`,
      market: 'future',
      symbol: prettyFuturesSymbol(fill.symbol),
      direction: position.qty > 0 ? 'long' : 'short',
      entry: roundNumber(position.averageEntry, 8),
      exit: roundNumber(fill.price, 8),
      size: roundNumber(closeSize, 8),
      date: fillDate,
      strategy: 'Kraken Futures',
      note: '',
      reason: '',
      source: 'kraken-futures',
      openedAt: new Date(position.openedAtMs).toISOString(),
      closedAt: new Date(fill.timeMs).toISOString(),
    });

    const remaining = fill.size - closeSize;
    const nextQty = position.qty + signedSize;
    if (Math.abs(nextQty) < 1e-12) {
      positions.delete(fill.symbol);
    } else if (remaining > 1e-12 && Math.sign(nextQty) !== Math.sign(position.qty)) {
      positions.set(fill.symbol, {
        qty: nextQty,
        averageEntry: fill.price,
        openedAtMs: fill.timeMs,
      });
    } else {
      position.qty = nextQty;
    }
  }

  for (const [rawSymbol, position] of positions) {
    if (Math.abs(position.qty) <= 1e-12) continue;
    open.push({
      externalId: `kraken-futures-open-${rawSymbol}`,
      market: 'future',
      symbol: prettyFuturesSymbol(rawSymbol),
      direction: position.qty > 0 ? 'long' : 'short',
      entry: roundNumber(position.averageEntry, 8),
      exit: null,
      size: roundNumber(Math.abs(position.qty), 8),
      date: localDateKey(new Date(position.openedAtMs)),
      strategy: 'Kraken Futures',
      note: '',
      reason: '',
      source: 'kraken-futures',
      openedAt: new Date(position.openedAtMs).toISOString(),
      closedAt: null,
    });
  }

  return [...closed, ...open].slice(0, MAX_TRADES);
}

// ---------------------------------------------------------------------------
// Validation
// ---------------------------------------------------------------------------

function cleanApiKey(value, label) {
  const raw = String(value ?? '').replace(/\s+/g, '');
  if (!raw) throw new KrakenError(400, `Bitte gib den ${label} ein.`, 'validation');
  if (raw.length < 8 || raw.length > 200 || !/^[A-Za-z0-9+/=_-]+$/.test(raw)) {
    throw new KrakenError(400, `Der ${label} sieht nicht gültig aus. Bitte kopiere ihn vollständig von Kraken.`, 'validation');
  }
  return raw;
}

function cleanBase64Secret(value, label) {
  let raw = String(value ?? '').replace(/\s+/g, '');
  if (!raw) throw new KrakenError(400, `Bitte gib den ${label} ein.`, 'validation');
  if (raw.length > 512 || !/^[A-Za-z0-9+/]+={0,2}$/.test(raw)) {
    throw new KrakenError(
      400,
      `Der ${label} sieht nicht gültig aus. Erwartet wird der Base64-Schlüssel von Kraken.`,
      'validation',
    );
  }
  const remainder = raw.length % 4;
  if (remainder === 1) {
    throw new KrakenError(400, `Der ${label} sieht nicht gültig aus. Bitte kopiere ihn vollständig.`, 'validation');
  }
  if (remainder > 0) raw = raw.padEnd(raw.length + (4 - remainder), '=');
  const decoded = Buffer.from(raw, 'base64');
  if (!decoded.length) {
    throw new KrakenError(400, `Der ${label} sieht nicht gültig aus. Bitte kopiere ihn vollständig.`, 'validation');
  }
  return raw;
}

// ---------------------------------------------------------------------------
// HTTP
// ---------------------------------------------------------------------------

const NETWORK_MESSAGE =
  'Kraken ist gerade nicht erreichbar. Bitte prüfe die Internetverbindung und versuche es später noch einmal.';
const FORMAT_MESSAGE = 'Kraken hat eine unerwartete Antwort geliefert. Bitte versuche es später noch einmal.';

function spotAuthMessage() {
  return 'Kraken hat den API-Schlüssel abgelehnt. Prüfe Schlüssel und Private Key und ob der Schlüssel die Rechte „Query Funds“ und „Query Closed Orders & Trades“ hat.';
}

function futuresAuthMessage() {
  return 'Kraken Futures hat den API-Schlüssel abgelehnt. Prüfe API-Key und Secret und ob der Schlüssel nur Leserechte hat.';
}

async function requestJson(fetchImpl, url, options, { authMessage = null, errorMessage = null } = {}) {
  let timer;
  try {
    const controller = new AbortController();
    timer = setTimeout(() => controller.abort(), REQUEST_TIMEOUT_MS);
    const response = await fetchImpl(url, { ...options, signal: controller.signal });
    if (!response || typeof response.ok !== 'boolean') {
      throw new KrakenError(502, FORMAT_MESSAGE, 'kraken_bad_response');
    }
    if (response.status === 401 || response.status === 403) {
      throw new KrakenError(400, authMessage || 'Kraken hat den Zugriff abgelehnt.', 'kraken_auth');
    }
    if (!response.ok) {
      throw new KrakenError(
        502,
        errorMessage || 'Kraken hat die Anfrage nicht beantwortet. Bitte versuche es später noch einmal.',
        'kraken_http',
      );
    }
    // Keep the abort timer active while the body is read, not only for the headers.
    let data = null;
    try {
      data = await response.json();
    } catch {
      data = null;
    }
    if (!data || typeof data !== 'object') {
      throw new KrakenError(502, FORMAT_MESSAGE, 'kraken_bad_response');
    }
    return data;
  } catch (error) {
    if (error instanceof KrakenError) throw error;
    throw new KrakenError(502, NETWORK_MESSAGE, 'kraken_network');
  } finally {
    if (timer) clearTimeout(timer);
  }
}

function classifyTextError(text) {
  const lower = String(text || '').toLowerCase();
  return /invalid key|invalid signature|permission|denied|unauthori|authentication|api key|bad key/.test(lower);
}

// ---------------------------------------------------------------------------
// Service
// ---------------------------------------------------------------------------

export function createKrakenService({ dataDir, fetchImpl } = {}) {
  if (!dataDir) throw new Error('createKrakenService benötigt dataDir.');
  const fetcher = fetchImpl || globalThis.fetch;
  const store = createCredentialStore(dataDir);
  let lastNonce = 0;

  function nextNonce() {
    const current = Date.now() * 1000;
    lastNonce = current > lastNonce ? current : lastNonce + 1;
    return String(lastNonce);
  }

  async function spotRequest(pathname, params, credentials) {
    const nonce = nextNonce();
    const body = `${new URLSearchParams(params).toString()}${params && Object.keys(params).length ? '&' : ''}nonce=${encodeURIComponent(nonce)}`;
    const signature = signSpotRequest(pathname, body, nonce, credentials.privateKey);
    const data = await requestJson(
      fetcher,
      `${SPOT_BASE}${pathname}`,
      {
        method: 'POST',
        headers: {
          Accept: 'application/json',
          'Content-Type': 'application/x-www-form-urlencoded',
          'API-Key': credentials.apiKey,
          'API-Sign': signature,
        },
        body,
      },
      {
        authMessage: spotAuthMessage(),
        errorMessage: 'Kraken hat die Anfrage abgelehnt. Prüfe die Rechte des Schlüssels (nur Lesen).',
      },
    );
    if (Array.isArray(data.error) && data.error.length) {
      const text = data.error.join(' ');
      if (classifyTextError(text)) throw new KrakenError(400, spotAuthMessage(), 'kraken_auth');
      throw new KrakenError(
        502,
        'Kraken hat die Anfrage abgelehnt. Prüfe, ob der Schlüssel die Rechte „Query Funds“ und „Query Closed Orders & Trades“ hat.',
        'kraken_error',
      );
    }
    if (!data.result || typeof data.result !== 'object') {
      throw new KrakenError(502, FORMAT_MESSAGE, 'kraken_bad_response');
    }
    return data.result;
  }

  async function futuresRequest(endpointPath, credentials, query = '') {
    const nonce = nextNonce();
    const signature = signFuturesRequest(`/api/v3${endpointPath}`, query, nonce, credentials.apiSecret);
    const data = await requestJson(
      fetcher,
      `${FUTURES_BASE}${endpointPath}${query ? `?${query}` : ''}`,
      {
        method: 'GET',
        headers: {
          Accept: 'application/json',
          APIKey: credentials.apiKey,
          Nonce: nonce,
          Authent: signature,
        },
      },
      {
        authMessage: futuresAuthMessage(),
        errorMessage: 'Kraken Futures hat die Anfrage abgelehnt. Prüfe die Rechte des Schlüssels (nur Lesen).',
      },
    );
    const errorText = typeof data.error === 'string' ? data.error : '';
    if (data.result === 'error' || errorText) {
      if (classifyTextError(errorText)) throw new KrakenError(400, futuresAuthMessage(), 'kraken_auth');
      throw new KrakenError(
        502,
        'Kraken Futures hat die Anfrage abgelehnt. Prüfe, ob der Schlüssel nur Lesezugriff hat.',
        'kraken_error',
      );
    }
    return data;
  }

  async function fetchSpot(credentials) {
    const balancesRaw = await spotRequest('/0/private/Balance', {}, credentials);
    const allTrades = {};
    const seenCursors = new Set();
    let cursor = '';
    let pages = 0;
    let truncated = false;
    while (pages < MAX_HISTORY_PAGES) {
      const params = { type: 'all', trades: 'true', with_cursor: 'true', limit: '100' };
      if (cursor) params.cursor = cursor;
      const historyRaw = await spotRequest('/0/private/TradesHistory', params, credentials);
      pages += 1;
      if (historyRaw.trades && typeof historyRaw.trades === 'object') {
        Object.assign(allTrades, historyRaw.trades);
      }
      const next =
        typeof historyRaw.cursor?.next === 'string' ? historyRaw.cursor.next.trim() : '';
      if (!next || next === cursor || seenCursors.has(next)) break;
      if (pages >= MAX_HISTORY_PAGES) {
        truncated = true;
        break;
      }
      seenCursors.add(next);
      cursor = next;
    }
    const trades = buildSpotTrades({ trades: allTrades });
    const balances = normalizeBalances(balancesRaw);
    return { trades, balances, truncated, pages };
  }

  async function fetchFutures(credentials) {
    const accountsRaw = await futuresRequest('/accounts', credentials);
    const fills = [];
    const seenFillIds = new Set();
    const seenTimes = new Set();
    let lastFillTime = '';
    let pages = 0;
    let truncated = false;
    while (pages < MAX_HISTORY_PAGES) {
      const query = lastFillTime
        ? new URLSearchParams({ lastFillTime }).toString()
        : '';
      const fillsRaw = await futuresRequest('/fills', credentials, query);
      pages += 1;
      const pageFills = Array.isArray(fillsRaw.fills) ? fillsRaw.fills : [];
      for (const fill of pageFills) {
        if (!fill || typeof fill !== 'object') continue;
        const fallback = `${fill.order_id ?? ''}|${fill.fillTime ?? ''}|${fill.symbol ?? ''}|${fill.side ?? ''}|${fill.size ?? ''}|${fill.price ?? ''}`;
        const key = String(fill.fill_id ?? fill.fillId ?? fallback);
        if (seenFillIds.has(key)) continue;
        seenFillIds.add(key);
        fills.push(fill);
      }
      if (pageFills.length < 100) break;
      let oldest = null;
      for (const fill of pageFills) {
        const time = typeof fill?.fillTime === 'string' ? Date.parse(fill.fillTime) : NaN;
        if (!Number.isFinite(time)) continue;
        if (!oldest || time < oldest.time) oldest = { time, fillTime: fill.fillTime };
      }
      if (!oldest || seenTimes.has(oldest.fillTime)) break;
      seenTimes.add(oldest.fillTime);
      lastFillTime = oldest.fillTime;
      if (pages >= MAX_HISTORY_PAGES) {
        truncated = true;
        break;
      }
    }
    const trades = buildFuturesTrades({ fills });
    const account = summarizeFuturesAccount(accountsRaw);
    return { trades, account, truncated, pages };
  }

  function countsForSpot(data) {
    const openTrades = data.trades.filter((trade) => trade.exit === null).length;
    return { trades: data.trades.length, openTrades, balances: data.balances.length };
  }

  function countsForFutures(data) {
    const openTrades = data.trades.filter((trade) => trade.exit === null).length;
    return { trades: data.trades.length, openTrades, portfolioValue: data.account.portfolioValue };
  }

  async function getState() {
    return publicKrakenState(await store.read());
  }

  async function connectSpot(body = {}) {
    const apiKey = cleanApiKey(body.apiKey, 'API-Key');
    const privateKey = cleanBase64Secret(body.privateKey, 'Private Key');
    const credentials = { apiKey, privateKey };
    const data = await fetchSpot(credentials);
    const stamp = nowIso();
    await store.update((draft) => {
      draft.spot = {
        apiKey,
        privateKey,
        connectedAt: stamp,
        lastSyncAt: stamp,
        lastStatus: 'ok',
        lastError: null,
        counts: countsForSpot(data),
      };
    });
    return { state: await getState(), spot: data };
  }

  async function connectFutures(body = {}) {
    const apiKey = cleanApiKey(body.apiKey, 'API-Key');
    const apiSecret = cleanBase64Secret(body.apiSecret, 'Secret');
    const credentials = { apiKey, apiSecret };
    const data = await fetchFutures(credentials);
    const stamp = nowIso();
    await store.update((draft) => {
      draft.futures = {
        apiKey,
        apiSecret,
        connectedAt: stamp,
        lastSyncAt: stamp,
        lastStatus: 'ok',
        lastError: null,
        counts: countsForFutures(data),
      };
    });
    return { state: await getState(), futures: data };
  }

  async function sync(source = 'all') {
    const normalizedSource = source === 'spot' || source === 'futures' ? source : 'all';
    const stored = await store.read();
    const targets =
      normalizedSource === 'all'
        ? ['spot', 'futures'].filter((kind) => Boolean(stored[kind]))
        : stored[normalizedSource]
          ? [normalizedSource]
          : [];
    if (!targets.length) {
      throw new KrakenError(
        400,
        'Kein Kraken-Schlüssel gespeichert. Verbinde Kraken zuerst (nur Lesen) oder trage Trades von Hand ein.',
        'kraken_not_connected',
      );
    }

    const payload = {};
    const errors = {};
    let lastErrorStatus = 502;
    let lastErrorCode = 'kraken_error';

    for (const target of targets) {
      const entry = stored[target];
      const stamp = nowIso();
      try {
        const data = target === 'spot' ? await fetchSpot(entry) : await fetchFutures(entry);
        const counts = target === 'spot' ? countsForSpot(data) : countsForFutures(data);
        await store.update((draft) => {
          if (!draft[target]) return;
          draft[target].lastSyncAt = stamp;
          draft[target].lastStatus = 'ok';
          draft[target].lastError = null;
          draft[target].counts = counts;
        });
        payload[target] = data;
      } catch (error) {
        const normalized =
          error instanceof KrakenError
            ? error
            : new KrakenError(502, 'Der Abgleich mit Kraken ist fehlgeschlagen.', 'kraken_error');
        await store.update((draft) => {
          if (!draft[target]) return;
          draft[target].lastStatus = 'error';
          draft[target].lastError = normalized.message;
        });
        errors[target] = normalized.message;
        lastErrorStatus = normalized.status;
        lastErrorCode = normalized.code;
      }
    }

    const state = await getState();
    if (!payload.spot && !payload.futures) {
      const message = errors.spot || errors.futures || 'Der Abgleich mit Kraken ist fehlgeschlagen.';
      throw new KrakenError(lastErrorStatus, message, lastErrorCode, { state });
    }
    return {
      state,
      ...payload,
      ...(Object.keys(errors).length ? { errors } : {}),
    };
  }

  async function disconnect(source) {
    if (source !== 'spot' && source !== 'futures') {
      throw new KrakenError(400, 'Unbekannte Kraken-Quelle.', 'validation');
    }
    await store.update((draft) => {
      draft[source] = null;
    });
    return { state: await getState() };
  }

  return {
    filePath: store.filePath,
    getState,
    connectSpot,
    connectFutures,
    sync,
    disconnect,
  };
}
