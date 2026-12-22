/**
 * Client for the optional local Kraken routes. All requests go through the
 * local Tagesklar server; API keys are sent once to the server and never returned.
 */

import { OFFLINE_MESSAGE } from './sourcesApi.js';
import { STATIC_HOSTED } from './runtime.js';

export class TradingApiError extends Error {
  constructor(message, code = 'error', data = null) {
    super(message);
    this.name = 'TradingApiError';
    this.code = code;
    this.data = data;
  }
}

async function request(path, { method = 'GET', body } = {}) {
  if (STATIC_HOSTED) {
    throw new TradingApiError(OFFLINE_MESSAGE, 'offline');
  }
  let response;
  try {
    response = await fetch(path, {
      method,
      headers: {
        Accept: 'application/json',
        ...(body !== undefined ? { 'Content-Type': 'application/json' } : {}),
      },
      body: body !== undefined ? JSON.stringify(body) : undefined,
    });
  } catch {
    throw new TradingApiError(OFFLINE_MESSAGE, 'offline');
  }

  if (response.status === 404) {
    throw new TradingApiError(
      'Der lokale Server ist nicht erreichbar oder veraltet. Bitte starte Tagesklar über start.cmd neu.',
      'offline',
    );
  }

  let data = null;
  try {
    data = await response.json();
  } catch {
    data = null;
  }

  if (!data || typeof data !== 'object') {
    if (response.status >= 500) {
      throw new TradingApiError(OFFLINE_MESSAGE, 'offline');
    }
    throw new TradingApiError(
      'Der lokale Server hat eine unerwartete Antwort geliefert. Bitte versuche es noch einmal.',
      'bad_response',
    );
  }

  if (!response.ok || data.ok === false) {
    throw new TradingApiError(
      data.error || 'Der lokale Server hat einen Fehler gemeldet.',
      data.code || 'error',
      data,
    );
  }
  return data;
}

export const tradingApi = {
  getKraken: () => request('/api/trading/kraken'),
  connectSpot: (payload) => request('/api/trading/kraken/spot/connect', { method: 'POST', body: payload }),
  connectFutures: (payload) =>
    request('/api/trading/kraken/futures/connect', { method: 'POST', body: payload }),
  syncKraken: (source) => request('/api/trading/kraken/sync', { method: 'POST', body: { source } }),
  disconnectKraken: (source) => request(`/api/trading/kraken/${source}`, { method: 'DELETE' }),
};
