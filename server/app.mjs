import http from 'node:http';
import { promises as fs, createReadStream } from 'node:fs';
import path from 'node:path';
import { AiError, createAiService } from './lib/ai.mjs';
import { createSourceStore } from './lib/store.mjs';
import { parseIcsEvents } from './lib/ics.mjs';
import { WebUntisError, syncWebuntis, testConnection } from './lib/webuntis.mjs';
import { LearnFileError, createLearnFiles } from './lib/learnFiles.mjs';
import { KrakenError, createKrakenService } from './lib/kraken.mjs';
import { BackupError, createBackupService } from './lib/backup.mjs';

const MAX_BODY_BYTES = 64 * 1024;
// Notes and cards may carry up to 36,000 characters (plus JSON escaping) of material text.
const LEARN_AI_MAX_BYTES = 256 * 1024;
const LEARN_AI_TOO_LARGE = 'Die Anfrage ist zu groß. Wähle weniger Materialien aus.';
const LEARN_UPLOAD_MAX_BYTES = 16 * 1024 * 1024;
const LEARN_UPLOAD_TOO_LARGE =
  'Die Datei ist zu groß. Erlaubt sind Bilder bis 5 MB und PDFs bis 10 MB.';
const BACKUP_RESTORE_MAX_BYTES = 96 * 1024 * 1024;
const BACKUP_RESTORE_TOO_LARGE =
  'Die Sicherungsdatei ist zu groß. Bitte sichere hochgeladene Lernmaterialien getrennt.';
const ICS_TIMEOUT_MS = 15000;
const MAX_ICS_EVENTS = 3000;

const pad2 = (value) => String(value).padStart(2, '0');

function localDateKey(date) {
  return `${date.getFullYear()}-${pad2(date.getMonth() + 1)}-${pad2(date.getDate())}`;
}

function addDaysKey(key, amount) {
  const [year, month, day] = String(key).split('-').map(Number);
  const date = new Date(year, month - 1, day, 12);
  date.setDate(date.getDate() + amount);
  return localDateKey(date);
}

const nowIso = () => new Date().toISOString();

class HttpError extends Error {
  constructor(status, message, code = 'error', extra = {}) {
    super(message);
    this.status = status;
    this.code = code;
    this.extra = extra;
  }
}

const MIME_TYPES = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.mjs': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.webmanifest': 'application/manifest+json; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.webp': 'image/webp',
  '.ico': 'image/x-icon',
  '.txt': 'text/plain; charset=utf-8',
  '.woff': 'font/woff',
  '.woff2': 'font/woff2',
};

function sendJson(res, status, payload) {
  const body = JSON.stringify(payload);
  res.writeHead(status, {
    'Content-Type': 'application/json; charset=utf-8',
    'Content-Length': Buffer.byteLength(body),
    'Cache-Control': 'no-store',
    'X-Content-Type-Options': 'nosniff',
  });
  res.end(body);
}

function readJsonBody(req, maxBytes = MAX_BODY_BYTES, tooLargeMessage = 'Die Anfrage ist zu groß.') {
  return new Promise((resolve, reject) => {
    const declared = Number(req.headers['content-length']);
    if (Number.isFinite(declared) && declared > maxBytes) {
      // Drain the upload instead of resetting the socket, so the client receives the 413.
      req.resume();
      reject(new HttpError(413, tooLargeMessage, 'too_large'));
      return;
    }
    const chunks = [];
    let size = 0;
    let tooLarge = false;
    req.on('data', (chunk) => {
      if (tooLarge) return;
      size += chunk.length;
      if (size > maxBytes) {
        tooLarge = true;
        chunks.length = 0;
        reject(new HttpError(413, tooLargeMessage, 'too_large'));
        return;
      }
      chunks.push(chunk);
    });
    req.on('end', () => {
      if (tooLarge) return;
      if (!chunks.length) {
        resolve({});
        return;
      }
      try {
        const parsed = JSON.parse(Buffer.concat(chunks).toString('utf8'));
        resolve(parsed && typeof parsed === 'object' ? parsed : {});
      } catch {
        reject(new HttpError(400, 'Die Anfrage konnte nicht gelesen werden.', 'bad_json'));
      }
    });
    req.on('error', () => {
      if (!tooLarge) reject(new HttpError(400, 'Die Anfrage konnte nicht gelesen werden.', 'bad_json'));
    });
  });
}

const MUTATING_METHODS = new Set(['POST', 'PUT', 'PATCH', 'DELETE']);
// Only loopback host names are allowed. A DNS-rebinding page reaches 127.0.0.1
// with its own host name and would otherwise be treated as same-origin.
const LOCAL_HOST_PATTERN = /^(localhost|127\.0\.0\.1|\[::1\])(:\d{1,5})?$/;

/**
 * Protects the local API against cross-site and DNS-rebinding requests: a
 * foreign page must not be able to read stored keys or make the server forward
 * them to an address of its choice. Same-origin browser requests on localhost /
 * 127.0.0.1 and local tools (no Origin header, JSON body) pass.
 */
function guardApiWrite(req) {
  const host = String(req.headers.host || '').trim().toLowerCase();
  if (!LOCAL_HOST_PATTERN.test(host)) {
    throw new HttpError(
      403,
      'Diese Anfrage kommt von einer fremden Seite und wurde abgelehnt.',
      'forbidden',
    );
  }
  const method = String(req.method || 'GET').toUpperCase();
  if (!MUTATING_METHODS.has(method)) return;
  const origin = req.headers.origin;
  if (origin !== undefined) {
    let originHost = '';
    try {
      originHost = new URL(String(origin)).host.toLowerCase();
    } catch {
      originHost = '';
    }
    if (!originHost || originHost !== host) {
      throw new HttpError(
        403,
        'Diese Anfrage kommt von einer fremden Seite und wurde abgelehnt.',
        'forbidden',
      );
    }
  }
  const contentType = String(req.headers['content-type'] || '')
    .split(';')[0]
    .trim()
    .toLowerCase();
  const contentLength = req.headers['content-length'];
  const hasBody =
    contentLength !== undefined
      ? Number(contentLength) > 0
      : req.headers['transfer-encoding'] !== undefined;
  if (hasBody && contentType !== 'application/json') {
    throw new HttpError(415, 'Bitte sende die Anfrage als JSON.', 'unsupported_media_type');
  }
}

function cleanText(value, max = 80) {
  return String(value ?? '')
    .replace(/[\u0000-\u001f\u007f]/g, ' ')
    .trim()
    .slice(0, max);
}

// ---------- Calendar (ICS) ----------

function normalizeIcsUrl(input) {
  let value = String(input || '').trim();
  if (!value) throw new HttpError(400, 'Bitte gib eine ICS-Adresse ein.', 'validation');
  if (/^webcal:\/\//i.test(value)) value = value.replace(/^webcal:\/\//i, 'https://');
  let url;
  try {
    url = new URL(value);
  } catch {
    throw new HttpError(
      400,
      'Die ICS-Adresse sieht nicht gültig aus. Sie muss mit https:// beginnen.',
      'validation',
    );
  }
  if (url.protocol !== 'http:' && url.protocol !== 'https:') {
    throw new HttpError(400, 'Die ICS-Adresse muss mit https:// beginnen.', 'validation');
  }
  return url.href;
}

async function fetchIcsText(url) {
  let response;
  try {
    response = await fetch(url, {
      method: 'GET',
      redirect: 'follow',
      signal: AbortSignal.timeout(ICS_TIMEOUT_MS),
      headers: {
        Accept: 'text/calendar, text/plain;q=0.9, */*;q=0.5',
        'User-Agent': 'Tagesklar/0.1 (lokaler Kalenderabruf)',
      },
    });
  } catch (error) {
    if (error?.name === 'TimeoutError' || error?.name === 'AbortError') {
      throw new HttpError(
        504,
        'Der Kalender-Server antwortet nicht. Bitte versuche es später noch einmal.',
        'timeout',
      );
    }
    throw new HttpError(
      502,
      'Der Kalender-Server ist nicht erreichbar. Prüfe die Adresse und die Internetverbindung.',
      'network',
    );
  }

  if (response.status === 401 || response.status === 403) {
    throw new HttpError(
      502,
      'Der Kalender-Link ist nicht öffentlich erreichbar. Prüfe die Freigabe in deinem Kalender.',
      'forbidden',
    );
  }
  if (response.status === 404 || response.status === 410) {
    throw new HttpError(
      502,
      'Der Kalender-Link wurde nicht gefunden. Prüfe die Adresse.',
      'not_found',
    );
  }
  if (!response.ok) {
    throw new HttpError(
      502,
      `Der Kalender-Server hat mit Status ${response.status} geantwortet. Bitte prüfe den Link.`,
      'upstream',
    );
  }

  const text = await response.text();
  if (text.length > 5 * 1024 * 1024) {
    throw new HttpError(502, 'Die Kalenderdatei ist zu groß für den Abgleich.', 'too_big');
  }
  return text;
}

async function fetchCalendarEvents(url, todayKey) {
  const text = await fetchIcsText(url);
  const startKey = addDaysKey(todayKey, -1);
  const endKey = addDaysKey(todayKey, 60);
  let events;
  try {
    events = parseIcsEvents(text, { startKey, endKey, calendarId: 'calendar-main' });
  } catch (error) {
    if (error?.message === 'ICS_NOT_CALENDAR') {
      throw new HttpError(
        422,
        'Die Adresse liefert keinen Kalender im ICS-Format. Bitte prüfe den Link.',
        'not_ics',
      );
    }
    throw new HttpError(422, 'Der Kalender konnte nicht gelesen werden.', 'parse');
  }
  return events.slice(0, MAX_ICS_EVENTS);
}

// ---------- Static files ----------

function resolveDistFile(distDir, pathname) {
  let decoded;
  try {
    decoded = decodeURIComponent(pathname);
  } catch {
    return null;
  }
  const relative = decoded === '/' ? '/index.html' : decoded;
  const target = path.resolve(distDir, `.${relative}`);
  const root = path.resolve(distDir);
  if (target !== root && !target.startsWith(root + path.sep)) return null;
  return target;
}

async function serveStatic(req, res, distDir) {
  if (req.method !== 'GET' && req.method !== 'HEAD') {
    sendJson(res, 405, { ok: false, error: 'Methode nicht erlaubt.' });
    return;
  }

  let pathname;
  try {
    pathname = new URL(req.url || '/', 'http://127.0.0.1').pathname;
  } catch {
    sendJson(res, 400, { ok: false, error: 'Ungültige Adresse.' });
    return;
  }

  const indexFile = path.join(distDir, 'index.html');

  const tryFile = async (file) => {
    try {
      const stat = await fs.stat(file);
      return stat.isFile() ? stat : null;
    } catch {
      return null;
    }
  };

  let target = resolveDistFile(distDir, pathname);
  if (!target) {
    sendJson(res, 400, { ok: false, error: 'Ungültige Adresse.' });
    return;
  }

  let stat = await tryFile(target);

  if (!stat) {
    const looksLikeAsset = path.extname(pathname) !== '';
    if (looksLikeAsset) {
      sendJson(res, 404, { ok: false, error: 'Datei nicht gefunden.' });
      return;
    }
    target = indexFile;
    stat = await tryFile(target);
    if (!stat) {
      const message =
        'Tagesklar ist noch nicht gebaut. Bitte im Projektordner "npm run build" ausführen und den Server neu starten.';
      res.writeHead(503, {
        'Content-Type': 'text/plain; charset=utf-8',
        'Content-Length': Buffer.byteLength(message),
      });
      res.end(message);
      return;
    }
  }

  const ext = path.extname(target).toLowerCase();
  const isNoCache =
    path.basename(target) === 'index.html' ||
    path.basename(target) === 'sw.js' ||
    path.basename(target) === 'registerSW.js' ||
    path.basename(target) === 'manifest.webmanifest';
  const headers = {
    'Content-Type': MIME_TYPES[ext] || 'application/octet-stream',
    'Content-Length': stat.size,
    'Cache-Control': isNoCache ? 'no-cache' : 'public, max-age=31536000, immutable',
    'X-Content-Type-Options': 'nosniff',
  };
  res.writeHead(200, headers);
  if (req.method === 'HEAD') {
    res.end();
    return;
  }
  createReadStream(target)
    .on('error', () => {
      res.destroy();
    })
    .pipe(res);
}

// ---------- App factory ----------

export function createAppServer({ dataDir, distDir, apiOnly = false, aiFetch, krakenFetch } = {}) {
  const store = createSourceStore(dataDir);
  const ai = createAiService({ dataDir, ...(aiFetch ? { fetchImpl: aiFetch } : {}) });
  const learnFiles = createLearnFiles({ dataDir });
  const kraken = createKrakenService({ dataDir, ...(krakenFetch ? { fetchImpl: krakenFetch } : {}) });
  const backup = createBackupService({ dataDir, learnFiles });

  function learnFileId(pathname) {
    const raw = pathname.slice('/api/learn/files/'.length);
    try {
      return decodeURIComponent(raw);
    } catch {
      return raw;
    }
  }

  async function publicState() {
    return store.publicView(await store.read());
  }

  async function handleCalendarTest(body) {
    const data = await store.read();
    const inputUrl = String(body.url ?? '').trim();
    const usingStored = !inputUrl;
    let url;
    if (usingStored) {
      if (!data.calendar?.url) {
        throw new HttpError(400, 'Bitte gib eine ICS-Adresse ein.', 'validation');
      }
      url = data.calendar.url;
    } else {
      url = normalizeIcsUrl(inputUrl);
    }

    const name =
      cleanText(body.name, 40) || (usingStored ? data.calendar?.name : '') || 'Kalender';
    const today = localDateKey(new Date());

    try {
      const events = await fetchCalendarEvents(url, today);
      const stamp = nowIso();
      await store.update((draft) => {
        const previous = draft.calendar;
        draft.calendar = {
          url,
          name,
          connectedAt:
            usingStored && previous?.connectedAt ? previous.connectedAt : stamp,
          lastSyncAt: stamp,
          lastStatus: 'ok',
          lastError: null,
          lastCount: events.length,
        };
      });
      const pub = await publicState();
      return { ok: true, fetchedAt: stamp, events, calendar: pub.calendar };
    } catch (error) {
      const message =
        error instanceof HttpError
          ? error.message
          : 'Der Kalender konnte nicht abgerufen werden. Bitte prüfe die Adresse.';
      const status = error instanceof HttpError ? error.status : 502;
      const code = error instanceof HttpError ? error.code : 'error';
      let calendar = null;
      if (usingStored && data.calendar) {
        await store.update((draft) => {
          if (draft.calendar) {
            draft.calendar.lastStatus = 'error';
            draft.calendar.lastError = message;
          }
        });
        calendar = (await publicState()).calendar;
      }
      throw new HttpError(status, message, code, calendar ? { calendar } : {});
    }
  }

  async function handleCalendarSync() {
    const data = await store.read();
    if (!data.calendar?.url) {
      throw new HttpError(400, 'Kein Kalender verbunden. Bitte trage zuerst eine ICS-Adresse ein.', 'not_connected');
    }
    const today = localDateKey(new Date());
    try {
      const events = await fetchCalendarEvents(data.calendar.url, today);
      const stamp = nowIso();
      await store.update((draft) => {
        if (draft.calendar) {
          draft.calendar.lastSyncAt = stamp;
          draft.calendar.lastStatus = 'ok';
          draft.calendar.lastError = null;
          draft.calendar.lastCount = events.length;
        }
      });
      const pub = await publicState();
      return { ok: true, fetchedAt: stamp, events, calendar: pub.calendar };
    } catch (error) {
      const message =
        error instanceof HttpError
          ? error.message
          : 'Der Kalender konnte nicht abgerufen werden. Bitte prüfe die Adresse.';
      const status = error instanceof HttpError ? error.status : 502;
      const code = error instanceof HttpError ? error.code : 'error';
      await store.update((draft) => {
        if (draft.calendar) {
          draft.calendar.lastStatus = 'error';
          draft.calendar.lastError = message;
        }
      });
      const pub = await publicState();
      throw new HttpError(status, message, code, { calendar: pub.calendar });
    }
  }

  async function handleWebuntisTest(body) {
    const data = await store.read();
    const previous = data.webuntis;

    const school = cleanText(body.school, 80) || previous?.school || '';
    const rawServer = cleanText(body.server, 120);
    const server = rawServer || previous?.server || '';
    const username = cleanText(body.username, 80) || previous?.username || '';
    const typedPassword = typeof body.password === 'string' ? body.password : '';
    const password = typedPassword || previous?.password || '';

    const missing = [];
    if (!school) missing.push('Schule');
    if (!server) missing.push('Server');
    if (!username) missing.push('Benutzername');
    if (missing.length) {
      throw new HttpError(400, `Bitte fülle folgende Felder aus: ${missing.join(', ')}.`, 'validation');
    }
    if (!password) {
      throw new HttpError(400, 'Bitte gib das Passwort ein.', 'validation');
    }

    try {
      const info = await testConnection({ school, server, username, password });
      const stamp = nowIso();
      await store.update((draft) => {
        const prev = draft.webuntis;
        const sameConnection =
          prev &&
          prev.school === school &&
          prev.server === server &&
          prev.username === username &&
          prev.password === password;
        draft.webuntis = {
          school,
          server,
          username,
          password,
          connectedAt: sameConnection && prev.connectedAt ? prev.connectedAt : stamp,
          lastSyncAt: sameConnection ? prev.lastSyncAt || null : null,
          lastStatus: sameConnection ? prev.lastStatus || 'idle' : 'idle',
          lastError: null,
          counts: sameConnection ? prev.counts || null : null,
          unavailable: sameConnection ? prev.unavailable || null : null,
        };
      });
      const pub = await publicState();
      return { ok: true, info, webuntis: pub.webuntis };
    } catch (error) {
      const known = error instanceof WebUntisError;
      const message = known
        ? error.message
        : 'Die Verbindung zu WebUntis ist fehlgeschlagen. Bitte prüfe deine Eingaben.';
      const status = known ? error.status : 502;
      const code = known ? error.code : 'error';
      let webuntis = null;
      const usedStored =
        previous &&
        previous.school === school &&
        previous.server === server &&
        previous.username === username &&
        previous.password === password;
      if (usedStored) {
        await store.update((draft) => {
          if (draft.webuntis) {
            draft.webuntis.lastStatus = 'error';
            draft.webuntis.lastError = message;
          }
        });
        webuntis = (await publicState()).webuntis;
      }
      throw new HttpError(status, message, code, webuntis ? { webuntis } : {});
    }
  }

  async function handleWebuntisSync() {
    const data = await store.read();
    if (!data.webuntis) {
      throw new HttpError(
        400,
        'Kein WebUntis-Konto verbunden. Bitte trage zuerst Schule, Server, Benutzername und Passwort ein.',
        'not_connected',
      );
    }
    const today = localDateKey(new Date());
    try {
      const result = await syncWebuntis(
        {
          school: data.webuntis.school,
          server: data.webuntis.server,
          username: data.webuntis.username,
          password: data.webuntis.password,
        },
        { todayKey: today },
      );
      const stamp = nowIso();
      const counts = {
        lessons: result.lessons.length,
        exams: result.exams.length,
        homework: result.homework.length,
        absences: result.absences.length,
        unavailable: result.unavailable,
      };
      await store.update((draft) => {
        if (draft.webuntis) {
          draft.webuntis.lastSyncAt = stamp;
          draft.webuntis.lastStatus = 'ok';
          draft.webuntis.lastError = null;
          draft.webuntis.counts = counts;
          draft.webuntis.unavailable = result.unavailable;
        }
      });
      const pub = await publicState();
      return { ok: true, ...result, counts, webuntis: pub.webuntis };
    } catch (error) {
      const known = error instanceof WebUntisError;
      const message = known
        ? error.message
        : 'Der Abgleich mit WebUntis ist fehlgeschlagen. Bitte versuche es später noch einmal.';
      const status = known ? error.status : 502;
      const code = known ? error.code : 'error';
      await store.update((draft) => {
        if (draft.webuntis) {
          draft.webuntis.lastStatus = 'error';
          draft.webuntis.lastError = message;
        }
      });
      const pub = await publicState();
      throw new HttpError(status, message, code, { webuntis: pub.webuntis });
    }
  }

  async function handleApi(req, res) {
    guardApiWrite(req);
    const url = new URL(req.url || '/', 'http://127.0.0.1');
    const pathname = url.pathname;
    const method = req.method || 'GET';

    if (method === 'GET' && pathname === '/api/health') {
      sendJson(res, 200, { ok: true, name: 'tagesklar-local', version: 1 });
      return;
    }

    if (method === 'GET' && pathname === '/api/sources') {
      sendJson(res, 200, { ok: true, ...(await publicState()) });
      return;
    }

    if (method === 'POST' && pathname === '/api/sources/calendar/test') {
      const body = await readJsonBody(req);
      sendJson(res, 200, await handleCalendarTest(body));
      return;
    }

    if (method === 'POST' && pathname === '/api/sync/calendar') {
      sendJson(res, 200, await handleCalendarSync());
      return;
    }

    if (method === 'DELETE' && pathname === '/api/sources/calendar') {
      await store.update((draft) => {
        draft.calendar = null;
      });
      sendJson(res, 200, { ok: true, calendar: null });
      return;
    }

    if (method === 'POST' && pathname === '/api/sources/webuntis/test') {
      const body = await readJsonBody(req);
      sendJson(res, 200, await handleWebuntisTest(body));
      return;
    }

    if (method === 'POST' && pathname === '/api/sync/webuntis') {
      sendJson(res, 200, await handleWebuntisSync());
      return;
    }

    if (method === 'DELETE' && pathname === '/api/sources/webuntis') {
      await store.update((draft) => {
        draft.webuntis = null;
      });
      sendJson(res, 200, { ok: true, webuntis: null });
      return;
    }

    if (method === 'GET' && pathname === '/api/ai') {
      sendJson(res, 200, { ok: true, ...(await ai.getState()) });
      return;
    }

    if (method === 'PUT' && pathname === '/api/ai/settings') {
      const body = await readJsonBody(req);
      const state = await ai.updateSettings(body);
      sendJson(res, 200, { ok: true, state });
      return;
    }

    if (method === 'DELETE' && pathname === '/api/ai/key') {
      const body = await readJsonBody(req);
      const state = await ai.removeKey(body);
      sendJson(res, 200, { ok: true, state });
      return;
    }

    if (method === 'POST' && pathname === '/api/ai/test') {
      const body = await readJsonBody(req);
      sendJson(res, 200, { ok: true, ...(await ai.testConnection(body)) });
      return;
    }

    if (method === 'POST' && pathname === '/api/ai/models') {
      const body = await readJsonBody(req);
      sendJson(res, 200, { ok: true, ...(await ai.listModels(body)) });
      return;
    }

    if (method === 'POST' && pathname === '/api/ai/generate') {
      const body = await readJsonBody(req);
      sendJson(res, 200, { ok: true, ...(await ai.generate(body)) });
      return;
    }

    if (method === 'POST' && pathname === '/api/learn/files') {
      const body = await readJsonBody(req, LEARN_UPLOAD_MAX_BYTES, LEARN_UPLOAD_TOO_LARGE);
      const file = await learnFiles.save(body);
      sendJson(res, 200, { ok: true, file });
      return;
    }

    if ((method === 'GET' || method === 'HEAD') && pathname.startsWith('/api/learn/files/')) {
      const stored = await learnFiles.read(learnFileId(pathname));
      res.writeHead(200, {
        'Content-Type': stored.mime,
        'Content-Length': stored.size,
        'Cache-Control': 'private, max-age=3600',
        'X-Content-Type-Options': 'nosniff',
        'Content-Disposition': `inline; filename="${stored.fileId}"`,
      });
      if (method === 'HEAD') {
        res.end();
        return;
      }
      res.end(stored.buffer);
      return;
    }

    if (method === 'DELETE' && pathname.startsWith('/api/learn/files/')) {
      await learnFiles.remove(learnFileId(pathname));
      sendJson(res, 200, { ok: true });
      return;
    }

    if (method === 'POST' && pathname === '/api/learn/extract') {
      const body = await readJsonBody(req);
      const stored = await learnFiles.read(String(body.fileId ?? '').trim());
      const result = await ai.extractText({
        mime: stored.mime,
        base64: stored.buffer.toString('base64'),
        fileName: typeof body.name === 'string' ? body.name : stored.fileId,
      });
      sendJson(res, 200, { ok: true, ...result });
      return;
    }

    if (method === 'POST' && pathname === '/api/learn/notes') {
      const body = await readJsonBody(req, LEARN_AI_MAX_BYTES, LEARN_AI_TOO_LARGE);
      sendJson(res, 200, { ok: true, ...(await ai.createStudyNotes(body)) });
      return;
    }

    if (method === 'POST' && pathname === '/api/learn/cards') {
      const body = await readJsonBody(req, LEARN_AI_MAX_BYTES, LEARN_AI_TOO_LARGE);
      sendJson(res, 200, { ok: true, ...(await ai.createFlashcards(body)) });
      return;
    }

    if (method === 'POST' && pathname === '/api/learn/quiz') {
      const body = await readJsonBody(req, LEARN_AI_MAX_BYTES, LEARN_AI_TOO_LARGE);
      sendJson(res, 200, { ok: true, ...(await ai.createQuiz(body)) });
      return;
    }

    if (method === 'POST' && pathname === '/api/learn/quiz/grade') {
      const body = await readJsonBody(req, LEARN_AI_MAX_BYTES, LEARN_AI_TOO_LARGE);
      sendJson(res, 200, { ok: true, ...(await ai.gradeQuizAnswer(body)) });
      return;
    }

    if (method === 'POST' && pathname === '/api/learn/mock') {
      const body = await readJsonBody(req, LEARN_AI_MAX_BYTES, LEARN_AI_TOO_LARGE);
      sendJson(res, 200, { ok: true, ...(await ai.createMockExam(body)) });
      return;
    }

    if (method === 'POST' && pathname === '/api/learn/mock/grade') {
      const body = await readJsonBody(req, LEARN_AI_MAX_BYTES, LEARN_AI_TOO_LARGE);
      sendJson(res, 200, { ok: true, ...(await ai.gradeMockExam(body)) });
      return;
    }

    if (method === 'POST' && pathname === '/api/backup/server/export') {
      const body = await readJsonBody(req);
      const includeAccess = body.includeAccess === true;
      sendJson(res, 200, { ok: true, ...(await backup.exportBundle({ includeAccess })) });
      return;
    }

    if (method === 'POST' && pathname === '/api/backup/server/restore') {
      const body = await readJsonBody(req, BACKUP_RESTORE_MAX_BYTES, BACKUP_RESTORE_TOO_LARGE);
      sendJson(res, 200, { ok: true, ...(await backup.restoreBundle(body)) });
      return;
    }

    if (method === 'GET' && pathname === '/api/trading/kraken') {
      sendJson(res, 200, { ok: true, state: await kraken.getState() });
      return;
    }

    if (method === 'POST' && pathname === '/api/trading/kraken/spot/connect') {
      const body = await readJsonBody(req);
      sendJson(res, 200, { ok: true, ...(await kraken.connectSpot(body)) });
      return;
    }

    if (method === 'POST' && pathname === '/api/trading/kraken/futures/connect') {
      const body = await readJsonBody(req);
      sendJson(res, 200, { ok: true, ...(await kraken.connectFutures(body)) });
      return;
    }

    if (method === 'POST' && pathname === '/api/trading/kraken/sync') {
      const body = await readJsonBody(req);
      sendJson(res, 200, { ok: true, ...(await kraken.sync(body.source)) });
      return;
    }

    if (method === 'DELETE' && (pathname === '/api/trading/kraken/spot' || pathname === '/api/trading/kraken/futures')) {
      const source = pathname.endsWith('/spot') ? 'spot' : 'futures';
      sendJson(res, 200, { ok: true, ...(await kraken.disconnect(source)) });
      return;
    }

    throw new HttpError(404, 'Diese Server-Adresse gibt es nicht.', 'not_found');
  }

  return http.createServer(async (req, res) => {
    try {
      const pathname = new URL(req.url || '/', 'http://127.0.0.1').pathname;
      if (pathname === '/api' || pathname.startsWith('/api/')) {
        await handleApi(req, res);
        return;
      }
      if (apiOnly) {
        sendJson(res, 404, { ok: false, error: 'Nur API-Modus.' });
        return;
      }
      await serveStatic(req, res, distDir);
    } catch (error) {
      if (res.headersSent) {
        res.destroy();
        return;
      }
      if (error instanceof HttpError || error instanceof AiError || error instanceof LearnFileError || error instanceof KrakenError || error instanceof BackupError) {
        sendJson(res, error.status, {
          ok: false,
          error: error.message,
          code: error.code,
          ...error.extra,
        });
        return;
      }
      // Do not log request bodies: they can contain passwords.
      console.error('[tagesklar-server] Unerwarteter Fehler:', error?.message || error);
      sendJson(res, 500, {
        ok: false,
        error: 'Unerwarteter Fehler auf dem lokalen Server. Bitte versuche es noch einmal.',
        code: 'internal',
      });
    }
  });
}
