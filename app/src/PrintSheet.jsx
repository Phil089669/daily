/**
 * Dedicated A4 print sheets for the public app: weekly timetable, daily plan
 * and exam study plan. The sheet is portalled to <body>; screen CSS hides it
 * and print CSS hides the whole app around it, so no topbar, dock or buttons
 * reach the paper. All colours are fixed dark text on white, independent of
 * the chosen app theme.
 */
import './css/lazy.css';
import {
  DAYS,
  dayDiff,
  formatLongDate,
  formatShortDate,
  formatWeekdayDate,
  toMinutes,
  weekdayKey,
} from '../../src/lib/dates.js';
import { PRIORITY_ORDER } from '../../src/lib/format.js';
import {
  examDisplayTitle,
  examTypeLabel,
  getAllExams,
  sortExamsByDate,
} from '../../src/lib/learning.js';
import {
  buildFinalExamOverview,
  finalExamOverflowNotice,
} from './finalExam.js';
import { TOPIC_STATUS_LABELS, normalizeTopicStatus } from './topicList.js';

// Samstag und Sonntag gehören nicht zu DAYS (Schulwoche Mo–Fr), können aber
// aus Stundenplänen oder Importen Stunden enthalten. Der Druck zeigt sie mit,
// sobald es dafür Stunden gibt – so bleibt auch ein 6-Tage-Plan vollständig.
const EXTRA_DAYS = [
  { key: 'sat', short: 'Sa', long: 'Samstag' },
  { key: 'sun', short: 'So', long: 'Sonntag' },
];

const DAY_KEY_BY_WEEKDAY = ['sun', 'mon', 'tue', 'wed', 'thu', 'fri', 'sat'];

function dayKeyForDate(value) {
  const key = weekdayKey(value);
  if (key) return key;
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(String(value || ''));
  if (!match) return '';
  const date = new Date(Number(match[1]), Number(match[2]) - 1, Number(match[3]));
  return DAY_KEY_BY_WEEKDAY[date.getDay()] || '';
}

function sortedLessons(list) {
  return [...(Array.isArray(list) ? list : [])].sort(
    (a, b) => toMinutes(a.start) - toMinutes(b.start) || toMinutes(a.end) - toMinutes(b.end),
  );
}

function subjectNameOf(state, subjectId) {
  return (
    (state?.learning?.subjects || []).find((subject) => subject.id === subjectId)?.name || ''
  );
}

function printDate(value) {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(String(value || ''));
  if (!match) return formatShortDate(value);
  const date = new Date(Number(match[1]), Number(match[2]) - 1, Number(match[3]));
  return new Intl.DateTimeFormat('de-DE', {
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
  }).format(date);
}

function taskMeta(task, project) {
  const projectTitle = project?.title || '';
  return [task.subject, projectTitle && projectTitle !== task.subject ? projectTitle : '']
    .filter(Boolean)
    .join(' · ');
}

function PrintFooter({ note }) {
  return (
    <footer className="dc-print-foot">
      <span>Dayclear</span>
      <span>{note}</span>
    </footer>
  );
}

function WeekSheet({ state, today }) {
  const timetable = state?.timetable && typeof state.timetable === 'object' ? state.timetable : {};
  const extraDays = EXTRA_DAYS.filter(
    (day) =>
      !DAYS.some((base) => base.key === day.key) &&
      Array.isArray(timetable[day.key]) &&
      timetable[day.key].length > 0,
  );
  const printDays = [...DAYS, ...extraDays];
  const days = printDays.map((day) => ({
    ...day,
    lessons: sortedLessons(timetable[day.key]),
  }));
  const subjectSet = new Set();
  let totalLessons = 0;
  let totalMinutes = 0;
  let activeDays = 0;
  for (const day of days) {
    totalLessons += day.lessons.length;
    if (day.lessons.length) activeDays += 1;
    for (const lesson of day.lessons) {
      subjectSet.add(lesson.subject);
      totalMinutes += Math.max(0, toMinutes(lesson.end) - toMinutes(lesson.start));
    }
  }
  const hours = Math.floor(totalMinutes / 60);
  const minutes = totalMinutes % 60;
  const duration = minutes ? `${hours} Std. ${minutes} Min.` : `${hours} Std.`;
  const summary = totalLessons
    ? `${totalLessons} ${totalLessons === 1 ? 'Stunde' : 'Stunden'} · ${subjectSet.size} ${
        subjectSet.size === 1 ? 'Fach' : 'Fächer'
      } · ${activeDays} ${activeDays === 1 ? 'Tag' : 'Tage'} · ${duration}`
    : 'Noch keine Stunden eingetragen.';

  const photoWeeks = Array.isArray(state?.timetableWeeks) ? state.timetableWeeks : [];
  const photoGroups = [];
  for (const item of photoWeeks) {
    if (!item || typeof item !== 'object') continue;
    const week = String(item.week || '').trim() || '—';
    let group = photoGroups.find((entry) => entry.week === week);
    if (!group) {
      group = { week, items: [] };
      photoGroups.push(group);
    }
    group.items.push(item);
  }
  const dayOrder = [...DAYS, ...EXTRA_DAYS];
  for (const group of photoGroups) {
    group.items.sort(
      (a, b) =>
        dayOrder.findIndex((day) => day.key === a.day) - dayOrder.findIndex((day) => day.key === b.day) ||
        toMinutes(a.start) - toMinutes(b.start),
    );
  }
  photoGroups.sort((a, b) => a.week.localeCompare(b.week, 'de'));
  const dayLong = (key) => dayOrder.find((day) => day.key === key)?.long || key;

  return (
    <article className="dc-print-sheet dc-print-sheet--week" data-print-sheet="week">
      <header className="dc-print-head">
        <div>
          <p className="dc-print-eyebrow">Dayclear · Stundenplan</p>
          <h1>Wochenplan</h1>
        </div>
        <div className="dc-print-head__meta">
          <p>Stand: {printDate(today)}</p>
          <p>{summary}</p>
        </div>
      </header>

      <div className="dc-print-week">
        {days.map((day) => (
          <section key={day.key} className="dc-print-week__day">
            <h2>{day.long}</h2>
            {day.lessons.length === 0 ? (
              <p className="dc-print-empty">Frei</p>
            ) : (
              <ul className="dc-print-lessons">
                {day.lessons.map((lesson) => (
                  <li key={lesson.id || `${day.key}-${lesson.start}-${lesson.subject}`}>
                    <span className="dc-print-time">
                      {lesson.start}–{lesson.end}
                    </span>
                    <strong className="dc-print-subject">{lesson.subject}</strong>
                    {lesson.room ? <span className="dc-print-room">Raum {lesson.room}</span> : null}
                  </li>
                ))}
              </ul>
            )}
          </section>
        ))}
      </div>

      {photoGroups.length ? (
        <section className="dc-print-weeks">
          <h2>Besondere Wochen</h2>
          {photoGroups.map((group) => (
            <div key={group.week} className="dc-print-weekgroup">
              <h3>Woche {group.week}</h3>
              <ul>
                {group.items.map((item, index) => (
                  <li key={item.id || `${group.week}-${index}`}>
                    <strong>{dayLong(item.day)}</strong> · {item.start}–{item.end} ·{' '}
                    {item.subject || 'Unterricht'}
                    {item.room ? ` · Raum ${item.room}` : ''}
                  </li>
                ))}
              </ul>
            </div>
          ))}
        </section>
      ) : null}

      <PrintFooter note={`Wochenplan · Stand ${printDate(today)}`} />
    </article>
  );
}

function DaySheet({ state, today, selectedDate }) {
  const date = selectedDate || today;
  const key = dayKeyForDate(date);
  const weekdayLong =
    DAYS.find((day) => day.key === key)?.long ||
    EXTRA_DAYS.find((day) => day.key === key)?.long ||
    formatWeekdayDate(date);
  const timetable = state?.timetable && typeof state.timetable === 'object' ? state.timetable : {};
  const lessons = sortedLessons(timetable[key]);
  const events = [...(Array.isArray(state?.events) ? state.events : [])]
    .filter((event) => event && event.date === date)
    .sort((a, b) => String(a.start || '').localeCompare(String(b.start || '')) || String(a.title || '').localeCompare(String(b.title || ''), 'de'));
  const allTasks = Array.isArray(state?.tasks) ? state.tasks : [];
  const dueTasks = allTasks
    .filter((task) => task && !task.done && task.dueDate && task.dueDate <= date)
    .sort(
      (a, b) =>
        String(a.dueDate).localeCompare(String(b.dueDate)) ||
        (PRIORITY_ORDER?.[a.priority] ?? 9) - (PRIORITY_ORDER?.[b.priority] ?? 9) ||
        String(a.title).localeCompare(String(b.title), 'de'),
    );
  const laterTasksAll = allTasks
    .filter((task) => task && !task.done && task.dueDate && task.dueDate > date)
    .sort(
      (a, b) =>
        String(a.dueDate).localeCompare(String(b.dueDate)) ||
        (PRIORITY_ORDER?.[a.priority] ?? 9) - (PRIORITY_ORDER?.[b.priority] ?? 9),
    );
  const laterTasks = laterTasksAll;
  const projects = new Map(
    (Array.isArray(state?.projects) ? state.projects : []).map((project) => [project.id, project]),
  );

  const upcoming = sortExamsByDate(
    (getAllExams(state) || []).filter((exam) => exam && exam.date && exam.date >= today),
  );
  const nextExam = upcoming[0] || null;
  const nextExamSubject = nextExam ? subjectNameOf(state, nextExam.subjectId) : '';
  const nextExamDays = nextExam ? dayDiff(nextExam.date, today) : null;
  const nextExamTitle = nextExam ? examDisplayTitle(nextExam, nextExamSubject) : '';
  const nextExamType = nextExam ? examTypeLabel(nextExam.type) : '';
  const nextExamMeta = nextExam
    ? [
        nextExamType && !nextExamTitle.toLowerCase().includes(nextExamType.toLowerCase())
          ? nextExamType
          : '',
        formatLongDate(nextExam.date),
        nextExamDays === 0 ? 'heute' : nextExamDays === 1 ? 'morgen' : `in ${nextExamDays} Tagen`,
      ]
        .filter(Boolean)
        .join(' · ')
    : '';

  return (
    <article className="dc-print-sheet dc-print-sheet--day" data-print-sheet="day">
      <header className="dc-print-head">
        <div>
          <p className="dc-print-eyebrow">Dayclear · Tagesplan</p>
          <h1>Tagesplan</h1>
          <p className="dc-print-date">{formatLongDate(date)}</p>
        </div>
        <div className="dc-print-head__meta">
          <p>{weekdayLong}</p>
          <p>
            {lessons.length} {lessons.length === 1 ? 'Stunde' : 'Stunden'} · {dueTasks.length}{' '}
            {dueTasks.length === 1 ? 'offene Aufgabe' : 'offene Aufgaben'} · {events.length}{' '}
            {events.length === 1 ? 'Termin' : 'Termine'}
          </p>
        </div>
      </header>

      <section className="dc-print-exam">
        <h2>Nächste Prüfung</h2>
        {nextExam ? (
          <p>
            <strong>{nextExamTitle}</strong>
            <span> · {nextExamMeta}</span>
          </p>
        ) : (
          <p className="dc-print-muted">Keine Prüfung eingetragen.</p>
        )}
      </section>

      <div className="dc-print-day__grid">
        <section className="dc-print-block">
          <h2>Aufgaben für diesen Tag</h2>
          {dueTasks.length ? (
            <ul className="dc-print-tasks">
              {dueTasks.map((task) => (
                <li key={task.id}>
                  <span className="dc-print-box" aria-hidden="true" />
                  <span>
                    <strong>{task.title}</strong>
                    <small>{taskMeta(task, projects.get(task.projectId))}</small>
                  </span>
                </li>
              ))}
            </ul>
          ) : (
            <p className="dc-print-empty">Keine offenen Aufgaben für diesen Tag.</p>
          )}
        </section>

        <section className="dc-print-block">
          <h2>Stundenplan</h2>
          {lessons.length ? (
            <ul className="dc-print-day-lessons">
              {lessons.map((lesson) => (
                <li key={lesson.id || `${lesson.start}-${lesson.subject}`}>
                  <span className="dc-print-time">
                    {lesson.start}–{lesson.end}
                  </span>
                  <strong>{lesson.subject}</strong>
                  {lesson.room ? <span className="dc-print-room">Raum {lesson.room}</span> : null}
                </li>
              ))}
            </ul>
          ) : (
            <p className="dc-print-empty">Kein Unterricht eingetragen.</p>
          )}
        </section>

        <section className="dc-print-block">
          <h2>Termine</h2>
          {events.length ? (
            <ul className="dc-print-events">
              {events.map((event) => (
                <li key={event.id}>
                  <span className="dc-print-time">
                    {event.start}
                    {event.end ? `–${event.end}` : ''}
                  </span>
                  <span>
                    <strong>{event.title}</strong>
                    {event.note ? <small>{event.note}</small> : null}
                  </span>
                </li>
              ))}
            </ul>
          ) : (
            <p className="dc-print-empty">Keine Termine für diesen Tag.</p>
          )}
        </section>

        <section className="dc-print-block">
          <h2>Nächste offene Aufgaben</h2>
          {laterTasks.length ? (
            <ul className="dc-print-tasks dc-print-tasks--compact">
              {laterTasks.map((task) => (
                <li key={task.id}>
                  <span className="dc-print-box" aria-hidden="true" />
                  <span>
                    <strong>{task.title}</strong>
                    <small>
                      {printDate(task.dueDate)}
                      {task.subject ? ` · ${task.subject}` : ''}
                    </small>
                  </span>
                </li>
              ))}
            </ul>
          ) : (
            <p className="dc-print-empty">Keine weiteren offenen Aufgaben.</p>
          )}
        </section>
      </div>

      <PrintFooter note={`Tagesplan · ${printDate(date)}`} />
    </article>
  );
}

function ExamSheet({ state, today }) {
  const overview = buildFinalExamOverview(state, today);
  if (!overview.exam) {
    return (
      <article className="dc-print-sheet dc-print-sheet--exam" data-print-sheet="exam">
        <header className="dc-print-head">
          <div>
            <p className="dc-print-eyebrow">Dayclear · Abschlussprüfung</p>
            <h1>Prüfungsplan</h1>
          </div>
          <div className="dc-print-head__meta">
            <p>Stand: {printDate(today)}</p>
          </div>
        </header>
        <p className="dc-print-empty">Keine Abschlussprüfung eingetragen.</p>
        <PrintFooter note={`Prüfungsplan · Stand ${printDate(today)}`} />
      </article>
    );
  }
  const { exam, progress, days, openTopics, safeTopics, unscheduledTopics, overflow } = overview;
  const warn = finalExamOverflowNotice(overview);
  return (
    <article className="dc-print-sheet dc-print-sheet--exam" data-print-sheet="exam">
      <header className="dc-print-head">
        <div>
          <p className="dc-print-eyebrow">Dayclear · Abschlussprüfung</p>
          <h1>Tagesplan bis zur Prüfung</h1>
          <p className="dc-print-date">
            {overview.subjectName || 'Alle Fächer'} · {formatLongDate(exam.date)}
          </p>
        </div>
        <div className="dc-print-head__meta">
          <p>
            {overview.daysLeft === 0
              ? 'Heute ist die Prüfung.'
              : overview.daysLeft === 1
                ? 'Noch 1 Tag'
                : `Noch ${overview.daysLeft} Tage`}
          </p>
          <p>
            {progress.safe} von {progress.total} Themen sicher ({progress.percent} % gerundet) ·{' '}
            {progress.open} offen · {overview.cardsTotal} Karten
          </p>
        </div>
      </header>

      {warn ? <p className="dc-print-warning">{warn}</p> : null}

      <section className="dc-print-block">
        <h2>Tagesplan</h2>
        <ol className="dc-print-exam-days">
          {days.map((day) => (
            <li key={day.date}>
              <span className="dc-print-exam-day__date">
                <strong>{day.isToday ? 'Heute' : formatWeekdayDate(day.date)}</strong>
                <small>{formatShortDate(day.date)}</small>
              </span>
              <span className="dc-print-exam-day__body">
                {day.isExamDay ? (
                  <>
                    <strong>Prüfungstag</strong>
                    {day.cardsDue > 0 ? (
                      <small>
                        {day.cardsDue} {day.cardsDue === 1 ? 'fällige Karte' : 'fällige Karten'} vor der Prüfung
                      </small>
                    ) : null}
                  </>
                ) : (
                  <>
                    {day.topics.length ? (
                      <strong>
                        {day.topics
                          .map(
                            (topic) =>
                              `${topic.title} (${TOPIC_STATUS_LABELS[normalizeTopicStatus(topic.status)]})`,
                          )
                          .join(' · ')}
                      </strong>
                    ) : (
                      <strong>Wiederholung / Puffer</strong>
                    )}
                    {day.cardsDue > 0 ? (
                      <small>
                        {day.cardsDue} {day.cardsDue === 1 ? 'fällige Karte' : 'fällige Karten'} wiederholen
                      </small>
                    ) : null}
                  </>
                )}
              </span>
            </li>
          ))}
        </ol>
      </section>

      {unscheduledTopics.length ? (
        <section className="dc-print-block">
          <h2>Nicht im Tagesplan ({unscheduledTopics.length})</h2>
          <ul className="dc-print-checklist">
            {unscheduledTopics.map((topic) => (
              <li key={topic.id}>
                <span className="dc-print-box" aria-hidden="true" />
                <span>
                  <strong>{topic.title}</strong>
                  <small>{TOPIC_STATUS_LABELS[normalizeTopicStatus(topic.status)]}</small>
                </span>
              </li>
            ))}
          </ul>
        </section>
      ) : null}

      {openTopics.length ? (
        <section className="dc-print-block">
          <h2>Offene Themen ({openTopics.length})</h2>
          <ul className="dc-print-checklist">
            {openTopics.map((topic) => (
              <li key={topic.id}>
                <span className="dc-print-box" aria-hidden="true" />
                <span>
                  <strong>{topic.title}</strong>
                  <small>{TOPIC_STATUS_LABELS[normalizeTopicStatus(topic.status)]}</small>
                </span>
              </li>
            ))}
          </ul>
        </section>
      ) : null}

      {safeTopics?.length ? (
        <section className="dc-print-block">
          <h2>Sichere Themen ({safeTopics.length})</h2>
          <p className="dc-print-muted">
            {safeTopics.map((topic) => topic.title).join(' · ')}
          </p>
        </section>
      ) : null}

      <PrintFooter note={`Prüfungsplan · Stand ${printDate(today)}`} />
    </article>
  );
}

export default function PrintSheet({ kind = 'day', state, today, selectedDate = '' }) {
  return (
    <div className="dc-print-root" data-print-kind={kind}>
      {kind === 'week' ? <WeekSheet state={state} today={today} /> : null}
      {kind === 'day' ? <DaySheet state={state} today={today} selectedDate={selectedDate} /> : null}
      {kind === 'exam' ? <ExamSheet state={state} today={today} /> : null}
    </div>
  );
}
