/**
 * Lightweight grade normalisation for the public start path.
 *
 * Stored data was already graded and normalised by the full grading module.
 * This keeps the saved rich fields and rubric shape intact without loading
 * the full grading logic on the first visit. The grades area uses the full
 * module when it opens.
 */
const isObject = (value) => Boolean(value) && typeof value === 'object' && !Array.isArray(value);

const cleanText = (value, max = 400) =>
  String(value ?? '')
    .replace(/[\u0000-\u001f\u007f]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, max);

const roundHalf = (value) => Math.round((Number(value) || 0) * 2) / 2;

const MATH_PATTERN =
  /(berechne|rechne|gleichung|ableitung|integral|fläche|flaeche|umfang|volumen|satz des|pythagoras|prozent|formel|bruch|term|x\s*=|y\s*=|funktion|steigung|wahrscheinlichkeit)/i;

function splitPoints(totalPoints, weights) {
  const totalUnits = Math.max(1, Math.round(Math.max(0.5, roundHalf(totalPoints || 5)) * 2));
  const list = weights.length ? weights : [1];
  const count = Math.max(1, Math.min(list.length, totalUnits));
  const used = list.slice(0, count);
  const weightSum = used.reduce((sum, value) => sum + Math.max(0.01, Number(value) || 0), 0);
  const units = used.map((weight) =>
    Math.max(1, Math.floor((totalUnits * Math.max(0.01, Number(weight) || 0)) / weightSum)),
  );
  let diff = totalUnits - units.reduce((sum, value) => sum + value, 0);
  let guard = 0;
  while (diff > 0 && guard < 200) {
    let best = 0;
    for (let index = 1; index < units.length; index += 1) {
      if (used[index] > used[best]) best = index;
    }
    units[best] += 1;
    diff -= 1;
    guard += 1;
  }
  guard = 0;
  while (diff < 0 && guard < 200) {
    let best = -1;
    for (let index = 0; index < units.length; index += 1) {
      if (units[index] > 1 && (best < 0 || units[index] > units[best])) best = index;
    }
    if (best < 0) break;
    units[best] -= 1;
    diff += 1;
    guard += 1;
  }
  return units.map((value) => value / 2);
}

function defaultCriteria(task = {}) {
  const maxPoints = Math.max(0.5, roundHalf(task.points ?? task.maxPoints ?? 5) || 5);
  const text = `${task.prompt || ''} ${task.topic || ''} ${task.answer || ''}`;
  const isMath = MATH_PATTERN.test(text);
  const templates = isMath
    ? [
        { criterion: 'Rechenweg', weight: 35, expectation: 'Jeder Schritt ist nachvollziehbar und begründet.' },
        { criterion: 'Inhalt', weight: 30, expectation: 'Der Ansatz und die Kernaussagen sind fachlich richtig.' },
        { criterion: 'Vollständigkeit', weight: 20, expectation: 'Alle gefragten Teile sind bearbeitet.' },
        { criterion: 'Fachbegriffe', weight: 15, expectation: 'Fachbegriffe und Formeln werden korrekt benutzt.' },
      ]
    : [
        { criterion: 'Inhalt', weight: 40, expectation: 'Die Kernaussagen sind fachlich richtig und treffen die Frage.' },
        { criterion: 'Vollständigkeit', weight: 30, expectation: 'Alle gefragten Aspekte sind bearbeitet.' },
        { criterion: 'Fachbegriffe', weight: 20, expectation: 'Fachbegriffe werden korrekt und gezielt benutzt.' },
        { criterion: 'Aufbau', weight: 10, expectation: 'Die Antwort ist sinnvoll gegliedert und nachvollziehbar.' },
      ];
  const units = Math.max(1, Math.round(maxPoints * 2));
  const chosen = templates.slice(0, Math.max(1, Math.min(templates.length, units)));
  const points = splitPoints(maxPoints, chosen.map((entry) => entry.weight));
  return chosen.map((entry, index) => ({
    criterion: entry.criterion,
    maxPoints: points[index],
    expectation: entry.expectation,
  }));
}

export function normalizeRubric(raw, task = {}) {
  const maxPoints = Math.max(0.5, roundHalf(task.points ?? task.maxPoints ?? 5) || 5);
  const list = Array.isArray(raw)
    ? raw
    : Array.isArray(raw?.criteria)
      ? raw.criteria
      : Array.isArray(raw?.kriterien)
        ? raw.kriterien
        : [];
  const parsed = [];
  const seen = new Set();
  for (const entry of list) {
    if (!isObject(entry)) continue;
    const criterion = cleanText(
      entry.criterion ?? entry.name ?? entry.kriterium ?? entry.aspect ?? entry.titel ?? '',
      60,
    );
    if (!criterion) continue;
    const key = criterion.toLowerCase();
    if (seen.has(key)) continue;
    seen.add(key);
    const rawMax = Number(entry.maxPoints ?? entry.punkte ?? entry.points ?? entry.max ?? 0);
    parsed.push({
      criterion,
      weight: Number.isFinite(rawMax) && rawMax > 0 ? rawMax : 1,
      expectation: cleanText(
        entry.expectation ?? entry.erwartung ?? entry.description ?? entry.beschreibung ?? '',
        260,
      ),
    });
    if (parsed.length >= 6) break;
  }
  if (!parsed.length) return defaultCriteria({ ...task, points: maxPoints });
  const units = Math.max(1, Math.round(maxPoints * 2));
  const fitting = parsed.slice(0, Math.max(1, Math.min(parsed.length, units)));
  const points = splitPoints(maxPoints, fitting.map((entry) => entry.weight));
  const defaults = defaultCriteria({ ...task, points: maxPoints });
  return fitting.map((entry, index) => {
    const fallback = defaults.find(
      (candidate) => candidate.criterion.toLowerCase() === entry.criterion.toLowerCase(),
    );
    return {
      criterion: entry.criterion,
      maxPoints: points[index],
      expectation:
        entry.expectation ||
        fallback?.expectation ||
        `Volle Punkte, wenn „${entry.criterion}“ fachlich richtig und vollständig bearbeitet ist.`,
    };
  });
}

const RICH_GRADE_KEYS = [
  'criteria',
  'grade',
  'percent',
  'verdict',
  'reason',
  'strengths',
  'improvements',
  'example',
  'empty',
  'gradeLabel',
  'gradeWord',
];

export function normalizeStoredGradeFields(raw, task = {}) {
  if (!isObject(raw)) return {};
  if (!RICH_GRADE_KEYS.some((key) => Object.hasOwn(raw, key))) return {};
  const out = {};
  for (const key of RICH_GRADE_KEYS) {
    if (Object.hasOwn(raw, key) && raw[key] !== undefined) out[key] = raw[key];
  }
  if (Object.hasOwn(raw, 'feedback') && raw.feedback && !task.feedback) {
    out.feedback = raw.feedback;
  }
  if (Object.hasOwn(raw, 'missing') && raw.missing && !task.missing) out.missing = raw.missing;
  if (Object.hasOwn(raw, 'repeat') && raw.repeat && !task.repeat) out.repeat = raw.repeat;
  return out;
}

export function normalizeGradeHistory(raw) {
  if (!Array.isArray(raw)) return [];
  const out = [];
  for (const item of raw.slice(0, 220)) {
    if (!isObject(item)) continue;
    const id = cleanText(item.id, 120);
    if (!id) continue;
    const kind = item.kind === 'quiz' ? 'quiz' : 'mock';
    const gradeRaw = Number(item.grade);
    const grade =
      Number.isInteger(gradeRaw) && gradeRaw >= 1 && gradeRaw <= 6 ? gradeRaw : null;
    const totalPoints = Math.max(0, roundHalf(item.totalPoints));
    const earnedPoints = Math.min(totalPoints, Math.max(0, roundHalf(item.earnedPoints)));
    const percent = Math.min(100, Math.max(0, Math.round(Number(item.percent) || 0)));
    out.push({
      ...item,
      id,
      attemptId: cleanText(item.attemptId, 120),
      kind,
      title: cleanText(item.title, 100) || (kind === 'quiz' ? 'Quiz' : 'Probeklausur'),
      subjectId: cleanText(item.subjectId, 64),
      examId: cleanText(item.examId, 100) || null,
      libraryId: cleanText(item.libraryId, 80) || null,
      totalPoints,
      earnedPoints,
      percent,
      grade,
      empty: item.empty === true || grade === null,
      completedAt: cleanText(item.completedAt, 40),
      criteria: Array.isArray(item.criteria) ? item.criteria.filter(isObject) : [],
      tasks: Array.isArray(item.tasks) ? item.tasks.filter(isObject) : [],
    });
  }
  return out;
}
