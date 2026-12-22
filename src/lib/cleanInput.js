/**
 * Single input filter for the public Dayclear app ("Emoji Smuggling" guard).
 *
 * Every user-entered or pasted text goes through this module before it is
 * saved and before it is sent to an AI provider. The filter removes exactly:
 *
 * - Unicode tag characters U+E0000 to U+E007F (invisible tag smuggling)
 * - zero-width characters U+200B to U+200D, U+2060 and U+FEFF
 * - bidi controls U+202A to U+202E and U+2066 to U+2069
 * - all other control characters (U+0000 to U+001F, U+007F to U+009F)
 *   except newline (U+000A) and tab (U+0009). CRLF and CR become LF first,
 *   so line breaks from Windows stay line breaks.
 * - variation selectors U+FE00 to U+FE0F and U+E0100 to U+E01EF only when
 *   they are unusual: at the start, after whitespace or normal letters,
 *   digits or punctuation, or more than one directly after the same visible
 *   character. One BMP selector after an emoji/symbol base (or a keycap
 *   base before U+20E3) and one supplementary selector after a CJK base
 *   stay, so normal emojis such as ❤️ and 1️⃣ keep their look.
 *
 * Note: U+200D (zero-width joiner) is in the required zero-width set and is
 * therefore removed. The visible emoji characters of a ZWJ sequence stay.
 *
 * Plain text, umlauts, punctuation, normal emoji characters and line breaks
 * are otherwise returned unchanged. The module is pure; the optional notice
 * events let the public app show its friendly, non-blocking hint.
 */

export const INVISIBLE_INPUT_NOTICE = 'Ein paar unsichtbare Zeichen wurden entfernt.';
export const INPUT_CLEANED_STORAGE_KEY = 'dayclear.input-cleaned.v1';

// One documented set so tests and the documentation match the code.
export const REMOVED_INVISIBLE_PATTERN =
  /[\u{E0000}-\u{E007F}\u{200B}-\u{200D}\u{2060}\u{FEFF}\u{202A}-\u{202E}\u{2066}-\u{2069}\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F-\u009F]/gu;

function variationSelectorKind(char) {
  const code = char.codePointAt(0);
  if (code >= 0xfe00 && code <= 0xfe0f) return 'bmp';
  if (code >= 0xe0100 && code <= 0xe01ef) return 'supplementary';
  return '';
}

function isCjkBase(char) {
  if (!char) return false;
  const code = char.codePointAt(0);
  return (code >= 0x3400 && code <= 0x9fff) || (code >= 0x20000 && code <= 0x2fa1f);
}

function isBmpSelectorBase(base, next) {
  if (!base) return false;
  const code = base.codePointAt(0);
  if ((base === '#' || base === '*' || (base >= '0' && base <= '9')) && next === '\u20E3') {
    return true;
  }
  if (code >= 0x1f000 && code <= 0x1faff) return true;
  if (code >= 0x2190 && code <= 0x21ff) return true;
  if (code >= 0x2300 && code <= 0x23ff) return true;
  if (code >= 0x25a0 && code <= 0x27bf) return true;
  if (code >= 0x2b00 && code <= 0x2bff) return true;
  return [
    0x00a9, 0x00ae, 0x203c, 0x2049, 0x2122, 0x2139, 0x24c2, 0x3030, 0x303d, 0x3297, 0x3299,
  ].includes(code);
}

function stripVariationSelectors(input) {
  let text = '';
  let removed = 0;
  const chars = Array.from(input);
  let previous = '';
  let previousWasSelector = false;
  for (let index = 0; index < chars.length; index += 1) {
    const char = chars[index];
    const selectorKind = variationSelectorKind(char);
    if (selectorKind) {
      const next = chars[index + 1] || '';
      const keep =
        !previousWasSelector &&
        (selectorKind === 'supplementary'
          ? isCjkBase(previous)
          : isBmpSelectorBase(previous, next));
      if (keep) text += char;
      else removed += 1;
      previousWasSelector = true;
      continue;
    }
    text += char;
    previous = char;
    previousWasSelector = false;
  }
  return { text, removed };
}

/**
 * Cleans one text value. Returns { text, removed } where `removed` counts
 * the stripped hidden/control/variation-selector code points.
 */
export function cleanUserText(value, { singleLine = false, maxLength } = {}) {
  let raw = String(value ?? '').replace(/\r\n?/g, '\n');
  let removed = 0;
  raw = raw.replace(REMOVED_INVISIBLE_PATTERN, () => {
    removed += 1;
    return '';
  });
  const selectors = stripVariationSelectors(raw);
  removed += selectors.removed;
  let text = selectors.text;
  if (singleLine) text = text.replace(/\s+/g, ' ').trim();
  if (Number.isFinite(maxLength) && maxLength >= 0) text = text.slice(0, maxLength);
  return { text, removed };
}

/** Returns true when cleaning this value would remove at least one character. */
export function hasHiddenInput(value, options) {
  if (typeof value === 'string') return cleanUserText(value, options).removed > 0;
  if (Array.isArray(value)) return value.some((entry) => hasHiddenInput(entry, options));
  if (value && typeof value === 'object') {
    const prototype = Object.getPrototypeOf(value);
    if (prototype !== Object.prototype && prototype !== null) return false;
    return Object.values(value).some((entry) => hasHiddenInput(entry, options));
  }
  return false;
}

/**
 * Cleans every string in a plain object/array tree (e.g. a store patch or an
 * imported backup). Non-string values and non-plain objects stay untouched.
 */
export function cleanDeepStrings(value, options = {}) {
  let removed = 0;
  const walk = (node) => {
    if (typeof node === 'string') {
      const result = cleanUserText(node, options);
      removed += result.removed;
      return result.text;
    }
    if (Array.isArray(node)) return node.map(walk);
    if (node && typeof node === 'object') {
      const prototype = Object.getPrototypeOf(node);
      if (prototype !== Object.prototype && prototype !== null) return node;
      const out = {};
      for (const [key, entry] of Object.entries(node)) out[key] = walk(entry);
      return out;
    }
    return node;
  };
  const cleaned = walk(value);
  return { value: cleaned, removed };
}

const listeners = new Set();

/** Subscribes to "hidden characters were removed" notices. Returns unsubscribe. */
export function subscribeInputCleaned(listener) {
  if (typeof listener !== 'function') return () => {};
  listeners.add(listener);
  return () => listeners.delete(listener);
}

/** Tells the public app that the friendly notice should be shown. */
export function announceInputCleaned() {
  for (const listener of [...listeners]) {
    try {
      listener();
    } catch {
      // A broken listener must never block saving or an AI request.
    }
  }
}

/** Cleans a text and announces the notice when characters were removed. */
export function cleanAndNotify(value, options) {
  const result = cleanUserText(value, options);
  if (result.removed > 0) announceInputCleaned();
  return result.text;
}
