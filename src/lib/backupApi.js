/**
 * Client for the backup routes of the local Tagesklar server: access files
 * and uploaded learning materials are read from / written to the PC only.
 */
import { SourceApiError } from './sourcesApi.js';
import { SERVER_OFFLINE_MESSAGE, STATIC_HOSTED } from './runtime.js';

const OFFLINE_MESSAGE = SERVER_OFFLINE_MESSAGE;

async function request(path, { method = 'POST', body } = {}) {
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

export const backupApi = {
  exportServer: (includeAccess) =>
    request('/api/backup/server/export', { body: { includeAccess: Boolean(includeAccess) } }),
  restoreServer: (payload) => request('/api/backup/server/restore', { body: payload }),
};
