/**
 * Dayclear waitlist worker (Cloudflare Workers, free plan).
 *
 * Two small jobs, no accounts, no payment, no secrets in code:
 *   POST /waitlist  { email, note?, website? }  -> stores a waitlist entry
 *   POST /wish      { text, category, website? } -> stores a wish
 *   GET  /health                                -> readiness info without secrets
 *   GET  /entries?type=waitlist|wish            -> admin only (Authorization: Bearer <ADMIN_TOKEN>),
 *                                                  newest entries first, at most MAX_ENTRIES
 *   GET  /admin                                 -> public HTML shell without data or secrets; it asks
 *                                                  for the token and loads /entries with Bearer
 *
 * Spam protection: per-IP rate limit in KV, body size limit, strict field
 * validation, optional honeypot field, only allowed browser origins.
 *
 * Bindings (none of them belong in this file):
 *   WAITLIST_KV      KV namespace for entries and rate counters (required)
 *   ADMIN_TOKEN      secret (Worker "Variables and Secrets") for /entries; /admin only asks for it
 *   ALLOWED_ORIGINS  optional comma-separated list; default https://phil089669.github.io
 * Optional numeric env overrides (for tests): RATE_LIMIT_MAX, RATE_LIMIT_WINDOW_SECONDS,
 * MAX_BODY_BYTES, MAX_ENTRIES.
 *
 * Storage is deliberately plain JSON per entry in KV so Phil can read entries
 * in the Cloudflare dashboard or through /admin.
 */

const DEFAULT_ALLOWED_ORIGINS = 'https://phil089669.github.io';
const WISH_CATEGORIES = ['lernen', 'planung', 'bedienung', 'ki', 'sonstiges'];
const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;
const jsonHeaders = { 'Content-Type': 'application/json; charset=utf-8' };
const baseSecurityHeaders = {
  'Cache-Control': 'no-store',
  'X-Content-Type-Options': 'nosniff',
  'Referrer-Policy': 'no-referrer',
};

function numberEnv(env, name, fallback, min, max) {
  const raw = env && env[name];
  const value = Number(raw);
  if (!Number.isFinite(value)) return fallback;
  return Math.min(max, Math.max(min, Math.floor(value)));
}

function limits(env) {
  return {
    maxBodyBytes: numberEnv(env, 'MAX_BODY_BYTES', 4096, 256, 65536),
    rateMax: numberEnv(env, 'RATE_LIMIT_MAX', 5, 1, 1000),
    rateWindowSeconds: numberEnv(env, 'RATE_LIMIT_WINDOW_SECONDS', 600, 60, 86400),
    maxEntries: numberEnv(env, 'MAX_ENTRIES', 1000, 1, 5000),
    maxEmail: 254,
    maxNote: 200,
    maxWish: 500,
  };
}

/** Removes control characters, collapses whitespace, trims and cuts to max. */
export function cleanText(value, max) {
  return String(value ?? '')
    .replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, max);
}

export function isValidEmail(value) {
  const email = String(value ?? '').trim().toLowerCase();
  if (!email || email.length > 254) return false;
  if (!EMAIL_PATTERN.test(email)) return false;
  const [local, domain] = email.split('@');
  if (!local || local.length > 64 || !domain) return false;
  if (local.startsWith('.') || local.endsWith('.') || local.includes('..')) return false;
  if (domain.startsWith('.') || domain.endsWith('.') || domain.includes('..')) return false;
  return true;
}

export function parseAllowedOrigins(env) {
  const raw = env && typeof env.ALLOWED_ORIGINS === 'string' && env.ALLOWED_ORIGINS.trim()
    ? env.ALLOWED_ORIGINS
    : DEFAULT_ALLOWED_ORIGINS;
  return raw
    .split(',')
    .map((entry) => entry.trim().replace(/\/+$/, ''))
    .filter(Boolean);
}

function originAllowed(origin, env) {
  if (!origin) return true;
  return parseAllowedOrigins(env).includes(origin.replace(/\/+$/, ''));
}

function corsHeaders(origin, env) {
  if (!origin || !originAllowed(origin, env)) return {};
  return {
    'Access-Control-Allow-Origin': origin,
    'Access-Control-Allow-Methods': 'POST, GET, OPTIONS',
    'Access-Control-Allow-Headers': 'Content-Type, Authorization',
    'Access-Control-Max-Age': '86400',
    Vary: 'Origin',
  };
}

function json(data, status = 200, headers = {}) {
  return new Response(JSON.stringify(data), {
    status,
    headers: { ...baseSecurityHeaders, ...jsonHeaders, ...headers },
  });
}

function fail(status, code, error, headers = {}) {
  return json({ ok: false, code, error }, status, headers);
}

async function sha256Hex(value) {
  const bytes = new TextEncoder().encode(String(value));
  const digest = await crypto.subtle.digest('SHA-256', bytes);
  return [...new Uint8Array(digest)].map((byte) => byte.toString(16).padStart(2, '0')).join('');
}

/** Constant-time string comparison for the admin token. */
export function timingSafeEqual(a, b) {
  const left = String(a ?? '');
  const right = String(b ?? '');
  let diff = left.length ^ right.length;
  const length = Math.max(left.length, right.length);
  for (let index = 0; index < length; index += 1) {
    diff |= (left.charCodeAt(index) || 0) ^ (right.charCodeAt(index) || 0);
  }
  return diff === 0 && left.length > 0;
}

async function readJsonBody(request, maxBytes) {
  const type = String(request.headers.get('Content-Type') || '').toLowerCase();
  if (!type.includes('application/json')) {
    return { ok: false, status: 415, code: 'unsupported_media_type', error: 'Bitte sende die Anfrage als JSON.' };
  }
  const declared = Number(request.headers.get('Content-Length'));
  if (Number.isFinite(declared) && declared > maxBytes) {
    return { ok: false, status: 413, code: 'too_large', error: 'Die Anfrage ist zu groß (höchstens 4 KB).' };
  }
  let text = '';
  try {
    text = await request.text();
  } catch {
    return { ok: false, status: 400, code: 'invalid_body', error: 'Die Anfrage konnte nicht gelesen werden.' };
  }
  if (new TextEncoder().encode(text).length > maxBytes) {
    return { ok: false, status: 413, code: 'too_large', error: 'Die Anfrage ist zu groß (höchstens 4 KB).' };
  }
  let data;
  try {
    data = JSON.parse(text);
  } catch {
    return { ok: false, status: 400, code: 'invalid_json', error: 'Die Anfrage enthält kein gültiges JSON.' };
  }
  if (!data || typeof data !== 'object' || Array.isArray(data)) {
    return { ok: false, status: 400, code: 'invalid_body', error: 'Die Anfrage muss ein JSON-Objekt sein.' };
  }
  return { ok: true, data };
}

function kvOrNull(env) {
  return env && env.WAITLIST_KV && typeof env.WAITLIST_KV.get === 'function' ? env.WAITLIST_KV : null;
}

/** Fixed-window rate limit per IP hash, endpoint and window; returns null if allowed. */
async function checkRateLimit(request, env, route, now) {
  const kv = kvOrNull(env);
  if (!kv) return null;
  const { rateMax, rateWindowSeconds } = limits(env);
  const ip = request.headers.get('CF-Connecting-IP') || 'unknown';
  const ipHash = (await sha256Hex(`${route}|${ip}`)).slice(0, 24);
  const bucket = Math.floor(now / 1000 / rateWindowSeconds);
  const key = `rl:${route}:${ipHash}:${bucket}`;
  let count = 0;
  try {
    const raw = await kv.get(key);
    count = Math.max(0, Math.floor(Number(raw) || 0));
  } catch {
    count = 0;
  }
  if (count >= rateMax) {
    const retryAfter = Math.max(1, rateWindowSeconds - (Math.floor(now / 1000) % rateWindowSeconds));
    return { retryAfter, code: 'rate_limited', error: 'Zu viele Anfragen in kurzer Zeit. Bitte warte ein paar Minuten und versuche es noch einmal. Es wurde nichts gespeichert.' };
  }
  try {
    await kv.put(key, String(count + 1), { expirationTtl: rateWindowSeconds });
  } catch {
    // A failed counter must not open an unlimited path silently; allow this
    // request but do not fake a stored rate limit. Storage errors surface below.
  }
  return null;
}

function paddedTimestamp(now) {
  return String(Math.max(0, Math.floor(now))).padStart(14, '0');
}

function entryKey(prefix, now, id) {
  return `${prefix}:${paddedTimestamp(now)}:${id}`;
}

function isoNow(now) {
  return new Date(now).toISOString();
}

async function handleWaitlist(request, env, now) {
  const kv = kvOrNull(env);
  if (!kv) {
    return fail(503, 'not_configured', 'Die Warteliste ist noch nicht eingerichtet. Es wurde nichts gespeichert.');
  }
  const { maxBodyBytes, maxEmail, maxNote } = limits(env);
  const parsed = await readJsonBody(request, maxBodyBytes);
  if (!parsed.ok) return fail(parsed.status, parsed.code, parsed.error);
  const body = parsed.data;

  // Honeypot: bots that fill "website" get a harmless success, nothing is stored.
  if (typeof body.website === 'string' && body.website.trim()) {
    return json({ ok: true, id: '', duplicate: false, message: 'Danke, du stehst auf der Warteliste.' }, 200);
  }

  const email = cleanText(body.email, maxEmail + 1).toLowerCase();
  if (!email) return fail(400, 'email_required', 'Bitte gib zuerst deine E-Mail-Adresse ein. Es wurde nichts gespeichert.');
  if (email.length > maxEmail || !isValidEmail(email)) {
    return fail(400, 'invalid_email', 'Bitte gib eine gültige E-Mail-Adresse ein (z. B. name@beispiel.de). Es wurde nichts gespeichert.');
  }
  const note = cleanText(body.note, maxNote + 1);
  if (note.length > maxNote) {
    return fail(400, 'note_too_long', `Die Nachricht darf höchstens ${maxNote} Zeichen lang sein. Es wurde nichts gespeichert.`);
  }

  const emailHash = await sha256Hex(`email:${email}`);
  const emailKey = `email:${emailHash}`;
  try {
    const existing = await kv.get(emailKey);
    if (existing) {
      return json({ ok: true, id: '', duplicate: true, message: 'Diese E-Mail steht schon auf der Warteliste. Du musst nichts weiter tun.' }, 200);
    }
    const id = crypto.randomUUID();
    const createdAt = isoNow(now);
    const entry = { id, email, note, createdAt };
    await kv.put(entryKey('waitlist', now, id), JSON.stringify(entry));
    await kv.put(emailKey, JSON.stringify({ createdAt }));
    return json({ ok: true, id, duplicate: false, message: 'Danke, du stehst auf der Warteliste.' }, 201);
  } catch {
    return fail(500, 'storage_error', 'Die Warteliste konnte gerade nicht gespeichert werden. Bitte versuche es später noch einmal. Es wurde nichts gespeichert.');
  }
}

async function handleWish(request, env, now) {
  const kv = kvOrNull(env);
  if (!kv) {
    return fail(503, 'not_configured', 'Der Wunschkasten ist noch nicht eingerichtet. Es wurde nichts gespeichert.');
  }
  const { maxBodyBytes, maxWish } = limits(env);
  const parsed = await readJsonBody(request, maxBodyBytes);
  if (!parsed.ok) return fail(parsed.status, parsed.code, parsed.error);
  const body = parsed.data;

  if (typeof body.website === 'string' && body.website.trim()) {
    return json({ ok: true, id: '', message: 'Danke, dein Wunsch wurde gespeichert.' }, 200);
  }

  const text = cleanText(body.text, maxWish + 1);
  if (!text) return fail(400, 'wish_required', 'Bitte schreibe zuerst deinen Wunsch. Es wurde nichts gespeichert.');
  if (text.length > maxWish) {
    return fail(400, 'wish_too_long', `Der Wunsch darf höchstens ${maxWish} Zeichen lang sein. Es wurde nichts gespeichert.`);
  }
  const category = cleanText(body.category, 40) || 'sonstiges';
  if (!WISH_CATEGORIES.includes(category)) {
    return fail(400, 'invalid_category', 'Die Kategorie wurde nicht erkannt. Es wurde nichts gespeichert.');
  }

  try {
    const id = crypto.randomUUID();
    const createdAt = isoNow(now);
    const entry = { id, text, category, createdAt };
    await kv.put(entryKey('wish', now, id), JSON.stringify(entry));
    return json({ ok: true, id, message: 'Danke, dein Wunsch wurde gespeichert.' }, 201);
  } catch {
    return fail(500, 'storage_error', 'Der Wunsch konnte gerade nicht gespeichert werden. Bitte versuche es später noch einmal. Es wurde nichts gespeichert.');
  }
}

function adminTokenFrom(request) {
  const header = request.headers.get('Authorization') || '';
  if (!header.toLowerCase().startsWith('bearer ')) return '';
  return header.slice(7).trim();
}

async function handleEntries(request, env, url) {
  if (!env || !env.ADMIN_TOKEN) {
    return fail(503, 'admin_not_configured', 'Für die Einträge ist kein Admin-Token gesetzt. Lege in Cloudflare das Secret ADMIN_TOKEN an.');
  }
  const token = adminTokenFrom(request);
  if (!token || !timingSafeEqual(token, env.ADMIN_TOKEN)) {
    return fail(401, 'unauthorized', 'Admin-Token fehlt oder ist falsch.');
  }
  const kv = kvOrNull(env);
  if (!kv) return fail(503, 'not_configured', 'Die Warteliste ist noch nicht eingerichtet.');
  const type = url.searchParams.get('type') || 'waitlist';
  if (type !== 'waitlist' && type !== 'wish') {
    return fail(400, 'invalid_type', 'Bitte type=waitlist oder type=wish angeben.');
  }
  const { maxEntries } = limits(env);
  const requested = Number(url.searchParams.get('limit'));
  const limit = Number.isFinite(requested) && requested > 0 ? Math.min(maxEntries, Math.floor(requested)) : maxEntries;
  let allKeys = [];
  try {
    // Workers KV lists at most 1000 keys per call and returns them oldest first.
    // Page through every key so newer entries are not hidden behind MAX_ENTRIES.
    let cursor;
    let pages = 0;
    do {
      const listed = cursor
        ? await kv.list({ prefix: `${type}:`, cursor })
        : await kv.list({ prefix: `${type}:` });
      const batch = Array.isArray(listed?.keys) ? listed.keys : [];
      allKeys.push(...batch);
      if (listed?.list_complete || !listed?.cursor) break;
      cursor = listed.cursor;
      pages += 1;
    } while (pages < 100);
  } catch {
    return fail(500, 'storage_error', 'Die Einträge konnten nicht gelesen werden.');
  }
  // Keys start with a zero-padded timestamp, so descending key order is newest first.
  allKeys.sort((a, b) => String(b.name).localeCompare(String(a.name)));
  const selected = allKeys.slice(0, limit);
  const entries = [];
  for (const key of selected) {
    try {
      const raw = await kv.get(key.name);
      if (!raw) continue;
      const entry = JSON.parse(raw);
      if (entry && typeof entry === 'object') entries.push(entry);
    } catch {
      // Skip a damaged entry instead of failing the whole list.
    }
  }
  entries.sort((a, b) => String(b.createdAt || '').localeCompare(String(a.createdAt || '')));
  return json({
    ok: true,
    type,
    count: entries.length,
    total: allKeys.length,
    limit,
    truncated: allKeys.length > limit,
    entries,
  });
}

export function buildAdminHtml() {
  return `<!doctype html>
<html lang="de">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>Dayclear – Warteliste und Wünsche</title>
<style>
  body { font-family: system-ui, -apple-system, 'Segoe UI', Arial, sans-serif; margin: 0; padding: 24px; background: #f6f5f1; color: #1b1e23; }
  main { max-width: 860px; margin: 0 auto; }
  h1 { font-size: 24px; margin: 0 0 8px; }
  p { line-height: 1.5; }
  form { display: flex; flex-wrap: wrap; gap: 8px; margin: 16px 0; }
  input { flex: 1 1 260px; min-height: 42px; padding: 8px 10px; border: 1px solid #a9a69d; border-radius: 8px; font: inherit; }
  button { min-height: 42px; padding: 8px 16px; border: 0; border-radius: 8px; background: #1b1e23; color: #fff; font: inherit; cursor: pointer; }
  button.secondary { background: #e6e3da; color: #1b1e23; }
  section { margin-top: 24px; background: #fff; border: 1px solid #d7d3c8; border-radius: 12px; padding: 16px; }
  h2 { font-size: 18px; margin: 0 0 8px; }
  ul { list-style: none; padding: 0; margin: 0; }
  li { padding: 10px 0; border-top: 1px solid #e6e3da; }
  li:first-child { border-top: 0; }
  .meta { color: #4b5563; font-size: 13px; }
  .text { white-space: pre-wrap; overflow-wrap: anywhere; }
  .status { min-height: 22px; font-weight: 600; }
  .status.error { color: #9b1c1c; }
</style>
</head>
<body>
<main>
  <h1>Dayclear – Warteliste und Wünsche</h1>
  <p>Diese Seite fragt dein Admin-Token ab und zeigt die gespeicherten Einträge. Das Token bleibt nur in diesem Tab und wird nirgendwo gespeichert.</p>
  <form id="login">
    <input id="token" type="password" autocomplete="off" placeholder="Admin-Token" aria-label="Admin-Token" required>
    <button type="submit">Einträge laden</button>
    <button type="button" class="secondary" id="clear">Token vergessen</button>
  </form>
  <p class="status" id="status" role="status"></p>
  <section>
    <h2>Warteliste (<span id="waitlist-count">0</span>)</h2>
    <ul id="waitlist"></ul>
  </section>
  <section>
    <h2>Wünsche (<span id="wish-count">0</span>)</h2>
    <ul id="wish"></ul>
  </section>
</main>
<script>
(function () {
  var tokenInput = document.getElementById('token');
  var statusEl = document.getElementById('status');
  var form = document.getElementById('login');
  function setStatus(text, isError) {
    statusEl.textContent = text;
    statusEl.className = isError ? 'status error' : 'status';
  }
  function formatDate(value) {
    var date = new Date(value);
    if (isNaN(date.getTime())) return String(value || '');
    return date.toLocaleString('de-DE');
  }
  function render(type, entries) {
    var list = document.getElementById(type);
    var count = document.getElementById(type + '-count');
    list.textContent = '';
    count.textContent = String(entries.length);
    if (!entries.length) {
      var empty = document.createElement('li');
      empty.className = 'meta';
      empty.textContent = 'Noch keine Einträge.';
      list.appendChild(empty);
      return;
    }
    entries.forEach(function (entry) {
      var li = document.createElement('li');
      var meta = document.createElement('div');
      meta.className = 'meta';
      meta.textContent = formatDate(entry.createdAt) + (entry.category ? ' · ' + entry.category : '');
      var text = document.createElement('div');
      text.className = 'text';
      text.textContent = type === 'waitlist'
        ? (entry.email + (entry.note ? '\\nNachricht: ' + entry.note : ''))
        : entry.text;
      li.appendChild(meta);
      li.appendChild(text);
      list.appendChild(li);
    });
  }
  async function load() {
    var token = tokenInput.value.trim();
    if (!token) { setStatus('Bitte gib das Admin-Token ein.', true); return; }
    setStatus('Lade Einträge …', false);
    try {
      var results = await Promise.all(['waitlist', 'wish'].map(function (type) {
        return fetch('/entries?type=' + type, { headers: { Authorization: 'Bearer ' + token }, cache: 'no-store' });
      }));
      if (results.some(function (r) { return r.status === 401; })) {
        setStatus('Das Admin-Token ist falsch.', true);
        return;
      }
      if (results.some(function (r) { return !r.ok; })) {
        setStatus('Die Einträge konnten nicht geladen werden (HTTP-Fehler).', true);
        return;
      }
      var data = await Promise.all(results.map(function (r) { return r.json(); }));
      render('waitlist', Array.isArray(data[0].entries) ? data[0].entries : []);
      render('wish', Array.isArray(data[1].entries) ? data[1].entries : []);
      setStatus('Geladen.', false);
    } catch (error) {
      setStatus('Netz nicht erreichbar. Bitte prüfe die Verbindung und versuche es noch einmal.', true);
    }
  }
  form.addEventListener('submit', function (event) { event.preventDefault(); load(); });
  document.getElementById('clear').addEventListener('click', function () {
    tokenInput.value = '';
    render('waitlist', []);
    render('wish', []);
    setStatus('Token vergessen.', false);
    tokenInput.focus();
  });
})();
</script>
</body>
</html>`;
}

function handleAdmin() {
  return new Response(buildAdminHtml(), {
    status: 200,
    headers: {
      ...baseSecurityHeaders,
      'Content-Type': 'text/html; charset=utf-8',
      'Content-Security-Policy':
        "default-src 'none'; style-src 'unsafe-inline'; script-src 'unsafe-inline'; connect-src 'self'; base-uri 'none'; form-action 'none'; frame-ancestors 'none'",
    },
  });
}

function handleOptions(request, env) {
  const origin = request.headers.get('Origin') || '';
  if (origin && !originAllowed(origin, env)) {
    return new Response(null, { status: 403, headers: baseSecurityHeaders });
  }
  return new Response(null, { status: 204, headers: { ...baseSecurityHeaders, ...corsHeaders(origin, env) } });
}

export default {
  async fetch(request, env = {}) {
    const url = new URL(request.url);
    const now = Date.now();
    const origin = request.headers.get('Origin') || '';
    if (origin && !originAllowed(origin, env)) {
      return fail(403, 'origin_not_allowed', 'Diese Seite darf nicht an die Warteliste senden. Es wurde nichts gesendet.');
    }
    const cors = corsHeaders(origin, env);
    if (request.method === 'OPTIONS') return handleOptions(request, env);

    try {
      if (url.pathname === '/health') {
        if (request.method !== 'GET') return fail(405, 'method_not_allowed', 'Bitte GET verwenden.', { ...cors, Allow: 'GET' });
        return json({ ok: true, service: 'dayclear-waitlist', time: isoNow(now), kv: Boolean(kvOrNull(env)) }, 200, cors);
      }
      if (url.pathname === '/admin') {
        if (request.method !== 'GET') return fail(405, 'method_not_allowed', 'Bitte GET verwenden.', { ...cors, Allow: 'GET' });
        return handleAdmin();
      }
      if (url.pathname === '/entries') {
        if (request.method !== 'GET') return fail(405, 'method_not_allowed', 'Bitte GET verwenden.', { ...cors, Allow: 'GET' });
        return handleEntries(request, env, url);
      }
      if (url.pathname === '/waitlist' || url.pathname === '/wish') {
        if (request.method !== 'POST') return fail(405, 'method_not_allowed', 'Bitte POST verwenden.', { ...cors, Allow: 'POST, OPTIONS' });
        const route = url.pathname === '/waitlist' ? 'waitlist' : 'wish';
        const limited = await checkRateLimit(request, env, route, now);
        if (limited) {
          return fail(429, limited.code, limited.error, { ...cors, 'Retry-After': String(limited.retryAfter) });
        }
        const response = route === 'waitlist' ? await handleWaitlist(request, env, now) : await handleWish(request, env, now);
        const headers = new Headers(response.headers);
        for (const [name, value] of Object.entries(cors)) headers.set(name, value);
        return new Response(response.body, { status: response.status, headers });
      }
      return fail(404, 'not_found', 'Diese Adresse gibt es nicht.');
    } catch {
      return fail(500, 'server_error', 'Auf dem Server ist ein Fehler passiert. Es wurde nichts gespeichert. Bitte versuche es später noch einmal.');
    }
  },
};
