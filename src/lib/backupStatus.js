/**
 * Local backup reminder metadata. Kept separately from the backup file so the
 * app can show "Letzte Sicherung: vor X Tagen" without a server or account.
 */
import { dayDiff, toDateKey } from './dates.js';
import { STORAGE_KEYS } from './appVariant.js';

export const BACKUP_STATUS_KEY = STORAGE_KEYS.backupStatus;
export const BACKUP_REMINDER_DAYS = 14;

function isObject(value) {
  return Boolean(value) && typeof value === 'object' && !Array.isArray(value);
}

function validTimestamp(value) {
  if (typeof value !== 'string' || !value.trim()) return '';
  return Number.isFinite(Date.parse(value)) ? value : '';
}

export function emptyBackupStatus() {
  return { lastBackupAt: null, lastRestoreAt: null };
}

export function loadBackupStatus(storage = globalThis.localStorage) {
  try {
    const raw = storage?.getItem(BACKUP_STATUS_KEY);
    if (!raw) return emptyBackupStatus();
    const parsed = JSON.parse(raw);
    if (!isObject(parsed)) return emptyBackupStatus();
    return {
      lastBackupAt: validTimestamp(parsed.lastBackupAt) || null,
      lastRestoreAt: validTimestamp(parsed.lastRestoreAt) || null,
    };
  } catch {
    return emptyBackupStatus();
  }
}

function saveBackupStatus(status, storage) {
  try {
    storage?.setItem(BACKUP_STATUS_KEY, JSON.stringify(status));
  } catch {
    // Storage may be full or blocked; the reminder is best effort only.
  }
  return status;
}

/** Remembers a successful backup download ("Sicherung herunterladen"). */
export function markBackupDone(now = new Date(), storage = globalThis.localStorage) {
  const previous = loadBackupStatus(storage);
  const stamp = (now instanceof Date ? now : new Date(now)).toISOString();
  return saveBackupStatus(
    {
      ...previous,
      lastBackupAt: stamp,
    },
    storage,
  );
}

/**
 * Remembers a restore. The backup date from the file is used as the last
 * backup date, so a fresh device shows an honest "Letzte Sicherung" status.
 */
export function markRestoreDone(
  { exportedAt = null, now = new Date() } = {},
  storage = globalThis.localStorage,
) {
  const previous = loadBackupStatus(storage);
  const stamp = (now instanceof Date ? now : new Date(now)).toISOString();
  const exported = validTimestamp(exportedAt);
  const previousMs = Date.parse(previous.lastBackupAt || '') || 0;
  const exportedMs = Date.parse(exported || '') || 0;
  const lastBackupAt =
    exported && exportedMs > previousMs ? exported : previous.lastBackupAt || null;
  return saveBackupStatus(
    {
      lastBackupAt,
      lastRestoreAt: stamp,
    },
    storage,
  );
}

/**
 * Remembers restoring a local automatic snapshot. That is not a backup file,
 * so lastBackupAt stays unchanged and the file-backup reminder keeps working.
 */
export function markAutoRestoreDone(now = new Date(), storage = globalThis.localStorage) {
  const previous = loadBackupStatus(storage);
  const stamp = (now instanceof Date ? now : new Date(now)).toISOString();
  return saveBackupStatus(
    {
      ...previous,
      lastRestoreAt: stamp,
    },
    storage,
  );
}

/** Calculates the label and whether a reminder is due. */
export function backupStatusInfo(status, now = new Date()) {
  const lastBackupAt = validTimestamp(status?.lastBackupAt);
  if (!lastBackupAt) {
    return {
      lastBackupAt: null,
      days: null,
      never: true,
      due: true,
      label: 'Letzte Sicherung: noch nie',
      detail: 'Noch keine Sicherung auf diesem Gerät.',
      reminder:
        'Noch keine Sicherung. Lade eine Sicherungsdatei herunter, damit deine Daten nicht verloren gehen.',
    };
  }
  const date = new Date(lastBackupAt);
  const days = Math.max(0, dayDiff(toDateKey(now), toDateKey(date)));
  const when = days === 0 ? 'heute' : days === 1 ? 'vor 1 Tag' : `vor ${days} Tagen`;
  const due = days >= BACKUP_REMINDER_DAYS;
  const daysLabel = days === 1 ? '1 Tag' : `${days} Tage`;
  return {
    lastBackupAt,
    days,
    never: false,
    due,
    label: `Letzte Sicherung: ${when}`,
    detail: due
      ? `Deine letzte Sicherung ist ${daysLabel} her.`
      : 'Neue Änderungen seitdem sind noch nicht in der Datei.',
    reminder: due
      ? `Deine letzte Sicherung ist ${daysLabel} her. Sichere deine Daten jetzt in einer Datei.`
      : '',
  };
}

/** True when there is user content worth reminding about. Sample data does not count. */
export function hasBackupWorthyData(state, storage = globalThis.localStorage) {
  if (!isObject(state)) return false;
  if (
    ['tasks', 'events', 'projects', 'absences', 'schoolLessons', 'notes', 'grades'].some(
      (key) => Array.isArray(state[key]) && state[key].length > 0,
    )
  ) {
    return true;
  }
  if (isObject(state.dayClosures) && Object.keys(state.dayClosures).length > 0) {
    return true;
  }
  if (
    isObject(state.trading) &&
    Array.isArray(state.trading.trades) &&
    state.trading.trades.length > 0
  ) {
    return true;
  }
  const learning = isObject(state.learning) ? state.learning : {};
  const learningKeys = [
    'subjects',
    'exams',
    'materials',
    'notes',
    'cards',
    'quizzes',
    'missedQuestions',
    'mockAttempts',
    'plans',
    'sessions',
    'reviews',
    'trainerTopics',
    'trainerAttempts',
    'trainerReviews',
  ];
  if (learningKeys.some((key) => Array.isArray(learning[key]) && learning[key].length > 0)) {
    return true;
  }
  if (isObject(learning.examSubjects) && Object.keys(learning.examSubjects).length > 0) {
    return true;
  }
  try {
    const read = (key) => {
      const raw = storage?.getItem(key);
      return raw ? JSON.parse(raw) : null;
    };
    const mistakeBook = read(`${STORAGE_KEYS.prefix}mistakeBook.v1`);
    if (Array.isArray(mistakeBook?.entries) && mistakeBook.entries.length > 0) {
      return true;
    }
    const dailyPlan = read(`${STORAGE_KEYS.prefix}dailyPlan.v1`);
    if (
      isObject(dailyPlan) &&
      Boolean(
        dailyPlan.examDate ||
          dailyPlan.examId ||
          (Array.isArray(dailyPlan.subjects) && dailyPlan.subjects.length > 0) ||
          (isObject(dailyPlan.done) && Object.keys(dailyPlan.done).length > 0),
      )
    ) {
      return true;
    }
  } catch {
    // Storage may be blocked; then only the in-memory state counts.
  }
  return false;
}
