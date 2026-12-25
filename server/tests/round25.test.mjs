import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

import worker, {
  buildAdminHtml,
  cleanText,
  isValidEmail,
  parseAllowedOrigins,
  timingSafeEqual,
} from '../waitlist-worker/worker.js';
import {
  cleanWaitlistEmail,
  interpretResponse,
  isValidWaitlistEmail,
  loadCommunityConfig,
  normalizeCommunityEndpoint,
  parseCommunityConfig,
  resetCommunityConfigCache,
  submitWaitlist,
  submitWish,
} from '../../app/src/community.js';
import {
  KEY_SELF_TEST_COST_NOTE,
  KEY_SELF_TEST_FREE_KEY_URL,
  KEY_SELF_TEST_NO_KEY_HELP,
  KEY_SELF_TEST_PROMPT,
  buildSelfTestRequest,
  classifySelfTestStatus,
  runAndSaveKeySelfTest,
  runKeySelfTest,
  selfTestDefaultModel,
} from '../../app/src/aiKeySelfTest.js';
import { createAiKeyVault } from '../../app/src/aiKeyVault.js';
import { createPublicBrowserAiService } from '../../app/src/publicBrowserAi.js';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
const read = (rel) => fs.readFileSync(path.join(root, rel), 'utf8');
const jsonFile = (rel) => JSON.parse(read(rel));

const ORIGIN = 'https://phil089669.github.io';
const ADMIN_TOKEN = 'test-admin-token-1234567890-abcdef';
const GOOD_KEY = 'AIzaTESTKEY-abcdefghijklmnop-4321';

class MockKV {
  constructor() {
    this.map = new Map();
    this.options = new Map();
    this.pageSize = null;
    this.failGet = false;
    this.failPut = false;
    this.failList = false;
  }
  async get(key) {
    if (this.failGet) throw new Error('kv get failed');
    return this.map.has(key) ? this.map.get(key) : null;
  }
  async put(key, value, options = {}) {
    if (this.failPut) throw new Error('kv put failed');
    this.map.set(String(key), String(value));
    this.options.set(String(key), options);
  }
  async list({ prefix = '', limit = this.pageSize || 1000, cursor = null } = {}) {
    if (this.failList) throw new Error('kv list failed');
    const all = [...this.map.keys()].filter((key) => key.startsWith(prefix)).sort();
    const start = cursor ? Number(cursor) : 0;
    const end = Math.min(all.length, start + limit);
    const keys = all.slice(start, end).map((name) => ({ name }));
    const complete = end >= all.length;
    return complete ? { keys, list_complete: true } : { keys, list_complete: false, cursor: String(end) };
  }
  keys(prefix = '') {
    return [...this.map.keys()].filter((key) => key.startsWith(prefix));
  }
  values(prefix = '') {
    return this.keys(prefix).map((key) => this.map.get(key));
  }
}

function makeEnv(overrides = {}) {
  return {
    WAITLIST_KV: new MockKV(),
    ADMIN_TOKEN,
    RATE_LIMIT_MAX: 1000,
    ...overrides,
  };
}

async function call(env, route, { method = 'GET', body, headers = {}, ip = '203.0.113.7', origin = null } = {}) {
  const finalHeaders = { ...headers };
  if (ip) finalHeaders['CF-Connecting-IP'] = ip;
  if (origin) finalHeaders.Origin = origin;
  let payload;
  if (body !== undefined) {
    if (!('Content-Type' in finalHeaders)) finalHeaders['Content-Type'] = 'application/json';
    payload = typeof body === 'string' ? body : JSON.stringify(body);
  }
  const request = new Request(`https://dayclear-waitlist.example.test${route}`, {
    method,
    headers: finalHeaders,
    ...(payload !== undefined ? { body: payload } : {}),
  });
  const response = await worker.fetch(request, env);
  let data = null;
  const text = await response.text();
  try {
    data = text ? JSON.parse(text) : null;
  } catch {
    data = null;
  }
  return { response, data, text };
}

const padded = (ms) => String(ms).padStart(14, '0');

async function withNow(ms, fn) {
  const realNow = Date.now;
  Date.now = () => ms;
  try {
    return await fn();
  } finally {
    Date.now = realNow;
  }
}

// ---------------------------------------------------------------------------
// Worker
// ---------------------------------------------------------------------------

test('Runde 25 Worker: /health meldet Bereitschaft ohne Geheimnisse', async () => {
  const env = makeEnv();
  const { response, data, text } = await call(env, '/health');
  assert.equal(response.status, 200);
  assert.equal(data.ok, true);
  assert.equal(data.kv, true);
  assert.equal(data.service, 'dayclear-waitlist');
  assert.equal(text.includes(ADMIN_TOKEN), false);
  assert.equal(response.headers.get('Cache-Control'), 'no-store');
  assert.equal(response.headers.get('X-Content-Type-Options'), 'nosniff');

  const empty = await call({}, '/health');
  assert.equal(empty.data.kv, false);
});

test('Runde 25 Worker: Warteliste speichert E-Mail, Nachricht und Zeitpunkt', async () => {
  const env = makeEnv();
  const fixed = Date.UTC(2026, 11, 25, 10, 30, 0);
  const { response, data } = await withNow(fixed, () =>
    call(env, '/waitlist', {
      method: 'POST',
      origin: ORIGIN,
      body: { email: '  Phil.Test@Example.DE ', note: '  Bitte   für Pro melden\nDanke  ' },
    }),
  );
  assert.equal(response.status, 201);
  assert.equal(data.ok, true);
  assert.equal(data.duplicate, false);
  assert.match(data.id, /^[0-9a-f-]{36}$/);
  assert.equal(response.headers.get('Access-Control-Allow-Origin'), ORIGIN);
  assert.equal(response.headers.get('Vary'), 'Origin');

  const entries = env.WAITLIST_KV.values('waitlist:').map((raw) => JSON.parse(raw));
  assert.equal(entries.length, 1);
  assert.deepEqual(Object.keys(entries[0]).sort(), ['createdAt', 'email', 'id', 'note']);
  assert.equal(entries[0].email, 'phil.test@example.de');
  assert.equal(entries[0].note, 'Bitte für Pro melden Danke');
  assert.equal(entries[0].createdAt, '2026-12-25T10:30:00.000Z');
  assert.equal(entries[0].id, data.id);
  assert.equal(env.WAITLIST_KV.keys('waitlist:')[0].startsWith(`waitlist:${padded(fixed)}:`), true);

  // Duplicate marker uses a hash, never the plaintext email as key.
  const emailKeys = env.WAITLIST_KV.keys('email:');
  assert.equal(emailKeys.length, 1);
  assert.match(emailKeys[0], /^email:[0-9a-f]{64}$/);
  assert.equal(emailKeys[0].includes('phil.test'), false);

  // No IP and no admin token are stored in any KV value.
  const allRaw = [...env.WAITLIST_KV.map.values()].join('\n');
  assert.equal(allRaw.includes('203.0.113.7'), false);
  assert.equal(allRaw.includes(ADMIN_TOKEN), false);
});

test('Runde 25 Worker: doppelte E-Mail wird ehrlich als Duplikat beantwortet', async () => {
  const env = makeEnv();
  const first = await call(env, '/waitlist', { method: 'POST', origin: ORIGIN, body: { email: 'phil@example.de' } });
  assert.equal(first.response.status, 201);
  assert.equal(first.data.duplicate, false);
  const second = await call(env, '/waitlist', { method: 'POST', origin: ORIGIN, body: { email: 'PHIL@Example.de' } });
  assert.equal(second.response.status, 200);
  assert.equal(second.data.ok, true);
  assert.equal(second.data.duplicate, true);
  assert.equal(second.data.id, '');
  assert.match(second.data.message, /steht schon auf der Warteliste/);
  assert.equal(env.WAITLIST_KV.keys('waitlist:').length, 1);
  assert.equal(env.WAITLIST_KV.keys('email:').length, 1);
});

test('Runde 25 Worker: Feldprüfung lehnt ungültige Wartelisten-Einträge ab', async () => {
  const env = makeEnv();
  const badEmails = ['', '   ', 'abc', 'a@b', 'a@b.c', 'a@b..de', 'a b@example.de', '@example.de', 'a@.de', 'a@de', `${'x'.repeat(65)}@example.de`, `a@${'x'.repeat(250)}.de`];
  for (const email of badEmails) {
    const { response, data } = await call(env, '/waitlist', { method: 'POST', origin: ORIGIN, body: { email } });
    assert.equal(response.status, 400, `email=${email}`);
    assert.equal(data.ok, false);
    assert.ok(['email_required', 'invalid_email'].includes(data.code));
    assert.match(data.error, / nichts gespeichert\.$/i);
  }
  assert.equal(env.WAITLIST_KV.keys('waitlist:').length, 0);
  assert.equal(env.WAITLIST_KV.keys('email:').length, 0);

  const tooLongNote = await call(env, '/waitlist', {
    method: 'POST',
    origin: ORIGIN,
    body: { email: 'ok@example.de', note: 'n'.repeat(201) },
  });
  assert.equal(tooLongNote.response.status, 400);
  assert.equal(tooLongNote.data.code, 'note_too_long');
  assert.equal(env.WAITLIST_KV.keys('waitlist:').length, 0);

  // 200 characters are accepted; unknown fields are ignored.
  const okNote = await call(env, '/waitlist', {
    method: 'POST',
    origin: ORIGIN,
    body: { email: 'ok@example.de', note: 'n'.repeat(200), role: 'admin', id: 'injected' },
  });
  assert.equal(okNote.response.status, 201);
  const entry = JSON.parse(env.WAITLIST_KV.values('waitlist:')[0]);
  assert.deepEqual(Object.keys(entry).sort(), ['createdAt', 'email', 'id', 'note']);
  assert.equal(entry.note.length, 200);
  assert.equal(entry.id, okNote.data.id);
});

test('Runde 25 Worker: Honeypot speichert nichts und antwortet unauffällig', async () => {
  const env = makeEnv();
  const wl = await call(env, '/waitlist', {
    method: 'POST',
    origin: ORIGIN,
    body: { email: 'bot@example.de', website: 'http://spam.example' },
  });
  assert.equal(wl.response.status, 200);
  assert.equal(wl.data.ok, true);
  assert.equal(env.WAITLIST_KV.keys('waitlist:').length, 0);
  assert.equal(env.WAITLIST_KV.keys('email:').length, 0);

  const wish = await call(env, '/wish', {
    method: 'POST',
    origin: ORIGIN,
    body: { text: 'Spam', category: 'sonstiges', website: 'filled' },
  });
  assert.equal(wish.response.status, 200);
  assert.equal(wish.data.ok, true);
  assert.equal(env.WAITLIST_KV.keys('wish:').length, 0);
  // Honeypot took the normal rate-limit slot but stored no content.
  assert.equal(env.WAITLIST_KV.keys('rl:').length, 2);
});

test('Runde 25 Worker: Wunschkasten speichert Text und Kategorie, prüft Felder', async () => {
  const env = makeEnv();
  const fixed = Date.UTC(2026, 11, 25, 11, 0, 0);
  const created = await withNow(fixed, () =>
    call(env, '/wish', {
      method: 'POST',
      origin: ORIGIN,
      body: { text: '  <b>Wochenübersicht</b>\n\tfür Aufgaben  ', category: 'planung', extra: 'ignored' },
    }),
  );
  assert.equal(created.response.status, 201);
  assert.equal(created.data.ok, true);
  assert.match(created.data.id, /[0-9a-f-]{36}/);
  const entries = env.WAITLIST_KV.values('wish:').map((raw) => JSON.parse(raw));
  assert.equal(entries.length, 1);
  assert.deepEqual(Object.keys(entries[0]).sort(), ['category', 'createdAt', 'id', 'text']);
  assert.equal(entries[0].text, '<b>Wochenübersicht</b> für Aufgaben');
  assert.equal(entries[0].category, 'planung');
  assert.equal(entries[0].createdAt, '2026-12-25T11:00:00.000Z');
  assert.equal(env.WAITLIST_KV.keys('wish:')[0].startsWith(`wish:${padded(fixed)}:`), true);

  const missing = await call(env, '/wish', { method: 'POST', origin: ORIGIN, body: { text: '   ', category: 'planung' } });
  assert.equal(missing.response.status, 400);
  assert.equal(missing.data.code, 'wish_required');

  const tooLong = await call(env, '/wish', { method: 'POST', origin: ORIGIN, body: { text: 'w'.repeat(501), category: 'planung' } });
  assert.equal(tooLong.response.status, 400);
  assert.equal(tooLong.data.code, 'wish_too_long');

  const badCategory = await call(env, '/wish', { method: 'POST', origin: ORIGIN, body: { text: 'Test', category: 'hack' } });
  assert.equal(badCategory.response.status, 400);
  assert.equal(badCategory.data.code, 'invalid_category');

  // Missing category falls back to sonstiges.
  const fallback = await call(env, '/wish', { method: 'POST', origin: ORIGIN, body: { text: 'Ohne Kategorie' } });
  assert.equal(fallback.response.status, 201);
  assert.equal(env.WAITLIST_KV.values('wish:').length, 2);
  const all = env.WAITLIST_KV.values('wish:').map((raw) => JSON.parse(raw));
  assert.equal(all.some((entry) => entry.category === 'sonstiges' && entry.text === 'Ohne Kategorie'), true);
});

test('Runde 25 Worker: Größenlimit, Medientyp und JSON-Prüfung', async () => {
  const env = makeEnv();
  const big = await call(env, '/waitlist', {
    method: 'POST',
    origin: ORIGIN,
    body: { email: 'big@example.de', note: 'x'.repeat(4500) },
  });
  assert.equal(big.response.status, 413);
  assert.equal(big.data.code, 'too_large');
  assert.match(big.data.error, /zu groß/);

  const plain = await call(env, '/wish', {
    method: 'POST',
    origin: ORIGIN,
    headers: { 'Content-Type': 'text/plain' },
    body: 'Hallo',
  });
  assert.equal(plain.response.status, 415);
  assert.equal(plain.data.code, 'unsupported_media_type');

  const invalidJson = await call(env, '/wish', { method: 'POST', origin: ORIGIN, body: '{nope' });
  assert.equal(invalidJson.response.status, 400);
  assert.equal(invalidJson.data.code, 'invalid_json');

  const arrayBody = await call(env, '/wish', { method: 'POST', origin: ORIGIN, body: JSON.stringify(['x']) });
  assert.equal(arrayBody.response.status, 400);
  assert.equal(arrayBody.data.code, 'invalid_body');

  const nullBody = await call(env, '/wish', { method: 'POST', origin: ORIGIN, body: JSON.stringify(null) });
  assert.equal(nullBody.response.status, 400);
  assert.equal(nullBody.data.code, 'invalid_body');

  assert.equal(env.WAITLIST_KV.keys('waitlist:').length, 0);
  assert.equal(env.WAITLIST_KV.keys('wish:').length, 0);
});

test('Runde 25 Worker: Ratenbegrenzung greift pro IP, Endpunkt und Zeitfenster', async () => {
  const env = makeEnv({ RATE_LIMIT_MAX: 2, RATE_LIMIT_WINDOW_SECONDS: 600 });
  const start = Date.UTC(2026, 11, 25, 12, 0, 0);
  await withNow(start, async () => {
    const a = await call(env, '/waitlist', { method: 'POST', origin: ORIGIN, ip: '198.51.100.1', body: { email: 'a@example.de' } });
    const b = await call(env, '/waitlist', { method: 'POST', origin: ORIGIN, ip: '198.51.100.1', body: { email: 'b@example.de' } });
    const c = await call(env, '/waitlist', { method: 'POST', origin: ORIGIN, ip: '198.51.100.1', body: { email: 'c@example.de' } });
    assert.equal(a.response.status, 201);
    assert.equal(b.response.status, 201);
    assert.equal(c.response.status, 429);
    assert.equal(c.data.code, 'rate_limited');
    assert.match(c.data.error, /Zu viele Anfragen/);
    assert.ok(Number(c.response.headers.get('Retry-After')) >= 1);
    assert.equal(env.WAITLIST_KV.keys('waitlist:').length, 2);

    // Another IP and another endpoint have their own counters.
    const otherIp = await call(env, '/waitlist', { method: 'POST', origin: ORIGIN, ip: '198.51.100.2', body: { email: 'd@example.de' } });
    assert.equal(otherIp.response.status, 201);
    const wish = await call(env, '/wish', { method: 'POST', origin: ORIGIN, ip: '198.51.100.1', body: { text: 'Eigener Zähler' } });
    assert.equal(wish.response.status, 201);

    // Counter keys contain a hash, not the raw IP.
    const rateKeys = env.WAITLIST_KV.keys('rl:');
    assert.ok(rateKeys.length >= 3);
    assert.equal(rateKeys.join(' ').includes('198.51.100.1'), false);
    const bucket = Math.floor(start / 1000 / 600);
    assert.ok(rateKeys.some((key) => key.startsWith('rl:waitlist:') && key.endsWith(`:${bucket}`)));
  });

  // After the window the same IP may send again.
  await withNow(start + 601 * 1000, async () => {
    const again = await call(env, '/waitlist', { method: 'POST', origin: ORIGIN, ip: '198.51.100.1', body: { email: 'e@example.de' } });
    assert.equal(again.response.status, 201);
  });
});

test('Runde 25 Worker: Herkunft, Preflight und CORS', async () => {
  const env = makeEnv();
  const blocked = await call(env, '/waitlist', {
    method: 'POST',
    origin: 'https://boese.example',
    body: { email: 'phil@example.de' },
  });
  assert.equal(blocked.response.status, 403);
  assert.equal(blocked.data.code, 'origin_not_allowed');
  assert.equal(blocked.response.headers.get('Access-Control-Allow-Origin'), null);
  assert.equal(env.WAITLIST_KV.keys('waitlist:').length, 0);

  const preflight = await call(env, '/waitlist', { method: 'OPTIONS', origin: ORIGIN });
  assert.equal(preflight.response.status, 204);
  assert.equal(preflight.response.headers.get('Access-Control-Allow-Origin'), ORIGIN);
  assert.match(preflight.response.headers.get('Access-Control-Allow-Methods'), /POST/);
  assert.match(preflight.response.headers.get('Access-Control-Allow-Headers'), /Content-Type/);

  const blockedPreflight = await call(env, '/wish', { method: 'OPTIONS', origin: 'https://boese.example' });
  assert.equal(blockedPreflight.response.status, 403);

  // A browser request without Origin (server-side tooling) is not blocked by CORS.
  const noOrigin = await call(env, '/health');
  assert.equal(noOrigin.response.status, 200);

  const custom = makeEnv({ ALLOWED_ORIGINS: 'http://127.0.0.1:4175, https://example.org/' });
  const allowed = await call(custom, '/wish', {
    method: 'POST',
    origin: 'https://example.org',
    body: { text: 'Erlaubte Herkunft' },
  });
  assert.equal(allowed.response.status, 201);
  assert.equal(allowed.response.headers.get('Access-Control-Allow-Origin'), 'https://example.org');
  const stillBlocked = await call(custom, '/wish', {
    method: 'POST',
    origin: ORIGIN,
    body: { text: 'Nicht in der Liste' },
  });
  assert.equal(stillBlocked.response.status, 403);
});

test('Runde 25 Worker: /entries nur mit Admin-Token, /admin ohne Geheimnis', async () => {
  const env = makeEnv();
  await call(env, '/waitlist', { method: 'POST', origin: ORIGIN, body: { email: 'erste@example.de', note: 'Erste' } });
  await withNow(Date.now() + 2000, () =>
    call(env, '/waitlist', { method: 'POST', origin: ORIGIN, body: { email: 'zweite@example.de', note: 'Zweite' } }),
  );
  await call(env, '/wish', { method: 'POST', origin: ORIGIN, body: { text: 'Ein Wunsch', category: 'ki' } });

  const noAuth = await call(env, '/entries?type=waitlist');
  assert.equal(noAuth.response.status, 401);
  assert.equal(noAuth.data.code, 'unauthorized');
  const wrongAuth = await call(env, '/entries?type=waitlist', { headers: { Authorization: 'Bearer falsch' } });
  assert.equal(wrongAuth.response.status, 401);

  const waitlist = await call(env, '/entries?type=waitlist', { headers: { Authorization: `Bearer ${ADMIN_TOKEN}` } });
  assert.equal(waitlist.response.status, 200);
  assert.equal(waitlist.data.ok, true);
  assert.equal(waitlist.data.type, 'waitlist');
  assert.equal(waitlist.data.count, 2);
  assert.deepEqual(waitlist.data.entries.map((entry) => entry.email), ['zweite@example.de', 'erste@example.de']);

  const wish = await call(env, '/entries?type=wish', { headers: { Authorization: `Bearer ${ADMIN_TOKEN}` } });
  assert.equal(wish.response.status, 200);
  assert.equal(wish.data.count, 1);
  assert.equal(wish.data.entries[0].text, 'Ein Wunsch');
  assert.equal(wish.data.entries[0].category, 'ki');

  const invalidType = await call(env, '/entries?type=other', { headers: { Authorization: `Bearer ${ADMIN_TOKEN}` } });
  assert.equal(invalidType.response.status, 400);
  assert.equal(invalidType.data.code, 'invalid_type');

  const missingSecret = await call({ WAITLIST_KV: env.WAITLIST_KV }, '/entries?type=waitlist', {
    headers: { Authorization: `Bearer ${ADMIN_TOKEN}` },
  });
  assert.equal(missingSecret.response.status, 503);
  assert.equal(missingSecret.data.code, 'admin_not_configured');

  const login = await call(env, '/admin');
  assert.equal(login.response.status, 200);
  assert.match(login.response.headers.get('Content-Type'), /text\/html/);
  assert.match(login.response.headers.get('Content-Security-Policy'), /default-src 'none'/);
  assert.match(login.response.headers.get('Content-Security-Policy'), /frame-ancestors 'none'/);
  assert.match(login.text, /Einträge laden/);
  assert.match(login.text, /type="password"/);
  assert.match(login.text, /\/entries\?type=/);
  assert.equal(login.text.includes(ADMIN_TOKEN), false);
  assert.equal(login.text.includes('zweite@example.de'), false, 'Admin-Hülle enthält keine Einträge');
  assert.equal(login.text.includes('Ein Wunsch'), false, 'Admin-Hülle enthält keine Wünsche');
  assert.equal(buildAdminHtml().includes('localStorage'), false);
  assert.match(buildAdminHtml(), /textContent/);
});

test('Runde 25 Worker: /entries liefert die neuesten Einträge zuerst und beachtet MAX_ENTRIES als Anzeigegrenze', async () => {
  const env = makeEnv({ MAX_ENTRIES: '3' });
  env.WAITLIST_KV.pageSize = 2; // erzwingt mehrere KV-list-Seiten mit Cursor
  const base = Date.parse('2026-12-25T12:00:00.000Z');
  for (let index = 1; index <= 5; index += 1) {
    const result = await withNow(base + index * 1000, () =>
      call(env, '/waitlist', { method: 'POST', origin: ORIGIN, ip: `203.0.113.${index}`, body: { email: `nr${index}@example.de` } }),
    );
    assert.equal(result.response.status, 201);
  }
  const all = await call(env, '/entries?type=waitlist', { headers: { Authorization: `Bearer ${ADMIN_TOKEN}` } });
  assert.equal(all.response.status, 200);
  assert.equal(all.data.total, 5, 'alle Schlüssel seitenweise geladen');
  assert.equal(all.data.limit, 3);
  assert.equal(all.data.truncated, true);
  assert.equal(all.data.count, 3);
  assert.deepEqual(all.data.entries.map((entry) => entry.email), ['nr5@example.de', 'nr4@example.de', 'nr3@example.de'], 'neueste zuerst, nicht die ältesten');
  assert.ok(all.data.entries[0].createdAt > all.data.entries[2].createdAt);
  const one = await call(env, '/entries?type=waitlist&limit=1', { headers: { Authorization: `Bearer ${ADMIN_TOKEN}` } });
  assert.equal(one.data.limit, 1);
  assert.deepEqual(one.data.entries.map((entry) => entry.email), ['nr5@example.de']);
});

test('Runde 25 Worker: fehlende Bindung, kaputter Speicher und Methoden', async () => {
  const noKv = await call({ ADMIN_TOKEN }, '/waitlist', { method: 'POST', origin: ORIGIN, body: { email: 'a@example.de' } });
  assert.equal(noKv.response.status, 503);
  assert.equal(noKv.data.code, 'not_configured');
  const noKvWish = await call({ ADMIN_TOKEN }, '/wish', { method: 'POST', origin: ORIGIN, body: { text: 'Test' } });
  assert.equal(noKvWish.response.status, 503);
  assert.equal(noKvWish.data.code, 'not_configured');

  const broken = makeEnv();
  broken.WAITLIST_KV.failPut = true;
  const storageError = await call(broken, '/waitlist', { method: 'POST', origin: ORIGIN, body: { email: 'a@example.de' } });
  assert.equal(storageError.response.status, 500);
  assert.equal(storageError.data.code, 'storage_error');
  const wishBroken = await call(broken, '/wish', { method: 'POST', origin: ORIGIN, body: { text: 'Test' } });
  assert.equal(wishBroken.response.status, 500);
  assert.equal(wishBroken.data.code, 'storage_error');

  const env = makeEnv();
  const wrongMethod = await call(env, '/waitlist');
  assert.equal(wrongMethod.response.status, 405);
  assert.equal(wrongMethod.data.code, 'method_not_allowed');
  const wrongWish = await call(env, '/wish');
  assert.equal(wrongWish.response.status, 405);
  const wrongHealth = await call(env, '/health', { method: 'POST' });
  assert.equal(wrongHealth.response.status, 405);
  const notFound = await call(env, '/does-not-exist');
  assert.equal(notFound.response.status, 404);
  assert.equal(notFound.data.code, 'not_found');
});

test('Runde 25 Worker: Hilfsfunktionen und keine Geheimnisse im Quelltext', () => {
  assert.equal(cleanText('  a\u0000  b\n\nc  ', 10), 'a b c');
  assert.equal(cleanText('abcdef', 3), 'abc');
  assert.equal(cleanText(null, 5), '');
  for (const email of ['a@example.de', 'vorname.nachname+tag@sub.example.co.uk']) assert.equal(isValidEmail(email), true);
  for (const email of ['', 'abc', 'a@b', 'a@b..de', 'a b@example.de', '.a@example.de']) assert.equal(isValidEmail(email), false);
  assert.deepEqual(parseAllowedOrigins({}), ['https://phil089669.github.io']);
  assert.deepEqual(parseAllowedOrigins({ ALLOWED_ORIGINS: ' https://a.test/ , https://b.test ' }), ['https://a.test', 'https://b.test']);
  assert.equal(timingSafeEqual('abc', 'abc'), true);
  assert.equal(timingSafeEqual('abc', 'abd'), false);
  assert.equal(timingSafeEqual('abc', 'abcd'), false);
  assert.equal(timingSafeEqual('', ''), false);

  const source = read('server/waitlist-worker/worker.js');
  assert.equal(/AIza[0-9A-Za-z_-]{10,}/.test(source), false);
  assert.equal(source.includes(ADMIN_TOKEN), false);
  assert.equal(/console\.(log|info|warn|error|debug)/.test(source), false);
  assert.match(source, /export default/);
  assert.match(source, /RATE_LIMIT_MAX/);
  assert.match(source, /MAX_BODY_BYTES/);

  const toml = read('server/waitlist-worker/wrangler.toml.example');
  assert.match(toml, /WAITLIST_KV/);
  assert.equal(toml.includes('ADMIN_TOKEN ='), false, 'kein Secret in der Vorlage');
  assert.match(toml, /Platzhalter|dein-kv-namespace|ersetzen/i);

  const community = jsonFile('app/public/community.json');
  assert.deepEqual(Object.keys(community), ['waitlistEndpoint']);
  assert.equal(community.waitlistEndpoint, '', 'ohne Eintrag bleibt der ehrliche Weg aktiv');
});

test('Runde 25 README: Cloudflare-Klickanleitung, Adresse und Einträge lesbar', () => {
  const doc = read('server/README.md');
  for (const phrase of [
    /Workers & Pages/,
    /Create Worker/,
    /Edit code/,
    /Workers KV/,
    /WAITLIST_KV/,
    /ADMIN_TOKEN/,
    /ALLOWED_ORIGINS/,
    /community\.json/,
    /waitlistEndpoint/,
    /\/admin/,
    /\/entries\?type=waitlist/,
    /\/health/,
    /Bearer/,
    /nichts\s+gesendet|nichts an einen Server gesendet/i,
    /Ratenbegrenzung/,
    /Größenlimit/,
    /Feldprüfung/,
    /Löschfunktion/,
    /node --test server\/tests\/round25\.test\.mjs/,
  ]) {
    assert.match(doc, phrase);
  }
  assert.equal(doc.includes(ADMIN_TOKEN) && /ADMIN_TOKEN\s*=\s*["'][A-Za-z0-9-]{10,}/.test(doc), false);
  assert.equal(/AIza[0-9A-Za-z_-]{10,}/.test(doc), false);
});

// ---------------------------------------------------------------------------
// App-Client (community.js)
// ---------------------------------------------------------------------------

function fakeResponse(status, data, { ok = status >= 200 && status < 300 } = {}) {
  return {
    ok,
    status,
    async json() {
      if (data instanceof Error) throw data;
      return data;
    },
  };
}

test('Runde 25 Client: Endpunkt-Prüfung und Konfiguration', async () => {
  const base = 'https://phil089669.github.io/daily/app/';
  assert.equal(normalizeCommunityEndpoint('https://x.workers.dev/', base), 'https://x.workers.dev');
  assert.equal(normalizeCommunityEndpoint('https://x.workers.dev/sub/?a=1#b', base), 'https://x.workers.dev/sub');
  assert.equal(normalizeCommunityEndpoint('/daily/app/__mock-worker', base), 'https://phil089669.github.io/daily/app/__mock-worker');
  assert.equal(normalizeCommunityEndpoint('http://127.0.0.1:9999', base), '');
  assert.equal(normalizeCommunityEndpoint('https://user:pass@x.workers.dev', base), '');
  assert.equal(normalizeCommunityEndpoint('javascript:alert(1)', base), '');
  assert.equal(normalizeCommunityEndpoint('', base), '');
  assert.deepEqual(parseCommunityConfig({ waitlistEndpoint: 'https://x.workers.dev/', extra: 1 }, base), {
    waitlistEndpoint: 'https://x.workers.dev',
  });
  assert.deepEqual(parseCommunityConfig(null, base), { waitlistEndpoint: '' });

  for (const email of ['a@example.de', 'vorname.nachname+tag@sub.example.co.uk']) assert.equal(isValidWaitlistEmail(email), true);
  for (const email of ['', 'abc', 'a@b', 'a@b..de', 'a b@example.de', `${'x'.repeat(65)}@example.de`]) assert.equal(isValidWaitlistEmail(email), false);

  resetCommunityConfigCache();
  let calls = 0;
  const fetchOk = async (url) => {
    calls += 1;
    assert.match(String(url), /community\.json$/);
    return fakeResponse(200, { waitlistEndpoint: 'https://worker.example' });
  };
  const cfg = await loadCommunityConfig({ fetchImpl: fetchOk });
  assert.deepEqual(cfg, { ok: true, waitlistEndpoint: 'https://worker.example', error: '' });
  assert.equal(calls, 1);

  const broken = await loadCommunityConfig({ fetchImpl: async () => fakeResponse(200, new Error('bad')) });
  assert.deepEqual(broken, { ok: true, waitlistEndpoint: '', error: '' });
  const offline = await loadCommunityConfig({ fetchImpl: async () => { throw new TypeError('offline'); } });
  assert.deepEqual(offline, { ok: false, waitlistEndpoint: '', error: 'config_unavailable' });
  const httpError = await loadCommunityConfig({ fetchImpl: async () => fakeResponse(404, null) });
  assert.deepEqual(httpError, { ok: false, waitlistEndpoint: '', error: 'config_unavailable' });

  // Cached single read for the app session (default URL, no injected fetch).
  resetCommunityConfigCache();
  const realFetch = globalThis.fetch;
  let globalCalls = 0;
  globalThis.fetch = async () => {
    globalCalls += 1;
    return fakeResponse(200, { waitlistEndpoint: 'https://cache.example' });
  };
  try {
    const c1 = await loadCommunityConfig();
    const c2 = await loadCommunityConfig();
    assert.equal(c1.waitlistEndpoint, 'https://cache.example');
    assert.equal(c2.waitlistEndpoint, 'https://cache.example');
    assert.equal(globalCalls, 1);
    assert.match(String(c1.waitlistEndpoint), /^https:\/\/cache\.example$/);
  } finally {
    globalThis.fetch = realFetch;
    resetCommunityConfigCache();
  }
});

test('Runde 25 Client: Warteliste senden, Duplikat, Fehler und kein stilles Scheitern', async () => {
  const endpoint = 'https://worker.example';
  let calls = [];
  const fetchImpl = async (url, init) => {
    calls.push({ url, init });
    return fakeResponse(201, { ok: true, id: 'wl-1', duplicate: false, message: 'Danke, du stehst auf der Warteliste.' });
  };
  const ok = await submitWaitlist({ email: '  Phil@Example.de ', note: ' Bitte  melden ', endpoint, fetchImpl });
  assert.equal(ok.ok, true);
  assert.equal(ok.status, 201);
  assert.equal(ok.id, 'wl-1');
  assert.equal(ok.duplicate, false);
  assert.equal(calls.length, 1);
  assert.equal(calls[0].url, `${endpoint}/waitlist`);
  assert.equal(calls[0].init.method, 'POST');
  assert.equal(calls[0].init.headers['Content-Type'], 'application/json');
  assert.equal(calls[0].init.credentials, 'omit');
  assert.equal(calls[0].init.cache, 'no-store');
  assert.deepEqual(JSON.parse(calls[0].init.body), { email: 'phil@example.de', note: 'Bitte melden', website: '' });
  assert.ok(calls[0].init.signal, 'Abbruch-Signal für Zeitüberschreitung');

  // A valid 254-character address is not cut at 200 characters like the offline draft.
  const longEmail = `${'a'.repeat(64)}@${'b'.repeat(63)}.${'c'.repeat(63)}.${'d'.repeat(61)}`;
  assert.equal(longEmail.length, 254);
  assert.equal(isValidWaitlistEmail(longEmail), true);
  assert.equal(isValidWaitlistEmail(`${longEmail}x`), false, '255 Zeichen werden abgelehnt');
  assert.equal(isValidWaitlistEmail(longEmail), true, '254 Zeichen sind gültig');
  assert.equal(cleanWaitlistEmail(`  ${longEmail}\u0007  `), longEmail);
  calls = [];
  const longSend = await submitWaitlist({ email: `  ${longEmail} `, endpoint, fetchImpl });
  assert.equal(longSend.ok, true);
  assert.equal(calls.length, 1);
  assert.equal(JSON.parse(calls[0].init.body).email, longEmail);
  assert.equal(JSON.parse(calls[0].init.body).email.length, 254);

  // Invalid email and too-long note never touch the network.
  calls = [];
  const invalid = await submitWaitlist({ email: 'keine-mail', endpoint, fetchImpl });
  assert.equal(invalid.ok, false);
  assert.equal(invalid.code, 'invalid_email');
  assert.match(invalid.error, /nichts gesendet/);
  const longNote = await submitWaitlist({ email: 'a@example.de', note: 'n'.repeat(201), endpoint, fetchImpl });
  assert.equal(longNote.ok, false);
  assert.equal(longNote.code, 'note_too_long');
  const noEndpoint = await submitWaitlist({ email: 'a@example.de', endpoint: '', fetchImpl });
  assert.equal(noEndpoint.ok, false);
  assert.equal(noEndpoint.code, 'not_configured');
  assert.match(noEndpoint.error, /nichts gesendet/);
  assert.equal(calls.length, 0);

  const duplicate = await submitWaitlist({
    email: 'a@example.de',
    endpoint,
    fetchImpl: async () => fakeResponse(200, { ok: true, id: '', duplicate: true, message: 'Diese E-Mail steht schon auf der Warteliste. Du musst nichts weiter tun.' }),
  });
  assert.equal(duplicate.ok, true);
  assert.equal(duplicate.duplicate, true);
  assert.match(duplicate.message, /steht schon auf der Warteliste/);

  const cases = [
    [400, { ok: false, code: 'invalid_email', error: 'Bitte gib eine gültige E-Mail-Adresse ein (z. B. name@beispiel.de). Es wurde nichts gespeichert.' }, 'invalid_email', /nichts gespeichert/],
    [413, { ok: false, code: 'too_large', error: 'Die Anfrage ist zu groß (höchstens 4 KB).' }, 'too_large', /zu groß/],
    [403, { ok: false, code: 'origin_not_allowed', error: 'x' }, 'origin_not_allowed', /nichts gesendet/],
    [404, { ok: false, code: 'not_found', error: 'x' }, 'endpoint_not_found', /nichts gesendet/],
    [429, { ok: false, code: 'rate_limited', error: 'Zu viele Anfragen in kurzer Zeit. Bitte warte ein paar Minuten und versuche es noch einmal. Es wurde nichts gespeichert.' }, 'rate_limited', /Zu viele Anfragen/],
    [503, { ok: false, code: 'not_configured', error: 'Die Warteliste ist noch nicht eingerichtet. Es wurde nichts gespeichert.' }, 'not_configured', /noch nicht eingerichtet/],
    [500, { ok: false, code: 'storage_error', error: 'x' }, 'server_error', /nichts gesendet/],
  ];
  for (const [status, data, code, message] of cases) {
    const result = await submitWaitlist({ email: 'a@example.de', endpoint, fetchImpl: async () => fakeResponse(status, data) });
    assert.equal(result.ok, false, `status ${status}`);
    assert.equal(result.status, status);
    assert.equal(result.code, code, `status ${status}`);
    assert.match(result.error, message, `status ${status}`);
    assert.equal(result.error.includes('a@example.de'), false);
  }

  const network = await submitWaitlist({ email: 'a@example.de', endpoint, fetchImpl: async () => { throw new TypeError('Failed to fetch'); } });
  assert.equal(network.ok, false);
  assert.equal(network.code, 'network');
  assert.match(network.error, /Netz nicht erreichbar/);
  assert.match(network.error, /nichts gesendet/);

  // HTTP 200 but not a clear ok:true (broken proxy / invalid JSON) is never a silent success.
  const notJson = await submitWaitlist({ email: 'a@example.de', endpoint, fetchImpl: async () => fakeResponse(200, new Error('html')) });
  assert.equal(notJson.ok, false);
  assert.equal(notJson.code, 'unexpected_response');
  assert.match(notJson.error, /unklar/);
  const okFalse = await submitWaitlist({ email: 'a@example.de', endpoint, fetchImpl: async () => fakeResponse(200, { ok: false }) });
  assert.equal(okFalse.ok, false);
  const wrongOk = await submitWaitlist({ email: 'a@example.de', endpoint, fetchImpl: async () => fakeResponse(202, { ok: true, id: 'x', message: 'Gespeichert.' }) });
  assert.equal(wrongOk.ok, true);
  assert.equal(wrongOk.status, 202);

  // Timeout aborts and reports the honest network message.
  const abortFetch = (url, init) =>
    new Promise((resolve, reject) => {
      init.signal.addEventListener('abort', () => reject(new Error('aborted')));
    });
  const timeout = await submitWaitlist({ email: 'a@example.de', endpoint, fetchImpl: abortFetch, timeoutMs: 15 });
  assert.equal(timeout.ok, false);
  assert.equal(timeout.code, 'network');

  // interpretResponse directly: ok:true is required for success.
  assert.equal(interpretResponse(fakeResponse(200, { ok: 'yes' }), { ok: 'yes' }).ok, false);
  assert.equal(interpretResponse(null, null).ok, false);
});

test('Runde 25 Client: Wunsch senden mit Prüfung und ehrlichen Fehlern', async () => {
  const endpoint = 'https://worker.example';
  let calls = [];
  const fetchImpl = async (url, init) => {
    calls.push({ url, init });
    return fakeResponse(201, { ok: true, id: 'wish-1', message: 'Danke, dein Wunsch wurde gespeichert.' });
  };
  const ok = await submitWish({ text: '  Wochenübersicht\n für Aufgaben ', category: 'planung', endpoint, fetchImpl });
  assert.equal(ok.ok, true);
  assert.equal(ok.id, 'wish-1');
  assert.equal(calls.length, 1);
  assert.equal(calls[0].url, `${endpoint}/wish`);
  assert.deepEqual(JSON.parse(calls[0].init.body), {
    text: 'Wochenübersicht für Aufgaben',
    category: 'planung',
    website: '',
  });

  const empty = await submitWish({ text: '   ', category: 'planung', endpoint, fetchImpl });
  assert.equal(empty.ok, false);
  assert.equal(empty.code, 'wish_required');
  assert.equal(calls.length, 1);

  const unknownCategory = await submitWish({ text: 'Test', category: 'unbekannt', endpoint, fetchImpl });
  assert.equal(unknownCategory.ok, true);
  assert.equal(JSON.parse(calls[1].init.body).category, 'sonstiges');

  const limited = await submitWish({
    text: 'Test',
    category: 'ki',
    endpoint,
    fetchImpl: async () => fakeResponse(429, { ok: false, code: 'rate_limited', error: 'Zu viele Anfragen in kurzer Zeit. Bitte warte ein paar Minuten und versuche es noch einmal. Es wurde nichts gespeichert.' }),
  });
  assert.equal(limited.ok, false);
  assert.equal(limited.code, 'rate_limited');
  assert.match(limited.error, /nichts gespeichert/);

  const offline = await submitWish({ text: 'Test', category: 'ki', endpoint, fetchImpl: async () => { throw new Error('offline'); } });
  assert.equal(offline.ok, false);
  assert.equal(offline.code, 'network');
  assert.match(offline.error, /Netz nicht erreichbar/);
});

// ---------------------------------------------------------------------------
// Selbsttest KI-Schlüssel
// ---------------------------------------------------------------------------

test('Runde 25 Selbsttest: winzige Anfrage, Schlüssel nur im Header', () => {
  const req = buildSelfTestRequest({ key: GOOD_KEY });
  assert.equal(selfTestDefaultModel(), 'gemini-3.8-flash');
  assert.equal(req.url, 'https://generativelanguage.googleapis.com/v1beta/models/gemini-3.8-flash:generateContent');
  assert.equal(req.url.includes(GOOD_KEY), false);
  assert.equal(req.url.includes('AIza'), false);
  assert.equal(req.init.method, 'POST');
  assert.equal(req.init.headers['x-goog-api-key'], GOOD_KEY);
  const body = JSON.parse(req.init.body);
  assert.equal(body.contents.length, 1);
  assert.equal(body.contents[0].parts[0].text, KEY_SELF_TEST_PROMPT);
  assert.equal(KEY_SELF_TEST_PROMPT, 'Antworte nur mit: ok');
  assert.equal(body.generationConfig.maxOutputTokens, 16);
  assert.equal(body.generationConfig.temperature, 0);
  assert.equal(req.init.body.includes(GOOD_KEY), false);
  assert.equal(JSON.stringify(req.init.headers).includes('Authorization'), false);

  // A hostile model string cannot inject another host or path.
  const weird = buildSelfTestRequest({ key: GOOD_KEY, model: '../../evil?x=1' });
  assert.equal(weird.url.startsWith('https://generativelanguage.googleapis.com/v1beta/models/'), true);
  assert.equal(weird.url.includes('?'), false);
  assert.equal(weird.url.includes('evil?x=1'), false);
  assert.equal(weird.url.includes(GOOD_KEY), false);

  assert.equal(KEY_SELF_TEST_COST_NOTE.includes('genau eine'), true);
  assert.equal(KEY_SELF_TEST_COST_NOTE.includes('Kostenhinweis'), true);
  assert.equal(KEY_SELF_TEST_FREE_KEY_URL, 'https://aistudio.google.com/apikey');
  assert.match(KEY_SELF_TEST_NO_KEY_HELP, /aistudio\.google\.com\/apikey/);
  assert.match(KEY_SELF_TEST_NO_KEY_HELP, /Create API key/);

  assert.equal(classifySelfTestStatus(200), 'works');
  assert.equal(classifySelfTestStatus(201), 'works');
  assert.equal(classifySelfTestStatus(400), 'rejected');
  assert.equal(classifySelfTestStatus(401), 'rejected');
  assert.equal(classifySelfTestStatus(403), 'rejected');
  assert.equal(classifySelfTestStatus(429), 'rate_limit');
  assert.equal(classifySelfTestStatus(500), 'error');
  assert.equal(classifySelfTestStatus(0), 'error');
});

test('Runde 25 Selbsttest: genau ein Aufruf und klare Aussagen, kein Schlüssel in Ergebnissen', async () => {
  let calls = [];
  const makeFetch = (status) => async (url, init) => {
    calls.push({ url, init });
    return {
      status,
      ok: status >= 200 && status < 300,
      async arrayBuffer() {
        return new ArrayBuffer(0);
      },
    };
  };

  calls = [];
  const works = await runKeySelfTest({ key: ` ${GOOD_KEY} `, fetchImpl: makeFetch(200) });
  assert.equal(calls.length, 1);
  assert.equal(works.outcome, 'works');
  assert.equal(works.status, 200);
  assert.match(works.message, /Schlüssel funktioniert/);
  assert.equal(works.message.includes('…4321'), true);
  assert.equal(works.keyEnding, '4321');
  assert.equal(calls[0].url.includes(GOOD_KEY), false);
  assert.equal(calls[0].init.headers['x-goog-api-key'], GOOD_KEY);
  assert.equal(JSON.stringify(works).includes(GOOD_KEY), false);
  assert.equal(JSON.stringify(works).includes('AIzaTESTKEY'), false);

  for (const status of [400, 401, 403]) {
    calls = [];
    const rejected = await runKeySelfTest({ key: GOOD_KEY, fetchImpl: makeFetch(status) });
    assert.equal(calls.length, 1, `status ${status} exactly one request`);
    assert.equal(rejected.outcome, 'rejected');
    assert.match(rejected.message, /Schlüssel wird abgelehnt/);
    assert.equal(rejected.message.includes(GOOD_KEY), false);
    assert.equal(JSON.stringify(rejected).includes(GOOD_KEY), false);
  }

  calls = [];
  const limited = await runKeySelfTest({ key: GOOD_KEY, fetchImpl: makeFetch(429) });
  assert.equal(calls.length, 1);
  assert.equal(limited.outcome, 'rate_limit');
  assert.match(limited.message, /zu viele Aufrufe/);
  assert.equal(JSON.stringify(limited).includes(GOOD_KEY), false);

  calls = [];
  const serverError = await runKeySelfTest({ key: GOOD_KEY, fetchImpl: makeFetch(503) });
  assert.equal(calls.length, 1);
  assert.equal(serverError.outcome, 'error');
  assert.match(serverError.message, /HTTP 503/);
  assert.equal(JSON.stringify(serverError).includes(GOOD_KEY), false);

  calls = [];
  const network = await runKeySelfTest({
    key: GOOD_KEY,
    fetchImpl: async () => {
      calls.push(1);
      throw new TypeError('Failed to fetch');
    },
  });
  assert.equal(calls.length, 1);
  assert.equal(network.outcome, 'network');
  assert.match(network.message, /Netz nicht erreichbar/);
  assert.equal(JSON.stringify(network).includes(GOOD_KEY), false);

  calls = [];
  const timeout = await runKeySelfTest({
    key: GOOD_KEY,
    fetchImpl: (url, init) =>
      new Promise((resolve, reject) => {
        calls.push(1);
        init.signal.addEventListener('abort', () => reject(new Error('aborted')));
      }),
    timeoutMs: 15,
  });
  assert.equal(calls.length, 1);
  assert.equal(timeout.outcome, 'network');
  assert.match(timeout.message, /Netz nicht erreichbar/);

  calls = [];
  const invalidShort = await runKeySelfTest({ key: 'kurz', fetchImpl: makeFetch(200) });
  assert.equal(calls.length, 0, 'kein Aufruf bei ungültigem Schlüssel');
  assert.equal(invalidShort.outcome, 'invalid');
  assert.match(invalidShort.message, /kein KI-Aufruf geschickt/);
  const invalidEmpty = await runKeySelfTest({ key: '   ', fetchImpl: makeFetch(200) });
  assert.equal(invalidEmpty.outcome, 'invalid');
  assert.equal(calls.length, 0);

  // A response whose body would echo the key is never used in a message.
  const echo = await runKeySelfTest({
    key: GOOD_KEY,
    fetchImpl: async () => ({
      status: 401,
      ok: false,
      async arrayBuffer() {
        return new TextEncoder().encode(`{"error":"invalid key ${GOOD_KEY}"}`).buffer;
      },
    }),
  });
  assert.equal(echo.outcome, 'rejected');
  assert.equal(JSON.stringify(echo).includes(GOOD_KEY), false);
});

test('Runde 25 Selbsttest: Speichern nur bei works und nur verschlüsselt', async () => {
  const makeFetch = (status) => async () => ({ status, ok: status >= 200 && status < 300, async arrayBuffer() { return new ArrayBuffer(0); } });

  const rejectedService = {
    async updateSettings() {
      throw new Error('darf nicht aufgerufen werden');
    },
  };
  const rejected = await runAndSaveKeySelfTest({ key: GOOD_KEY, service: rejectedService, fetchImpl: makeFetch(401) });
  assert.equal(rejected.outcome, 'rejected');
  assert.equal(rejected.saved, false);

  const network = await runAndSaveKeySelfTest({
    key: GOOD_KEY,
    service: rejectedService,
    fetchImpl: async () => { throw new TypeError('offline'); },
  });
  assert.equal(network.outcome, 'network');
  assert.equal(network.saved, false);

  let savedPayload = null;
  const fakeService = {
    async updateSettings(body) {
      savedPayload = body;
      return { settings: { keyLast4: '4321' } };
    },
  };
  const works = await runAndSaveKeySelfTest({ key: ` ${GOOD_KEY} `, service: fakeService, fetchImpl: makeFetch(200) });
  assert.equal(works.outcome, 'works');
  assert.equal(works.saved, true);
  assert.deepEqual(savedPayload, { provider: 'gemini', model: 'gemini-3.8-flash', baseUrl: '', key: GOOD_KEY });
  assert.match(works.message, /Schlüssel funktioniert/);
  assert.match(works.message, /„|\?/.test(works.message) ? /gespeichert/ : /gespeichert/);
  assert.match(works.message, /gespeichert/);
  assert.equal(works.message.includes('…4321'), true);
  assert.equal(JSON.stringify(works).includes(GOOD_KEY), false);

  const failingService = {
    async updateSettings() {
      throw new Error('Speicher voll');
    },
  };
  const saveFailed = await runAndSaveKeySelfTest({ key: GOOD_KEY, service: failingService, fetchImpl: makeFetch(200) });
  assert.equal(saveFailed.saved, false);
  assert.equal(saveFailed.outcome, 'save_failed');
  assert.match(saveFailed.message, /nicht verschlüsselt gespeichert/);
  assert.equal(saveFailed.message.includes(GOOD_KEY), false);

  const noService = await runAndSaveKeySelfTest({ key: GOOD_KEY, service: null, fetchImpl: makeFetch(200) });
  assert.equal(noService.saved, false);
  assert.equal(noService.outcome, 'save_failed');

  // Real public service + real AES-GCM vault in memory: only ciphertext reaches storage.
  if (globalThis.crypto?.subtle && typeof globalThis.btoa === 'function') {
    const memory = new Map();
    const storage = {
      getItem(key) { return memory.has(key) ? memory.get(key) : null; },
      setItem(key, value) { memory.set(key, String(value)); },
      removeItem(key) { memory.delete(key); },
    };
    const deviceKey = await crypto.subtle.generateKey({ name: 'AES-GCM', length: 256 }, false, ['encrypt', 'decrypt']);
    const vault = createAiKeyVault({ keyStore: { async getKey() { return deviceKey; } } });
    const service = createPublicBrowserAiService({ storage, vault, fetchImpl: async () => { throw new Error('kein KI-Aufruf erwartet'); } });
    const result = await runAndSaveKeySelfTest({ key: GOOD_KEY, service, fetchImpl: makeFetch(200) });
    assert.equal(result.saved, true);
    assert.equal(result.outcome, 'works');
    const raw = [...memory.values()].join('\n');
    assert.equal(raw.includes(GOOD_KEY), false, 'kein Klartextschlüssel im Speicher');
    assert.equal(raw.includes('AIzaTESTKEY'), false);
    assert.match(raw, /enc:v1\./);
    const state = await service.getState();
    assert.equal(state.settings.keyLast4, '4321');
    assert.equal(JSON.stringify(state).includes(GOOD_KEY), false);
    assert.equal(state.settings.provider, 'gemini');
  }
});

test('Runde 25 Selbsttest: Oberfläche, Datenschutz und ehrliche Texte', () => {
  const card = read('app/src/KeySelfTestCard.jsx');
  for (const marker of [
    'data-key-self-test',
    'data-key-self-test-cost',
    'data-key-self-test-help',
    'data-key-self-test-link',
    'data-key-self-test-input',
    'data-key-self-test-run',
    'data-key-self-test-result',
    'KEY_SELF_TEST_COST_NOTE',
    'KEY_SELF_TEST_FREE_KEY_URL',
    'runAndSaveKeySelfTest',
    'type="password"',
    'autoComplete="off"',
  ]) {
    assert.ok(card.includes(marker), `${marker} fehlt`);
  }
  assert.equal(/console\.(log|info|warn|error|debug)/.test(card), false);
  const logic = read('app/src/aiKeySelfTest.js');
  assert.equal(/console\.(log|info|warn|error|debug)/.test(logic), false);
  assert.equal(/localStorage|sessionStorage|indexedDB/.test(logic), false, 'Selbsttest speichert nicht selbst');
  assert.equal(/api[_-]?key=/.test(logic), false, 'Schlüssel nie in der URL');
  assert.equal(/from\s+['"][^'"]*(backup|sync|wishes)/i.test(logic), false, 'Selbsttest rührt Export/Sync nicht an');
  assert.equal(/localStorage\.setItem|sendBeacon/.test(logic), false);
  const community = read('app/src/community.js');
  assert.equal(/console\.(log|info|warn|error|debug)/.test(community), false);

  const waitlistCard = read('app/src/PaymentWaitlistCard.jsx');
  assert.match(waitlistCard, /cleanWaitlistEmail\(raw\)/, 'Online-Feld nutzt den E-Mail-Reiniger bis 254 Zeichen');
  assert.match(waitlistCard, /online \? WAITLIST_EMAIL_MAX : PAYMENT_WAITLIST_MAX/, 'Zähler richtet sich nach dem Modus');
  assert.equal(/setContact\(cleanWaitlistContact\(/.test(waitlistCard), false, 'Online-Feld wird nicht direkt auf 200 Zeichen gekürzt');

  const settings = read('app/src/PublicSettingsView.jsx');
  assert.match(settings, /KeySelfTestCard/);
  assert.match(settings, /id: 'test', label: 'Selbsttest'/);
  assert.match(settings, /aiTab === 'test' \? <KeySelfTestCard \/> : null/);

  const css = read('app/src/publicPolish.css');
  assert.ok(css.includes('/* Runde 25:'));
  for (const cls of ['.dc-waitlist__notice--error', '.dc-wishes__sent', '.dc-copy-fallback', '.dc-keytest__cost', '.dc-keytest__result--ok', '.dc-keytest__result--error']) {
    assert.ok(css.includes(cls), `${cls} fehlt`);
  }
  assert.ok(css.includes("html[data-design='dayclear'][data-dc-theme='light'] .dc-keytest__cost"));
  assert.ok(css.includes("html[data-design='dayclear'][data-dc-theme='light'] .dc-wishes__sent"));
  assert.equal(css.includes('dc-copy-fallback__hint,\n.dc-copy-fallback__hint'), false, 'kein Selektor ohne Punkt');

  const waitlist = read('app/src/PaymentWaitlistCard.jsx');
  for (const marker of [
    'loadCommunityConfig',
    'submitWaitlist',
    'copyToClipboard',
    'CopySelection',
    'data-waitlist-submit',
    'data-waitlist-error',
    'data-waitlist-config-error',
    'data-waitlist-mode-note',
    'PAYMENT_WAITLIST_RECIPIENT_NOTE',
    'Es wird nichts',
    'keine Empfängeradresse',
  ]) {
    assert.ok(waitlist.includes(marker), `${marker} fehlt in PaymentWaitlistCard`);
  }
  assert.equal(/localStorage|sessionStorage|fetch\(|XMLHttpRequest|sendBeacon/.test(waitlist), false);
  assert.equal(/https?:\/\/[a-z0-9.-]*workers\.dev/.test(waitlist), false, 'keine fest verdrahtete Worker-Adresse');

  const wishes = read('app/src/settings/WishesSection.jsx');
  for (const marker of [
    'loadCommunityConfig',
    'submitWish',
    'markWishSent',
    'copyToClipboard',
    'CopySelection',
    'data-wish-send',
    'data-wish-sent',
    'data-wish-send-error',
    'data-wishes-config-error',
    'data-wishes-offline-note',
    'WISH_SEND_NOTE_ONLINE',
    'WISH_CONFIG_ERROR_NOTE',
    'An Phil senden',
    'Es wird nichts an einen Server gesendet',
  ]) {
    assert.ok(wishes.includes(marker), `${marker} fehlt in WishesSection`);
  }
  assert.equal(/fetch\(/.test(wishes), false);

  const wishesLib = read('app/src/wishes.js');
  assert.match(wishesLib, /export const WISH_SEND_NOTE_ONLINE/);
  assert.match(wishesLib, /export const WISH_PRIVACY_NOTE_ONLINE/);
  assert.match(wishesLib, /export function markWishSent/);
  assert.match(wishesLib, /sentAt/);
  assert.match(wishesLib, /remoteId/);

  const legal = read('app/src/settings/LegalSection.jsx');
  assert.equal(legal.includes('keinen\n              eigenen Server') || legal.includes('keinen eigenen Server'), false, 'alter Satz ohne Worker ist weg');
  assert.match(legal, /Cloudflare-Worker/);
  assert.match(legal, /Warteliste\s+und Wunschkasten sind standardmäßig nicht angeschlossen/);
  assert.match(legal, /ohne dass du selbst etwas an Warteliste\s+oder Wunschkasten\s+sendest/);

  const landing = read('public/start/index.html');
  assert.equal(/keine automatische Warteliste/.test(landing), false);
  assert.match(landing, /Ist die\s+Warteliste angeschlossen, sendet er deine E-Mail direkt an die Warteliste/);
  assert.match(landing, /Mail-Entwurf ohne Empfängeradresse/);
  assert.match(landing, /automatische\s+Benachrichtigung\s+gibt es nicht/);
  assert.match(landing, /Cloudflare-Worker/);
});

test('Runde 25: Wünsche merken sich den Versandstatus und geben ihn nur bei Bedarf aus', async () => {
  const { addWish, markWishSent, removeWish, saveWishes, loadWishes, WISH_STORAGE_KEY } = await import('../../app/src/wishes.js');
  const storage = {
    data: new Map(),
    getItem(key) { return this.data.has(key) ? this.data.get(key) : null; },
    setItem(key, value) { this.data.set(key, String(value)); },
    removeItem(key) { this.data.delete(key); },
  };
  const base = addWish([], { text: 'Wochenübersicht', category: 'planung' });
  assert.equal(base.ok, true);
  const wish = base.wishes[0];
  assert.equal('sentAt' in wish, false);
  assert.equal('remoteId' in wish, false);
  const sent = markWishSent(base.wishes, wish.id, { sentAt: 1790000000000, remoteId: 'remote-1' });
  assert.equal(sent[0].sentAt, 1790000000000);
  assert.equal(sent[0].remoteId, 'remote-1');
  assert.equal(sent[0].text, 'Wochenübersicht');
  assert.equal(sent[0].category, 'planung');
  assert.equal(markWishSent(base.wishes, 'anderer-id', { sentAt: 1 })[0].sentAt, undefined);
  assert.equal(saveWishes(sent, storage), true);
  const loaded = loadWishes(storage);
  assert.equal(loaded[0].sentAt, 1790000000000);
  assert.equal(loaded[0].remoteId, 'remote-1');
  // Damaged or unknown fields are dropped on load, unknown fields never survive.
  storage.setItem(
    WISH_STORAGE_KEY,
    JSON.stringify([{ ...loaded[0], sentAt: 'kaputt', remoteId: 7, unknown: 'x' }]),
  );
  const cleaned = loadWishes(storage);
  assert.equal(cleaned.length, 1);
  assert.deepEqual(cleaned[0], {
    id: loaded[0].id,
    text: loaded[0].text,
    category: loaded[0].category,
    createdAt: loaded[0].createdAt,
  });
  assert.equal('unknown' in cleaned[0], false);
  assert.equal(removeWish(sent, wish.id).length, 0);
});
