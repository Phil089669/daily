/**
 * Build-time variant of Dayclear (public) / Tagesklar (private).
 *
 * The private app keeps all historical keys ("tagesklar.*") so existing data,
 * backups and photos stay where they are. The public app is built with
 * __TAGESKLAR_VARIANT__ = "public" and uses its own "dayclear.*" prefix, its
 * own IndexedDB name and its own backup app marker. Both apps can therefore
 * live on the same origin without mixing any local data.
 *
 * Older public builds used "tagesklar.public.*" and "tagesklar-public". Those
 * keys are copied once into the Dayclear keys on startup so nobody loses data.
 */
export const PUBLIC_PREFIX = 'dayclear.';
export const PUBLIC_LEGACY_PREFIX = 'tagesklar.public.';

export const PUBLIC_LEGACY_KEYS = Object.freeze({
  prefix: PUBLIC_LEGACY_PREFIX,
  store: `${PUBLIC_LEGACY_PREFIX}store.v1`,
  settings: `${PUBLIC_LEGACY_PREFIX}settings.v1`,
  backupStatus: `${PUBLIC_LEGACY_PREFIX}backup-status.v1`,
  timer: `${PUBLIC_LEGACY_PREFIX}timer.v1`,
  reminderLog: `${PUBLIC_LEGACY_PREFIX}reminders.v1`,
  browserAi: `${PUBLIC_LEGACY_PREFIX}ai.browser.v1`,
  backupRestored: `${PUBLIC_LEGACY_PREFIX}backup.restored`,
  learnFilesDb: `${PUBLIC_LEGACY_PREFIX}learn-files`,
  backupApp: 'tagesklar-public',
});

/** Remembered once the four-page Dayclear intro was finished or skipped. */
export const INTRO_STORAGE_KEY = 'dayclear.intro.v1';

export function buildStorageKeys(variant = 'private') {
  const publicApp = variant === 'public';
  const prefix = publicApp ? PUBLIC_PREFIX : 'tagesklar.';
  return Object.freeze({
    variant: publicApp ? 'public' : 'private',
    prefix,
    store: `${prefix}store.v1`,
    settings: `${prefix}settings.v1`,
    backupStatus: `${prefix}backup-status.v1`,
    timer: `${prefix}timer.v1`,
    reminderLog: `${prefix}reminders.v1`,
    browserAi: `${prefix}ai.browser.v1`,
    backupRestored: `${prefix}backup.restored`,
    // The private app has used this database name since the hosted version.
    learnFilesDb: publicApp ? `${prefix}learn-files` : 'tagesklar-learn-files',
    backupApp: publicApp ? 'dayclear-public' : 'tagesklar',
  });
}

function readItem(storage, key) {
  try {
    return storage?.getItem(key) ?? null;
  } catch {
    return null;
  }
}

function writeItem(storage, key, value) {
  try {
    storage?.setItem(key, value);
    return true;
  } catch {
    return false;
  }
}

function removeItem(storage, key) {
  try {
    storage?.removeItem(key);
  } catch {
    // Blocked storage: keep the old key, nothing is lost.
  }
}

/**
 * Copies legacy public data ("tagesklar.public.*") to the current Dayclear
 * keys. Existing Dayclear values always win; a legacy key is only removed
 * after its value is safely present under the new key. Any legacy data marks
 * the intro as already seen, so existing users are not interrupted.
 *
 * Pure helper with an explicit storage object so Node tests can cover it.
 */
export function migrateDayclearStorage(storage, { markLegacyIntro = true } = {}) {
  const current = buildStorageKeys('public');
  const pairs = [
    [PUBLIC_LEGACY_KEYS.store, current.store],
    [PUBLIC_LEGACY_KEYS.settings, current.settings],
    [PUBLIC_LEGACY_KEYS.backupStatus, current.backupStatus],
    [PUBLIC_LEGACY_KEYS.timer, current.timer],
    [PUBLIC_LEGACY_KEYS.reminderLog, current.reminderLog],
    [PUBLIC_LEGACY_KEYS.browserAi, current.browserAi],
    [PUBLIC_LEGACY_KEYS.backupRestored, current.backupRestored],
  ];
  const migrated = [];
  let hadLegacy = false;

  for (const [oldKey, newKey] of pairs) {
    const legacyValue = readItem(storage, oldKey);
    if (legacyValue === null) continue;
    hadLegacy = true;
    const existing = readItem(storage, newKey);
    if (existing === null) {
      if (!writeItem(storage, newKey, legacyValue)) continue;
      migrated.push(newKey);
    }
    removeItem(storage, oldKey);
  }

  if (hadLegacy && markLegacyIntro && readItem(storage, INTRO_STORAGE_KEY) === null) {
    writeItem(storage, INTRO_STORAGE_KEY, '1');
  }

  return { migrated, hadLegacy };
}

const buildVariant =
  typeof __TAGESKLAR_VARIANT__ !== 'undefined' ? __TAGESKLAR_VARIANT__ : 'private';

export const APP_VARIANT = buildVariant === 'public' ? 'public' : 'private';
export const IS_PUBLIC_APP = APP_VARIANT === 'public';
export const STORAGE_KEYS = buildStorageKeys(APP_VARIANT);
