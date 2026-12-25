/**
 * Runde 25: Verbindung zu Warteliste und Wunschkasten (optionaler Cloudflare-Worker).
 *
 * The endpoint is public configuration in `community.json` next to the app. With
 * an empty endpoint nothing is sent; the UI keeps the honest copy/mail-draft way.
 * Every send returns a clear result. There is no silent failure and no invented
 * success: an entry only counts as sent after the worker answered ok.
 */
import { cleanWishText, WISH_CATEGORIES, WISH_TEXT_MAX } from './wishes.js';

export const WAITLIST_NOTE_MAX = 200;

function cleanNoteText(value) {
  return String(value ?? '')
    .replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

export const COMMUNITY_CONFIG_FILE = 'community.json';
export const WAITLIST_EMAIL_MAX = 254;

/**
 * Cleans an email typed into the online waitlist field. Strips control
 * characters and trims, but does not cut at 200 characters like the offline
 * mail-draft text: a valid address may be up to 254 characters long.
 */
export function cleanWaitlistEmail(value = '') {
  return String(value ?? '')
    .replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/g, ' ')
    .trim();
}
export const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;
export const COMMUNITY_TIMEOUT_MS = 12000;

export function isValidWaitlistEmail(value) {
  const email = String(value ?? '').trim().toLowerCase();
  if (!email || email.length > WAITLIST_EMAIL_MAX) return false;
  if (!EMAIL_PATTERN.test(email)) return false;
  const [local, domain] = email.split('@');
  if (!local || local.length > 64 || !domain) return false;
  if (local.startsWith('.') || local.endsWith('.') || local.includes('..')) return false;
  if (domain.startsWith('.') || domain.endsWith('.') || domain.includes('..')) return false;
  return true;
}

/**
 * Accepts an https address (Cloudflare Worker) or a same-origin path (for
 * local tests). Everything else is rejected so a wrong config never sends
 * data over an insecure or foreign plain-http address.
 */
export function normalizeCommunityEndpoint(value, baseHref = null) {
  const raw = String(value ?? '').trim();
  if (!raw) return '';
  const base =
    baseHref ||
    (typeof window !== 'undefined' && window.location?.href
      ? window.location.href
      : 'https://phil089669.github.io/daily/app/');
  try {
    const url = new URL(raw, base);
    if (url.username || url.password) return '';
    const sameOrigin = url.origin === new URL(base).origin;
    if (url.protocol !== 'https:' && !sameOrigin) return '';
    if (url.protocol !== 'https:' && url.protocol !== 'http:') return '';
    url.search = '';
    url.hash = '';
    return url.href.replace(/\/+$/, '');
  } catch {
    return '';
  }
}

export function parseCommunityConfig(raw, baseHref = null) {
  const source = raw && typeof raw === 'object' && !Array.isArray(raw) ? raw : {};
  return { waitlistEndpoint: normalizeCommunityEndpoint(source.waitlistEndpoint, baseHref) };
}

let cachedConfig = null;

export function resetCommunityConfigCache() {
  cachedConfig = null;
}

function communityConfigUrl() {
  const base =
    (typeof import.meta !== 'undefined' && import.meta.env && import.meta.env.BASE_URL) || '/';
  const origin =
    typeof window !== 'undefined' && window.location?.origin
      ? window.location.origin
      : 'https://phil089669.github.io';
  return new URL(`${base}${COMMUNITY_CONFIG_FILE}`, `${origin}/`).href;
}

/**
 * Loads community.json once per page session. A missing or broken config is not
 * treated as "configured": the caller gets ok:false and keeps the honest
 * fallback with a visible note that nothing could be checked.
 */
export async function loadCommunityConfig({ fetchImpl = null, url = null, timeoutMs = 8000 } = {}) {
  if (!fetchImpl && !url && cachedConfig) return cachedConfig;
  const doFetch = fetchImpl || ((...args) => globalThis.fetch(...args));
  const controller = typeof AbortController !== 'undefined' ? new AbortController() : null;
  const timer = controller ? setTimeout(() => controller.abort(), timeoutMs) : null;
  let result;
  try {
    const response = await doFetch(url || communityConfigUrl(), {
      method: 'GET',
      cache: 'no-store',
      credentials: 'omit',
      headers: { Accept: 'application/json' },
      ...(controller ? { signal: controller.signal } : {}),
    });
    if (!response || !response.ok) {
      result = { ok: false, waitlistEndpoint: '', error: 'config_unavailable' };
    } else {
      let data;
      try {
        data = await response.json();
      } catch {
        data = null;
      }
      const parsed = parseCommunityConfig(data);
      result = { ok: true, waitlistEndpoint: parsed.waitlistEndpoint, error: '' };
    }
  } catch {
    result = { ok: false, waitlistEndpoint: '', error: 'config_unavailable' };
  } finally {
    if (timer) clearTimeout(timer);
  }
  if (!fetchImpl && !url) cachedConfig = result;
  return result;
}

async function postJson(endpoint, path, body, { fetchImpl = null, timeoutMs = COMMUNITY_TIMEOUT_MS } = {}) {
  const base = normalizeCommunityEndpoint(endpoint);
  if (!base) {
    return { ok: false, code: 'not_configured', status: 0, error: 'Es ist keine Warteliste angeschlossen. Es wurde nichts gesendet.' };
  }
  const doFetch = fetchImpl || ((...args) => globalThis.fetch(...args));
  const controller = typeof AbortController !== 'undefined' ? new AbortController() : null;
  const timer = controller ? setTimeout(() => controller.abort(), timeoutMs) : null;
  try {
    const response = await doFetch(`${base}/${path}`, {
      method: 'POST',
      cache: 'no-store',
      credentials: 'omit',
      headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
      body: JSON.stringify(body),
      ...(controller ? { signal: controller.signal } : {}),
    });
    let data = null;
    try {
      data = await response.json();
    } catch {
      data = null;
    }
    return interpretResponse(response, data);
  } catch {
    return {
      ok: false,
      code: 'network',
      status: 0,
      error:
        'Netz nicht erreichbar oder Zeitüberschreitung. Es wurde nichts gesendet. Prüfe deine Internetverbindung und versuche es noch einmal.',
    };
  } finally {
    if (timer) clearTimeout(timer);
  }
}

function serverMessage(data) {
  const text = data && typeof data.error === 'string' ? data.error.trim() : '';
  return text && text.length <= 300 ? text : '';
}

/** Maps an HTTP response to a clear result; never reports success without ok:true. */
export function interpretResponse(response, data) {
  const status = Number(response?.status) || 0;
  if (response && response.ok && data && data.ok === true) {
    return {
      ok: true,
      status,
      code: '',
      id: typeof data.id === 'string' ? data.id : '',
      duplicate: data.duplicate === true,
      message: typeof data.message === 'string' && data.message.trim() ? data.message.trim().slice(0, 300) : 'Gespeichert.',
    };
  }
  if (status === 429) {
    return {
      ok: false,
      status,
      code: 'rate_limited',
      error:
        serverMessage(data) ||
        'Zu viele Anfragen in kurzer Zeit. Bitte warte ein paar Minuten und versuche es noch einmal. Es wurde nichts gesendet.',
    };
  }
  if (status === 400 || status === 413 || status === 415) {
    return {
      ok: false,
      status,
      code: (data && data.code) || 'invalid',
      error: serverMessage(data) || 'Die Eingabe wurde nicht angenommen. Es wurde nichts gesendet.',
    };
  }
  if (status === 403) {
    return {
      ok: false,
      status,
      code: 'origin_not_allowed',
      error: 'Diese Seite darf nicht an die Warteliste senden. Es wurde nichts gesendet.',
    };
  }
  if (status === 404 || status === 405) {
    return {
      ok: false,
      status,
      code: 'endpoint_not_found',
      error: 'Die Warteliste ist unter dieser Adresse nicht erreichbar (Fehler ' + status + '). Es wurde nichts gesendet.',
    };
  }
  if (status === 503) {
    return {
      ok: false,
      status,
      code: (data && data.code) || 'not_configured',
      error: serverMessage(data) || 'Die Warteliste ist noch nicht eingerichtet. Es wurde nichts gesendet.',
    };
  }
  if (status >= 500) {
    return {
      ok: false,
      status,
      code: 'server_error',
      error: 'Die Warteliste ist gerade nicht erreichbar (Fehler ' + status + '). Es wurde nichts gesendet.',
    };
  }
  return {
    ok: false,
    status,
    code: 'unexpected_response',
    error: 'Die Antwort der Warteliste war unerwartet. Ob dein Eintrag angekommen ist, ist unklar. Bitte versuche es noch einmal oder nutze den Mail-Entwurf.',
  };
}

/** Sends one waitlist email to the configured worker. Validates locally first. */
export async function submitWaitlist({ email, note = '', endpoint, fetchImpl = null, timeoutMs = COMMUNITY_TIMEOUT_MS } = {}) {
  const cleanEmail = cleanWaitlistEmail(email).toLowerCase();
  const cleanNote = cleanNoteText(note);
  if (!isValidWaitlistEmail(cleanEmail)) {
    return {
      ok: false,
      code: 'invalid_email',
      status: 0,
      error: 'Bitte gib eine gültige E-Mail-Adresse ein (z. B. name@beispiel.de). Es wurde nichts gesendet.',
    };
  }
  if (cleanNote.length > WAITLIST_NOTE_MAX) {
    return { ok: false, code: 'note_too_long', status: 0, error: 'Die Nachricht darf höchstens 200 Zeichen lang sein. Es wurde nichts gesendet.' };
  }
  // The honeypot field is always sent empty; the worker ignores filled ones.
  return postJson(endpoint, 'waitlist', { email: cleanEmail, note: cleanNote, website: '' }, { fetchImpl, timeoutMs });
}

/** Sends one wish to the configured worker. Text and category are checked locally first. */
export async function submitWish({ text, category = 'sonstiges', endpoint, fetchImpl = null, timeoutMs = COMMUNITY_TIMEOUT_MS } = {}) {
  const clean = cleanWishText(text);
  const safeCategory = WISH_CATEGORIES.some((entry) => entry.id === category) ? category : 'sonstiges';
  if (!clean) {
    return { ok: false, code: 'wish_required', status: 0, error: 'Bitte schreibe zuerst deinen Wunsch. Es wurde nichts gesendet.' };
  }
  if (clean.length > WISH_TEXT_MAX) {
    return { ok: false, code: 'wish_too_long', status: 0, error: 'Der Wunsch ist zu lang. Es wurde nichts gesendet.' };
  }
  return postJson(endpoint, 'wish', { text: clean, category: safeCategory, website: '' }, { fetchImpl, timeoutMs });
}
