/**
 * Public-only appearance preferences for the "Darstellung" settings area.
 * Stored locally; never touches private Tagesklar settings keys.
 */
export const APPEARANCE_KEY = 'dayclear.appearance.v1';

export const DEFAULT_APPEARANCE = Object.freeze({
  reduceMotion: false,
  highContrast: false,
});

export function normalizeAppearance(value) {
  const source = value && typeof value === 'object' ? value : {};
  return {
    reduceMotion: source.reduceMotion === true,
    highContrast: source.highContrast === true,
  };
}

export function loadAppearance(storage) {
  try {
    const store = storage || (typeof window !== 'undefined' ? window.localStorage : null);
    const raw = store?.getItem(APPEARANCE_KEY);
    if (!raw) return { ...DEFAULT_APPEARANCE };
    return normalizeAppearance(JSON.parse(raw));
  } catch {
    return { ...DEFAULT_APPEARANCE };
  }
}

export function saveAppearance(value, storage) {
  const next = normalizeAppearance(value);
  try {
    const store = storage || (typeof window !== 'undefined' ? window.localStorage : null);
    store?.setItem(APPEARANCE_KEY, JSON.stringify(next));
    return true;
  } catch {
    return false;
  }
}

export function applyAppearance(value, doc) {
  const next = normalizeAppearance(value);
  const target = doc || (typeof document !== 'undefined' ? document.documentElement : null);
  if (!target) return next;
  target.dataset.dcMotion = next.reduceMotion ? 'reduce' : '';
  target.dataset.dcContrast = next.highContrast ? 'high' : '';
  if (next.reduceMotion) target.dataset.dcAppearanceMotion = 'reduce';
  else delete target.dataset.dcAppearanceMotion;
  if (next.highContrast) target.dataset.dcAppearanceContrast = 'high';
  else delete target.dataset.dcAppearanceContrast;
  return next;
}

export function applyStoredAppearance() {
  const value = loadAppearance();
  applyAppearance(value);
  return value;
}
