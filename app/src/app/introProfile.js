import { cleanAndNotify } from '../../../src/lib/cleanInput.js';
import { normalizeFirstName } from '../../../src/lib/setup.js';

/** Cleans the intro first name with the same rules as the settings profile. */
export function cleanIntroProfileName(name = '') {
  const cleanIntroName = cleanAndNotify(name, { singleLine: true, maxLength: 40 }).trim();
  return normalizeFirstName(cleanIntroName);
}
