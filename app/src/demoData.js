/**
 * Demo content for visitors ("Demo ansehen"): a few tasks, a timetable,
 * flashcards and one final exam date, all relative to today so the demo stays
 * useful on every day. Pure data builder, never reads real browser storage.
 */
import { createSampleState } from '../../src/data/sampleData.js';
import { addDays, toDateKey } from '../../src/lib/dates.js';
import { buildFinalExamRecord } from './finalExam.js';
import { rolePreset } from './modules.js';

export const DEMO_SOURCE = 'demo';
export const DEMO_OWNER_NAME = 'Mia';
export const DEMO_FINAL_EXAM_SUBJECT_ID = 'subject-math';
export const DEMO_FINAL_EXAM_SUBJECT_NAME = 'Mathematik';

const DEMO_TOPICS = [
  ['demo-topic-derivatives', 'Ableitungsregeln', 'safe'],
  ['demo-topic-chain', 'Kettenregel', 'safe'],
  ['demo-topic-extrema', 'Extremstellen', 'unsure'],
  ['demo-topic-roots', 'Nullstellen', 'cannot'],
  ['demo-topic-integral', 'Integralrechnung', 'unsure'],
  ['demo-topic-stochastics', 'Stochastik', 'cannot'],
];

export function buildDemoState(now = new Date()) {
  const date = now instanceof Date && !Number.isNaN(now.getTime()) ? now : new Date();
  const iso = date.toISOString();
  const today = toDateKey(date);
  const state = createSampleState(date);
  const record = { source: 'local', externalId: null, createdAt: iso, updatedAt: iso };

  state.meta = {
    ...state.meta,
    ownerName: DEMO_OWNER_NAME,
    grade: '10',
    schoolState: 'Nordrhein-Westfalen',
    schoolType: 'Gymnasium',
    graduation: 'realschule',
    onboardingDone: true,
    tourDone: true,
    role: 'schueler',
    modules: rolePreset('schueler'),
    finalExamChoice: true,
    sampleData: true,
    updatedAt: iso,
  };

  const finalExam = buildFinalExamRecord({
    id: 'demo-exam-final',
    subjectId: DEMO_FINAL_EXAM_SUBJECT_ID,
    subjectName: DEMO_FINAL_EXAM_SUBJECT_NAME,
    date: addDays(today, 10),
    now: iso,
  });
  state.learning = {
    ...state.learning,
    exams: [
      ...(state.learning.exams || []).filter((exam) => exam?.type !== 'abschlusspruefung'),
      finalExam,
    ].filter(Boolean),
    trainerTopics: DEMO_TOPICS.map(([id, title, status]) => ({
      id,
      subjectId: DEMO_FINAL_EXAM_SUBJECT_ID,
      title,
      status,
      ...record,
    })),
  };

  // Keep the demo clearly labelled in its own state; the demo banner is the
  // visible label, this flag never changes real data.
  state.meta.sampleData = true;

  return state;
}

/** Human-checkable summary used by tests and the demo session. */
export function summarizeDemoState(state) {
  const learning = state?.learning || {};
  const timetable = state?.timetable || {};
  return {
    tasks: Array.isArray(state?.tasks) ? state.tasks.length : 0,
    lessons: Object.values(timetable).reduce((sum, list) => sum + (Array.isArray(list) ? list.length : 0), 0),
    cards: Array.isArray(learning.cards) ? learning.cards.length : 0,
    finalExamDate: (learning.exams || []).find((exam) => exam?.type === 'abschlusspruefung')?.date || '',
    subjects: Array.isArray(learning.subjects) ? learning.subjects.length : 0,
  };
}
