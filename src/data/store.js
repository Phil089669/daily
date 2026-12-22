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

/** Adds fields that were introduced after the first schema version. */
function normalizeState(state) {
  // Existing sample-data browsers get the sample learning content once.
  // The public app starts empty and never seeds sample content from the private app.
  const learning = state.learning
    ? normalizeLearning(state.learning)
    : !IS_PUBLIC_APP && state.meta?.sampleData
      ? createSampleLearning()
      : emptyLearning();
  // Existing sample-data browsers get the sample trades once as well.
  const trading = state.trading
    ? normalizeTrading(state.trading)
    : !IS_PUBLIC_APP && state.meta?.sampleData
      ? createSampleTrading()
      : emptyTrading();
  return {
    ...state,
    meta: {
      ...state.meta,
      ownerName: typeof state.meta?.ownerName === 'string' ? state.meta.ownerName : '',
      // Older saved states were already in use before the setup wizard existed.
      onboardingDone: state.meta?.onboardingDone !== false,
    },
    schoolLessons: Array.isArray(state.schoolLessons) ? state.schoolLessons : [],
    absences: Array.isArray(state.absences) ? state.absences : [],
    dayClosures: normalizeDayClosures(state.dayClosures),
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
