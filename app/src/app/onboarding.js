import { INTRO_STORAGE_KEY } from '../../../src/lib/appVariant.js';
import { rolePreset } from '../modules.js';

/** Reads the local "intro seen" flag; blocked storage counts as not seen. */
export function readIntroSeen() {
  try {
    return window.localStorage.getItem(INTRO_STORAGE_KEY) === '1';
  } catch {
    return false;
  }
}

/**
 * First start shows the three-step intro directly. Users who already finished
 * setup but not the tour keep their single tour; everyone else goes to the app.
 */
export function introDue(meta, seen = readIntroSeen()) {
  const source = meta && typeof meta === 'object' ? meta : {};
  return !seen && (source.onboardingDone !== true || source.tourDone === false);
}

/**
 * Finishes the intro in one step. A fresh start becomes a Schueler with the
 * Schueler preset; existing users keep role and modules unchanged.
 */
export function finishIntroMeta(meta) {
  const current = meta && typeof meta === 'object' ? meta : {};
  const fresh = current.onboardingDone !== true;
  return {
    ...current,
    onboardingDone: true,
    tourDone: true,
    ...(fresh ? { role: 'schueler', modules: rolePreset('schueler') } : {}),
  };
}

/** Remembers the intro locally so blocked state still prevents a second tour. */
export function rememberIntroSeen() {
  try {
    window.localStorage.setItem(INTRO_STORAGE_KEY, '1');
  } catch {
    // Blocked storage: tourDone in saved state still prevents a second tour.
  }
}
