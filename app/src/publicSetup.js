/**
 * Generic setup data and pure helpers for the public Dayclear app.
 * No React, no DOM: settings, profile fields and Node tests share these helpers.
 */
import { EXAM_TYPES, examTypeLabel } from './app/learningLite.js';
import { isValidSetupDate, normalizeSubjectName } from '../../src/lib/setup.js';
import { normalizeExamDayState } from './app/examDayLite.js';
import { resolvePublicAccess } from './modules.js';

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

export { examTypeLabel };
