import {
  createEmptyState,
  createFirstRunState,
  createSampleLearning,
  createSampleTrading,
  SCHEMA_VERSION,
} from './sampleData.js';
import { emptyLearning, normalizeLearning } from '../lib/learning.js';
import { emptyTrading, normalizeTrading } from '../lib/trading.js';
import { normalizeDayClosures } from '../lib/weekly.js';
import { IS_PUBLIC_APP, STORAGE_KEYS } from '../lib/appVariant.js';
import { normalizeAiQuota } from '../lib/aiPlans.js';
import { cleanDeepStrings } from '../lib/cleanInput.js';
import { parsePublicJson } from '../lib/publicInput.js';
import { normalizePublicProfileFields } from '../../app/src/publicSetup.js';
import { resolvePublicAccess } from '../../app/src/modules.js';

export const STORAGE_KEY = STORAGE_KEYS.store;

function isUsableState(value) {
  return (
    value &&
    typeof value === 'object' &&
    value.schemaVersion === SCHEMA_VERSION &&
    value.meta &&
    typeof value.meta === 'object' &&
    Array.isArray(value.tasks) &&
    Array.isArray(value.projects) &&
    Array.isArray(value.events) &&
    value.timetable &&
    typeof value.timetable === 'object' &&
    value.priorities &&
    typeof value.priorities === 'object'
  );
}

const PUBLIC_LIST_LIMITS = {
  tasks: 2000,
  projects: 500,
  events: 3000,
  schoolLessons: 3000,
  absences: 1000,
  notes: 500,
  grades: 500,
};
const PUBLIC_DAY_KEYS = ['mon', 'tue', 'wed', 'thu', 'fri', 'sat', 'sun'];

function cleanPublicRecord(item, requireId = true) {
  if (!item || typeof item !== 'object' || Array.isArray(item)) return null;
  const out = {};
  for (const [key, value] of Object.entries(item)) {
    if (key === '__proto__' || key === 'constructor' || key === 'prototype') continue;
    if (typeof value === 'string') out[key] = value.slice(0, key === 'note' || key === 'text' ? 20000 : 600);
    else if (typeof value === 'number' && Number.isFinite(value)) out[key] = value;
    else if (typeof value === 'boolean' || value === null) out[key] = value;
  }
  if (requireId && (typeof out.id !== 'string' || !out.id)) return null;
  return Object.keys(out).length ? out : null;
}

function cleanPublicList(value, limit, requireId = true) {
  if (!Array.isArray(value)) return [];
  return value
    .slice(0, limit)
    .map((item) => cleanPublicRecord(item, requireId))
    .filter(Boolean);
}

/** Public builds keep only known, primitive content in imported/saved state. */
function sanitizePublicState(state) {
  const nowIso = new Date().toISOString();
  const meta = state.meta && typeof state.meta === 'object' ? state.meta : {};
  const rawSync = state.sync && typeof state.sync === 'object' ? state.sync : {};
  const sync = {
    deviceId: typeof rawSync.deviceId === 'string' ? rawSync.deviceId.slice(0, 80) : '',
    revision: Number.isFinite(rawSync.revision) ? rawSync.revision : 0,
    lastSyncedAt: typeof rawSync.lastSyncedAt === 'string' ? rawSync.lastSyncedAt.slice(0, 40) : null,
  };
  const timetable = {};
  for (const key of PUBLIC_DAY_KEYS) {
    timetable[key] = cleanPublicList(state.timetable?.[key], 120, false);
  }
  const timetableWeeks = cleanPublicList(state.timetableWeeks, 200, true);
  const priorities = {};
  if (state.priorities && typeof state.priorities === 'object') {
    for (const [key, value] of Object.entries(state.priorities)
      .filter(([dateKey, list]) => /^\d{4}-\d{2}-\d{2}$/.test(dateKey) && Array.isArray(list))
      .slice(0, 400)) {
      priorities[key] = value
        .slice(0, 100)
        .filter((entry) => typeof entry === 'string')
        .map((entry) => entry.slice(0, 120));
    }
  }
  const sanitized = {
    schemaVersion: state.schemaVersion,
    aiQuota: normalizeAiQuota(state.aiQuota),
    meta: {
      ownerName: typeof meta.ownerName === 'string' ? meta.ownerName.slice(0, 120) : '',
      sampleData: meta.sampleData === true,
      onboardingDone: meta.onboardingDone !== false,
      ...normalizePublicProfileFields(meta),
      ...resolvePublicAccess(meta),
      createdAt: typeof meta.createdAt === 'string' ? meta.createdAt.slice(0, 40) : nowIso,
      updatedAt: typeof meta.updatedAt === 'string' ? meta.updatedAt.slice(0, 40) : nowIso,
    },
    sync,
    sources: {
      calendar: { status: 'planned', accounts: [] },
      iserv: { status: 'planned', accounts: [] },
      webuntis: { status: 'planned', accounts: [] },
      other: { status: 'planned', accounts: [] },
    },
    tasks: cleanPublicList(state.tasks, PUBLIC_LIST_LIMITS.tasks),
    timetable,
    timetableWeeks,
    projects: cleanPublicList(state.projects, PUBLIC_LIST_LIMITS.projects),
    priorities,
    events: cleanPublicList(state.events, PUBLIC_LIST_LIMITS.events),
    dayClosures: state.dayClosures,
    schoolLessons: cleanPublicList(state.schoolLessons, PUBLIC_LIST_LIMITS.schoolLessons, false),
    absences: cleanPublicList(state.absences, PUBLIC_LIST_LIMITS.absences, false),
    notes: cleanPublicList(state.notes, PUBLIC_LIST_LIMITS.notes),
    grades: cleanPublicList(state.grades, PUBLIC_LIST_LIMITS.grades),
    learning: state.learning,
    trading: state.trading,
  };
  // Hidden/control characters (tag smuggling, zero-width, bidi) never reach storage.
  return cleanDeepStrings(sanitized).value;
}

/** Adds fields that were introduced after the first schema version. */
function normalizeState(state) {
  // Existing sample-data browsers get the sample learning content once.
  // The public app starts empty and never seeds sample content from the private app.
  const cleanState = IS_PUBLIC_APP ? sanitizePublicState(state) : state;
  const learning = cleanState.learning
    ? normalizeLearning(cleanState.learning)
    : !IS_PUBLIC_APP && cleanState.meta?.sampleData
      ? createSampleLearning()
      : emptyLearning();
  // Existing sample-data browsers get the sample trades once as well.
  const trading = cleanState.trading
    ? normalizeTrading(cleanState.trading)
    : !IS_PUBLIC_APP && cleanState.meta?.sampleData
      ? createSampleTrading()
      : emptyTrading();
  return {
    ...cleanState,
    meta: {
      ...cleanState.meta,
      ownerName: typeof cleanState.meta?.ownerName === 'string' ? cleanState.meta.ownerName : '',
      // Older saved states were already in use before the setup wizard existed.
      onboardingDone: cleanState.meta?.onboardingDone !== false,
    },
    ...(IS_PUBLIC_APP ? { aiQuota: normalizeAiQuota(cleanState.aiQuota) } : {}),
    schoolLessons: Array.isArray(cleanState.schoolLessons) ? cleanState.schoolLessons : [],
    absences: Array.isArray(cleanState.absences) ? cleanState.absences : [],
    dayClosures: normalizeDayClosures(cleanState.dayClosures),
    learning,
    trading,
  };
}

/** Loads local data. Future schema versions can be migrated here. */
/** Validates and normalises imported state (used by backup restore). */
export function prepareImportedState(value) {
  return isUsableState(value) ? normalizeState(value) : null;
}

export function loadState() {
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return createFirstRunState();
    if (IS_PUBLIC_APP) {
      const parsedPublic = parsePublicJson(raw, {
        maxChars: 3000000,
        maxDepth: 24,
        maxNodes: 150000,
      });
      if (!parsedPublic.ok) return createFirstRunState();
      return isUsableState(parsedPublic.value)
        ? normalizeState(parsedPublic.value)
        : createFirstRunState();
    }
    const parsed = JSON.parse(raw);
    return isUsableState(parsed) ? normalizeState(parsed) : createFirstRunState();
  } catch {
    return createFirstRunState();
  }
}

export function saveState(state) {
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
    return true;
  } catch {
    return false;
  }
}

export { createEmptyState, createFirstRunState };
