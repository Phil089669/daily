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
export const WISH_EXPORT_PREFIX = 'dayclear-wuensche';
export const WISH_MAIL_MAX_CHARS = 5000;
export const WISH_SEND_NOTE =
  'Dayclear hat keine hinterlegte Empfängeradresse und keinen Server. Kopiere die Liste, exportiere sie als Datei oder öffne einen Mail-Entwurf; senden musst du selbst, nachdem du im Mailprogramm eine Empfängeradresse eingetragen hast.';
export const WISH_PRIVACY_NOTE =
  'Wünsche bleiben nur in diesem Browser auf diesem Gerät. Es gibt keinen Server und keine automatische Übertragung; Sicherung und Geräte-Sync enthalten sie nicht. An Phil gehen sie erst, wenn du sie selbst kopierst, als Datei weitergibst und sendest oder den Mail-Entwurf in deinem Mailprogramm absendest.';

/** Runde 25: ehrliche Hinweise, wenn der Cloudflare-Worker angeschlossen ist. */
export const WISH_PRIVACY_NOTE_ONLINE =
  'Wünsche bleiben zuerst nur in diesem Browser auf diesem Gerät. Erst wenn du „An Phil senden“ wählst, gehen Text, Kategorie und Zeitpunkt an den Cloudflare-Worker von Phil und werden dort gespeichert. Sicherung und Geräte-Sync enthalten die Wünsche nicht; Kopieren, Export und Mail-Entwurf senden nichts.';
export const WISH_SEND_NOTE_ONLINE =
  'Die Übergabe läuft über den Cloudflare-Worker von Phil. „An Phil senden“ überträgt Text, Kategorie und Zeitpunkt und zeigt dir danach, ob es geklappt hat. Nichts wird automatisch gesendet; Kopieren, Export und Mail-Entwurf bleiben als Ersatzweg.';
export const WISH_CONFIG_ERROR_NOTE =
  'Die Verbindung zum Wunschkasten konnte nicht geprüft werden (z. B. offline). Es wird nichts gesendet; nutze Kopieren, Export oder Mail-Entwurf.';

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
  const sentAt = Number.isFinite(Number(raw.sentAt)) && Number(raw.sentAt) > 0 ? Number(raw.sentAt) : 0;
  const remoteId = typeof raw.remoteId === 'string' ? raw.remoteId.slice(0, 80) : '';
  return {
    id,
    text,
    category,
    createdAt,
    ...(sentAt ? { sentAt } : {}),
    ...(remoteId ? { remoteId } : {}),
  };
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

/** Runde 25: merkt lokal, dass genau dieser Wunsch erfolgreich an den Worker ging. */
export function markWishSent(wishes, id, { sentAt = Date.now(), remoteId = '' } = {}) {
  const time = Number.isFinite(Number(sentAt)) && Number(sentAt) > 0 ? Number(sentAt) : Date.now();
  return (Array.isArray(wishes) ? wishes : []).map((wish) =>
    wish && wish.id === id
      ? {
          ...wish,
          sentAt: time,
          ...(typeof remoteId === 'string' && remoteId ? { remoteId: remoteId.slice(0, 80) } : {}),
        }
      : wish,
  );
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

export function formatWishDate(value) {
  const date = new Date(Number(value));
  if (Number.isNaN(date.getTime())) return 'ohne Datum';
  const pad = (part) => String(part).padStart(2, '0');
  return `${pad(date.getDate())}.${pad(date.getMonth() + 1)}.${date.getFullYear()}`;
}

/** Plain-text file with all saved wishes; nothing is uploaded. */
export function buildWishListText(wishes, now = new Date()) {
  const list = (Array.isArray(wishes) ? wishes : [])
    .map(normalizeWish)
    .filter(Boolean);
  const lines = [
    'Dayclear-Wunschliste',
    `Stand: ${formatWishDate(now.getTime ? now.getTime() : now)}`,
    `Wünsche: ${list.length}`,
    '',
  ];
  if (!list.length) {
    lines.push('Noch keine Wünsche gespeichert.', '');
  } else {
    list.forEach((wish, index) => {
      lines.push(`${index + 1}. ${wishCategoryLabel(wish.category)} · ${formatWishDate(wish.createdAt)}`);
      lines.push(wish.text);
      lines.push('');
    });
  }
  lines.push(
    'So kommt die Liste zu Phil: Empfängeradresse im Mailprogramm eintragen und den Text oder die Datei selbst senden.',
    'Dayclear hat keine hinterlegte Adresse und keinen Server. Diese Datei bleibt auf diesem Gerät, bis du sie selbst weitergibst.',
  );
  return lines.join('\n');
}

/**
 * Prepared mail draft for all wishes, without a recipient address. Long lists
 * are shortened so the mailto link stays usable; the export file has all.
 */
export function buildWishListMailto(wishes, { maxChars = WISH_MAIL_MAX_CHARS } = {}) {
  const list = (Array.isArray(wishes) ? wishes : [])
    .map(normalizeWish)
    .filter(Boolean);
  const header = 'Hallo Phil,\n\nhier sind meine Wünsche für Dayclear:\n';
  const footer =
    '\nGesendet aus dem Wunschkasten von Dayclear.\nBitte Empfänger im Mailprogramm eintragen – Dayclear hat keine Adresse hinterlegt.';
  const blocks = list.map(
    (wish, index) =>
      `${index + 1}. ${wishCategoryLabel(wish.category)} · ${formatWishDate(wish.createdAt)}\n${wish.text}`,
  );
  const full = `${header}\n${blocks.join('\n\n')}${footer}`;
  let body = full;
  let truncated = false;
  let included = blocks.length;
  const safeMax = Math.max(400, Number(maxChars) || WISH_MAIL_MAX_CHARS);
  if (full.length > safeMax) {
    truncated = true;
    const kept = [];
    let used = 0;
    const room = safeMax - header.length - footer.length - 140;
    for (const block of blocks) {
      if (used + block.length > room) break;
      kept.push(block);
      used += block.length + 2;
    }
    included = kept.length;
    const omitted = list.length - included;
    body = `${header}\n${kept.join('\n\n')}\n\n… gekürzt: ${omitted} weitere ${
      omitted === 1 ? 'Wunsch steht' : 'Wünsche stehen'
    } in der exportierten Datei.${footer}`;
  }
  return {
    href: `mailto:?subject=${encodeURIComponent('Dayclear-Wünsche')}&body=${encodeURIComponent(body)}`,
    body,
    truncated,
    included,
    total: list.length,
  };
}
