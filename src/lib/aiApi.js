/**
 * Client for the KI part of the local Tagesklar server (/api/ai).
 * The browser sends form input and text to the local server only. Stored API
 * keys stay on the PC; the server answers with public state (no secrets).
 */
import { SourceApiError } from './sourcesApi.js';
import { SERVER_OFFLINE_MESSAGE, STATIC_HOSTED } from './runtime.js';
async function request(path, { method = 'GET', body } = {}) {
  if (STATIC_HOSTED) {
    throw new SourceApiError(SERVER_OFFLINE_MESSAGE, 'offline');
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
    throw new SourceApiError(
      SERVER_OFFLINE_MESSAGE,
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
    if (response.status >= 500 || response.status === 404) {
      throw new SourceApiError(
        SERVER_OFFLINE_MESSAGE,
        'offline',
      );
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

export const aiApi = {
  getState: () => request('/api/ai'),
  saveSettings: (payload) => request('/api/ai/settings', { method: 'PUT', body: payload }),
  removeKey: (payload = {}) => request('/api/ai/key', { method: 'DELETE', body: payload }),
  testConnection: (payload) => request('/api/ai/test', { method: 'POST', body: payload }),
  listModels: (payload) => request('/api/ai/models', { method: 'POST', body: payload }),
  generate: (payload) => request('/api/ai/generate', { method: 'POST', body: payload }),
};
