/**
 * Runde 28: Lernweg je Klausur.
 *
 * Pure logic. Builds one calm learning path per upcoming exam backwards from
 * the exam date: at most one unit per day across all exams, no subject twice
 * on the same day, pauses (Sundays and every fifth day before the exam), a
 * final review day on the day before the exam, lighter weekend and holiday
 * units, and spaced repetitions from the mistake book (1/3/7/14 days).
 * Only saved exams, subjects, topics and mistake entries are used.
 */
import { addDays, dayDiff, fromDateKey, toDateKey } from '../../src/lib/dates.js';
import { normalizeLearning } from '../../src/lib/learning.js';
import { getAllExams, sortExamsByDate } from './app/learningLite.js';
import { collectTopicOptions, topicWeaknessScores } from './studyPlan.js';
import {
  MISTAKE_REVIEW_INTERVALS,
  buildDueMistakeQueue,
  isMistakeDue,
  mistakeScheduleStats,
  normalizeMistakeBook,
} from './mistakeBook.js';

const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;
const HOLIDAY_RE = /(ferien|schulferien|urlaub|feiertag|holiday|break)/i;

export const PATH_MINUTES = {
  weekday: 30,
  weekend: 25,
  ferien: 20,
  final: 30,
  mistake: 15,
};

export const PATH_DAY_LABELS = {
  weekday: 'Lerntag',
  weekend: 'Wochenende',
  ferien: 'Ferien',
  pause: 'Pause',
  reviewDay: 'Wiederholungstag',
};

function cleanLine(value, max = 120) {
  return String(value ?? '').replace(/\s+/g, ' ').trim().slice(0, max);
}

function hashText(text) {
  let hash = 2166136261;
  for (let index = 0; index < text.length; index += 1) {
    hash ^= text.charCodeAt(index);
    hash = Math.imul(hash, 16777619);
  }
  return (hash >>> 0).toString(36);
}

function isSunday(dateKey) {
  return fromDateKey(dateKey).getDay() === 0;
}

function isWeekend(dateKey) {
  const day = fromDateKey(dateKey).getDay();
  return day === 0 || day === 6;
}

function subjectNameForExam(exam, subject) {
  const explicit = cleanLine(subject?.name, 80);
  if (explicit) return explicit;
  const fromTitle = cleanLine(exam?.title, 80)
    .replace(/^(klausur|arbeit|test|abschlussprüfung|abschlusspruefung)\s*:?\s*/i, '')
    .trim();
  return fromTitle || 'Fach';
}

/**
 * Ferien come from real calendar entries (all-day events whose title says
 * Ferien, Urlaub, Feiertag, Holiday …). Nothing is invented when none exist.
 */
export function holidayDatesFromState(state) {
  const dates = new Set();
  const events = Array.isArray(state?.events) ? state.events : [];
  for (const event of events) {
    if (!event || typeof event !== 'object') continue;
    const title = cleanLine(event.title, 120);
    if (!title || !HOLIDAY_RE.test(title)) continue;
    const start = DATE_RE.test(event.date || '') ? event.date : '';
    if (!start) continue;
    const end = DATE_RE.test(event.endDate || '')
      ? event.endDate
      : DATE_RE.test(event.end || '')
        ? event.end
        : start;
    const span = Math.max(0, Math.min(90, dayDiff(end, start)));
    for (let offset = 0; offset <= span; offset += 1) dates.add(addDays(start, offset));
  }
  return [...dates].sort();
}

export function examPathDayType(dateKey, holidaySet = new Set()) {
  if (holidaySet.has(dateKey)) return 'ferien';
  if (isWeekend(dateKey)) return 'weekend';
  return 'weekday';
}

function pathEntryId(examKey, date, kind, topic, step = 0) {
  return `ep-${hashText(`${examKey}|${date}|${kind}|${topic}|${step}`)}`;
}

function addPathDays(from, to) {
  const dates = [];
  let cursor = from;
  let guard = 0;
  while (cursor <= to && guard < 800) {
    dates.push(cursor);
    cursor = addDays(cursor, 1);
    guard += 1;
  }
  return dates;
}

function formatDayNumber(dateKey) {
  return dateKey.slice(8, 10);
}

function examTopics(state, exam, subject) {
  const options = subject ? collectTopicOptions(state, subject.id) : [];
  const scores = subject ? topicWeaknessScores(state, subject.id) || {} : {};
  const seen = new Set();
  const topics = [];
  for (const option of options) {
    const name = cleanLine(option.name, 90);
    const key = name.toLocaleLowerCase('de-DE');
    if (!name || seen.has(key)) continue;
    seen.add(key);
    const score = Number(scores[option.name] ?? scores[name] ?? scores[key] ?? 0) || 0;
    const weak = Boolean(option.weak) || score > 0 || option.status === 'cannot' || option.status === 'unsure';
    topics.push({ name, weak, score, source: option.source || 'subject' });
  }
  topics.sort(
    (a, b) =>
      Number(b.weak) - Number(a.weak) ||
      b.score - a.score ||
      a.name.localeCompare(b.name, 'de'),
  );
  return topics;
}

function mistakeCandidatesForExam(entries, subjectName, subjectId, examDate, today) {
  const nameKey = subjectName.toLocaleLowerCase('de-DE');
  return (Array.isArray(entries) ? entries : [])
    .filter((entry) => {
      if (!entry || entry.reviewMastered || !entry.nextReviewOn) return false;
      if (entry.nextReviewOn > examDate) return false;
      if (entry.reviewStage >= MISTAKE_REVIEW_INTERVALS.length && !entry.settled) return false;
      const sameId = subjectId && entry.subjectId && entry.subjectId === subjectId;
      const sameName = cleanLine(entry.subjectName, 80).toLocaleLowerCase('de-DE') === nameKey;
      return sameId || sameName;
    })
    .filter((entry) => entry.nextReviewOn <= examDate)
    .sort(
      (a, b) =>
        String(a.nextReviewOn).localeCompare(String(b.nextReviewOn)) ||
        (a.settled === b.settled ? 0 : a.settled ? 1 : -1) ||
        String(a.prompt).localeCompare(String(b.prompt), 'de'),
    );
}

/**
 * Returns the complete learning path for every upcoming exam, plus the one
 * thing to do today for the top of the start page.
 */
export function buildExamLearningPaths(
  state,
  { today = toDateKey(new Date()), mistakeBook = null, examId = '' } = {},
) {
  const day = DATE_RE.test(today) ? today : toDateKey(new Date());
  const book = normalizeMistakeBook(mistakeBook || {});
  const mistakeStats = mistakeScheduleStats(book.entries, day);
  const dueQueue = buildDueMistakeQueue(book.entries, { today: day });
  const holidays = holidayDatesFromState(state);
  const holidaySet = new Set(holidays);
  const learning = normalizeLearning(state?.learning || {});
  const subjects = learning.subjects || [];
  const allExams = getAllExams(state) || [];
  const validExams = allExams.filter((exam) => exam && DATE_RE.test(exam.date || ''));
  const upcoming = sortExamsByDate(validExams.filter((exam) => exam.date >= day));
  const pastExams = validExams.filter((exam) => exam.date < day);
  const legend = [
    { id: 'weekday', label: 'Lerntag · 30 Min' },
    { id: 'weekend', label: 'Wochenende · 25 Min' },
    { id: 'ferien', label: 'Ferien · 20 Min' },
    { id: 'pause', label: 'Pause · kein Stoff' },
    { id: 'reviewDay', label: 'Wiederholungstag am Ende' },
  ];

  if (!upcoming.length) {
    const focus =
      dueQueue.length > 0
        ? {
            kind: 'mistake',
            action: 'mistake',
            buttonLabel: 'Jetzt üben',
            title: `Fehlerheft: ${cleanLine(dueQueue[0].topic, 80) || 'Wiederholung'}`,
            detail: `${cleanLine(dueQueue[0].subjectName, 80) || 'Fach'} · ${
              dueQueue[0].settled ? 'Auffrischung fällig' : 'Heute fällig'
            } · Abstand ${Math.max(1, Number(dueQueue[0].intervalDays) || 1)} ${
              Number(dueQueue[0].intervalDays) === 1 ? 'Tag' : 'Tage'
            }`,
            subjectName: cleanLine(dueQueue[0].subjectName, 80) || 'Fach',
            topic: cleanLine(dueQueue[0].topic, 80) || 'Allgemein',
            mistakeId: dueQueue[0].id,
            dueCount: mistakeStats.dueToday,
            note:
              pastExams.length > 0
                ? 'Alle gespeicherten Klausuren liegen in der Vergangenheit. Lege im Lernbereich die nächste Klausur an, damit der Lernweg geplant wird.'
                : 'Noch keine Klausur geplant. Lege im Lernbereich eine Klausur mit Datum und Fach an, damit der Lernweg rückwärts geplant wird.',
          }
        : {
            kind: 'setup',
            action: 'setup',
            buttonLabel: 'Klausur anlegen',
            title:
              pastExams.length > 0 ? 'Keine kommende Klausur geplant' : 'Noch keine Klausur geplant',
            detail:
              pastExams.length > 0
                ? 'Alle gespeicherten Klausuren liegen in der Vergangenheit. Trage die nächste Klausur mit Datum und Fach ein.'
                : 'Trage im Lernbereich eine Klausur mit Datum und Fach ein. Dann plant Dayclear deinen Lernweg rückwärts.',
            subjectName: '',
            topic: '',
            mistakeId: '',
            dueCount: mistakeStats.dueToday,
            note:
              mistakeStats.total === 0
                ? 'Das Fehlerheft ist leer. Falsche Antworten aus Trainer und Simulation landen automatisch hier.'
                : `Im Fehlerheft sind ${mistakeStats.open} von ${mistakeStats.total} Einträgen offen.`,
          };
    return {
      today: day,
      hasUpcoming: false,
      upcomingExams: [],
      pastExamCount: pastExams.length,
      paths: [],
      activeExamId: '',
      activePath: null,
      todayFocus: focus,
      todayEntry: null,
      dueMistakes: dueQueue,
      mistakes: mistakeStats,
      holidays,
      hasHolidays: holidays.length > 0,
      legend,
    };
  }

  const subjectById = new Map(subjects.map((subject) => [subject.id, subject]));
  const examModels = upcoming.map((exam, index) => {
    const subject = subjectById.get(exam.subjectId) || null;
    const subjectName = subjectNameForExam(exam, subject);
    const examKey = cleanLine(exam.id || exam.refId || `${exam.date}-${index}`, 80);
    return {
      exam,
      examKey,
      subjectId: exam.subjectId || '',
      subjectName,
      subject,
      isFinalExam:
        exam.type === 'abschlusspruefung' || /abschlussprüfung/i.test(exam.title || ''),
    };
  });

  // Shared day map: a date holds at most one unit across all exams.
  const entryByDate = new Map();
  const pathEntries = new Map(examModels.map((model) => [model.examKey, []]));
  const usedTopicsByExam = new Map(examModels.map((model) => [model.examKey, new Set()]));

  // 1) Final review day for every exam date (joint when two exams share a date).
  const byDate = new Map();
  for (const model of examModels) {
    if (!byDate.has(model.exam.date)) byDate.set(model.exam.date, []);
    byDate.get(model.exam.date).push(model);
  }
  for (const [examDate, group] of byDate.entries()) {
    const reviewDate = addDays(examDate, -1);
    if (reviewDate < day) continue;
    const names = [...new Set(group.map((model) => model.subjectName))];
    const dayType = examPathDayType(reviewDate, holidaySet);
    const entry = {
      id: pathEntryId(group.map((model) => model.examKey).join('+'), reviewDate, 'final', names.join('+')),
      date: reviewDate,
      kind: 'final',
      examDate,
      examIds: group.map((model) => model.examKey),
      subjectIds: group.map((model) => model.subjectId),
      subjectId: group[0].subjectId,
      subjectName: names.join(' + '),
      topic: names.length > 1 ? 'Alle Themen mischen' : 'Alle Themen mischen',
      title: names.length > 1 ? `Wiederholungstag: ${names.join(' + ')}` : `Wiederholungstag: ${names[0]}`,
      minutes: PATH_MINUTES.final,
      dayType,
      step: 0,
      weakMix: true,
    };
    entryByDate.set(reviewDate, entry);
    for (const model of group) pathEntries.get(model.examKey).push(entry);
  }

  // 2) Allocate mistake repetitions and topics per exam, nearest exam first.
  const orderedModels = [...examModels].sort(
    (a, b) =>
      a.exam.date.localeCompare(b.exam.date) ||
      a.subjectName.localeCompare(b.subjectName, 'de') ||
      a.examKey.localeCompare(b.examKey),
  );

  // Exams on the same date share the free days fairly: alternating days, so
  // every subject gets units, no subject twice on a day, at most one unit/day.
  const sameDateAssignments = new Map();
  for (const [examDate, group] of byDate.entries()) {
    if (group.length < 2 || examDate === day) continue;
    const lastLearningDate = addDays(examDate, -2);
    const candidates = [];
    let cursor = lastLearningDate;
    let guard = 0;
    while (cursor >= day && guard < 800) {
      const diff = dayDiff(examDate, cursor);
      // The same free days are offered to every subject of this exam date.
      if (!entryByDate.has(cursor) && !isSunday(cursor) && !(diff >= 5 && diff % 5 === 0)) {
        candidates.push(cursor);
      }
      cursor = addDays(cursor, -1);
      guard += 1;
    }
    const sortedGroup = [...group].sort(
      (a, b) => a.subjectName.localeCompare(b.subjectName, 'de') || a.examKey.localeCompare(b.examKey),
    );
    const buckets = new Map(sortedGroup.map((model) => [model.examKey, new Set()]));
    candidates.forEach((date, index) => {
      const owner = sortedGroup[index % sortedGroup.length];
      buckets.get(owner.examKey).add(date);
    });
    for (const [key, set] of buckets.entries()) sameDateAssignments.set(key, set);
  }

  for (const model of orderedModels) {
    const { examKey, exam, subjectId, subjectName, subject } = model;
    const examDate = exam.date;
    if (examDate === day) continue;
    const reviewDate = addDays(examDate, -1);
    const lastLearningDate = addDays(examDate, -2);
    if (lastLearningDate < day) continue;
    const sharedDates = sameDateAssignments.get(examKey) || null;

    const isDayAvailable = (date) => {
      if (date < day || date > lastLearningDate) return false;
      if (date === reviewDate) return false;
      if (entryByDate.has(date)) return false;
      if (sharedDates) return sharedDates.has(date);
      if (isSunday(date)) return false;
      const diff = dayDiff(examDate, date);
      if (diff >= 5 && diff % 5 === 0) return false;
      return true;
    };

    // 2a) Mistake repetitions: a due task comes back on its due date or the
    // next free learning day before the exam.
    const candidates = mistakeCandidatesForExam(book.entries, subjectName, subjectId, examDate, day);
    for (const mistake of candidates) {
      const earliest = mistake.nextReviewOn < day ? day : mistake.nextReviewOn;
      let cursor = earliest;
      let guard = 0;
      let target = '';
      while (cursor <= lastLearningDate && guard < 800) {
        if (isDayAvailable(cursor)) {
          target = cursor;
          break;
        }
        cursor = addDays(cursor, 1);
        guard += 1;
      }
      if (!target) continue;
      const dayType = examPathDayType(target, holidaySet);
      const entry = {
        id: pathEntryId(examKey, target, 'mistake', mistake.topic),
        date: target,
        kind: 'mistake',
        examDate,
        examIds: [examKey],
        subjectIds: [subjectId],
        subjectId,
        subjectName,
        topic: cleanLine(mistake.topic, 80) || 'Allgemein',
        title: `Fehlerheft: ${cleanLine(mistake.topic, 80) || 'Wiederholung'}`,
        prompt: cleanLine(mistake.prompt, 160),
        mistakeId: mistake.id,
        minutes: PATH_MINUTES.mistake,
        dayType,
        step: Math.max(0, Number(mistake.reviewStage) || 0),
        intervalDays: mistake.intervalDays || MISTAKE_REVIEW_INTERVALS[0],
        refresher: mistake.settled === true,
      };
      entryByDate.set(target, entry);
      pathEntries.get(examKey).push(entry);
    }

    // 2b) Topics: weak topics first, newest days first (backwards from the exam).
    const topics = examTopics(state, exam, subject);
    const fallback = topics.length === 0;
    const topicList = fallback
      ? [{ name: 'Klausurstoff wiederholen', weak: false, score: 0, source: 'fallback' }]
      : topics;
    const availableDates = [];
    let cursor = lastLearningDate;
    let guard = 0;
    while (cursor >= day && guard < 800) {
      if (isDayAvailable(cursor)) availableDates.push(cursor);
      cursor = addDays(cursor, -1);
      guard += 1;
    }
    // Also fill free non-pause days that were skipped because a mistake was
    // assigned later; the pass above already walks every free day backwards.
    const usedTopicNames = usedTopicsByExam.get(examKey);
    let topicIndex = 0;
    let cycle = 0;
    const unscheduled = [];
    for (const date of availableDates) {
      if (topicIndex >= topicList.length) {
        topicIndex = 0;
        cycle += 1;
      }
      const topic = topicList[topicIndex];
      topicIndex += 1;
      if (!topic) continue;
      const seenBefore = usedTopicNames.has(topic.name.toLocaleLowerCase('de-DE'));
      if (!seenBefore && cycle > 0) {
        // A new topic after a completed cycle: keep it as learn, but cycles
        // never push unscheduled topics out silently.
      }
      usedTopicNames.add(topic.name.toLocaleLowerCase('de-DE'));
      const repeat = seenBefore || cycle > 0;
      const dayType = examPathDayType(date, holidaySet);
      const kind = repeat ? 'review' : 'learn';
      const entry = {
        id: pathEntryId(examKey, date, kind, topic.name, repeat ? cycle : 0),
        date,
        kind,
        examDate,
        examIds: [examKey],
        subjectIds: [subjectId],
        subjectId,
        subjectName,
        topic: topic.name,
        title: `${topic.name}`,
        minutes:
          dayType === 'ferien'
            ? PATH_MINUTES.ferien
            : dayType === 'weekend'
              ? PATH_MINUTES.weekend
              : PATH_MINUTES.weekday,
        dayType,
        step: repeat ? cycle : 0,
        weak: Boolean(topic.weak),
        recommended: Boolean(topic.weak),
        fallbackTopic: fallback,
      };
      entryByDate.set(date, entry);
      pathEntries.get(examKey).push(entry);
    }
    // Honest shortfall: if there were more topics than free days, only the
    // highest ranked ones fit. Topics after all available dates are reported.
    if (!fallback && topicList.length > availableDates.length) {
      for (const topic of topicList.slice(availableDates.length)) unscheduled.push(topic.name);
    }
    model.unscheduled = unscheduled;
    model.fallbackTopics = fallback;
    model.topicCount = fallback ? 0 : topicList.length;
  }

  // 3) Paths with complete day rows (weekends, holidays, pauses visible).
  const paths = examModels.map((model) => {
    const { examKey, exam, subjectId, subjectName, isFinalExam } = model;
    const examDate = exam.date;
    const examToday = examDate === day;
    const ownEntries = [...(pathEntries.get(examKey) || [])].sort((a, b) => a.date.localeCompare(b.date));
    const ownEntryDates = new Set(ownEntries.map((entry) => entry.date));
    const days = [];
    if (!examToday) {
      for (const date of addPathDays(day, addDays(examDate, -1))) {
        const dayType = examPathDayType(date, holidaySet);
        const diff = dayDiff(examDate, date);
        const entry = entryByDate.get(date) || null;
        const own = Boolean(entry && entry.examIds.includes(examKey));
        const reviewDay = own && entry.kind === 'final';
        const forcedPause =
          !own && !entry && (isSunday(date) || (diff >= 5 && diff % 5 === 0));
        const pause = forcedPause || (!own && !entry && !examToday && false);
        const occupied = Boolean(entry && !own);
        days.push({
          date,
          dayNumber: formatDayNumber(date),
          dayType,
          weekend: isWeekend(date),
          ferien: dayType === 'ferien',
          sunday: isSunday(date),
          reviewDay,
          pause: Boolean(pause && !reviewDay),
          occupied,
          otherSubject: occupied ? entry.subjectName : '',
          own,
          entry: own ? entry : null,
          minutes: own ? entry.minutes : 0,
        });
      }
    }
    return {
      examId: exam.id || exam.refId || examKey,
      examKey,
      title: cleanLine(exam.title, 110) || cleanLine(subjectName, 80) || 'Klausur',
      subjectId,
      subjectName,
      examDate,
      daysLeft: dayDiff(examDate, day),
      room: cleanLine(exam.room, 40),
      type: exam.type || '',
      isFinalExam,
      examToday,
      entries: ownEntries,
      days,
      units: ownEntries.filter((entry) => ownEntryDates.has(entry.date)).length,
      learningUnits: ownEntries.filter((entry) => entry.kind === 'learn' || entry.kind === 'review').length,
      mistakeUnits: ownEntries.filter((entry) => entry.kind === 'mistake').length,
      reviewDay: ownEntries.find((entry) => entry.kind === 'final') || null,
      unscheduledTopics: model.unscheduled || [],
      fallbackTopics: Boolean(model.fallbackTopics),
      topicCount: Number(model.topicCount) || 0,
      note: model.fallbackTopics
        ? subjectId
          ? 'Noch keine Themen im Fach hinterlegt. Trage Material, Lernzettel oder Themen ein – bis dahin heißt jede Einheit „Klausurstoff wiederholen“.'
          : 'Die Klausur hat noch kein verknüpftes Fach. Ordne im Lernbereich ein Fach zu, dann wird der Plan genauer.'
        : '',
    };
  });

  const requestedId = cleanLine(examId, 80);
  const activePath =
    paths.find((path) => path.examId === requestedId || path.examKey === requestedId) ||
    paths[0] ||
    null;
  const activeExamId = activePath?.examId || '';

  // 4) Exactly one thing for today: a due mistake first, then today's own
  // planned unit of the active exam (or any exam), then a pause / exam day.
  let todayFocus = null;
  let todayEntry = null;
  if (dueQueue.length > 0) {
    const firstDue = dueQueue[0];
    todayFocus = {
      kind: 'mistake',
      action: 'mistake',
      buttonLabel: 'Jetzt üben',
      title: `Fehlerheft: ${cleanLine(firstDue.topic, 80) || 'Wiederholung'}`,
      detail: `${cleanLine(firstDue.subjectName, 80) || 'Fach'} · ${
        firstDue.settled ? 'Auffrischung fällig' : 'Heute fällig'
      } · Abstand ${Math.max(1, Number(firstDue.intervalDays) || 1)} ${
        Number(firstDue.intervalDays) === 1 ? 'Tag' : 'Tage'
      }`,
      subjectName: cleanLine(firstDue.subjectName, 80) || 'Fach',
      topic: cleanLine(firstDue.topic, 80) || 'Allgemein',
      mistakeId: firstDue.id,
      dueCount: mistakeStats.dueToday,
      openCount: mistakeStats.open,
      note: mistakeStats.open > 0
        ? `Im Fehlerheft sind ${mistakeStats.open} von ${mistakeStats.total} Einträgen offen.`
        : 'Alle Einträge im Fehlerheft sind gesessen.',
    };
  } else if (activePath) {
    if (activePath.examToday) {
      todayFocus = {
        kind: 'exam-day',
        action: 'exam',
        buttonLabel: 'Prüfung öffnen',
        title: `${activePath.title} – heute ist Prüfungstag`,
        detail: 'Heute keine neue Einheit. Unterlagen prüfen, Raum und Zeit checken, ruhig bleiben.',
        subjectId: activePath.subjectId,
        subjectName: activePath.subjectName,
        topic: '',
        examId: activePath.examId,
        dueCount: 0,
        openCount: mistakeStats.open,
        note: 'Der Lernweg endete gestern mit dem Wiederholungstag.',
      };
    } else {
      const ownToday = activePath.entries.find((entry) => entry.date === day) || null;
      const anyToday =
        ownToday ||
        paths
          .flatMap((path) => path.entries.map((entry) => ({ entry, path })))
          .find((item) => item.entry.date === day)?.entry ||
        null;
      todayEntry = anyToday;
      if (anyToday) {
        const entryPath =
          activePath.entries.includes(anyToday)
            ? activePath
            : paths.find((path) => path.entries.includes(anyToday)) || activePath;
        const kindLabel =
          anyToday.kind === 'final'
            ? 'Wiederholungstag'
            : anyToday.kind === 'mistake'
              ? 'Fehlerheft · fällige Wiederholung'
              : anyToday.kind === 'review'
                ? 'Wiederholung'
                : 'Neue Einheit';
        const dayTypeLabel =
          anyToday.dayType === 'ferien'
            ? 'Ferien'
            : anyToday.dayType === 'weekend'
              ? 'Wochenende'
              : '';
        todayFocus = {
          kind: anyToday.kind === 'final' ? 'exam' : 'practice',
          entryKind: anyToday.kind,
          action: 'practice',
          buttonLabel: 'Jetzt üben',
          title: anyToday.title || anyToday.topic,
          detail: `${entryPath.subjectName} · ${kindLabel}${dayTypeLabel ? ` · ${dayTypeLabel}` : ''} · ${anyToday.minutes} Min`,
          subjectId: entryPath.subjectId,
          subjectName: entryPath.subjectName,
          topic: anyToday.topic,
          examId: entryPath.examId,
          examDate: entryPath.examDate,
          planId: 'exam-learning-path',
          entryId: anyToday.id,
          planKind: anyToday.kind === 'final' ? 'final' : anyToday.kind === 'review' ? 'review' : 'learn',
          minutes: anyToday.minutes,
          dayType: anyToday.dayType,
          weak: Boolean(anyToday.weak),
          recommended: Boolean(anyToday.recommended),
          dueCount: 0,
          openCount: mistakeStats.open,
          note:
            entryPath.daysLeft <= 1
              ? `Die Klausur ist ${entryPath.daysLeft === 0 ? 'heute' : 'morgen'}.`
              : `Nächste Klausur in ${entryPath.daysLeft} Tagen · im Fehlerheft ${mistakeStats.open} offen.`,
        };
      } else {
        const todayDay = activePath.days.find((row) => row.date === day) || null;
        const nextEntry = activePath.entries.find((entry) => entry.date > day) || null;
        const dueSoon = mistakeStats.nextReviewOn
          ? ` · nächste Fehlerheft-Wiederholung am ${mistakeStats.nextReviewOn}`
          : '';
        todayFocus = {
          kind: 'pause',
          action: 'path',
          buttonLabel: 'Lernweg ansehen',
          title: todayDay?.occupied
            ? 'Heute ist ein anderes Fach dran'
            : 'Heute ist Pause',
          detail: nextEntry
            ? `Nächste Einheit: ${nextEntry.title} am ${nextEntry.date} · ${nextEntry.minutes} Min`
            : `Keine Einheit mehr vor der Klausur am ${activePath.examDate}.`,
          subjectId: activePath.subjectId,
          subjectName: activePath.subjectName,
          topic: '',
          examId: activePath.examId,
          examDate: activePath.examDate,
          dueCount: 0,
          openCount: mistakeStats.open,
          note: `Pausen sind eingeplant, damit du ruhig bleibst.${dueSoon}`,
        };
      }
    }
  }

  return {
    today: day,
    hasUpcoming: true,
    upcomingExams: upcoming,
    pastExamCount: pastExams.length,
    paths,
    activeExamId,
    activePath,
    todayFocus,
    todayEntry,
    dueMistakes: dueQueue,
    mistakes: mistakeStats,
    holidays,
    hasHolidays: holidays.length > 0,
    legend,
  };
}

/** Formats a path date as "Mo., 04.01." for compact path rows. */
export function formatPathDay(dateKey) {
  if (!DATE_RE.test(dateKey || '')) return '';
  return new Intl.DateTimeFormat('de-DE', {
    weekday: 'short',
    day: '2-digit',
    month: '2-digit',
  }).format(fromDateKey(dateKey));
}

/** Short label for a path entry or day type. */
export function pathEntryLabel(entry) {
  if (!entry) return '';
  if (entry.kind === 'final') return 'Wiederholungstag';
  if (entry.kind === 'mistake') {
    const days = Math.max(1, Number(entry.intervalDays) || 1);
    return `Fehlerheft · Abstand ${days} ${days === 1 ? 'Tag' : 'Tage'}`;
  }
  if (entry.kind === 'review') return `Wiederholung${entry.step ? ` ${entry.step}` : ''}`;
  return entry.weak ? 'Schwaches Thema zuerst' : 'Neues Thema';
}
