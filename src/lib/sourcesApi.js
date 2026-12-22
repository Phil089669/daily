/**
 * Client for the small local Tagesklar server (/api). The server runs on the
 * same address as the app (start.cmd) and forwards calendar and WebUntis
 * requests, so the browser never talks to other hosts directly.
 */

import { SERVER_OFFLINE_MESSAGE, STATIC_HOSTED } from './runtime.js';

export const OFFLINE_MESSAGE = SERVER_OFFLINE_MESSAGE;

export class SourceApiError extends Error {
  constructor(message, code = 'error', data = null) {
    super(message);
    this.name = 'SourceApiError';
    this.code = code;
    this.data = data;
  }
}

async function request(path, { method = 'GET', body } = {}) {
  if (STATIC_HOSTED) {
    throw new SourceApiError(OFFLINE_MESSAGE, 'offline');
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
    throw new SourceApiError(OFFLINE_MESSAGE, 'offline');
  }

  let data = null;
  try {
    data = await response.json();
  } catch {
    data = null;
  }

  if (!data || typeof data !== 'object') {
    // A proxy error page or a missing API route means the local API is not there.
    if (response.status >= 500 || response.status === 404) {
      throw new SourceApiError(OFFLINE_MESSAGE, 'offline');
    }
    throw new SourceApiError(
      'Der lokale Server hat eine unerwartete Antwort geliefert. Bitte versuche es noch einmal.',
      'bad_response',
    );
  }

  if (!response.ok || data.ok === false) {
    throw new SourceApiError(
      data.error || 'Der lokale Server hat einen Fehler gemeldet.',
      data.code || 'error',
      data,
    );
  }
  return data;
}

export const sourcesApi = {
  health: () => request('/api/health'),
  getSources: () => request('/api/sources'),
  testCalendar: (payload) => request('/api/sources/calendar/test', { method: 'POST', body: payload }),
  syncCalendar: () => request('/api/sync/calendar', { method: 'POST' }),
  disconnectCalendar: () => request('/api/sources/calendar', { method: 'DELETE' }),
  testWebuntis: (payload) => request('/api/sources/webuntis/test', { method: 'POST', body: payload }),
  syncWebuntis: () => request('/api/sync/webuntis', { method: 'POST' }),
  disconnectWebuntis: () => request('/api/sources/webuntis', { method: 'DELETE' }),
};
