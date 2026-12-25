/**
 * Dayclear backup helpers on top of the shared local backup format.
 *
 * The shared backup already holds the whole store (tasks, projects, cards,
 * grades, timetable, exams, notes, settings) and is validated strictly. For
 * the public app this module adds the Dayclear appearance preferences
 * (light/dark, motion, contrast), which live under their own browser key, and
 * builds clear preview facts about what is inside and what will be replaced.
 * Pure enough for Node tests: storage and documents can be supplied.
 */
import {
  applyBackupLocal,
  backupFileName,
  buildBackup,
  describeBackup,
  validateBackup,
} from '../../src/lib/backup.js';
import { SETTINGS_KEY } from '../../src/data/settings.js';
import { STORAGE_KEY } from '../../src/data/store.js';
import {
  loadAppearance,
  normalizeAppearance,
  saveAppearance,
  applyAppearance,
} from './publicAppearance.js';
import {
  loadMistakeBook,
  normalizeMistakeBook,
  saveMistakeBook,
} from './mistakeBook.js';
import {
  clearDailyPlan,
  loadDailyPlan,
  normalizeDailyPlanSettings,
  saveDailyPlan,
} from './lernplan.js';
import {
  BackupCryptoError,
  ENCRYPTED_BACKUP_DAMAGED_MESSAGE,
  ENCRYPTED_BACKUP_PASSWORD_REQUIRED_MESSAGE,
  WRONG_BACKUP_PASSWORD_MESSAGE,
  decryptBackupText,
  encryptBackupText,
  isEncryptedBackupEnvelope,
  looksLikeEncryptedBackup,
  validateEncryptedBackupEnvelope,
} from './backupCrypto.js';

export const PUBLIC_BACKUP_MAX_BYTES = 5 * 1024 * 1024;
export const PUBLIC_BACKUP_APPS = Object.freeze(['dayclear-public', 'tagesklar-public']);

export const WRONG_BACKUP_MESSAGE =
  'Diese Datei passt nicht zu Dayclear. Bitte wähle eine Sicherungsdatei, die Dayclear unter Einstellungen → Sicherung erstellt hat.';
export const INVALID_JSON_MESSAGE =
  'Diese Datei ist keine Dayclear-Sicherung: Sie enthält kein gültiges JSON. Bitte wähle eine Datei, die Dayclear unter Einstellungen → Sicherung erstellt hat.';
export const TOO_LARGE_MESSAGE = 'Die Sicherungsdatei ist zu groß (höchstens 5 MB).';

function isObject(value) {
  return Boolean(value) && typeof value === 'object' && !Array.isArray(value);
}

function list(value) {
  return Array.isArray(value) ? value : [];
}

function readJson(storage, key) {
  try {
    const raw = storage?.getItem(key);
    return raw ? JSON.parse(raw) : null;
  } catch {
    return null;
  }
}

function countLessons(store) {
  const timetable = isObject(store?.timetable) ? store.timetable : {};
  let count = 0;
  for (const key of Object.keys(timetable)) {
    count += list(timetable[key]).length;
  }
  count += list(store?.timetableWeeks).length;
  return count;
}

/** Explicit facts for the areas named in the backup preview. */
export function countBackupData(store, dailyPlan = null) {
  const source = isObject(store) ? store : {};
  const learning = isObject(source.learning) ? source.learning : {};
  const attempts = list(learning.trainerAttempts);
  const simulations = attempts.filter((entry) =>
    /^Prüfungssimulation\b/.test(String(entry?.title || '')),
  ).length;
  const plan = isObject(dailyPlan) ? dailyPlan : null;
  return {
    tasks: list(source.tasks).length,
    projects: list(source.projects).length,
    cards: list(learning.cards).length,
    grades: list(source.grades).length,
    lessons: countLessons(source),
    exams: list(learning.exams).length,
    subjects: list(learning.subjects).length,
    notes: list(source.notes).length,
    events: list(source.events).length,
    dayClosures: isObject(source.dayClosures) ? Object.keys(source.dayClosures).length : 0,
    trainerAttempts: attempts.length,
    simulations,
    dailyPlanDays: plan && isObject(plan.done) ? Object.keys(plan.done).length : 0,
    dailyPlanSubjects: plan && Array.isArray(plan.subjects) ? plan.subjects.length : 0,
  };
}

function dailyPlanConfigured(plan) {
  if (!isObject(plan)) return false;
  return Boolean(
    plan.examDate ||
      plan.examId ||
      (Array.isArray(plan.subjects) && plan.subjects.length > 0) ||
      (isObject(plan.done) && Object.keys(plan.done).length > 0),
  );
}

export function themeLabel(appearance) {
  if (!isObject(appearance)) return '';
  return appearance.theme === 'light' ? 'Hell' : 'Dunkel';
}

function appearanceFromRaw(raw) {
  const value = raw?.data?.appearance;
  if (!isObject(value)) return null;
  if (value.theme !== 'light' && value.theme !== 'dark') return null;
  return normalizeAppearance(value);
}

/** Builds one Dayclear JSON file with all local data and settings. */
export function buildPublicBackup({ storage = globalThis.localStorage, now = new Date() } = {}) {
  const base = buildBackup({ storage, now });
  const appearance = loadAppearance(storage);
  const mistakeBook = loadMistakeBook(storage);
  const dailyPlan = loadDailyPlan(storage);
  return {
    ...base,
    data: {
      ...base.data,
      appearance,
      mistakeBook,
      dailyPlan,
    },
  };
}

export function describeCurrentData({ storage = globalThis.localStorage } = {}) {
  const store = readJson(storage, STORAGE_KEY);
  const settings = readJson(storage, SETTINGS_KEY) || {};
  const appearance = loadAppearance(storage);
  const dailyPlan = loadDailyPlan(storage);
  const mistakeCount = loadMistakeBook(storage).entries.length;
  const counts = countBackupData(store, dailyPlan);
  const hasAnyData =
    Object.values(counts).some((value) => value > 0) ||
    mistakeCount > 0 ||
    dailyPlanConfigured(dailyPlan);
  return {
    counts,
    mistakeCount,
    hasAnyData,
    hasDailyPlan: dailyPlanConfigured(dailyPlan),
    hasReminderSettings: isObject(settings) && Boolean(settings.reminders),
    theme: themeLabel(appearance),
  };
}

/** Adds counts and settings facts to the shared backup description. */
export function describePublicBackup(backup, { current = null } = {}) {
  const base = describeBackup(backup);
  const mistakeBook = normalizeMistakeBook(backup.data.mistakeBook);
  const dailyPlanIncluded = Object.hasOwn(backup.data, 'dailyPlan');
  const dailyPlan = dailyPlanIncluded ? normalizeDailyPlanSettings(backup.data.dailyPlan) : null;
  const counts = {
    ...base.counts,
    ...countBackupData(backup.data.store, dailyPlan),
    appearanceIncluded: Boolean(backup.data.appearance),
    theme: themeLabel(backup.data.appearance),
    reminderTime: backup.data.settings?.reminders?.taskTime || '',
  };
  return {
    ...base,
    counts,
    mistakeCount: mistakeBook.entries.length,
    mistakeSettledCount: mistakeBook.entries.filter((entry) => entry.settled).length,
    mistakeBookIncluded: Object.hasOwn(backup.data, 'mistakeBook'),
    dailyPlanIncluded,
    dailyPlanExamDate: dailyPlan?.examDate || '',
    appearanceIncluded: Boolean(backup.data.appearance),
    themeLabel: themeLabel(backup.data.appearance),
    current,
  };
}

function friendlyValidationError(error) {
  const raw = String(error?.message || '').replaceAll('Tagesklar', 'Dayclear');
  if (/zu groß/i.test(raw)) return TOO_LARGE_MESSAGE;
  if (/neuere Version/i.test(raw)) return raw;
  if (/keine gültige|keine .*Sicherung|ungültige/i.test(raw)) {
    return WRONG_BACKUP_MESSAGE;
  }
  return raw || WRONG_BACKUP_MESSAGE;
}

/**
 * Checks a text file before anything is written. Returns `{ ok: true, backup,
 * info }` for a Dayclear backup, or `{ ok: false, message }` with a clear
 * German warning for files that do not belong to Dayclear.
 */
export function inspectPublicBackup(
  text,
  { storage = globalThis.localStorage, now = new Date() } = {},
) {
  if (typeof text !== 'string' || !text.trim()) {
    return { ok: false, message: INVALID_JSON_MESSAGE };
  }
  if (text.length > PUBLIC_BACKUP_MAX_BYTES) {
    return { ok: false, message: TOO_LARGE_MESSAGE };
  }
  let parsed;
  try {
    parsed = JSON.parse(text);
  } catch {
    return { ok: false, message: INVALID_JSON_MESSAGE };
  }
  if (looksLikeEncryptedBackup(parsed)) {
    if (!isObject(parsed) || !PUBLIC_BACKUP_APPS.includes(parsed.app)) {
      return { ok: false, message: WRONG_BACKUP_MESSAGE };
    }
    if (!isEncryptedBackupEnvelope(parsed)) {
      return { ok: false, message: ENCRYPTED_BACKUP_DAMAGED_MESSAGE };
    }
    try {
      validateEncryptedBackupEnvelope(parsed);
    } catch (error) {
      return { ok: false, message: error.message || ENCRYPTED_BACKUP_DAMAGED_MESSAGE };
    }
    return { ok: true, encrypted: true, envelope: parsed };
  }
  if (
    !isObject(parsed) ||
    !PUBLIC_BACKUP_APPS.includes(parsed.app) ||
    parsed.kind !== 'backup'
  ) {
    return { ok: false, message: WRONG_BACKUP_MESSAGE };
  }
  let validated;
  try {
    validated = validateBackup(text);
  } catch (error) {
    return { ok: false, message: friendlyValidationError(error) };
  }
  const appearance = appearanceFromRaw(parsed);
  const mistakeBook = normalizeMistakeBook(parsed?.data?.mistakeBook);
  const hasDailyPlan = Object.hasOwn(parsed?.data || {}, 'dailyPlan');
  const dailyPlan = hasDailyPlan ? normalizeDailyPlanSettings(parsed.data.dailyPlan) : null;
  const backup = {
    ...validated,
    data: {
      ...validated.data,
      appearance,
      ...(Object.hasOwn(parsed?.data || {}, 'mistakeBook') ? { mistakeBook } : {}),
      ...(hasDailyPlan ? { dailyPlan } : {}),
    },
  };
  const info = describePublicBackup(backup, {
    current: describeCurrentData({ storage }),
  });
  return { ok: true, backup, info };
}

/**
 * Writes a validated backup into local storage, including appearance, the
 * mistake book and the daily learning plan. Older backups without a mistake
 * book or daily plan stay readable: they arrive cleanly and start with an
 * empty mistake book or plan. The AI key is never part of a backup and stays
 * untouched.
 */
export function applyPublicBackup(backup, { storage = globalThis.localStorage } = {}) {
  const validated = validateBackup(backup);
  applyBackupLocal(backup, storage);
  if (backup?.data?.appearance) {
    saveAppearance(normalizeAppearance(backup.data.appearance), storage, { notify: false });
    try {
      applyAppearance(backup.data.appearance);
    } catch {
      // The reload applies the stored appearance again.
    }
  }
  const mistakeBook = Object.hasOwn(backup?.data || {}, 'mistakeBook')
    ? normalizeMistakeBook(backup.data.mistakeBook)
    : { version: 1, entries: [], processed: [] };
  saveMistakeBook(mistakeBook, storage, { notify: false });
  if (Object.hasOwn(backup?.data || {}, 'dailyPlan')) {
    saveDailyPlan(normalizeDailyPlanSettings(backup.data.dailyPlan), storage, { notify: false });
  } else {
    clearDailyPlan(storage);
  }
  return validated;
}

/**
 * Encrypts a freshly built public backup with a password. Returns the plain
 * backup, the encrypted envelope and the ready-to-download JSON text. The
 * plain backup never leaves this function; only the envelope is written out.
 */
export async function encryptPublicBackup({
  storage = globalThis.localStorage,
  now = new Date(),
  password,
  iterations,
  crypto: cryptoImpl,
} = {}) {
  const backup = buildPublicBackup({ storage, now });
  const plainText = JSON.stringify(backup, null, 2);
  const envelope = await encryptBackupText(plainText, password, {
    app: backup.app || 'dayclear-public',
    iterations,
    now,
    crypto: cryptoImpl,
  });
  return {
    backup,
    plainText,
    envelope,
    envelopeText: JSON.stringify(envelope, null, 2),
    fileName: encryptedBackupFileName({ now }),
  };
}

/**
 * Checks an encrypted backup with the password and returns the same preview
 * result shape as inspectPublicBackup for plain backups.
 */
export async function decryptPublicBackup(
  input,
  password,
  { storage = globalThis.localStorage, now = new Date(), crypto: cryptoImpl } = {},
) {
  let envelope = input;
  if (typeof input === 'string') {
    try {
      envelope = JSON.parse(input);
    } catch {
      return { ok: false, code: 'damaged', message: ENCRYPTED_BACKUP_DAMAGED_MESSAGE };
    }
  }
  if (!isObject(envelope) || !PUBLIC_BACKUP_APPS.includes(envelope.app)) {
    return { ok: false, code: 'wrong-backup', message: WRONG_BACKUP_MESSAGE };
  }
  let plainText;
  try {
    plainText = await decryptBackupText(envelope, password, { crypto: cryptoImpl });
  } catch (error) {
    if (error instanceof BackupCryptoError) {
      if (error.code === 'wrong-password') {
        return { ok: false, code: 'wrong-password', message: WRONG_BACKUP_PASSWORD_MESSAGE };
      }
      if (error.code === 'password-required') {
        return {
          ok: false,
          code: 'password-required',
          message: ENCRYPTED_BACKUP_PASSWORD_REQUIRED_MESSAGE,
        };
      }
      return { ok: false, code: 'damaged', message: error.message || ENCRYPTED_BACKUP_DAMAGED_MESSAGE };
    }
    return { ok: false, code: 'damaged', message: ENCRYPTED_BACKUP_DAMAGED_MESSAGE };
  }
  const inspected = inspectPublicBackup(plainText, { storage, now });
  if (!inspected.ok) return inspected;
  if (inspected.encrypted) {
    return { ok: false, code: 'damaged', message: ENCRYPTED_BACKUP_DAMAGED_MESSAGE };
  }
  return { ...inspected, encrypted: true };
}

export function encryptedBackupFileName({ now = new Date() } = {}) {
  return backupFileName({ now }).replace(/\.json$/i, '-verschluesselt.json');
}

export { backupFileName, WRONG_BACKUP_PASSWORD_MESSAGE, ENCRYPTED_BACKUP_DAMAGED_MESSAGE };
