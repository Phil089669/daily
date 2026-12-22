/**
 * Pure helpers for the exam trainer (Prüfungstrainer): topic suggestions,
 * source selection, honest per-subject progress, weakest-first training plan
 * and the 1/3/7-day review schedule. No React, no DOM.
 */
import { addDays, dayDiff } from './dates.js';
import {
  examCountdown,
  flattenNoteText,
  learnId,
  normalizeLearning,
  nowIso,
  sortExamsByDate,
} from './learning.js';
import { MAX_SOURCE_CHARS, MAX_SOURCES } from './learnSources.js';

export const TRAINER_REVIEW_INTERVALS = [1, 3, 7];
export const TRAINER_STRONG_PCT = 67;

const REVIEW_SOURCE_LABELS = {
  manual: 'Selbst angelegt',
  note: 'Aus Lernzettel',
  material: 'Aus Material',
  package: 'Themenpaket',
  attempt: 'Aus Aufgabe',
};

export function trainerTopicSourceLabel(source) {
  return REVIEW_SOURCE_LABELS[source] || REVIEW_SOURCE_LABELS.manual;
}

const cleanText = (value, max = 120) =>
  String(value ?? '')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, max);

const normalizeKey = (value) => cleanText(value).toLowerCase();

/** Topics Phil can take over from his own notes and materials of a subject. */
export function suggestTrainerTopics(learning, subjectId) {
  const data = normalizeLearning(learning);
  if (!subjectId) return [];
  const existing = new Set(
    data.trainerTopics
      .filter((topic) => topic.subjectId === subjectId)
      .map((topic) => normalizeKey(topic.title)),
  );
  const seen = new Set();
  const suggestions = [];
  const push = (rawTitle, source, detail) => {
    let title = cleanText(rawTitle, 90);
    title = title.replace(
      /^(merkblatt|übungsblatt|uebungsblatt|skript|arbeitsblatt|zusammenfassung|text|pdf|foto)\s*:\s*/i,
      '',
    );
    const key = normalizeKey(title);
    if (!key || existing.has(key) || seen.has(key)) return;
    seen.add(key);
    suggestions.push({ title, source, detail: cleanText(detail, 100) });
  };

  const notes = data.notes
    .filter((note) => note.subjectId === subjectId)
    .sort((a, b) => String(b.updatedAt || '').localeCompare(String(a.updatedAt || '')));
  for (const note of notes) {
    push(note.title, 'note', 'Lernzettel');
    for (const section of note.sections || []) {
      push(section.heading, 'note', `Lernzettel „${note.title}“`);
      if (suggestions.length >= 48) break;
    }
    if (suggestions.length >= 48) break;
  }

  const materials = data.materials
    .filter((material) => material.subjectId === subjectId)
    .sort((a, b) => String(b.createdAt || '').localeCompare(String(a.createdAt || '')));
  for (const material of materials) {
    const detail = material.kind === 'pdf' ? 'PDF' : material.kind === 'image' ? 'Foto' : 'Material';
    push(material.title, 'material', detail);
    if (suggestions.length >= 48) break;
  }
  return suggestions.slice(0, 40);
}

function topicTokens(topic) {
  return cleanText(topic, 90)
    .toLowerCase()
    .split(/[^a-z0-9äöüß]+/i)
    .filter((token) => token.length >= 3);
}

/**
 * Picks the subject's notes and text materials as exam sources. Notes and
 * materials that match the topic come first. Limits: 6 sources, 36,000 chars.
 */
export function buildTrainerSources(learning, subjectId, topic = '') {
  const data = normalizeLearning(learning);
  if (!subjectId) {
    return { sources: [], totalChars: 0, noteCount: 0, materialCount: 0 };
  }
  const needle = normalizeKey(topic);
  const tokens = topicTokens(topic);
  const scoreFor = (haystack) => {
    const text = String(haystack || '').toLowerCase();
    if (!needle) return 0;
    let score = text.includes(needle) ? 10 : 0;
    for (const token of tokens) {
      if (text.includes(token)) score += 1;
    }
    return score;
  };

  const candidates = [];
  for (const note of data.notes) {
    if (note.subjectId !== subjectId) continue;
    const text = flattenNoteText(note).trim();
    if (!text) continue;
    const headings = (note.sections || []).map((section) => section.heading).join(' ');
    candidates.push({
      id: note.id,
      title: cleanText(note.title, 100) || 'Lernzettel',
      kind: 'note',
      text,
      score: scoreFor(`${note.title} ${headings}`),
    });
  }
  for (const material of data.materials) {
    if (material.subjectId !== subjectId) continue;
    const text = String(material.text || '').trim();
    if (!text) continue;
    candidates.push({
      id: material.id,
      title: cleanText(material.title, 100) || 'Material',
      kind: 'material',
      text,
      score: scoreFor(material.title),
    });
  }
  candidates.sort(
    (a, b) =>
      b.score - a.score ||
      (a.kind === b.kind ? 0 : a.kind === 'note' ? -1 : 1) ||
      a.title.localeCompare(b.title, 'de'),
  );

  const sources = [];
  let totalChars = 0;
  let noteCount = 0;
  let materialCount = 0;
  for (const candidate of candidates) {
    if (sources.length >= MAX_SOURCES) break;
    const remaining = MAX_SOURCE_CHARS - totalChars;
    if (remaining < 200 && sources.length > 0) break;
    const text = candidate.text.slice(0, Math.max(0, remaining)).trim();
    if (!text) continue;
    if (sources.some((source) => source.id === candidate.id)) continue;
    sources.push({
      id: candidate.id,
      title: candidate.title,
      kind: candidate.kind,
      text,
    });
    totalChars += text.length;
    if (candidate.kind === 'note') noteCount += 1;
    else materialCount += 1;
  }
  return { sources, totalChars, noteCount, materialCount };
}

export function reviewDueLabel(nextDueDate, today) {
  if (!nextDueDate) return 'Termin offen';
  const diff = dayDiff(nextDueDate, today);
  if (diff < 0) {
    const days = Math.abs(diff);
    return `Seit ${days} ${days === 1 ? 'Tag' : 'Tagen'} fällig`;
  }
  if (diff === 0) return 'Heute fällig';
  if (diff === 1) return 'Morgen fällig';
  return `In ${diff} Tagen fällig`;
}

export function trainerStepLabel(review, today) {
  if (!review) return 'Noch nicht geplant';
  return `Wiederholung ${review.step}/3 · ${reviewDueLabel(review.nextDueDate, today)}`;
}

/**
 * Updates the spaced review schedule for graded trainer tasks.
 * New topics start with a review after 1 day. A strong review that is due
 * moves 1 -> 3 -> 7 days. A weak result resets to 1 day.
 */
export function updateTrainerReviews(reviews, entries, { today, at } = {}) {
  const day = /^\d{4}-\d{2}-\d{2}$/.test(today || '') ? today : nowIso().slice(0, 10);
  const stamp = at || nowIso();
  const list = (Array.isArray(reviews) ? reviews : []).map((review) => ({ ...review }));
  for (const entry of Array.isArray(entries) ? entries : []) {
    const subjectId = cleanText(entry?.subjectId, 80);
    const topic = cleanText(entry?.topic, 80);
    if (!subjectId || !topic) continue;
    const pct = Math.min(100, Math.max(0, Math.round(Number(entry?.pct) || 0)));
    const key = normalizeKey(topic);
    const index = list.findIndex(
      (review) =>
        review.subjectId === subjectId && normalizeKey(review.topic) === key,
    );
    if (index < 0) {
      list.push({
        id: learnId('trainer-review'),
        subjectId,
        topic,
        step: 1,
        nextDueDate: addDays(day, TRAINER_REVIEW_INTERVALS[0]),
        lastPct: pct,
        lastAttemptAt: stamp,
        updatedAt: stamp,
      });
      continue;
    }
    const existing = list[index];
    let step;
    let nextDueDate;
    if (pct < TRAINER_STRONG_PCT) {
      step = 1;
      nextDueDate = addDays(day, TRAINER_REVIEW_INTERVALS[0]);
    } else if (existing.nextDueDate && existing.nextDueDate > day) {
      // Extra practice before the review is due keeps the current schedule.
      step = Math.min(3, Math.max(1, Number(existing.step) || 1));
      nextDueDate = existing.nextDueDate;
    } else {
      step = Math.min(3, Math.max(1, Number(existing.step) || 1) + 1);
      nextDueDate = addDays(day, TRAINER_REVIEW_INTERVALS[step - 1]);
    }
    list[index] = {
      ...existing,
      topic: existing.topic || topic,
      step,
      nextDueDate,
      lastPct: pct,
      lastAttemptAt: stamp,
      updatedAt: stamp,
    };
  }
  return list.slice(-200);
}

/**
 * Honest progress per subject plus the weakest-first training plan and the
 * next sensible step. Topics count as solid at 67 % of the points or more.
 */
export function buildTrainerReport({ learning, exams = [], subjectId, today }) {
  const data = normalizeLearning(learning);
  const subject = data.subjects.find((entry) => entry.id === subjectId) || null;
  if (!subject) return null;

  const subjectExams = sortExamsByDate(
    (Array.isArray(exams) ? exams : [])
      .filter((exam) => exam.subjectId === subjectId && exam.date >= today),
  );
  const nextExam = subjectExams[0] || null;
  const countdown = nextExam ? examCountdown(nextExam.date, today) : null;

  const attempts = data.trainerAttempts
    .filter((attempt) => attempt.subjectId === subjectId)
    .sort((a, b) =>
      String(b.completedAt || b.createdAt || '').localeCompare(
        String(a.completedAt || a.createdAt || ''),
      ),
    );
  const reviews = data.trainerReviews.filter((review) => review.subjectId === subjectId);

  const entries = new Map();
  const ensure = (title, source = 'attempt') => {
    const key = normalizeKey(title);
    if (!key) return null;
    if (!entries.has(key)) {
      entries.set(key, {
        key,
        title: cleanText(title, 80),
        source,
        attemptList: [],
        review: null,
      });
    }
    return entries.get(key);
  };
  for (const topic of data.trainerTopics) {
    if (topic.subjectId !== subjectId) continue;
    const entry = ensure(topic.title, topic.source);
    if (entry) entry.topicId = topic.id;
  }
  for (const attempt of attempts) {
    const entry = ensure(attempt.topic, 'attempt');
    if (entry) entry.attemptList.push(attempt);
  }
  for (const review of reviews) {
    const entry = ensure(review.topic, 'attempt');
    if (entry) entry.review = review;
  }

  const topics = [...entries.values()].map((entry) => {
    const count = entry.attemptList.length;
    const totalPoints = entry.attemptList.reduce((sum, attempt) => sum + attempt.points, 0);
    const earnedPoints = entry.attemptList.reduce(
      (sum, attempt) => sum + attempt.earnedPoints,
      0,
    );
    const pct = totalPoints > 0 ? Math.round((earnedPoints / totalPoints) * 100) : 0;
    const latest = entry.attemptList[0] || null;
    return {
      key: entry.key,
      title: entry.title,
      source: entry.source,
      topicId: entry.topicId || null,
      count,
      totalPoints,
      earnedPoints,
      pct: count > 0 ? pct : null,
      strong: count > 0 && pct >= TRAINER_STRONG_PCT,
      unpracticed: count === 0,
      lastAttemptAt: latest?.completedAt || latest?.createdAt || '',
      review: entry.review,
      due: Boolean(
        entry.review?.nextDueDate && entry.review.nextDueDate <= today && count > 0,
      ),
      dueLabel: entry.review ? reviewDueLabel(entry.review.nextDueDate, today) : '',
    };
  });

  const solidTopics = topics
    .filter((topic) => topic.strong)
    .sort((a, b) => b.pct - a.pct || a.title.localeCompare(b.title, 'de'));
  const weakTopics = topics
    .filter((topic) => topic.count > 0 && !topic.strong)
    .sort((a, b) => a.pct - b.pct || a.title.localeCompare(b.title, 'de'));
  const openTopics = topics.filter((topic) => topic.count === 0);

  const reviewList = topics
    .filter((topic) => topic.count > 0)
    .sort(
      (a, b) =>
        a.pct - b.pct ||
        b.count - a.count ||
        a.title.localeCompare(b.title, 'de'),
    );
  const dueEntry =
    reviewList.find((topic) => topic.due) ||
    null;

  const completed = attempts.length;
  const totalPoints = attempts.reduce((sum, attempt) => sum + attempt.points, 0);
  const earnedPoints = attempts.reduce((sum, attempt) => sum + attempt.earnedPoints, 0);
  const avgPoints =
    completed > 0 ? Math.round((earnedPoints / completed) * 10) / 10 : null;
  const avgPct = totalPoints > 0 ? Math.round((earnedPoints / totalPoints) * 100) : null;

  let nextStep;
  if (topics.length === 0) {
    nextStep = {
      action: 'topics',
      topic: '',
      title: 'Themen für dieses Fach anlegen',
      text: 'Lege Themen von Hand an oder übernimm sie aus deinen Lernzetteln und Materialien. Danach kannst du passende Aufgaben erzeugen.',
      label: 'Thema hinzufügen',
    };
  } else if (completed === 0) {
    const firstTopic = topics[0].title;
    nextStep = {
      action: 'practice',
      topic: firstTopic,
      title: `Erste Aufgabe zu „${firstTopic}“`,
      text: 'Teste dich mit einer Aufgabe im Stil der Abschlussprüfung. Danach siehst du Punkte, Lücken und was du wiederholen solltest.',
      label: 'Aufgabe erzeugen',
    };
  } else if (dueEntry) {
    nextStep = {
      action: 'practice',
      topic: dueEntry.title,
      title: `Wiederholung fällig: ${dueEntry.title}`,
      text: `Zuletzt ${dueEntry.pct} % (${dueEntry.earnedPoints} von ${dueEntry.totalPoints} Punkten). Die geplante Wiederholung ist ${dueEntry.dueLabel.toLowerCase()}.`,
      label: 'Jetzt wiederholen',
    };
  } else if (weakTopics.length > 0) {
    const weakest = weakTopics[0];
    nextStep = {
      action: 'practice',
      topic: weakest.title,
      title: `Schwächstes Thema üben: ${weakest.title}`,
      text: `Nur ${weakest.pct} % der Punkte (${weakest.earnedPoints} von ${weakest.totalPoints}). Übe dieses Thema zuerst, bevor du neue Themen angehst.`,
      label: 'Jetzt üben',
    };
  } else if (openTopics.length > 0) {
    nextStep = {
      action: 'practice',
      topic: openTopics[0].title,
      title: `Neues Thema testen: ${openTopics[0].title}`,
      text: 'Dieses Thema hast du noch nicht geübt. Eine Aufgabe zeigt dir ehrlich, wo du stehst.',
      label: 'Jetzt üben',
    };
  } else {
    nextStep = {
      action: 'full',
      topic: '',
      title: 'Ganzer Durchlauf unter Zeit',
      text: nextExam
        ? `Alle Themen sitzen bei mindestens zwei Dritteln der Punkte. „${nextExam.title}“ ist ${countdown.long}. Prüfe dich jetzt im ganzen Durchlauf unter Zeit.`
        : 'Alle Themen sitzen bei mindestens zwei Dritteln der Punkte. Prüfe dich jetzt im ganzen Durchlauf unter Zeit.',
      label: 'Durchlauf starten',
    };
  }

  return {
    subject,
    exam: nextExam,
    countdown,
    topics,
    attempts,
    completed,
    totalPoints,
    earnedPoints,
    avgPoints,
    avgPct,
    solidTopics,
    weakTopics,
    openTopics,
    reviewList,
    dueCount: reviewList.filter((topic) => topic.due).length,
    nextStep,
  };
}

