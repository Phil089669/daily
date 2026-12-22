/**
 * Client for the learning routes of the local Tagesklar server (/api/learn).
 * Files are sent as JSON with base64 data and stored only on this PC.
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

export function learnFileUrl(fileId) {
  return `/api/learn/files/${encodeURIComponent(fileId)}`;
}

export const learnApi = {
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
