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

// The history helpers below mirror src/lib/grades.js so raw and stored grade
// history normalize to the same canonical shape on the start path.
const GRADE_SCALE = Object.freeze([
  { grade: 1, minPercent: 92, label: 'sehr gut' },
  { grade: 2, minPercent: 81, label: 'gut' },
  { grade: 3, minPercent: 67, label: 'befriedigend' },
  { grade: 4, minPercent: 50, label: 'ausreichend' },
  { grade: 5, minPercent: 30, label: 'mangelhaft' },
  { grade: 6, minPercent: 0, label: 'ungenügend' },
]);
const MAX_GRADE_HISTORY = 220;

const clampPoints = (value, max) => {
  const maxSafe = Math.max(0, roundHalf(max));
  const num = Number(value);
  if (!Number.isFinite(num)) return 0;
  return Math.min(maxSafe, Math.max(0, roundHalf(num)));
};

const clampPercent = (value) => {
  const num = Number(value);
  if (!Number.isFinite(num)) return 0;
  return Math.min(100, Math.max(0, Math.round(num)));
};

function gradeForPercent(percent) {
  const pct = clampPercent(percent);
  return GRADE_SCALE.find((entry) => pct >= entry.minPercent) || GRADE_SCALE[GRADE_SCALE.length - 1];
}

function fitUnits(values, maxUnits, targetUnits) {
  const fitted = values.map((value, index) =>
    Math.min(maxUnits[index], Math.max(0, Math.round(Number(value) || 0))),
  );
  let diff = targetUnits - fitted.reduce((sum, value) => sum + value, 0);
  let guard = 0;
  while (diff > 0 && guard < 400) {
    let best = -1;
    for (let index = 0; index < fitted.length; index += 1) {
      const room = maxUnits[index] - fitted[index];
      if (room <= 0) continue;
      if (best < 0 || room > maxUnits[best] - fitted[best]) best = index;
    }
    if (best < 0) break;
    fitted[best] += 1;
    diff -= 1;
    guard += 1;
  }
  guard = 0;
  while (diff < 0 && guard < 400) {
    let best = -1;
    for (let index = 0; index < fitted.length; index += 1) {
      if (fitted[index] <= 0) continue;
      if (best < 0 || fitted[index] > fitted[best]) best = index;
    }
    if (best < 0) break;
    fitted[best] -= 1;
    diff += 1;
    guard += 1;
  }
  return fitted;
}

function normalizeGradedCriteria(raw, rubric, earnedPoints, empty = false) {
  const points = Array.isArray(raw) ? raw : Array.isArray(raw?.criteria) ? raw.criteria : [];
  const maxUnits = rubric.map((entry) => Math.max(0, Math.round(Number(entry.maxPoints) * 2)));
  const targetUnits = empty
    ? 0
    : Math.max(
        0,
        Math.round(clampPoints(earnedPoints, rubric.reduce((sum, entry) => sum + entry.maxPoints, 0)) * 2),
      );
  if (!points.length) {
    const totalMax = maxUnits.reduce((sum, value) => sum + value, 0);
    const proportional = maxUnits.map((value) =>
      totalMax > 0 ? Math.round((targetUnits * value) / totalMax) : 0,
    );
    const fitted = fitUnits(proportional, maxUnits, targetUnits);
    return rubric.map((entry, index) => ({
      criterion: entry.criterion,
      maxPoints: entry.maxPoints,
      earnedPoints: fitted[index] / 2,
      expectation: entry.expectation || '',
      note: '',
    }));
  }
  const byName = new Map();
  points.forEach((entry) => {
    if (!isObject(entry)) return;
    const name = cleanText(
      entry.criterion ?? entry.name ?? entry.kriterium ?? entry.aspect ?? '',
      60,
    ).toLowerCase();
    if (name) byName.set(name, entry);
  });
  const rawUnits = rubric.map((entry, index) => {
    const item = byName.get(entry.criterion.toLowerCase()) || points[index] || null;
    if (!isObject(item)) return 0;
    const rawValue = Number(
      item.points ?? item.earnedPoints ?? item.erreicht ?? item.score ?? item.punkte,
    );
    if (!Number.isFinite(rawValue)) return 0;
    return Math.round(Math.max(0, rawValue) * 2);
  });
  const fitted = fitUnits(rawUnits, maxUnits, targetUnits);
  return rubric.map((entry, index) => {
    const item = byName.get(entry.criterion.toLowerCase()) || points[index] || null;
    return {
      criterion: entry.criterion,
      maxPoints: entry.maxPoints,
      earnedPoints: fitted[index] / 2,
      expectation: entry.expectation || '',
      note: isObject(item)
        ? cleanText(item.note ?? item.hinweis ?? item.comment ?? item.kommentar ?? '', 240)
        : '',
    };
  });
}

function topicKeyFor(subjectId, topic) {
  const clean = cleanText(topic, 80).toLowerCase().replace(/[^\p{L}\p{N}]+/gu, '-').replace(/^-+|-+$/g, '');
  return `${subjectId || ''}|${clean || 'allgemein'}`;
}

function hashText(value) {
  const text = String(value || '');
  let hash = 2166136261;
  for (let index = 0; index < text.length; index += 1) {
    hash ^= text.charCodeAt(index);
    hash = Math.imul(hash, 16777619);
  }
  return (hash >>> 0).toString(36);
}

function taskKeyFor({ libraryId = '', taskId = '', prompt = '' }) {
  const cleanPrompt = cleanText(prompt, 1600).toLowerCase().replace(/\s+/g, ' ');
  const promptHash = hashText(cleanPrompt);
  if (libraryId && taskId) return `lib:${cleanText(libraryId, 80)}:${cleanText(taskId, 20)}:${promptHash}`;
  return `task:${promptHash}`;
}

function aggregateCriteria(taskSummaries) {
  const map = new Map();
  for (const summary of taskSummaries) {
    for (const entry of summary.criteria || []) {
      const key = String(entry.criterion || '').toLowerCase();
      if (!key) continue;
      if (!map.has(key)) {
        map.set(key, {
          criterion: entry.criterion,
          maxPoints: 0,
          earnedPoints: 0,
          expectation: entry.expectation || '',
          note: '',
        });
      }
      const bucket = map.get(key);
      bucket.maxPoints = roundHalf(bucket.maxPoints + (Number(entry.maxPoints) || 0));
      bucket.earnedPoints = roundHalf(bucket.earnedPoints + (Number(entry.earnedPoints) || 0));
      if (!bucket.expectation && entry.expectation) bucket.expectation = entry.expectation;
    }
  }
  return [...map.values()];
}

function normalizeHistoryCriteria(raw, totalPoints, earnedPoints, empty) {
  const list = Array.isArray(raw) ? raw : [];
  if (!list.length) return [];
  const parsed = [];
  for (const entry of list) {
    if (!isObject(entry)) continue;
    const criterion = cleanText(entry.criterion ?? entry.name ?? '', 60);
    if (!criterion) continue;
    const maxPoints = Math.max(0.5, roundHalf(entry.maxPoints ?? entry.punkte ?? 1) || 1);
    parsed.push({
      criterion,
      maxPoints,
      earnedPoints: clampPoints(entry.earnedPoints ?? entry.points, maxPoints),
      expectation: cleanText(entry.expectation, 240),
    });
    if (parsed.length >= 6) break;
  }
  if (!parsed.length) return [];
  const fitted = normalizeGradedCriteria(
    parsed.map((entry) => ({ criterion: entry.criterion, points: entry.earnedPoints, maxPoints: entry.maxPoints })),
    parsed.map((entry) => ({ criterion: entry.criterion, maxPoints: entry.maxPoints, expectation: entry.expectation })),
    empty ? 0 : earnedPoints,
    empty,
  );
  return fitted.map((entry) => ({
    criterion: entry.criterion,
    maxPoints: entry.maxPoints,
    earnedPoints: entry.earnedPoints,
    expectation: entry.expectation || '',
  }));
}

export function normalizeGradeHistory(raw) {
  if (!Array.isArray(raw)) return [];
  const out = [];
  const seen = new Set();
  for (const item of raw) {
    if (!isObject(item)) continue;
    const attemptId = cleanText(item.attemptId ?? item.id ?? '', 120);
    if (!attemptId) continue;
    const kind = ['mock', 'trainer', 'quiz'].includes(item.kind) ? item.kind : 'mock';
    const dedupe = `${kind}:${attemptId}`;
    if (seen.has(dedupe)) continue;
    seen.add(dedupe);
    const tasksRaw = Array.isArray(item.tasks) ? item.tasks : [];
    const tasks = [];
    for (const entry of tasksRaw) {
      if (!isObject(entry)) continue;
      const totalPoints = Math.max(0.5, roundHalf(entry.totalPoints ?? entry.maxPoints ?? 1) || 1);
      const isEmpty = entry.empty === true;
      const earnedPoints = isEmpty ? 0 : clampPoints(entry.earnedPoints, totalPoints);
      const percent =
        entry.percent !== undefined ? clampPercent(entry.percent) : clampPercent((earnedPoints / totalPoints) * 100);
      const rawGrade = Number(entry.grade);
      const grade = isEmpty
        ? null
        : Number.isInteger(rawGrade) && rawGrade >= 1 && rawGrade <= 6
          ? rawGrade
          : gradeForPercent(percent).grade;
      const topic = cleanText(entry.topic, 80) || 'Allgemein';
      const prompt = cleanText(entry.prompt, 600);
      tasks.push({
        id: cleanText(entry.id, 40) || `T${tasks.length + 1}`,
        index: Number.isFinite(Number(entry.index)) ? Number(entry.index) : tasks.length,
        taskKey:
          cleanText(entry.taskKey, 160) ||
          taskKeyFor({ libraryId: item.libraryId || '', taskId: entry.id || '', prompt }),
        topic,
        topicKey: cleanText(entry.topicKey, 120) || topicKeyFor(item.subjectId, topic),
        prompt,
        totalPoints,
        maxPoints: totalPoints,
        earnedPoints,
        percent,
        grade,
        empty: isEmpty,
        criteria: normalizeHistoryCriteria(entry.criteria, totalPoints, earnedPoints, isEmpty),
      });
      if (tasks.length >= 30) break;
    }
    const derivedTotal = roundHalf(tasks.reduce((sum, task) => sum + task.totalPoints, 0));
    const derivedEarned = roundHalf(tasks.reduce((sum, task) => sum + task.earnedPoints, 0));
    const totalPoints = Math.max(0, roundHalf(item.totalPoints ?? derivedTotal) || derivedTotal);
    const earnedPoints = Math.min(
      totalPoints || derivedEarned,
      clampPoints(item.earnedPoints ?? derivedEarned, totalPoints || derivedEarned),
    );
    const isEmpty =
      item.empty === true || (tasks.length > 0 && tasks.every((task) => task.empty)) || item.grade === null;
    const percent =
      item.percent !== undefined
        ? clampPercent(item.percent)
        : totalPoints > 0
          ? clampPercent((earnedPoints / totalPoints) * 100)
          : 0;
    const rawGrade = Number(item.grade);
    const grade = isEmpty
      ? null
      : Number.isInteger(rawGrade) && rawGrade >= 1 && rawGrade <= 6
        ? rawGrade
        : totalPoints > 0 && tasks.some((task) => !task.empty)
          ? gradeForPercent(percent).grade
          : null;
    const completedAt = cleanText(item.completedAt, 40);
    const topSource =
      Array.isArray(item.criteria) && item.criteria.length
        ? item.criteria
        : aggregateCriteria(tasks.map((task) => ({ criteria: task.criteria })));
    const criteria = topSource.length
      ? normalizeHistoryCriteria(topSource, totalPoints, earnedPoints, isEmpty)
      : [];
    out.push({
      id: `${kind}:${attemptId}`,
      attemptId,
      kind,
      title: cleanText(item.title, 100) || (kind === 'quiz' ? 'Quiz' : 'Probeklausur'),
      subjectId: cleanText(item.subjectId, 64),
      examId: cleanText(item.examId, 100) || null,
      libraryId: cleanText(item.libraryId, 80) || null,
      totalPoints,
      earnedPoints,
      percent,
      grade,
      empty: grade === null || isEmpty,
      completedAt,
      criteria,
      tasks,
    });
    if (out.length >= MAX_GRADE_HISTORY) break;
  }
  return out;
}
