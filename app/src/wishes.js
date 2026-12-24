/**
 * Runde 23: Wunschkasten ohne Server.
 *
 * Wünsche bleiben ausschließlich im localStorage dieses Browsers auf diesem
 * Gerät. Es gibt keine Übertragung an einen Server und keine Aufnahme in
 * Sicherung oder Geräte-Sync. An Phil gehen Wünsche erst, wenn der Nutzer sie
 * selbst kopiert und sendet oder den Mail-Entwurf abschickt.
 */
import { demoIsolatedKey } from './demoMode.js';

export const WISH_STORAGE_KEY = demoIsolatedKey('dayclear.wishes.v1');
export const WISH_TEXT_MAX = 500;
export const WISH_LIST_MAX = 200;
export const WISH_PRIVACY_NOTE =
  'Wünsche bleiben nur in diesem Browser auf diesem Gerät. Es gibt keinen Server und keine automatische Übertragung; Sicherung und Geräte-Sync enthalten sie nicht. An Phil gehen sie erst, wenn du sie selbst kopierst und sendest oder den Mail-Entwurf in deinem Mailprogramm absendest.';

export const WISH_CATEGORIES = Object.freeze([
  Object.freeze({ id: 'lernen', label: 'Lernen & Karten' }),
  Object.freeze({ id: 'planung', label: 'Planung & Kalender' }),
  Object.freeze({ id: 'bedienung', label: 'Bedienung & Aussehen' }),
  Object.freeze({ id: 'ki', label: 'KI & Kosten' }),
  Object.freeze({ id: 'sonstiges', label: 'Sonstiges' }),
]);

export function wishCategoryLabel(id) {
  const match = WISH_CATEGORIES.find((entry) => entry.id === id);
  return match ? match.label : 'Sonstiges';
}

export function cleanWishText(value) {
  return String(value ?? '')
    .replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, WISH_TEXT_MAX);
}

function normalizeWish(raw) {
  if (!raw || typeof raw !== 'object') return null;
  const text = cleanWishText(raw.text);
  if (!text) return null;
  const category = WISH_CATEGORIES.some((entry) => entry.id === raw.category)
    ? raw.category
    : 'sonstiges';
  const createdAt = Number.isFinite(Number(raw.createdAt)) ? Number(raw.createdAt) : Date.now();
  const id = typeof raw.id === 'string' && raw.id ? raw.id.slice(0, 80) : `w-${createdAt}`;
  return { id, text, category, createdAt };
}

function storageOrNull(storage) {
  if (storage) return storage;
  try {
    return typeof window !== 'undefined' ? window.localStorage : null;
  } catch {
    return null;
  }
}

export function loadWishes(storage) {
  const store = storageOrNull(storage);
  if (!store) return [];
  try {
    const raw = store.getItem(WISH_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    const list = Array.isArray(parsed) ? parsed : Array.isArray(parsed?.wishes) ? parsed.wishes : [];
    return list
      .map(normalizeWish)
      .filter(Boolean)
      .slice(0, WISH_LIST_MAX)
      .sort((a, b) => b.createdAt - a.createdAt);
  } catch {
    return [];
  }
}

export function saveWishes(wishes, storage) {
  const store = storageOrNull(storage);
  if (!store) return false;
  try {
    store.setItem(WISH_STORAGE_KEY, JSON.stringify(wishes.slice(0, WISH_LIST_MAX)));
    return true;
  } catch {
    return false;
  }
}

export function addWish(wishes, { text, category } = {}, now = Date.now()) {
  const clean = cleanWishText(text);
  const list = Array.isArray(wishes) ? wishes : [];
  if (!clean) return { ok: false, error: 'Bitte schreibe zuerst deinen Wunsch.', wishes: list };
  if (list.length >= WISH_LIST_MAX) {
    return { ok: false, error: `Es sind höchstens ${WISH_LIST_MAX} Wünsche gespeichert. Bitte entferne zuerst einen alten Wunsch.`, wishes: list };
  }
  const safeCategory = WISH_CATEGORIES.some((entry) => entry.id === category) ? category : 'sonstiges';
  let seq = list.length + 1;
  let id = `w-${now}-${seq}`;
  while (list.some((entry) => entry.id === id)) {
    seq += 1;
    id = `w-${now}-${seq}`;
  }
  const wish = { id, text: clean, category: safeCategory, createdAt: now };
  return { ok: true, error: '', wish, wishes: [wish, ...list] };
}

export function removeWish(wishes, id) {
  return (Array.isArray(wishes) ? wishes : []).filter((wish) => wish.id !== id);
}

export function formatWishForCopy(wish) {
  const text = cleanWishText(wish?.text);
  if (!text) return '';
  return `Dayclear-Wunsch (${wishCategoryLabel(wish?.category)})\n\n${text}`;
}

export function buildWishMailto(wish) {
  const subject = `Dayclear-Wunsch: ${wishCategoryLabel(wish?.category)}`;
  const body = [
    formatWishForCopy(wish),
    '',
    'Gesendet aus dem Wunschkasten von Dayclear.',
    'Bitte Empfänger im Mailprogramm eintragen – Dayclear hat keine Adresse hinterlegt.',
  ].join('\n');
  return `mailto:?subject=${encodeURIComponent(subject)}&body=${encodeURIComponent(body)}`;
}
