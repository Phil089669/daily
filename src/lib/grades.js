/**
 * Dayclear grading core: point keys, German school grades, rubric-based task
 * evaluation, comparison with the previous attempt and the grade history.
 *
 * Everything here is deterministic and pure. AI text is cleaned and completed
 * with rule-based fallbacks so the same task is always measured by the same
 * scale. An empty answer gets 0 points and never an invented grade.
 */

export const GRADE_SCALE = Object.freeze([
  { grade: 1, minPercent: 92, label: 'sehr gut' },
  { grade: 2, minPercent: 81, label: 'gut' },
  { grade: 3, minPercent: 67, label: 'befriedigend' },
  { grade: 4, minPercent: 50, label: 'ausreichend' },
  { grade: 5, minPercent: 30, label: 'mangelhaft' },
  { grade: 6, minPercent: 0, label: 'ungenügend' },
]);

export const MAX_GRADE_HISTORY = 220;

const isObject = (value) => Boolean(value) && typeof value === 'object' && !Array.isArray(value);

const cleanText = (value, max = 400) =>
  String(value ?? '')
    .replace(/[\u0000-\u001f\u007f]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, max);

const roundHalf = (value) => Math.round((Number(value) || 0) * 2) / 2;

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

export function formatGrade(grade) {
  const num = Number(grade);
  if (!Number.isInteger(num) || num < 1 || num > 6) return 'Keine Note';
  return `Note ${num}`;
}

export function gradeWord(grade) {
  const hit = GRADE_SCALE.find((entry) => entry.grade === Number(grade));
  return hit?.label || '';
}

export function gradeForPercent(percent) {
  const pct = clampPercent(percent);
  return GRADE_SCALE.find((entry) => pct >= entry.minPercent) || GRADE_SCALE[GRADE_SCALE.length - 1];
}

function cleanList(value, max = 4, maxChars = 260) {
  const raw = Array.isArray(value)
    ? value
    : typeof value === 'string' && value.trim()
      ? [value]
      : [];
  const list = [];
  for (const entry of raw) {
    const text = cleanText(entry, maxChars);
    if (!text || list.includes(text)) continue;
    list.push(text);
    if (list.length >= max) break;
  }
  return list;
}

const ensureSentence = (text, fallback) => {
  const value = cleanText(text, 260) || cleanText(fallback, 260);
  if (!value) return '';
  return /[.!?]$/.test(value) ? value : `${value}.`;
};

// ---------- Rubric ----------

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

export function defaultCriteria(task = {}) {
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

/**
 * Normalises a rubric (criteria with max points and expectations) and scales
 * the criterion points so they always add up to the task's maximum.
 */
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

export function ensureTaskRubric(task = {}) {
  return normalizeRubric(task?.criteria ?? task?.rubric ?? task?.kriterien, task);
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

/**
 * Turns AI criterion points into a clean per-criterion result whose points add
 * up exactly to the task's earned points. Missing criterion points are spread
 * proportionally by the rubric instead of showing invented values.
 */
export function normalizeGradedCriteria(raw, rubric, earnedPoints, empty = false) {
  const points = Array.isArray(raw) ? raw : Array.isArray(raw?.criteria) ? raw.criteria : [];
  const maxUnits = rubric.map((entry) => Math.max(0, Math.round(Number(entry.maxPoints) * 2)));
  const targetUnits = empty ? 0 : Math.max(0, Math.round(clampPoints(earnedPoints, rubric.reduce((sum, entry) => sum + entry.maxPoints, 0)) * 2));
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

// ---------- Task evaluation ----------

function verdictFallback(grade) {
  if (grade === 1) return 'Die Aufgabe ist vollständig und fachlich sicher gelöst.';
  if (grade === 2) return 'Die Aufgabe ist gut gelöst, mit kleinen Lücken im Detail.';
  if (grade === 3) return 'Die Aufgabe ist in den Grundzügen richtig, aber noch nicht vollständig.';
  if (grade === 4) return 'Die Aufgabe trifft das Wesentliche, bleibt aber zu oberflächlich.';
  if (grade === 5) return 'Die Aufgabe verfehlt wesentliche Teile und braucht eine neue Erklärung.';
  return 'Die Aufgabe ist fachlich nicht tragfähig und muss neu erarbeitet werden.';
}

function phraseForCriterion(name) {
  const clean = cleanText(name, 60);
  if (clean === 'Aufbau') return 'im Aufbau';
  if (clean === 'Inhalt') return 'im Inhalt';
  if (clean === 'Rechenweg') return 'beim Rechenweg';
  if (clean === 'Vollständigkeit') return 'bei der Vollständigkeit';
  if (clean === 'Fachbegriffe') return 'bei den Fachbegriffen';
  return `bei ${clean}`;
}

const formatPointNumber = (value) => {
  const num = Number(value) || 0;
  return Number.isInteger(num) ? String(num) : String(num).replace('.', ',');
};

const shortAnswerExcerpt = (text, max = 260) => {
  const clean = cleanText(text, max + 1);
  if (clean.length <= max) return clean;
  return `${clean.slice(0, max - 1).trimEnd()}…`;
};

export function evaluateTaskGrade({
  task = {},
  earnedPoints,
  criteria = null,
  verdict = '',
  reason = '',
  strengths = [],
  improvements = [],
  example = '',
  feedback = '',
  missing,
  repeat,
  empty = false,
} = {}) {
  const safeTask = isObject(task) ? task : {};
  const maxPoints = Math.max(0.5, roundHalf(safeTask.points ?? safeTask.maxPoints ?? 5) || 5);
  const rubric = ensureTaskRubric({ ...safeTask, points: maxPoints });
  const answerText = cleanText(safeTask.userAnswer ?? '', 2500);
  const isEmpty = empty === true || !answerText;
  const earned = isEmpty ? 0 : clampPoints(earnedPoints, maxPoints);
  const graded = normalizeGradedCriteria(criteria, rubric, earned, isEmpty);
  const cleanMissing = missing !== undefined ? cleanText(missing, 320) : '';
  const cleanRepeat = repeat !== undefined ? cleanText(repeat, 320) : '';

  if (isEmpty) {
    return {
      taskId: cleanText(safeTask.id, 20),
      empty: true,
      points: 0,
      maxPoints,
      earnedPoints: 0,
      percent: 0,
      grade: null,
      gradeLabel: 'Keine Note',
      gradeWord: '',
      verdict: 'Keine Antwort abgegeben.',
      reason: `Ohne Antwort gibt es 0 von ${formatPointNumber(maxPoints)} Punkten und keine Note. Schreib beim nächsten Mal zuerst die gefragten Begriffe auf und ergänze dann den Zusammenhang.`,
      criteria: graded,
      strengths: [],
      improvements: [
        'Lies die Aufgabe noch einmal und notiere die gefragten Begriffe, bevor du formulierst.',
      ],
      example: '',
      feedback: 'Keine Antwort abgegeben.',
      missing: 'Die Aufgabe wurde nicht bearbeitet.',
      repeat: cleanRepeat,
    };
  }

  const percent = maxPoints > 0 ? clampPercent((earned / maxPoints) * 100) : 0;
  const scale = gradeForPercent(percent);
  const grade = scale.grade;
  const rawVerdict = cleanText(verdict, 240);
  const finalVerdict = ensureSentence(rawVerdict, verdictFallback(grade));
  const highCriteria = graded.filter(
    (entry) => entry.maxPoints > 0 && entry.earnedPoints / entry.maxPoints >= 0.8 && entry.earnedPoints > 0,
  );
  const lowCriteria = graded.filter(
    (entry) => entry.maxPoints > 0 && entry.earnedPoints / entry.maxPoints < 0.75,
  );

  let finalStrengths = cleanList(strengths, 4);
  if (!finalStrengths.length) {
    finalStrengths = highCriteria.slice(0, 3).map((entry) =>
      entry.expectation
        ? `${entry.criterion}: ${entry.expectation}`
        : `${entry.criterion}: ${formatPointNumber(entry.earnedPoints)} von ${formatPointNumber(entry.maxPoints)} Punkten erreicht.`,
    );
  }
  if (!finalStrengths.length) {
    finalStrengths = [
      `Du hast ${formatPointNumber(earned)} von ${formatPointNumber(maxPoints)} Punkten erreicht.`,
    ];
  }

  let finalImprovements = cleanList(improvements, 4);
  if (!finalImprovements.length) {
    finalImprovements = lowCriteria.slice(0, 3).map((entry) =>
      entry.expectation
        ? `${entry.criterion}: Erwartet wird: ${entry.expectation}`
        : `${entry.criterion}: Hier fehlen noch ${formatPointNumber(entry.maxPoints - entry.earnedPoints)} Punkte.`,
    );
  }
  if (!finalImprovements.length && cleanMissing) finalImprovements = [cleanMissing];
  if (!finalImprovements.length && cleanRepeat) finalImprovements = [cleanRepeat];
  if (!finalImprovements.length) {
    finalImprovements = [
      'Nichts Fachliches fehlt. Formuliere die Antwort in einer echten Arbeit knapp und vollständig.',
    ];
  }

  let finalExample = cleanText(example, 420);
  if (!finalExample && cleanMissing) {
    finalExample = `Fehlender Zwischenschritt: ${cleanMissing}`;
  }
  if (!finalExample && cleanRepeat) {
    finalExample = `Fehlender Zwischenschritt: ${cleanRepeat}`;
  }
  if (!finalExample) {
    const answer = cleanText(safeTask.answer, 420);
    if (answer) finalExample = `Musterlösung: ${answer}`;
  }

  const rawReason = cleanText(reason, 620);
  let finalReason = rawReason;
  if (!finalReason) {
    const parts = [];
    if (cleanText(feedback, 320)) parts.push(cleanText(feedback, 320));
    if (cleanMissing) parts.push(`Es fehlt: ${cleanMissing}`);
    if (!parts.length) {
      const breakdown = graded
        .map(
          (entry) =>
            `${entry.criterion} ${formatPointNumber(entry.earnedPoints)}/${formatPointNumber(entry.maxPoints)}`,
        )
        .join(', ');
      parts.push(
        `Aus dem Erwartungshorizont: ${breakdown}. Damit sind ${formatPointNumber(earned)} von ${formatPointNumber(maxPoints)} Punkten erreicht.`,
      );
    }
    finalReason = ensureSentence(parts.join(' '), verdictFallback(grade));
  }

  const resolvedMissing = missing !== undefined ? cleanMissing : finalImprovements[0] || '';
  const resolvedRepeat =
    repeat !== undefined
      ? cleanRepeat
      : lowCriteria.map((entry) => entry.criterion).join(', ');

  return {
    taskId: cleanText(safeTask.id, 20),
    empty: false,
    points: earned,
    maxPoints,
    earnedPoints: earned,
    percent,
    grade,
    gradeLabel: `Note ${grade}`,
    gradeWord: scale.label,
    verdict: finalVerdict,
    reason: finalReason,
    criteria: graded,
    strengths: finalStrengths,
    improvements: finalImprovements,
    example: finalExample,
    feedback: cleanText(feedback, 320) || finalVerdict,
    missing: resolvedMissing,
    repeat: resolvedRepeat,
  };
}

/**
 * Recovers the rich grading fields of an already saved task (mock/trainer).
 * Returns an empty object for old tasks so their normalized shape stays stable.
 */
export function normalizeStoredGradeFields(raw, task = {}) {
  if (!isObject(raw)) return {};
  const richKeys = [
    'criteria',
    'grade',
    'percent',
    'verdict',
    'reason',
    'strengths',
    'improvements',
    'example',
    'empty',
  ];
  if (!richKeys.some((key) => Object.hasOwn(raw, key))) return {};
  const userAnswer = String(raw.userAnswer ?? task.userAnswer ?? '').trim();
  const result = evaluateTaskGrade({
    task: { ...task, userAnswer },
    earnedPoints: raw.earnedPoints ?? raw.points ?? task.earnedPoints,
    criteria: raw.criteria,
    verdict: raw.verdict,
    reason: raw.reason,
    strengths: raw.strengths,
    improvements: raw.improvements,
    example: raw.example,
    feedback: raw.feedback,
    missing: raw.missing,
    repeat: raw.repeat,
    empty: raw.empty === true || !userAnswer,
  });
  return {
    criteria: result.criteria,
    grade: result.grade,
    percent: result.percent,
    verdict: result.verdict,
    reason: result.reason,
    strengths: result.strengths,
    improvements: result.improvements,
    example: result.example,
    empty: result.empty,
  };
}

// ---------- Attempt summaries ----------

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

function uniqueList(list, max = 4) {
  const out = [];
  for (const value of list.flat()) {
    const text = cleanText(value, 260);
    if (!text || out.includes(text)) continue;
    out.push(text);
    if (out.length >= max) break;
  }
  return out;
}

export function evaluateAttemptSummary(attempt = {}, kind = 'mock') {
  const source = isObject(attempt) ? attempt : {};
  const rawTasks = Array.isArray(source.tasks) ? source.tasks : [];
  const summaries = rawTasks.map((rawTask, index) => {
    const task = isObject(rawTask) ? rawTask : {};
    const maxPoints = Math.max(1, roundHalf(task.points ?? task.maxPoints ?? 5) || 5);
    const userAnswer = String(task.userAnswer ?? '').trim();
    const evaluated = evaluateTaskGrade({
      task: { ...task, points: maxPoints, userAnswer },
      earnedPoints: task.earnedPoints ?? task.points,
      criteria: task.criteria,
      verdict: task.verdict,
      reason: task.reason,
      strengths: task.strengths,
      improvements: task.improvements,
      example: task.example,
      feedback: task.feedback,
      missing: task.missing,
      repeat: task.repeat,
      empty: task.empty === true || !userAnswer,
    });
    const taskId = cleanText(task.id, 20) || `T${index + 1}`;
    const topic = cleanText(task.topic, 70) || 'Allgemein';
    return {
      ...evaluated,
      taskId,
      id: taskId,
      index,
      topic,
      topicKey: topicKeyFor(source.subjectId, topic),
      taskKey: taskKeyFor({
        libraryId: source.libraryId || '',
        taskId,
        prompt: task.prompt || '',
      }),
      prompt: cleanText(task.prompt, 1600),
      userAnswer,
      answer: cleanText(task.answer, 2500),
      explanation: cleanText(task.explanation, 600),
      sourceIds: Array.isArray(task.sourceIds) ? task.sourceIds : [],
      sourceQuote: cleanText(task.sourceQuote, 300),
    };
  });
  const totalPoints = roundHalf(summaries.reduce((sum, task) => sum + task.maxPoints, 0));
  const earnedPoints = roundHalf(summaries.reduce((sum, task) => sum + task.earnedPoints, 0));
  const allEmpty = summaries.length > 0 && summaries.every((task) => task.empty);
  const percent = totalPoints > 0 ? clampPercent((earnedPoints / totalPoints) * 100) : 0;
  const scale = !allEmpty && totalPoints > 0 && summaries.some((task) => !task.empty) ? gradeForPercent(percent) : null;
  const criteria = summaries.length === 1 ? summaries[0].criteria : aggregateCriteria(summaries);

  if (summaries.length === 1) {
    const only = summaries[0];
    return {
      kind,
      tasks: summaries,
      criteria,
      totalPoints,
      earnedPoints,
      percent,
      grade: only.grade,
      gradeLabel: only.gradeLabel,
      gradeWord: only.gradeWord,
      empty: only.empty,
      verdict:
        only.empty && summaries.length === 1
          ? 'Keine Antwort abgegeben – für diese Aufgabe gibt es keine Note.'
          : only.verdict,
      reason: only.reason,
      strengths: only.strengths,
      improvements: only.improvements,
      example: only.example,
    };
  }

  const grade = scale?.grade ?? null;
  const strengths =
    criteria.length > 0
      ? criteria
          .filter((entry) => entry.maxPoints > 0 && entry.earnedPoints / entry.maxPoints >= 0.8)
          .slice(0, 4)
          .map(
            (entry) =>
              `${entry.criterion}: ${formatPointNumber(entry.earnedPoints)} von ${formatPointNumber(entry.maxPoints)} Punkten.`,
          )
      : [];
  const weak =
    criteria.length > 0
      ? criteria
          .filter((entry) => entry.maxPoints > 0 && entry.earnedPoints / entry.maxPoints < 0.6)
          .sort(
            (a, b) =>
              a.earnedPoints / a.maxPoints - b.earnedPoints / b.maxPoints,
          )
          .slice(0, 4)
      : [];
  const improvements =
    weak.length > 0
      ? weak.map(
          (entry) =>
            `${entry.criterion}: ${formatPointNumber(entry.earnedPoints)} von ${formatPointNumber(entry.maxPoints)} Punkten${entry.expectation ? ` – ${entry.expectation}` : ''}`,
        )
      : uniqueList(
          summaries.map((task) => task.improvements),
          4,
        );
  const finalStrengths = uniqueList(
    [strengths, summaries.map((task) => task.strengths)],
    4,
  );
  const finalImprovements = uniqueList([improvements, summaries.map((task) => task.improvements)], 4);
  const weakest = weak[0] || null;
  const strongest = criteria
    .slice()
    .sort((a, b) => b.earnedPoints / b.maxPoints - a.earnedPoints / a.maxPoints)[0];
  const verdict = allEmpty
    ? 'Keine Antwort abgegeben – für diese Arbeit gibt es keine Note.'
    : grade
      ? `Die Arbeit ist ${scale.label} gelöst: ${formatPointNumber(earnedPoints)} von ${formatPointNumber(totalPoints)} Punkten, Note ${grade}.`
      : 'Für diese Arbeit liegt keine bewertbare Antwort vor.';
  const reason = allEmpty
    ? 'Es wurde keine Aufgabe bearbeitet. Mit Antworten lässt sich die Arbeit neu bewerten.'
    : [
        strongest
          ? `Am stärksten war ${strongest.criterion} (${formatPointNumber(strongest.earnedPoints)} von ${formatPointNumber(strongest.maxPoints)} Punkten).`
          : '',
        weakest
          ? `Die meisten Punkte fehlen in ${weakest.criterion} (${formatPointNumber(weakest.earnedPoints)} von ${formatPointNumber(weakest.maxPoints)} Punkten).`
          : 'Es gibt keinen Bereich mit klarem Punktverlust.',
        `Zusammen sind ${formatPointNumber(earnedPoints)} von ${formatPointNumber(totalPoints)} Punkten erreicht.`,
      ]
        .filter(Boolean)
        .join(' ');
  return {
    kind,
    tasks: summaries,
    criteria,
    totalPoints,
    earnedPoints,
    percent,
    grade,
    gradeLabel: grade ? `Note ${grade}` : 'Keine Note',
    gradeWord: scale?.label || '',
    empty: allEmpty,
    verdict,
    reason,
    strengths: finalStrengths.length
      ? finalStrengths
      : [`${formatPointNumber(earnedPoints)} von ${formatPointNumber(totalPoints)} Punkten erreicht.`],
    improvements: finalImprovements.length
      ? finalImprovements
      : ['Bearbeite die Aufgaben noch einmal und begründe jeden Schritt.'],
    example: summaries.find((task) => task.example)?.example || '',
  };
}

export function evaluateQuizSummary(attempt = {}) {
  const source = isObject(attempt) ? attempt : {};
  const rawQuestions = Array.isArray(source.questions) ? source.questions : [];
  const questions = rawQuestions.map((raw, index) => {
    const question = isObject(raw) ? raw : {};
    const maxPoints = Math.max(0.5, roundHalf(question.points ?? 1) || 1);
    const userAnswer = String(question.userAnswer ?? '').trim();
    const correct = question.correct === true;
    const isEmpty = !userAnswer;
    return {
      id: cleanText(question.id, 80) || `q-${index + 1}`,
      index,
      type: question.type === 'open' ? 'open' : 'mc',
      topic: cleanText(question.topic, 80) || 'Allgemein',
      topicKey: topicKeyFor(source.subjectId, question.topic),
      prompt: cleanText(question.prompt, 600),
      userAnswer,
      answer: cleanText(question.answer, 1200),
      explanation: cleanText(question.explanation, 800),
      aiFeedback: cleanText(question.aiFeedback, 400),
      maxPoints,
      earnedPoints: isEmpty ? 0 : correct ? maxPoints : 0,
      percent: isEmpty ? 0 : correct ? 100 : 0,
      grade: isEmpty ? null : correct ? 1 : 6,
      empty: isEmpty,
      correct: !isEmpty && correct,
    };
  });
  const totalPoints = roundHalf(questions.reduce((sum, question) => sum + question.maxPoints, 0));
  const earnedPoints = roundHalf(questions.reduce((sum, question) => sum + question.earnedPoints, 0));
  const answered = questions.filter((question) => !question.empty);
  const correctCount = questions.filter((question) => question.correct).length;
  const allEmpty = questions.length > 0 && answered.length === 0;
  const percent = totalPoints > 0 ? clampPercent((earnedPoints / totalPoints) * 100) : 0;
  const scale = !allEmpty && totalPoints > 0 ? gradeForPercent(percent) : null;
  const hitRate = questions.length ? clampPercent((correctCount / questions.length) * 100) : 0;
  const topicMap = new Map();
  for (const question of questions) {
    const key = question.topicKey;
    if (!topicMap.has(key)) {
      topicMap.set(key, {
        topic: question.topic,
        topicKey: key,
        total: 0,
        correct: 0,
        wrong: 0,
        empty: 0,
      });
    }
    const bucket = topicMap.get(key);
    bucket.total += 1;
    if (question.correct) bucket.correct += 1;
    else {
      bucket.wrong += 1;
      if (question.empty) bucket.empty += 1;
    }
  }
  const topics = [...topicMap.values()];
  const topicsToReview = topics
    .filter((topic) => topic.wrong > 0)
    .sort((a, b) => b.wrong - a.wrong || a.topic.localeCompare(b.topic, 'de'));
  const strongTopics = topics.filter((topic) => topic.wrong === 0);
  const grade = scale?.grade ?? null;
  const verdict = allEmpty
    ? 'Keine Antwort abgegeben – für das Quiz gibt es keine Note.'
    : grade
      ? `Das Quiz ist mit ${formatPointNumber(earnedPoints)} von ${formatPointNumber(totalPoints)} Punkten ${scale.label} gelöst: Note ${grade}.`
      : 'Für das Quiz liegt keine bewertbare Antwort vor.';
  const reason = allEmpty
    ? 'Alle Fragen wurden ohne Antwort abgegeben. Mit Antworten lässt sich das Quiz neu bewerten.'
    : topicsToReview.length
      ? `Noch üben: ${topicsToReview.map((topic) => `${topic.topic} (${topic.wrong} ${topic.wrong === 1 ? 'Frage' : 'Fragen'})`).join(', ')}. Trefferquote: ${hitRate} %.`
      : `Alle ${questions.length} Fragen waren richtig. Trefferquote: ${hitRate} %.`;
  return {
    kind: 'quiz',
    questions,
    topics,
    topicsToReview,
    strongTopics,
    totalPoints,
    earnedPoints,
    percent,
    grade,
    gradeLabel: grade ? `Note ${grade}` : 'Keine Note',
    gradeWord: scale?.label || '',
    empty: allEmpty,
    hitRate,
    correctCount,
    questionCount: questions.length,
    verdict,
    reason,
    strengths: strongTopics.slice(0, 4).map((topic) => `${topic.topic}: alle Fragen richtig.`),
    improvements: topicsToReview
      .slice(0, 4)
      .map((topic) => `${topic.topic}: ${topic.wrong} ${topic.wrong === 1 ? 'Frage' : 'Fragen'} noch wiederholen.`),
    criteria: [],
    example: '',
  };
}

// ---------- History ----------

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
    const earnedPoints = Math.min(totalPoints || derivedEarned, clampPoints(item.earnedPoints ?? derivedEarned, totalPoints || derivedEarned));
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

export function buildHistoryEntry(attempt = {}, kind = 'mock') {
  if (kind === 'quiz') {
    const summary = evaluateQuizSummary(attempt);
    const completedAt = cleanText(attempt.completedAt || attempt.createdAt, 40) || new Date().toISOString();
    return {
      id: `quiz:${cleanText(attempt.id, 120)}`,
      attemptId: cleanText(attempt.id, 120),
      kind: 'quiz',
      title: cleanText(attempt.title, 100) || 'Quiz',
      subjectId: cleanText(attempt.subjectId, 64),
      examId: cleanText(attempt.examId, 100) || null,
      libraryId: cleanText(attempt.libraryId, 80) || null,
      totalPoints: summary.totalPoints,
      earnedPoints: summary.earnedPoints,
      percent: summary.percent,
      grade: summary.grade,
      empty: summary.empty,
      completedAt,
      tasks: summary.questions.map((question, index) => ({
        id: question.id,
        index,
        taskKey: `quiz:${cleanText(attempt.id, 80)}:${question.id}`,
        topic: question.topic,
        topicKey: question.topicKey,
        prompt: question.prompt,
        totalPoints: question.maxPoints,
        maxPoints: question.maxPoints,
        earnedPoints: question.earnedPoints,
        percent: question.percent,
        grade: question.grade,
        empty: question.empty,
        criteria: [],
      })),
    };
  }
  const summary = evaluateAttemptSummary(attempt, kind);
  const completedAt = cleanText(attempt.completedAt || attempt.createdAt, 40) || new Date().toISOString();
  return {
    id: `${kind}:${cleanText(attempt.id, 120)}`,
    attemptId: cleanText(attempt.id, 120),
    kind,
    title: cleanText(attempt.title, 100) || 'Probeklausur',
    subjectId: cleanText(attempt.subjectId, 64),
    examId: cleanText(attempt.examId, 100) || null,
    libraryId: cleanText(attempt.libraryId, 80) || null,
    totalPoints: summary.totalPoints,
    earnedPoints: summary.earnedPoints,
    percent: summary.percent,
    grade: summary.grade,
    empty: summary.empty,
    completedAt,
    criteria: summary.criteria.map((entry) => ({
      criterion: entry.criterion,
      maxPoints: entry.maxPoints,
      earnedPoints: entry.earnedPoints,
      expectation: entry.expectation || '',
    })),
    tasks: summary.tasks.map((task, index) => ({
      id: task.taskId || `T${index + 1}`,
      index,
      taskKey: task.taskKey,
      topic: task.topic,
      topicKey: task.topicKey,
      prompt: task.prompt,
      totalPoints: task.maxPoints,
      maxPoints: task.maxPoints,
      earnedPoints: task.earnedPoints,
      percent: task.percent,
      grade: task.grade,
      empty: task.empty,
      criteria: task.criteria.map((entry) => ({
        criterion: entry.criterion,
        maxPoints: entry.maxPoints,
        earnedPoints: entry.earnedPoints,
        expectation: entry.expectation || '',
      })),
    })),
  };
}

export function appendGradeHistory(history, entry) {
  const current = normalizeGradeHistory(history);
  const next = normalizeGradeHistory([entry]);
  if (!next.length) return current;
  const fresh = next[0];
  const filtered = current.filter(
    (existing) => !(existing.attemptId === fresh.attemptId && existing.kind === fresh.kind),
  );
  return [fresh, ...filtered].slice(0, MAX_GRADE_HISTORY);
}

function sortedHistory(history) {
  return normalizeGradeHistory(history)
    .map((entry, index) => ({ entry, index }))
    .sort((a, b) => {
      const byDate = String(b.entry.completedAt || '').localeCompare(String(a.entry.completedAt || ''));
      return byDate || a.index - b.index;
    })
    .map((item) => item.entry);
}

export function findPreviousAttemptResult(
  history,
  { excludeAttemptId = '', kind = '', libraryId = '', subjectId = '' } = {},
) {
  const entries = sortedHistory(history).filter((entry) => entry.attemptId !== excludeAttemptId);
  if (!entries.length) return null;
  if (libraryId) {
    const sameArtifact = entries.find(
      (entry) => entry.libraryId === libraryId && (!kind || entry.kind === kind),
    );
    if (sameArtifact) return sameArtifact;
  }
  const sameKind = entries.filter((entry) => !kind || entry.kind === kind);
  if (!sameKind.length) return null;
  if (subjectId) {
    const sameSubject = sameKind.find((entry) => entry.subjectId === subjectId);
    if (sameSubject) return sameSubject;
  }
  return sameKind.length === 1 || !libraryId ? sameKind[0] : null;
}

export function findPreviousTaskResult(
  history,
  {
    excludeAttemptId = '',
    kind = '',
    libraryId = '',
    subjectId = '',
    taskKey = '',
    topicKey = '',
    excludeTaskKey = '',
  } = {},
) {
  const entries = sortedHistory(history).filter((entry) => entry.attemptId !== excludeAttemptId);
  if (!entries.length) return null;
  if (taskKey) {
    for (const entry of entries) {
      if (kind && entry.kind !== kind) continue;
      const task = entry.tasks.find(
        (item) => item.taskKey === taskKey && item.taskKey !== excludeTaskKey,
      );
      if (task) return { entry, task, match: 'task' };
    }
  }
  if (topicKey) {
    for (const entry of entries) {
      if (kind && entry.kind !== kind) continue;
      if (subjectId && entry.subjectId && entry.subjectId !== subjectId) continue;
      if (libraryId && entry.libraryId && entry.libraryId !== libraryId) {
        // A new generation has a new library id; the topic still compares.
      }
      const task = entry.tasks.find(
        (item) => item.topicKey === topicKey && item.taskKey !== excludeTaskKey,
      );
      if (task) return { entry, task, match: 'topic' };
    }
  }
  return null;
}

export function formatHistoryDate(iso, reference = new Date()) {
  const date = new Date(iso || '');
  if (Number.isNaN(date.getTime())) return 'letzten Mal';
  const ref = reference instanceof Date && !Number.isNaN(reference.getTime()) ? reference : new Date();
  const day = String(date.getDate()).padStart(2, '0');
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const sameYear = date.getFullYear() === ref.getFullYear();
  return sameYear ? `${day}.${month}.` : `${day}.${month}.${date.getFullYear()}`;
}

function criteriaMap(criteria) {
  const map = new Map();
  for (const entry of Array.isArray(criteria) ? criteria : []) {
    if (!isObject(entry)) continue;
    const name = cleanText(entry.criterion ?? entry.name ?? '', 60);
    if (!name) continue;
    map.set(name.toLowerCase(), {
      criterion: name,
      maxPoints: Number(entry.maxPoints) || 0,
      earnedPoints: Number(entry.earnedPoints ?? entry.points) || 0,
    });
  }
  return map;
}

export function compareGradeResults(current = {}, previous = {}, { reference = new Date() } = {}) {
  const prevSource = isObject(previous?.task) ? previous.task : isObject(previous) ? previous : null;
  if (!prevSource) return null;
  const prevAt = previous?.entry?.completedAt || prevSource.completedAt || prevSource.at || '';
  const date = formatHistoryDate(prevAt, reference);
  const currPercent = clampPercent(current.percent);
  const prevPercent = clampPercent(prevSource.percent);
  const parseGrade = (value) => {
    if (value === null || value === undefined || value === '') return null;
    const num = Number(value);
    return Number.isInteger(num) && num >= 1 && num <= 6 ? num : null;
  };
  const currGrade = parseGrade(current.grade);
  const prevGrade = parseGrade(prevSource.grade);
  const currEmpty = current.empty === true || currGrade === null;
  const prevEmpty = prevSource.empty === true || prevGrade === null;
  const deltaPercent = currPercent - prevPercent;
  const prevCriteria = criteriaMap(prevSource.criteria);
  const currCriteria = criteriaMap(current.criteria);
  const criterionDeltas = [];
  for (const [key, curr] of currCriteria.entries()) {
    const prev = prevCriteria.get(key);
    if (!prev) continue;
    const delta = roundHalf(curr.earnedPoints - prev.earnedPoints);
    if (delta !== 0) {
      criterionDeltas.push({
        criterion: curr.criterion,
        deltaPoints: delta,
        deltaPercent: deltaPercent,
        previousPoints: prev.earnedPoints,
        currentPoints: curr.earnedPoints,
      });
    }
  }
  criterionDeltas.sort((a, b) => b.deltaPoints - a.deltaPoints);
  const bestImprovement = criterionDeltas.find((entry) => entry.deltaPoints > 0) || null;

  let label = '';
  let detail = '';
  let direction = 'same';

  if (currEmpty && prevEmpty) {
    label = 'weiterhin ohne Bewertung';
    detail = `seit dem ${date}`;
  } else if (currEmpty) {
    label = 'Diesmal keine Bewertung';
    detail = `Letztes Mal: ${prevPercent} %${prevGrade ? ` · Note ${prevGrade}` : ''}`;
    direction = 'down';
  } else if (prevEmpty) {
    label = deltaPercent > 0 ? `+${deltaPercent} % seit dem ${date}` : `Erste bewertete Antwort seit dem ${date}`;
    detail = 'Letztes Mal ohne Bewertung';
    direction = deltaPercent > 0 ? 'up' : 'same';
  } else if (deltaPercent > 0) {
    label = `+${deltaPercent} % seit dem ${date}`;
    if (prevGrade && currGrade && currGrade < prevGrade) {
      detail = `Note ${prevGrade} → Note ${currGrade}`;
    } else if (prevGrade && currGrade && currGrade > prevGrade) {
      detail = `Note ${currGrade} trotz mehr Punkten`;
    } else if (bestImprovement) {
      detail = `gleiche Note, aber mehr Punkte ${phraseForCriterion(bestImprovement.criterion)}`;
    } else if (currGrade) {
      detail = `Note ${currGrade} gehalten`;
    }
    direction = 'up';
  } else if (deltaPercent < 0) {
    label = `-${Math.abs(deltaPercent)} % seit dem ${date}`;
    if (prevGrade && currGrade && currGrade > prevGrade) {
      detail = `Note ${prevGrade} → Note ${currGrade}`;
    } else if (prevGrade && currGrade && currGrade < prevGrade) {
      detail = `Note ${currGrade} trotz weniger Punkten`;
    } else if (currGrade) {
      detail = `Note ${currGrade} gehalten`;
    }
    direction = 'down';
  } else if (bestImprovement) {
    const sameGrade = prevGrade === currGrade;
    label = `${sameGrade ? 'gleiche Note' : 'gleiche Punktzahl'}, aber mehr Punkte ${phraseForCriterion(bestImprovement.criterion)}`;
    detail = `seit dem ${date}`;
    direction = 'up';
  } else {
    label = prevGrade === currGrade ? 'gleiche Note und gleiche Punktzahl' : 'gleiche Punktzahl';
    detail = `seit dem ${date}`;
  }

  return {
    date,
    deltaPercent,
    previousPercent: prevPercent,
    currentPercent: currPercent,
    previousGrade: prevGrade,
    currentGrade: currGrade,
    previousAt: prevAt,
    direction,
    label,
    detail,
    improvedCriteria: criterionDeltas.filter((entry) => entry.deltaPoints > 0),
    criterionDeltas,
  };
}

export function gradeHistorySeries(history, limit = 9) {
  const entries = sortedHistory(history)
    .filter((entry) => entry.tasks.length > 0 || entry.kind === 'quiz')
    .slice(0, Math.max(1, limit))
    .reverse();
  return entries.map((entry) => ({
    id: entry.id,
    attemptId: entry.attemptId,
    kind: entry.kind,
    title: entry.title,
    percent: entry.percent,
    grade: entry.grade,
    empty: entry.empty,
    completedAt: entry.completedAt,
    totalPoints: entry.totalPoints,
    earnedPoints: entry.earnedPoints,
  }));
}

export function gradeHistorySummary(history) {
  const entries = sortedHistory(history);
  const series = gradeHistorySeries(entries, 12);
  const latest = entries[0] || null;
  const graded = entries.filter((entry) => entry.grade !== null);
  return {
    count: entries.length,
    latest,
    latestGraded: graded[0] || null,
    series,
    entries: entries.slice(0, 30),
  };
}

export { taskKeyFor, topicKeyFor, formatPointNumber, phraseForCriterion };
