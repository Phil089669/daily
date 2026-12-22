/**
 * Local backup file: one JSON file with all browser data and optionally the
 * server-side access data. Pure helpers so the Node tests can cover build,
 * validation, summary and restore without a browser.
 */
import {
  DESIGNS,
  SETTINGS_KEY,
  SETTINGS_VERSION,
  normalizeDesign,
  normalizeReminders,
} from '../data/settings.js';
import { STORAGE_KEY, prepareImportedState } from '../data/store.js';
import { REMINDER_LOG_KEY } from './reminders.js';
import { quotaSummary } from './aiPlans.js';
import { IS_PUBLIC_APP, PUBLIC_LEGACY_KEYS, STORAGE_KEYS } from './appVariant.js';
import { cleanDeepStrings, hasHiddenInput } from './cleanInput.js';
import {
  PUBLIC_BACKUP_MAX_CHARS,
  PUBLIC_JSON_MAX_DEPTH,
  containsSecretData,
  inspectJson,
  parsePublicJson,
} from './publicInput.js';

export const BACKUP_APP = STORAGE_KEYS.backupApp;
export const LEGACY_BACKUP_APPS = Object.freeze(IS_PUBLIC_APP ? [PUBLIC_LEGACY_KEYS.backupApp] : []);

function isAcceptedBackupApp(value) {
  return value === BACKUP_APP || LEGACY_BACKUP_APPS.includes(value);
}
export const BACKUP_KIND = 'backup';
export const BACKUP_VERSION = 1;
/** Study timer session (see components/learn/StudyTimer.jsx). */
export const TIMER_STORAGE_KEY = STORAGE_KEYS.timer;

const FILE_ID_PATTERN = /^[a-f0-9]{24}\.(jpg|png|webp|pdf)$/;

function isObject(value) {
  return Boolean(value) && typeof value === 'object' && !Array.isArray(value);
}

function readJson(storage, key) {
  try {
    const raw = storage?.getItem(key);
    return raw ? JSON.parse(raw) : null;
  } catch {
    return null;
  }
}

function publicTimer(value) {
  if (!isObject(value) || typeof value.running !== 'boolean') return null;
  if (value.phase !== 'focus' && value.phase !== 'break') return null;
  if (typeof value.rhythmId !== 'string' || !value.rhythmId) return null;
  if (typeof value.startedAtIso !== 'string' || !Number.isFinite(Date.parse(value.startedAtIso))) return null;
  const numbers = ['phaseBaseMs', 'completedFocusMs', 'completedBreakMs'];
  if (numbers.some((key) => !Number.isFinite(value[key]) || value[key] < 0)) return null;
  if (value.running && !Number.isFinite(value.phaseStartedAt)) return null;
  if (!value.running && value.phaseStartedAt !== null && !Number.isFinite(value.phaseStartedAt)) return null;
  const out = {
    rhythmId: value.rhythmId.slice(0, 20),
    phase: value.phase,
    phaseStartedAt: value.phaseStartedAt,
    phaseBaseMs: value.phaseBaseMs,
    completedFocusMs: value.completedFocusMs,
    completedBreakMs: value.completedBreakMs,
    running: value.running,
    startedAtIso: value.startedAtIso.slice(0, 40),
  };
  if (typeof value.subjectId === 'string') out.subjectId = value.subjectId.slice(0, 80);
  if (typeof value.examId === 'string') out.examId = value.examId.slice(0, 80);
  return out;
}

/** Public settings are whitelisted so foreign or secret fields never survive. */
function normalizePublicSettings(source) {
  return {
    design: normalizeDesign(source?.design),
    designVersion: SETTINGS_VERSION,
    reminders: normalizeReminders(source?.reminders),
  };
}

/** Reads untrusted backup text with size, depth and dangerous-key checks. */
function readBackupInput(input) {
  if (typeof input === 'string') {
    if (!IS_PUBLIC_APP) {
      try {
        return JSON.parse(input);
      } catch {
        throw new Error(
          'Die Datei ist keine gültige Tagesklar-Sicherung. Bitte wähle eine JSON-Datei, die Tagesklar erstellt hat.',
        );
      }
    }
    const parsed = parsePublicJson(input, {
      maxChars: PUBLIC_BACKUP_MAX_CHARS,
      maxDepth: PUBLIC_JSON_MAX_DEPTH,
      maxNodes: 200000,
    });
    if (!parsed.ok) {
      if (parsed.reason === 'too_large') {
        throw new Error('Die Sicherungsdatei ist zu groß (höchstens 5 MB).');
      }
      if (parsed.reason === 'unsafe_key' || parsed.reason === 'too_deep') {
        throw new Error('Die Sicherungsdatei enthält unzulässige Strukturen und wurde abgelehnt.');
      }
      throw new Error(
        'Die Datei ist keine gültige Tagesklar-Sicherung. Bitte wähle eine JSON-Datei, die Tagesklar erstellt hat.',
      );
    }
    return parsed.value;
  }
  if (IS_PUBLIC_APP && input && typeof input === 'object') {
    const check = inspectJson(input, {
      maxDepth: PUBLIC_JSON_MAX_DEPTH,
      maxNodes: 200000,
    });
    if (!check.ok) {
      if (check.reason === 'unsafe_key' || check.reason === 'too_deep') {
        throw new Error('Die Sicherungsdatei enthält unzulässige Strukturen und wurde abgelehnt.');
      }
      throw new Error('Die Sicherungsdatei ist zu groß.');
    }
  }
  return input;
}

function normalizeServerLearnFiles(value) {
  if (!Array.isArray(value)) return [];
  const seen = new Set();
  const files = [];
  for (const entry of value) {
    if (!isObject(entry) || typeof entry.id !== 'string' || !FILE_ID_PATTERN.test(entry.id)) continue;
    if (seen.has(entry.id) || typeof entry.dataBase64 !== 'string' || !entry.dataBase64) continue;
    seen.add(entry.id);
    files.push({ id: entry.id, dataBase64: entry.dataBase64 });
  }
  return files;
}

/**
 * Builds the backup object. `includeCredentials` controls whether the server
 * access data (calendar link, WebUntis login, AI key, Kraken keys) is stored;
 * uploaded learning files are always included in `server.learnFiles`.
 */
export function buildBackup({
  includeCredentials = false,
  access = null,
  learnFiles = [],
  learnFilesIncluded = true,
  storage = globalThis.localStorage,
  now = new Date(),
} = {}) {
  const store = prepareImportedState(readJson(storage, STORAGE_KEY));
  if (!store) {
    throw new Error(
      'Die lokalen Daten konnten nicht gelesen werden. Bitte lade Tagesklar neu und versuche es noch einmal.',
    );
  }
  const rawSettings = readJson(storage, SETTINGS_KEY);
  const settingsSource = isObject(rawSettings) ? rawSettings : {};
  const rawLog = readJson(storage, REMINDER_LOG_KEY);
  const rawTimer = readJson(storage, TIMER_STORAGE_KEY);

  const publicMode = IS_PUBLIC_APP;
  const accessIncluded = publicMode ? false : Boolean(includeCredentials);
  const rawAccess = !publicMode && isObject(access) ? access : {};
  const serverAccess =
    !publicMode && accessIncluded
      ? {
          sources: isObject(rawAccess.sources) ? rawAccess.sources : null,
          ai: isObject(rawAccess.ai) ? rawAccess.ai : null,
          kraken: isObject(rawAccess.kraken) ? rawAccess.kraken : null,
        }
      : null;

  return {
    app: BACKUP_APP,
    kind: BACKUP_KIND,
    version: BACKUP_VERSION,
    exportedAt: now.toISOString(),
    includesCredentials: publicMode
      ? false
      : Boolean(accessIncluded && serverAccess && backupCredentialKinds(serverAccess).length > 0),
    data: {
      store,
      settings: publicMode
        ? normalizePublicSettings(settingsSource)
        : {
            ...settingsSource,
            design: normalizeDesign(settingsSource.design),
            designVersion: SETTINGS_VERSION,
            reminders: normalizeReminders(settingsSource.reminders),
          },
      reminderLog: Array.isArray(rawLog)
        ? rawLog.filter((value) => typeof value === 'string').slice(-200)
        : [],
      timer: publicMode ? publicTimer(rawTimer) : isObject(rawTimer) ? rawTimer : null,
    },
    server: publicMode
      ? { accessIncluded: false, access: null, filesIncluded: false, learnFiles: [] }
      : {
          accessIncluded,
          access: serverAccess,
          filesIncluded: Boolean(learnFilesIncluded),
          learnFiles: normalizeServerLearnFiles(learnFiles),
        },
  };
}

/**
 * Reads and validates a backup (JSON text or object). Throws a German Error
 * when the file is not a Tagesklar backup or its data is unusable.
 */
export function validateBackup(input) {
  const raw = readBackupInput(input);
  if (!isObject(raw) || !isAcceptedBackupApp(raw.app) || raw.kind !== BACKUP_KIND) {
    throw new Error('Die Datei ist keine Tagesklar-Sicherung.');
  }
  const version = Number(raw.version);
  if (!Number.isInteger(version) || version < 1) {
    throw new Error('Die Datei ist keine gültige Tagesklar-Sicherung.');
  }
  if (version > BACKUP_VERSION) {
    throw new Error(
      'Diese Sicherung stammt aus einer neueren Version von Tagesklar. Bitte aktualisiere Tagesklar zuerst.',
    );
  }
  const data = isObject(raw.data) ? raw.data : {};
  const publicMode = IS_PUBLIC_APP;
  const hiddenInBackup = publicMode
    ? hasHiddenInput({
        store: data.store,
        settings: data.settings,
        reminderLog: data.reminderLog,
        timer: data.timer,
      })
    : false;
  const store = prepareImportedState(data.store);
  if (!store) {
    throw new Error(
      'Die Sicherung enthält keine gültigen Tagesklar-Daten. Bitte wähle eine andere Sicherung.',
    );
  }
  const settingsSource = isObject(data.settings) ? data.settings : {};
  const serverRaw = isObject(raw.server) ? raw.server : {};
  const accessIncluded = !publicMode && serverRaw.accessIncluded === true && isObject(serverRaw.access);
  let access = null;
  if (accessIncluded) {
    access = {
      sources: isObject(serverRaw.access.sources) ? serverRaw.access.sources : null,
      ai: isObject(serverRaw.access.ai) ? serverRaw.access.ai : null,
      kraken: isObject(serverRaw.access.kraken) ? serverRaw.access.kraken : null,
    };
  }
  const exportedAt = typeof raw.exportedAt === 'string' ? raw.exportedAt.slice(0, 80) : '';
  const credentialKinds = accessIncluded ? backupCredentialKinds(access) : [];
  const rawAccess = raw.server?.access;
  const hasAccessPayload =
    isObject(rawAccess) && Object.values(rawAccess).some((part) => part && Object.keys(part).length > 0);
  const secretFound = publicMode
    ? containsSecretData(raw) || hasAccessPayload || raw.server?.accessIncluded === true
    : false;
  const backup = {
    app: BACKUP_APP,
    kind: BACKUP_KIND,
    version: BACKUP_VERSION,
    exportedAt,
    includesCredentials: publicMode ? false : credentialKinds.length > 0,
    ...(publicMode ? { containsSecrets: secretFound } : {}),
    data: {
      store,
      settings: publicMode
        ? normalizePublicSettings(settingsSource)
        : {
            ...settingsSource,
            design: normalizeDesign(settingsSource.design),
            designVersion: SETTINGS_VERSION,
            reminders: normalizeReminders(settingsSource.reminders),
          },
      reminderLog: Array.isArray(data.reminderLog)
        ? data.reminderLog.filter((value) => typeof value === 'string').slice(-200)
        : [],
      timer: publicMode ? publicTimer(data.timer) : isObject(data.timer) ? data.timer : null,
    },
    server: publicMode
      ? { accessIncluded: false, access: null, filesIncluded: false, learnFiles: [] }
      : {
          accessIncluded,
          access,
          filesIncluded: serverRaw.filesIncluded !== false,
          learnFiles: normalizeServerLearnFiles(serverRaw.learnFiles),
        },
  };
  if (!publicMode) return backup;
  const cleaned = cleanDeepStrings(backup);
  return {
    ...cleaned.value,
    cleanedInput: hiddenInBackup || cleaned.removed > 0,
  };
}

/**
 * Writes the browser part of a backup into localStorage. Server access data
 * and learning files are restored separately through the local server.
 */
export function applyBackupLocal(rawBackup, storage = globalThis.localStorage) {
  const backup = validateBackup(rawBackup);
  const keys = [STORAGE_KEY, SETTINGS_KEY, REMINDER_LOG_KEY, TIMER_STORAGE_KEY];
  const previous = new Map();
  for (const key of keys) {
    try {
      previous.set(key, storage.getItem(key));
    } catch {
      previous.set(key, null);
    }
  }
  try {
    storage.setItem(STORAGE_KEY, JSON.stringify(backup.data.store));
    storage.setItem(SETTINGS_KEY, JSON.stringify(backup.data.settings));
    storage.setItem(REMINDER_LOG_KEY, JSON.stringify(backup.data.reminderLog));
    if (backup.data.timer) storage.setItem(TIMER_STORAGE_KEY, JSON.stringify(backup.data.timer));
    else storage.removeItem(TIMER_STORAGE_KEY);
  } catch {
    for (const key of keys) {
      try {
        const value = previous.get(key);
        if (value === null || value === undefined) storage.removeItem(key);
        else storage.setItem(key, value);
      } catch {
        // Best effort: keep the storage error as the reported reason.
      }
    }
    throw new Error(
      'Die Sicherung konnte nicht gespeichert werden. Der Speicher im Browser ist voll oder gesperrt.',
    );
  }
  return backup;
}

export function backupCredentialKinds(access) {
  // The public app has no server-side access data; never bundle or describe it.
  if (IS_PUBLIC_APP) return [];
  if (!isObject(access)) return [];
  const kinds = [];
  if (access.sources?.calendar?.url) kinds.push('ICS-Kalenderadresse');
  if (access.sources?.webuntis?.username || access.sources?.webuntis?.password) {
    kinds.push('WebUntis-Zugang');
  }
  const aiKeys = isObject(access.ai?.keys)
    ? Object.values(access.ai.keys).filter((value) => Boolean(value)).length
    : 0;
  if (aiKeys > 0) kinds.push('KI-Schlüssel');
  if (access.kraken?.spot?.apiKey) kinds.push('Kraken Spot (nur Lesen)');
  if (access.kraken?.futures?.apiKey) kinds.push('Kraken Futures (nur Lesen)');
  return kinds;
}

export function describeBackup(rawBackup) {
  const markedSecret = IS_PUBLIC_APP && rawBackup?.containsSecrets === true;
  const backup = validateBackup(rawBackup);
  const store = backup.data.store;
  const learning = store.learning || {};
  const trading = store.trading || {};
  const design = DESIGNS.find((item) => item.id === backup.data.settings.design);
  const planQuota = IS_PUBLIC_APP ? quotaSummary(store.aiQuota, new Date()) : null;
  const credentialKinds = backup.server.accessIncluded
    ? backupCredentialKinds(backup.server.access)
    : [];
  const date = new Date(backup.exportedAt);
  const exportedLabel = Number.isNaN(date.getTime())
    ? 'unbekanntem Datum'
    : new Intl.DateTimeFormat('de-DE', {
        day: '2-digit',
        month: '2-digit',
        year: 'numeric',
        hour: '2-digit',
        minute: '2-digit',
      }).format(date);
  return {
    exportedLabel,
    ...(IS_PUBLIC_APP ? { containsSecrets: Boolean(backup.containsSecrets || markedSecret) } : {}),
    accessIncluded: backup.server.accessIncluded,
    includesCredentials: credentialKinds.length > 0,
    filesIncluded: backup.server.filesIncluded,
    credentialKinds,
    counts: {
      tasks: store.tasks.length,
      events: store.events.length,
      projects: store.projects.length,
      dayClosures: Object.keys(store.dayClosures || {}).length,
      notes: Array.isArray(store.notes) ? store.notes.length : 0,
      grades: Array.isArray(store.grades) ? store.grades.length : 0,
      subjects: Array.isArray(learning.subjects) ? learning.subjects.length : 0,
      cards: Array.isArray(learning.cards) ? learning.cards.length : 0,
      exams: Array.isArray(learning.exams) ? learning.exams.length : 0,
      trades: Array.isArray(trading.trades) ? trading.trades.length : 0,
      learnFiles: backup.server.learnFiles.length,
      design: design?.name || backup.data.settings.design,
      ...(planQuota
        ? {
            plan: planQuota.plan.name,
            aiActionsUsed: planQuota.used,
            aiActionsLimit: planQuota.limit,
          }
        : {}),
    },
  };
}

export function backupFileName({ includeCredentials = false, now = new Date() } = {}) {
  const pad = (value) => String(value).padStart(2, '0');
  const date = `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}`;
  const time = `${pad(now.getHours())}${pad(now.getMinutes())}`;
  if (IS_PUBLIC_APP) return `dayclear-sicherung-${date}-${time}.json`;
  return `tagesklar-sicherung-${date}-${time}-${includeCredentials ? 'mit-zugaengen' : 'ohne-zugaenge'}.json`;
}
