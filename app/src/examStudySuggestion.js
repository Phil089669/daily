/**
 * Ties the exam countdown on "Heute" to one concrete study unit. Pure helper:
 * it uses the next exam's date, the matching trainer report and, when the
 * exam title names a known topic, that topic first. No storage, no AI.
 */
import { formatShortDate } from '../../src/lib/dates.js';
import {
  examCountdown,
  examDisplayTitle,
  getAllExams,
  normalizeLearning,
  sortExamsByDate,
} from '../../src/lib/learning.js';
import { buildTrainerReport } from '../../src/lib/trainer.js';

const cleanText = (value, max = 120) =>
  String(value ?? '')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, max);

const GENERIC_EXAM_TITLE =
  /^(arbeit|test|klausur|prüfung|abschlussprüfung|kurzarbeit|stehgreifaufgabe|schulaufgabe|probeprüfung|übung|vorbereitung|thema)$/i;

function mentionedTopic(exam, topics) {
  const haystack = cleanText(
    `${exam?.title || ''} ${exam?.note || ''} ${exam?.topic || ''}`,
    240,
  ).toLowerCase();
  if (!haystack) return null;
  let best = null;
  for (const topic of topics || []) {
    const title = cleanText(topic?.title, 90);
    if (title.length < 3) continue;
    if (!haystack.includes(title.toLowerCase())) continue;
    if (!best || title.length > cleanText(best.title).length) best = topic;
  }
  return best;
}

function topicFromExamTitle(exam) {
  const title = cleanText(exam?.title, 100);
  if (!title) return '';
  const parts = title
    .split(/[:–—]/)
    .map((part) => cleanText(part, 90))
    .filter(Boolean);
  const afterColon = parts.length > 1 ? parts.slice(1).join(' ') : title;
  const candidate = cleanText(afterColon.replace(/^(thema|über|zu)\s+/i, ''), 90);
  if (!candidate || GENERIC_EXAM_TITLE.test(candidate)) return '';
  return candidate;
}

export function examStudySuggestion(state, { today = '', exam = null } = {}) {
  if (!today) return null;
  const learning = normalizeLearning(state?.learning);
  const allExams = getAllExams(state || {}) || [];
  const upcoming = sortExamsByDate(
    allExams.filter((entry) => entry?.date && entry.date >= today),
  );
  const nextExam = exam || upcoming[0] || null;
  if (!nextExam?.date) return null;
  const countdown = examCountdown(nextExam.date, today);
  if (countdown.past) return null;

  const subject =
    learning.subjects.find((entry) => entry.id === nextExam.subjectId) || null;
  const subjectName = cleanText(subject?.name || nextExam.subjectName, 80);
  const report = subject
    ? buildTrainerReport({
        learning,
        exams: allExams,
        subjectId: subject.id,
        today,
      })
    : null;
  const topics = report?.topics || [];
  const matched = mentionedTopic(nextExam, topics);
  const step = report?.nextStep || null;
  let topic = cleanText(matched?.title, 90);
  let source = 'title';
  if (topic) {
    source = 'exam';
  } else if (step && step.action !== 'topics' && cleanText(step.topic)) {
    topic = cleanText(step.topic, 90);
    source = 'trainer';
  } else if (cleanText(topics[0]?.title)) {
    topic = cleanText(topics[0].title, 90);
    source = 'trainer-open';
  } else {
    topic = topicFromExamTitle(nextExam) || subjectName || 'Allgemein';
  }

  const examTitle = examDisplayTitle(nextExam, subjectName);
  const days = countdown.days;
  const whenLower = days === 0 ? 'heute' : days === 1 ? 'morgen' : `in ${days} Tagen`;
  const dateLabel = formatShortDate(nextExam.date);
  const canPractice = Boolean(subject?.id && topic && topic !== 'Allgemein');
  const label =
    days === 0 ? `Jetzt wiederholen: ${topic}` : `Jetzt üben: ${topic}`;
  const reason =
    source === 'exam'
      ? `„${topic}“ passt direkt zum Prüfungstitel.`
      : source === 'trainer'
        ? `„${topic}“ ist laut Trainer dein nächster Schritt.`
        : source === 'trainer-open'
          ? `„${topic}“ steht in deinem Trainer noch offen.`
          : `Vorschlag aus dem Prüfungstitel.`;
  const note = canPractice
    ? `„${examTitle}“ ist ${whenLower} (${dateLabel}) dran. ${reason}`
    : `„${examTitle}“ ist ${whenLower} (${dateLabel}) dran. ${subjectName ? `Lege das Fach „${subjectName}“ im Lernbereich an, dann startet die Lerneinheit direkt.` : 'Lege im Lernbereich ein Fach an, dann startet die Lerneinheit direkt.'}`;

  return {
    examId: nextExam.id || nextExam.refId || '',
    examTitle,
    subjectId: subject?.id || nextExam.subjectId || '',
    subjectName,
    topic,
    source,
    days,
    when: countdown.long,
    whenShort: countdown.short,
    dateLabel,
    action: canPractice ? 'practice' : 'exams',
    label,
    reason,
    note,
    accessibleLabel: `${countdown.long}: ${label}. ${note}`,
  };
}
