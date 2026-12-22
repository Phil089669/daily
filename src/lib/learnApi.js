/**
 * Client for learning files and AI learning tasks.
 *
 * Local build (start.cmd): files and AI runs through the local server
 * (/api/learn). Files stay on this PC.
 *
 * Hosted build (GitHub Pages): photos stay in this browser (IndexedDB) and AI
 * tasks go directly from the browser to the configured provider.
 */
import { SourceApiError } from './sourcesApi.js';
import { SERVER_OFFLINE_MESSAGE, STATIC_HOSTED } from './runtime.js';
import { getBrowserAiService } from './browserAi.js';
import { IS_PUBLIC_APP } from './appVariant.js';
import { publicErrorMessage } from './publicInput.js';
import {
  browserFileUrl,
  deleteBrowserFile,
  readBrowserFile,
  saveBrowserFile,
} from './browserFiles.js';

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
        ? error?.name === 'BrowserAiError'
          ? publicErrorMessage(error, fallback)
          : fallback
        : error?.message || fallback,
      code: error?.code || 'error',
      ...(error?.extra && typeof error.extra === 'object' ? error.extra : {}),
    };
    throw new SourceApiError(data.error, data.code, data);
  }
}

const browserLearnApi = {
  uploadFile: async ({ name, mime, dataBase64 }) => {
    try {
      const result = await saveBrowserFile({ name, mime, dataBase64 });
      return { ok: true, ...result };
    } catch (error) {
      throw new SourceApiError(
        error?.message || 'Das Foto konnte nicht gespeichert werden.',
        'error',
      );
    }
  },
  deleteFile: async (fileId) => {
    await deleteBrowserFile(fileId);
    return { ok: true };
  },
  extractText: async ({ fileId, name }) => {
    const stored = readBrowserFile(fileId);
    if (!stored) {
      throw new SourceApiError(
        'Diese Datei gibt es nicht mehr. Bitte lade das Foto neu hoch oder füge den Text von Hand ein.',
        'not_found',
      );
    }
    const base64 = stored.dataUrl.replace(/^data:[^;]+;base64,/, '');
    return browserCall((service) =>
      service.extractText({
        mime: stored.mime,
        base64,
        fileName: name || stored.name,
      }),
    );
  },
  generateNotes: (payload) => browserCall((service) => service.createStudyNotes(payload)),
  generateCards: (payload) => browserCall((service) => service.createFlashcards(payload)),
  generateQuiz: (payload) => browserCall((service) => service.createQuiz(payload)),
  gradeQuizAnswer: (payload) => browserCall((service) => service.gradeQuizAnswer(payload)),
  generateMockExam: (payload) => browserCall((service) => service.createMockExam(payload)),
  gradeMockExam: (payload) => browserCall((service) => service.gradeMockExam(payload)),
};

export function learnFileUrl(fileId) {
  if (STATIC_HOSTED) return browserFileUrl(fileId);
  return `/api/learn/files/${encodeURIComponent(fileId)}`;
}

export const learnApi = STATIC_HOSTED
  ? browserLearnApi
  : {
      uploadFile: ({ name, mime, dataBase64 }) =>
        request('/api/learn/files', { method: 'POST', body: { name, mime, dataBase64 } }),
      deleteFile: (fileId) =>
        request(`/api/learn/files/${encodeURIComponent(fileId)}`, { method: 'DELETE' }),
      extractText: ({ fileId, name }) =>
        request('/api/learn/extract', { method: 'POST', body: { fileId, name } }),
      generateNotes: (payload) => request('/api/learn/notes', { method: 'POST', body: payload }),
      generateCards: (payload) => request('/api/learn/cards', { method: 'POST', body: payload }),
      generateQuiz: (payload) => request('/api/learn/quiz', { method: 'POST', body: payload }),
      gradeQuizAnswer: (payload) => request('/api/learn/quiz/grade', { method: 'POST', body: payload }),
      generateMockExam: (payload) => request('/api/learn/mock', { method: 'POST', body: payload }),
      gradeMockExam: (payload) => request('/api/learn/mock/grade', { method: 'POST', body: payload }),
    };
