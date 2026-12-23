/**
 * Generic setup data and pure helpers for the public Dayclear app.
 * No React, no DOM: the wizard, settings and Node tests share these helpers.
 */
import {
  DEFAULT_SUBJECT_COLOR,
  DEFAULT_SUBJECT_ICON,
  EXAM_TYPES,
  examTypeLabel,
  normalizeLearning,
} from '../../src/lib/learning.js';
import { isValidSetupDate, normalizeFirstName, normalizeSubjectName } from '../../src/lib/setup.js';
import { applyTimetableRows } from '../../src/lib/photoImport.js';
import { normalizeExamDayState } from './examDay.js';
import { normalizeModules, normalizeRole, resolvePublicAccess, rolePreset } from './modules.js';

export const PUBLIC_GRADES = ['5', '6', '7', '8', '9', '10', '11', '12', '13'];

export const PUBLIC_STATES = [
  'Baden-Württemberg',
  'Bayern',
  'Berlin',
  'Brandenburg',
  'Bremen',
  'Hamburg',
  'Hessen',
  'Mecklenburg-Vorpommern',
  'Niedersachsen',
  'Nordrhein-Westfalen',
  'Rheinland-Pfalz',
  'Saarland',
  'Sachsen',
  'Sachsen-Anhalt',
  'Schleswig-Holstein',
  'Thüringen',
];

export const PUBLIC_SCHOOL_TYPES = [
  'Hauptschule',
  'Realschule',
  'Gymnasium',
  'Gesamtschule',
  'Berufliche Schule',
  'Förderschule',
  'Andere Schule',
];

export const PUBLIC_GRADUATIONS = [
  { id: '', label: 'Noch offen' },
  { id: 'hauptschulabschluss', label: 'Hauptschulabschluss' },
  { id: 'realschule', label: 'Realschule' },
  { id: 'abitur', label: 'Abitur' },
];

/** Common subjects across German schools; every suggestion can be removed or extended. */
export const COMMON_SUBJECTS = [
  { name: 'Mathematik', color: 'blue', icon: 'calculator' },
  { name: 'Deutsch', color: 'violet', icon: 'book' },
  { name: 'Englisch', color: 'sky', icon: 'languages' },
  { name: 'Französisch', color: 'sky', icon: 'languages' },
  { name: 'Spanisch', color: 'sky', icon: 'languages' },
  { name: 'Latein', color: 'sky', icon: 'languages' },
  { name: 'Physik', color: 'teal', icon: 'atom' },
  { name: 'Chemie', color: 'amber', icon: 'flask' },
  { name: 'Biologie', color: 'indigo', icon: 'leaf' },
  { name: 'Geschichte', color: 'amber', icon: 'landmark' },
  { name: 'Politik', color: 'indigo', icon: 'scale' },
  { name: 'Erdkunde', color: 'teal', icon: 'globe' },
  { name: 'Informatik', color: 'blue', icon: 'code' },
  { name: 'Wirtschaft', color: 'indigo', icon: 'scale' },
  { name: 'Religion / Ethik', color: 'violet', icon: 'book' },
  { name: 'Kunst', color: 'amber', icon: 'palette' },
  { name: 'Musik', color: 'violet', icon: 'music' },
  { name: 'Sport', color: 'teal', icon: 'book' },
];

const SUBJECT_COLOR_CYCLE = ['blue', 'violet', 'sky', 'teal', 'amber', 'indigo'];

function defaultMakeId(prefix) {
  return `${prefix}-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`;
}

function cleanLine(value, max = 60) {
  return String(value ?? '')
    .replace(/[\u0000-\u001f\u007f]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, max);
}

/** Normalises the optional profile fields from setup and settings. */
export function normalizePublicProfileFields(input = {}) {
  const source = input && typeof input === 'object' ? input : {};
  const grade = String(source.grade ?? '').trim();
  const graduation = String(source.graduation ?? '').trim();
  const schoolState = cleanLine(source.schoolState ?? source.state ?? '', 60);
  const schoolType = cleanLine(source.schoolType ?? '', 60);
  return {
    grade: PUBLIC_GRADES.includes(grade) ? grade : '',
    schoolState: PUBLIC_STATES.includes(schoolState) ? schoolState : '',
    schoolType: PUBLIC_SCHOOL_TYPES.includes(schoolType) ? schoolType : '',
    graduation: PUBLIC_GRADUATIONS.some((entry) => entry.id === graduation && graduation !== '')
      ? graduation
      : '',
    examDay: normalizeExamDayState(source.examDay),
  };
}

/** Adds the generic public profile, role and module fields to a normalised state. */
export function withPublicProfile(state) {
  const safe = state && typeof state === 'object' ? state : {};
  return {
    ...safe,
    meta: {
      ...(safe.meta || {}),
      ...normalizePublicProfileFields(safe.meta || {}),
      ...resolvePublicAccess(safe.meta || {}),
    },
  };
}

/** Validation for exam rows: empty rows are allowed, half-filled or past rows get a calm hint. */
export function validatePublicExams(exams, today) {
  const list = Array.isArray(exams) ? exams : [];
  for (const row of list) {
    const subject = normalizeSubjectName(row?.subject ?? '');
    const date = String(row?.date || '').trim();
    if (!subject && !date) continue;
    if (!subject) return 'Bitte wähle für jede Prüfung ein Fach.';
    if (!date || !isValidSetupDate(date)) return 'Bitte wähle für jede Prüfung ein gültiges Datum.';
    if (today && date < today) return 'Das Datum der Prüfung muss heute oder später sein.';
  }
  return '';
}

export function isPublicExamType(type) {
  return EXAM_TYPES.some((entry) => entry.id === type);
}

export function publicExamTitle(type, subjectName) {
  return type === 'abschlusspruefung'
    ? `Abschlussprüfung ${subjectName}`
    : `Prüfung ${subjectName}`;
}

/**
 * Applies the public wizard result to the store. Keeps existing content,
 * creates missing subjects and adds any number of valid exam dates.
 */
export function buildPublicSetupChanges(
  previous,
  setup = {},
  { now = new Date(), makeId = defaultMakeId } = {},
) {
  const date = now instanceof Date ? now : new Date(now);
  const iso = Number.isNaN(date.getTime()) ? new Date().toISOString() : date.toISOString();
  const current = normalizeLearning(previous?.learning);
  const subjects = [...current.subjects];
  const exams = [...current.exams];
  const usedIds = new Set([...subjects.map((subject) => subject.id), ...exams.map((exam) => exam.id)]);

  const nextId = (prefix) => {
    let id = makeId(prefix);
    let guard = 0;
    while (usedIds.has(id) && guard < 20) {
      id = makeId(prefix);
      guard += 1;
    }
    usedIds.add(id);
    return id;
  };

  const ensureSubject = (rawName) => {
    const name = normalizeSubjectName(rawName);
    if (!name) return null;
    const existing = subjects.find(
      (subject) => String(subject.name || '').trim().toLowerCase() === name.toLowerCase(),
    );
    if (existing) return existing;
    const suggestion = COMMON_SUBJECTS.find(
      (entry) => entry.name.toLowerCase() === name.toLowerCase(),
    );
    const record = {
      id: nextId('subject'),
      name,
      color:
        suggestion?.color ||
        SUBJECT_COLOR_CYCLE[subjects.length % SUBJECT_COLOR_CYCLE.length] ||
        DEFAULT_SUBJECT_COLOR,
      icon: suggestion?.icon || DEFAULT_SUBJECT_ICON,
      createdAt: iso,
      updatedAt: iso,
    };
    subjects.push(record);
    return record;
  };

  const subjectNames = Array.isArray(setup?.subjectNames) ? setup.subjectNames : [];
  for (const name of subjectNames) ensureSubject(name);

  const examRows = Array.isArray(setup?.exams) ? setup.exams : [];
  for (const row of examRows) {
    const subjectName = normalizeSubjectName(row?.subject ?? row?.subjectName);
    const examDate = String(row?.date || '').trim();
    if (!subjectName || !isValidSetupDate(examDate)) continue;
    const subject = ensureSubject(subjectName);
    if (!subject) continue;
    const type = isPublicExamType(row?.type) ? row.type : 'klassenarbeit';
    exams.push({
      id: nextId('exam'),
      title: publicExamTitle(type, subject.name),
      subjectId: subject.id,
      date: examDate,
      type,
      note: '',
      createdAt: iso,
      updatedAt: iso,
      source: 'local',
      externalId: null,
    });
  }

  const role = normalizeRole(setup?.role);
  const modules = Array.isArray(setup?.modules)
    ? normalizeModules(setup.modules)
    : rolePreset(role);

  // A confirmed timetable photo result is saved together with the setup.
  const timetableRows = Array.isArray(setup?.timetable) ? setup.timetable : [];
  const timetableChanges = timetableRows.length
    ? applyTimetableRows(previous, timetableRows, { mode: 'add', makeId: nextId, now: date })
    : null;

  return {
    meta: {
      ...(previous?.meta || {}),
      ...normalizePublicProfileFields({
        ...(setup || {}),
        examDay: setup?.examDay ?? previous?.meta?.examDay,
      }),
      ownerName: normalizeFirstName(setup?.name),
      onboardingDone: true,
      role,
      modules,
      // A fresh setup starts the tour once; existing users never get tourDone false.
      tourDone: false,
    },
    learning: { ...current, subjects, exams },
    ...(timetableChanges?.ok
      ? { timetable: timetableChanges.timetable, timetableWeeks: timetableChanges.timetableWeeks }
      : {}),
  };
}

export { examTypeLabel };
