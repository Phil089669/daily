/**
 * Build-time variant of Tagesklar.
 *
 * The private app keeps all historical keys ("tagesklar.*") so existing data,
 * backups and photos stay where they are. The public app is built with
 * __TAGESKLAR_VARIANT__ = "public" and gets its own prefix
 * ("tagesklar.public.*"), its own IndexedDB name, its own backup app marker
 * and its own session key. Both apps can therefore live on the same origin
 * without mixing any local data.
 */
export function buildStorageKeys(variant = 'private') {
  const publicApp = variant === 'public';
  const prefix = publicApp ? 'tagesklar.public.' : 'tagesklar.';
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
    backupApp: publicApp ? 'tagesklar-public' : 'tagesklar',
  });
}

const buildVariant =
  typeof __TAGESKLAR_VARIANT__ !== 'undefined' ? __TAGESKLAR_VARIANT__ : 'private';

export const APP_VARIANT = buildVariant === 'public' ? 'public' : 'private';
export const IS_PUBLIC_APP = APP_VARIANT === 'public';
export const STORAGE_KEYS = buildStorageKeys(APP_VARIANT);
