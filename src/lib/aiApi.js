/**
 * Client for the KI part of Tagesklar.
 *
 * Local build (start.cmd): talks to the local server (/api/ai). Stored API
 * keys stay on the PC in server/.data and never reach the browser.
 *
 * Hosted build (GitHub Pages): calls Google Gemini or an OpenAI-compatible
 * provider directly from this browser. The key is stored only in this browser
 * on this device (see browserAi.js).
 */
import { SourceApiError } from './sourcesApi.js';
import { SERVER_OFFLINE_MESSAGE, STATIC_HOSTED } from './runtime.js';
import { getBrowserAiService } from './browserAi.js';
import { IS_PUBLIC_APP } from './appVariant.js';
import { publicErrorMessage } from './publicInput.js';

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
      'Tagesklar am PC hat eine unerwartete Antwort geliefert. Bitte versuche es noch einmal.',
      'bad_response',
    );
  }

  if (!response.ok || data.ok === false) {
    throw new SourceApiError(
      data.error || 'Tagesklar am PC hat einen Fehler gemeldet.',
      data.code || 'error',
      data,
    );
  }
  return data;
}

/** Runs a browser AI call and maps errors to the shape the UI already handles. */
async function browserCall(task) {
  try {
    const result = await task(getBrowserAiService());
    return { ok: true, ...(result || {}) };
  } catch (error) {
    if (error instanceof SourceApiError) throw error;
    const fallback = 'Die KI-Anfrage ist fehlgeschlagen. Bitte versuche es noch einmal.';
    const data = {
      ok: false,
      error: IS_PUBLIC_APP
        ? error?.name === 'BrowserAiError' || error instanceof SourceApiError
          ? publicErrorMessage(error, fallback)
          : fallback
        : error?.message || fallback,
      code: error?.code || 'error',
      ...(error?.extra && typeof error.extra === 'object' ? error.extra : {}),
    };
    throw new SourceApiError(data.error, data.code, data);
  }
}

const browserAiApi = {
  getState: () => browserCall((service) => service.getState()),
  saveSettings: (payload) =>
    browserCall(async (service) => {
      const state = await service.updateSettings(payload);
      return { state };
    }),
  removeKey: (payload = {}) =>
    browserCall(async (service) => {
      const state = await service.removeKey(payload);
      return { state };
    }),
  testConnection: (payload) => browserCall((service) => service.testConnection(payload)),
  listModels: (payload) => browserCall((service) => service.listModels(payload)),
  generate: (payload) => browserCall((service) => service.generate(payload)),
  extractPhotoText: (payload) => browserCall((service) => service.extractText(payload)),
  readTimetablePhoto: (payload) => browserCall((service) => service.readTimetablePhoto(payload)),
  readExamPhoto: (payload) => browserCall((service) => service.readExamPhoto(payload)),
};

const photoOnlyOffline = () =>
  Promise.reject(
    new SourceApiError('Foto-Erkennung gibt es nur in der Online-Version von Dayclear.', 'offline'),
  );

export const aiApi = STATIC_HOSTED
  ? browserAiApi
  : {
      getState: () => request('/api/ai'),
      saveSettings: (payload) => request('/api/ai/settings', { method: 'PUT', body: payload }),
      removeKey: (payload = {}) => request('/api/ai/key', { method: 'DELETE', body: payload }),
      testConnection: (payload) => request('/api/ai/test', { method: 'POST', body: payload }),
      listModels: (payload) => request('/api/ai/models', { method: 'POST', body: payload }),
      generate: (payload) => request('/api/ai/generate', { method: 'POST', body: payload }),
      extractPhotoText: photoOnlyOffline,
      readTimetablePhoto: photoOnlyOffline,
      readExamPhoto: photoOnlyOffline,
    };
