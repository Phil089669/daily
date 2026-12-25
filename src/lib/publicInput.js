/**
 * Input hardening helpers for the public Dayclear app.
 *
 * Everything that comes from outside (backup files, sync codes, QR contents,
 * stored settings, provider responses) is untrusted data. These small, pure
 * helpers bound sizes, reject prototype-polluting keys and find secrets.
 */
import { IS_PUBLIC_APP } from './appVariant.js';
import { announceInputCleaned, cleanUserText } from './cleanInput.js';

const UNSAFE_KEYS = new Set(['__proto__', 'prototype', 'constructor']);

const SECRET_KEY_PATTERN =
  /^(?:api[_-]?key|apikey|private[_-]?key|privatekey|secret|secret[_-]?key|client[_-]?secret|api[_-]?secret|password|passwd|passphrase|token|access[_-]?token|refresh[_-]?token|id[_-]?token|auth[_-]?token|authorization|x-goog-api-key)$/i;

const SECRET_VALUE_PATTERNS = [
  /AIza[0-9A-Za-z_-]{35}/,
  /\bsk-[A-Za-z0-9_-]{20,}\b/,
  /\bgh[pousr]_[A-Za-z0-9]{20,}\b/,
  /\bBearer\s+[A-Za-z0-9._~+/-]{16,}=*/i,
];

export function isUnsafeKey(key) {
  return UNSAFE_KEYS.has(String(key));
}

/** Iterative check for dangerous keys, excessive nesting and giant object trees. */
export function inspectJson(value, { maxDepth = 24, maxNodes = 120000 } = {}) {
  if (value === null || typeof value !== 'object') return { ok: true };
  const stack = [[value, 0]];
  let nodes = 0;
  while (stack.length) {
    const [node, depth] = stack.pop();
    if (depth > maxDepth) return { ok: false, reason: 'too_deep' };
    if (Array.isArray(node)) {
      for (const item of node) {
        if (item && typeof item === 'object') stack.push([item, depth + 1]);
      }
      continue;
    }
    for (const key of Object.keys(node)) {
      if (isUnsafeKey(key)) return { ok: false, reason: 'unsafe_key' };
      nodes += 1;
      if (nodes > maxNodes) return { ok: false, reason: 'too_large' };
      const child = node[key];
      if (child && typeof child === 'object') stack.push([child, depth + 1]);
    }
  }
  return { ok: true };
}

/** Parses JSON only if it is small enough and contains no dangerous keys. */
export function parsePublicJson(text, { maxChars = 2000000, maxDepth = 24, maxNodes = 120000 } = {}) {
  if (typeof text !== 'string') return { ok: false, reason: 'invalid' };
  if (text.length > maxChars) return { ok: false, reason: 'too_large' };
  let value;
  try {
    value = JSON.parse(text);
  } catch {
    return { ok: false, reason: 'invalid' };
  }
  const check = inspectJson(value, { maxDepth, maxNodes });
  if (!check.ok) return check;
  return { ok: true, value };
}

function looksLikeSecret(value) {
  return SECRET_VALUE_PATTERNS.some((pattern) => pattern.test(value));
}

/**
 * Conservative secret scan for imported data. Finds common API key formats
 * and credential-like fields without logging or returning any value.
 */
export function containsSecretData(value, { maxDepth = 20, maxNodes = 200000 } = {}) {
  if (value === null || value === undefined) return false;
  const stack = [[value, 0, '']];
  let nodes = 0;
  while (stack.length) {
    const [node, depth, parentKey] = stack.pop();
    if (typeof node === 'string') {
      if (node.trim() && SECRET_KEY_PATTERN.test(parentKey)) return true;
      if (looksLikeSecret(node)) return true;
      continue;
    }
    if (!node || typeof node !== 'object') continue;
    if (depth > maxDepth) continue;
    if (Array.isArray(node)) {
      for (const item of node) {
        if (item && typeof item === 'object') stack.push([item, depth + 1, parentKey]);
        else if (typeof item === 'string' && looksLikeSecret(item)) return true;
      }
      continue;
    }
    nodes += 1;
    if (nodes > maxNodes) return false;
    for (const key of Object.keys(node)) {
      const child = node[key];
      if (typeof child === 'string') {
        if (child.trim() && SECRET_KEY_PATTERN.test(key)) return true;
        if (looksLikeSecret(child)) return true;
      } else if (child && typeof child === 'object') {
        stack.push([child, depth + 1, key]);
      }
    }
  }
  return false;
}

/** Keeps a display or download filename short and free of path/control tricks. */
export function cleanPublicFileName(value, fallback = 'datei', max = 120) {
  let cleanedValue = value;
  if (IS_PUBLIC_APP) {
    const cleaned = cleanUserText(value, { singleLine: true });
    if (cleaned.removed > 0) announceInputCleaned();
    cleanedValue = cleaned.text;
  }
  const raw = String(cleanedValue ?? '').replace(/\\/g, '/');
  const base = raw.split('/').pop() || '';
  const clean = base
    .replace(/[\u0000-\u001f\u007f<>:"|?*]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .replace(/^\.+/, '')
    .slice(0, max)
    .trim();
  return clean || fallback;
}

/**
 * Short, user-facing error text without secrets, paths, stack traces or
 * version numbers. Falls back to a plain message for technical errors.
 */
export function publicErrorMessage(error, fallback = 'Das hat nicht geklappt. Bitte versuche es noch einmal.') {
  const raw = typeof error?.message === 'string' ? error.message : '';
  const clean = raw
    .replace(/AIza[0-9A-Za-z_-]{35}/g, '[entfernt]')
    .replace(/\bsk-[A-Za-z0-9_-]{20,}\b/g, '[entfernt]')
    .replace(/\bBearer\s+[A-Za-z0-9._~+/-]{16,}=*/gi, '[entfernt]')
    .replace(/[\u0000-\u001f\u007f]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
  const technical =
    /(?:[A-Za-z]:\\|\/(?:Users|home|src|node_modules|var|etc|tmp)\/|\bat\s+[^\s]+\s*\(|(?:TypeError|ReferenceError|SyntaxError|RangeError|EvalError|Error):|stack|node_modules|\.js:\d+|v\d+\.\d+\.\d+)/i;
  if (!clean || clean.length > 320 || technical.test(clean)) return fallback;
  return clean.slice(0, 320);
}

export const PUBLIC_BACKUP_MAX_CHARS = 5 * 1024 * 1024;
export const PUBLIC_JSON_MAX_DEPTH = 24;
