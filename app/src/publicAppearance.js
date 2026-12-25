/**
 * Public-only appearance preferences for the "Darstellung" settings area.
 * Stored locally; never touches private Tagesklar settings keys. Demo keeps
 * its own appearance key so real light/dark, motion and contrast stay intact.
 */
import { DEMO_APPEARANCE_KEY, isDemoMode } from './demoMode.js';
import { notifyBeforeDataWrite } from '../../src/lib/dataWriteEvent.js';

export const APPEARANCE_KEY = isDemoMode() ? DEMO_APPEARANCE_KEY : 'dayclear.appearance.v1';

export const DEFAULT_APPEARANCE = Object.freeze({
  theme: 'dark',
  reduceMotion: false,
  highContrast: false,
});

export const THEME_COLORS = Object.freeze({ dark: '#060708', light: '#ecece9' });

export function normalizeTheme(value) {
  return value === 'light' ? 'light' : 'dark';
}

export function normalizeAppearance(value) {
  const source = value && typeof value === 'object' ? value : {};
  return {
    theme: normalizeTheme(source.theme),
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

export function saveAppearance(value, storage, { notify = true } = {}) {
  const next = normalizeAppearance(value);
  try {
    const store = storage || (typeof window !== 'undefined' ? window.localStorage : null);
    if (!store) return false;
    const nextRaw = JSON.stringify(next);
    const previousRaw = store.getItem(APPEARANCE_KEY);
    if (notify && previousRaw && previousRaw !== nextRaw) notifyBeforeDataWrite();
    store.setItem(APPEARANCE_KEY, nextRaw);
    return true;
  } catch {
    return false;
  }
}

export function applyAppearance(value, doc) {
  const next = normalizeAppearance(value);
  const target = doc || (typeof document !== 'undefined' ? document.documentElement : null);
  if (!target) return next;
  target.dataset.dcTheme = next.theme;
  target.dataset.dcMotion = next.reduceMotion ? 'reduce' : '';
  target.dataset.dcContrast = next.highContrast ? 'high' : '';
  const ownerDoc = target.ownerDocument || (typeof document !== 'undefined' ? document : null);
  const themeMeta = ownerDoc?.querySelector?.('meta[name="theme-color"]');
  if (themeMeta) themeMeta.setAttribute('content', THEME_COLORS[next.theme]);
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
