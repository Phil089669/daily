/**
 * Public local store for the Dayclear app.
 *
 * Same format and sanitising rules as the shared store, but without sample
 * content, trading or the private app modules. This keeps the first visit
 * small while backups stay compatible.
 */
import { STORAGE_KEYS } from '../../../src/lib/appVariant.js';
import { notifyBeforeDataWrite } from '../../../src/lib/dataWriteEvent.js';
import { normalizeAiQuota } from '../../../src/lib/aiPlans.js';
import { cleanDeepStrings } from '../../../src/lib/cleanInput.js';
import { PUBLIC_BACKUP_MAX_CHARS, parsePublicJson } from '../../../src/lib/publicInput.js';
import { normalizePublicProfileFields } from '../publicSetup.js';
import { resolvePublicAccess } from '../modules.js';

export const STORAGE_KEY = STORAGE_KEYS.store;
const SCHEMA_VERSION = 1;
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

function makeId(prefix) {
  const random =
    typeof crypto !== 'undefined' && crypto.randomUUID
      ? crypto.randomUUID()
      : `${Date.now()}-${Math.random().toString(36).slice(2, 10)}`;
  return `${prefix}-${random}`;
}

function emptyTrading() {
  return {
    trades: [],
    krakenAccount: {
      futuresPortfolioValue: null,
      futuresUnrealizedPnl: null,
      futuresCurrency: 'USD',
      spotBalances: [],
      updatedAt: null,
    },
  };
}

const LEARNING_LIST_KEYS = [
  'subjects',
  'exams',
  'materials',
  'notes',
  'cards',
  'quizzes',
  'missedQuestions',
  'mockAttempts',
  'library',
  'plans',
  'sessions',
  'reviews',
  'trainerTopics',
  'trainerAttempts',
  'trainerReviews',
  'gradeHistory',
];

function emptyLearning() {
  return {
    subjects: [],
    exams: [],
    materials: [],
    notes: [],
    cards: [],
    examSubjects: {},
    quizzes: [],
    missedQuestions: [],
    mockAttempts: [],
    library: [],
    plans: [],
    sessions: [],
    reviews: [],
    trainerTopics: [],
    trainerAttempts: [],
    trainerReviews: [],
  };
}

// Stored learning state is already normalised; keep the shape safe without
// pulling the full learning normaliser into the first visit.
function normalizeLearningLite(raw) {
  const base = emptyLearning();
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return base;
  const out = { ...base, ...raw };
  for (const key of LEARNING_LIST_KEYS) {
    if (!Array.isArray(out[key])) out[key] = [];
  }
  if (!out.examSubjects || typeof out.examSubjects !== 'object' || Array.isArray(out.examSubjects)) {
    out.examSubjects = {};
  }
  if (!out.topicHistory || typeof out.topicHistory !== 'object' || Array.isArray(out.topicHistory)) {
    out.topicHistory = { days: [], weeks: [] };
  }
  return out;
}

function normalizeDayClosuresLite(value) {
  const out = {};
  if (!value || typeof value !== 'object' || Array.isArray(value)) return out;
  for (const [date, entry] of Object.entries(value)) {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) continue;
    if (!entry || typeof entry !== 'object' || Array.isArray(entry)) continue;
    out[date] = entry;
  }
  return out;
}

function baseState(now) {
  const iso = now.toISOString();
  return {
    schemaVersion: SCHEMA_VERSION,
    meta: {
      ownerName: '',
      sampleData: false,
      onboardingDone: true,
      createdAt: iso,
      updatedAt: iso,
    },
    sync: {
      deviceId: makeId('device'),
      revision: 0,
      lastSyncedAt: null,
    },
    sources: {
      calendar: { status: 'planned', accounts: [] },
      iserv: { status: 'planned', accounts: [] },
      webuntis: { status: 'planned', accounts: [] },
      other: { status: 'planned', accounts: [] },
    },
    tasks: [],
    timetable: { mon: [], tue: [], wed: [], thu: [], fri: [] },
    projects: [],
    priorities: {},
    events: [],
    dayClosures: {},
    schoolLessons: [],
    absences: [],
    learning: emptyLearning(),
    trading: emptyTrading(),
  };
}

function createEmptyState(now = new Date()) {
  return baseState(now);
}

function createFirstRunState(now = new Date()) {
  const state = baseState(now);
  state.meta = { ...state.meta, ownerName: '', sampleData: false, onboardingDone: false };
  return state;
}

function isUsableState(value) {
  return Boolean(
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
      typeof value.priorities === 'object',
  );
}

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
    timetableWeeks: cleanPublicList(state.timetableWeeks, 200, true),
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
  return cleanDeepStrings(sanitized).value;
}

function normalizeState(state) {
  const cleanState = sanitizePublicState(state);
  const learning = normalizeLearningLite(cleanState.learning);
  return {
    ...cleanState,
    meta: {
      ...cleanState.meta,
      ownerName: typeof cleanState.meta?.ownerName === 'string' ? cleanState.meta.ownerName : '',
      onboardingDone: cleanState.meta?.onboardingDone !== false,
    },
    aiQuota: normalizeAiQuota(cleanState.aiQuota),
    schoolLessons: Array.isArray(cleanState.schoolLessons) ? cleanState.schoolLessons : [],
    absences: Array.isArray(cleanState.absences) ? cleanState.absences : [],
    dayClosures: normalizeDayClosuresLite(cleanState.dayClosures),
    learning,
    trading: cleanState.trading || emptyTrading(),
  };
}

export function prepareImportedState(value) {
  return isUsableState(value) ? normalizeState(value) : null;
}

export function loadState() {
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return createFirstRunState();
    const parsedPublic = parsePublicJson(raw, {
      maxChars: PUBLIC_BACKUP_MAX_CHARS,
      maxDepth: 24,
      maxNodes: 200000,
    });
    if (!parsedPublic.ok) return createFirstRunState();
    return isUsableState(parsedPublic.value)
      ? normalizeState(parsedPublic.value)
      : createFirstRunState();
  } catch {
    return createFirstRunState();
  }
}

export function saveState(state) {
  try {
    const nextRaw = JSON.stringify(state);
    const previousRaw = window.localStorage.getItem(STORAGE_KEY);
    if (previousRaw && previousRaw !== nextRaw) notifyBeforeDataWrite();
    window.localStorage.setItem(STORAGE_KEY, nextRaw);
    return true;
  } catch {
    return false;
  }
}

export { createEmptyState, createFirstRunState };
