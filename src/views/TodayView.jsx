import { useEffect, useRef, useState } from 'react';
import {
  ArrowRight,
  ArrowUpRight,
  CalendarClock,
  CalendarDays,
  ChartCandlestick,
  CircleCheckBig,
  Clock,
  Flag,
  Flame,
  FolderKanban,
  GraduationCap,
  ListTodo,
  NotebookPen,
  Plus,
  Trash2,
} from 'lucide-react';
import CardHead from '../components/CardHead.jsx';
import EmptyState from '../components/EmptyState.jsx';
import TaskRow from '../components/TaskRow.jsx';
import { buildDayEvents } from '../lib/dayEvents.js';
import {
  addDays,
  currentMinutes,
  formatDuration,
  formatLongDate,
  formatShortDate,
  formatWeekdayDate,
  relativeDayLabel,
} from '../lib/dates.js';
import { PRIORITY_ORDER } from '../lib/format.js';
import { examDisplayTitle, normalizeLearning } from '../lib/learning.js';
import { examCountdownTitle } from '../lib/setup.js';
import {
  appointmentDisplayDate,
  appointmentSourceLabel,
  nextAppointment,
  selectNowAgenda,
  summarizeLearningToday,
  tradingGlance,
} from '../lib/today.js';
import { formatMoney, formatPercent, pnlTone } from '../lib/trading.js';
import { IS_PUBLIC_APP } from '../lib/appVariant.js';
import {
  buildTomorrowPreview,
  closureHasContent,
  collectActivityDays,
  computeStreak,
  isEveningClosureTime,
  normalizeDayClosures,
} from '../lib/weekly.js';

const PRIORITY_PLACEHOLDERS = [
  'Was ist heute am wichtigsten?',
  'Zweite Priorität',
  'Dritte Priorität',
];

const RING_CIRCUMFERENCE = 2 * Math.PI * 50;

function greetingForHour(hour) {
  if (hour >= 5 && hour < 11) return 'Guten Morgen';
  if (hour >= 11 && hour < 17) return 'Hallo';
  if (hour >= 17 && hour < 22) return 'Guten Abend';
  return 'Gute Nacht';
}

export default function TodayView({
  state,
  selectedDate,
  today,
  onSetPriority,
  onToggleTask,
  onDeleteTask,
  onAddEvent,
  onDeleteEvent,
  onSaveDayClosure,
  onNavigate,
  showTrading = true,
  showLearning = true,
  showTimetable = true,
  showClosureCard = true,
  showWeeklyLink = true,
  showTasks = true,
  showProjects = true,
  showTrainerPlan = true,
}) {
  const [now, setNow] = useState(() => new Date());
  const name = String(state.meta.ownerName || '').trim();
  const dayKey = relativeDayLabel(selectedDate, today) || formatWeekdayDate(selectedDate);

  const [eventFormOpen, setEventFormOpen] = useState(false);
  const [eventTitle, setEventTitle] = useState('');
  const [eventStart, setEventStart] = useState('16:00');
  const [eventEnd, setEventEnd] = useState('17:00');
  const [eventError, setEventError] = useState('');
  const [closureDraft, setClosureDraft] = useState({ achieved: '', hard: '', tomorrow: '' });
  const [closureEditing, setClosureEditing] = useState(false);
  const [closureHidden, setClosureHidden] = useState(false);
  const [closureNote, setClosureNote] = useState('');
  const priorityRefs = useRef([]);
  const eventsSectionRef = useRef(null);

  useEffect(() => {
    setEventFormOpen(false);
    setEventError('');
  }, [selectedDate]);

  useEffect(() => {
    setClosureHidden(false);
    setClosureEditing(false);
    setClosureNote('');
  }, [selectedDate, today]);

  useEffect(() => {
    if (!eventFormOpen) return;
    const input = document.getElementById('event-title');
    if (input) input.focus({ preventScroll: true });
  }, [eventFormOpen]);

  // Keep the start page clock fresh even when reminders are switched off.
  useEffect(() => {
    const tick = () => setNow(new Date());
    const timer = window.setInterval(tick, 30000);
    const handleVisibility = () => {
      if (document.visibilityState === 'visible') tick();
    };
    document.addEventListener('visibilitychange', handleVisibility);
    return () => {
      window.clearInterval(timer);
      document.removeEventListener('visibilitychange', handleVisibility);
    };
  }, []);

  const savedPriorities = state.priorities[selectedDate] || [];
  const priorities = [0, 1, 2].map((index) => savedPriorities[index] || '');
  const filledPriorities = priorities.filter((value) => value.trim()).length;

  const projectById = new Map(state.projects.map((project) => [project.id, project]));

  // Tasks for the selected day and everything that is still open up to that day.
  const dayTasks = state.tasks.filter((task) => task.dueDate === selectedDate);
  const doneOnDay = dayTasks.filter((task) => task.done).length;
  const dayPct = dayTasks.length ? Math.round((doneOnDay / dayTasks.length) * 100) : 0;

  const openRelevant = state.tasks
    .filter((task) => !task.done && task.dueDate <= selectedDate)
    .sort(
      (a, b) =>
        a.dueDate.localeCompare(b.dueDate) ||
        PRIORITY_ORDER[a.priority] - PRIORITY_ORDER[b.priority] ||
        a.title.localeCompare(b.title, 'de'),
    );

  const overdue = state.tasks.filter((task) => !task.done && task.dueDate < today).length;

  const dayEvents = buildDayEvents(
    showTimetable
      ? state.timetable
      : { mon: [], tue: [], wed: [], thu: [], fri: [], sat: [], sun: [] },
    state.events,
    selectedDate,
    today,
    currentMinutes(now),
    showTimetable ? state.schoolLessons || [] : [],
  );
  const lessonCount = dayEvents.filter((item) => item.kind === 'class').length;
  const localEventCount = dayEvents.filter((item) => item.kind === 'event').length;
  const activeProjects = state.projects.filter((project) => project.status !== 'Fertig');
  const nowMinutes = currentMinutes(now);

  const agenda = selectNowAgenda(dayEvents, { selectedDate, today, nowMinutes });
  const nextAgenda = agenda.item;
  const minutesToAgenda = agenda.minutesUntil;

  const upcomingEvent = nextAppointment(state, selectedDate, { today, nowMinutes });
  const upcomingEventDate = upcomingEvent
    ? appointmentDisplayDate(upcomingEvent, selectedDate)
    : '';
  const upcomingEventDateLabel = upcomingEvent
    ? upcomingEventDate === today
      ? 'Heute'
      : upcomingEventDate === addDays(today, 1)
        ? 'Morgen'
        : formatWeekdayDate(upcomingEventDate)
    : '';
  const upcomingEventTime = upcomingEvent
    ? upcomingEvent.allDay
      ? 'Ganztägig'
      : `${upcomingEvent.start || '00:00'}${upcomingEvent.end ? `–${upcomingEvent.end}` : ''}`
    : '';
  const learningToday = summarizeLearningToday(state, today);
  const learningSubjects = normalizeLearning(state.learning).subjects;
  const todayClosure = normalizeDayClosures(state.dayClosures)[today] || null;
  const rawTomorrowPreview = todayClosure ? buildTomorrowPreview(state, today) : null;
  const tomorrowPreview =
    rawTomorrowPreview && !showLearning
      ? {
          ...rawTomorrowPreview,
          learningDetails: [],
          examLabel: '',
          nextExamTitle: '',
          hasTomorrow:
            rawTomorrowPreview.openTaskCount > 0 || rawTomorrowPreview.eventCount > 0,
        }
      : rawTomorrowPreview;
  const streak = computeStreak(collectActivityDays(state), today);
  const showClosure =
    showClosureCard &&
    selectedDate === today &&
    !closureHidden &&
    (Boolean(todayClosure) || isEveningClosureTime(now));
  const closureFormOpen = !todayClosure || closureEditing;

  useEffect(() => {
    if (!todayClosure) return;
    setClosureDraft({
      achieved: todayClosure.achieved,
      hard: todayClosure.hard,
      tomorrow: todayClosure.tomorrow,
    });
  }, [todayClosure?.achieved, todayClosure?.hard, todayClosure?.tomorrow]);
  const nextExam = showLearning ? learningToday.nextExam : null;
  const nextExamSubject = nextExam
    ? learningSubjects.find((subject) => subject.id === nextExam.subjectId) || null
    : null;
  const nextExamTitle = nextExam ? examCountdownTitle(nextExam, nextExamSubject, today) : '';
  const glance = showTrading && !IS_PUBLIC_APP ? tradingGlance(state, today) : null;
  const openCountForDay = openRelevant.length;

  const summaryParts = [];
  if (showTasks && openRelevant.length > 0) {
    summaryParts.push(
      `${openRelevant.length} offene ${openRelevant.length === 1 ? 'Aufgabe' : 'Aufgaben'}`,
    );
  }
  if (lessonCount > 0) {
    summaryParts.push(`${lessonCount} ${lessonCount === 1 ? 'Stunde' : 'Stunden'} Unterricht`);
  }
  if (localEventCount > 0) {
    summaryParts.push(`${localEventCount} ${localEventCount === 1 ? 'Termin' : 'Termine'}`);
  }
  const summary = summaryParts.length
    ? `${summaryParts.join(' · ')} im Blick.`
    : showTasks && doneOnDay > 0
      ? 'Alles für heute erledigt. Gut gemacht.'
      : 'Noch nichts geplant – starte mit deinen Top 3.';

  const streakTitle =
    streak.current > 0
      ? `${streak.current} ${streak.current === 1 ? 'Tag' : 'Tage'} in Folge`
      : streak.broken
        ? 'Serie beendet'
        : streak.lastActiveDate
          ? 'Keine laufende Serie'
          : 'Noch keine Serie';
  let streakNote =
    showTasks && showLearning
      ? 'Beginnt, sobald du eine Aufgabe erledigst oder lernst.'
      : showTasks
        ? 'Beginnt, sobald du eine Aufgabe erledigst.'
        : showLearning
          ? 'Beginnt, sobald du lernst.'
          : 'Beginnt, sobald du einen Tag abschließt oder Fokuszeit sammelst.';
  if (streak.current > 0) {
    streakNote = streak.todayActive
      ? 'Heute zählt sie schon mit.'
      : 'Heute ist noch offen. Die Serie bleibt bis Tagesende.';
  } else if (streak.broken) {
    streakNote = `Deine Serie von ${streak.endedDays} Tagen ist gerissen. Kein Stress – heute kannst du neu starten.`;
  } else if (streak.lastActiveDate) {
    streakNote = `Dein letzter erledigter Tag ist ${streak.gapDays} Tage her. Heute beginnt eine neue Serie, wenn du magst.`;
  }

  const updateClosureDraft = (field) => (event) => {
    setClosureDraft((previous) => ({ ...previous, [field]: event.target.value }));
    setClosureNote('');
  };

  const startClosureEdit = () => {
    if (todayClosure) {
      setClosureDraft({
        achieved: todayClosure.achieved,
        hard: todayClosure.hard,
        tomorrow: todayClosure.tomorrow,
      });
    }
    setClosureEditing(true);
    setClosureNote('');
  };

  const cancelClosureEdit = () => {
    if (todayClosure) {
      setClosureDraft({
        achieved: todayClosure.achieved,
        hard: todayClosure.hard,
        tomorrow: todayClosure.tomorrow,
      });
    }
    setClosureEditing(false);
    setClosureNote('');
  };

  const handleClosureSubmit = (event) => {
    event.preventDefault();
    if (!closureHasContent(closureDraft)) {
      setClosureNote('Schreib zu mindestens einer Frage etwas.');
      return;
    }
    onSaveDayClosure?.(today, closureDraft);
    setClosureEditing(false);
    setClosureNote('');
  };

  const revealEventForm = () => {
    setEventFormOpen(true);
    setEventError('');
    window.requestAnimationFrame(() => {
      eventsSectionRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
    });
  };

  const handleEventSubmit = (event) => {
    event.preventDefault();
    const title = eventTitle.trim();
    if (!title) {
      setEventError('Bitte gib einen Titel für den Termin ein.');
      return;
    }
    if (eventEnd && eventEnd <= eventStart) {
      setEventError('Das Ende muss nach dem Beginn liegen.');
      return;
    }

    onAddEvent({
      title,
      date: selectedDate,
      start: eventStart,
      end: eventEnd,
      note: '',
    });
    setEventTitle('');
    setEventError('');
    setEventFormOpen(false);
  };

  return (
    <div className="view">
      <section className="hero glass" aria-labelledby="hero-title">
        <div className="hero__copy">
          <p className="hero__meta">
            <CalendarDays size={15} aria-hidden="true" />
            <span>{formatLongDate(selectedDate)}</span>
            {relativeDayLabel(selectedDate, today) ? (
              <span className="chip">{relativeDayLabel(selectedDate, today)}</span>
            ) : null}
          </p>
          <h2 id="hero-title">
            {name ? `${greetingForHour(now.getHours())}, ${name}.` : `${greetingForHour(now.getHours())}.`}
          </h2>
          <p className="hero__sub">{summary}</p>
        </div>

        {showTasks ? (
        <div
          className="hero__progress"
          role="img"
          aria-label={`Tagesfortschritt: ${dayPct} Prozent, ${doneOnDay} von ${dayTasks.length} Aufgaben erledigt`}
        >
          <div className="ring" aria-hidden="true">
            <svg viewBox="0 0 120 120">
              <defs>
                <linearGradient id="ring-gradient" x1="0%" y1="0%" x2="100%" y2="100%">
                  <stop offset="0%" stopColor="var(--ring-1, #a78bfa)" />
                  <stop offset="55%" stopColor="var(--ring-2, #60a5fa)" />
                  <stop offset="100%" stopColor="var(--ring-3, #2dd4bf)" />
                </linearGradient>
              </defs>
              <circle
                cx="60"
                cy="60"
                r="50"
                fill="none"
                stroke="var(--ring-track, rgba(255, 255, 255, 0.08))"
                strokeWidth="10"
              />
              <circle
                cx="60"
                cy="60"
                r="50"
                fill="none"
                stroke="url(#ring-gradient)"
                strokeWidth="10"
                strokeLinecap="round"
                strokeDasharray={RING_CIRCUMFERENCE}
                strokeDashoffset={RING_CIRCUMFERENCE * (1 - dayPct / 100)}
                transform="rotate(-90 60 60)"
                style={{
                  opacity: dayPct === 0 ? 0 : 1,
                  filter: 'drop-shadow(0 0 6px var(--ring-glow, rgba(122, 167, 255, 0.45)))',
                  transition: 'stroke-dashoffset 0.5s ease, opacity 0.25s ease',
                }}
              />
            </svg>
            <div className="ring__center">
              <strong>{dayPct} %</strong>
              <span>Tagesziel</span>
            </div>
          </div>
          <p>
            {dayTasks.length === 0
              ? 'Noch keine Aufgaben für diesen Tag'
              : `${doneOnDay} von ${dayTasks.length} Aufgaben erledigt`}
          </p>
        </div>
        ) : null}
      </section>

      {showClosure ? (
        <section className="card glass day-closure" aria-labelledby="day-closure-title">
          <CardHead
            icon={NotebookPen}
            tone="violet"
            titleId="day-closure-title"
            title="Tagesabschluss"
            subtitle={
              todayClosure ? 'Für heute abgeschlossen.' : 'Freiwillig. Zwei Minuten für heute.'
            }
            action={
              <span className={`pill${todayClosure ? ' pill--accent' : ' pill--muted'}`}>
                {todayClosure ? 'Erledigt' : 'Ab 18 Uhr'}
              </span>
            }
          />

          {closureFormOpen ? (
            <form className="day-closure__form" onSubmit={handleClosureSubmit} noValidate>
              <p className="day-closure__intro">
                Drei kurze Fragen. Keine Pflicht – schreib nur, was dir hilft.
              </p>
              <div className="day-closure__field">
                <label htmlFor="closure-achieved">Was hast du heute geschafft?</label>
                <textarea
                  id="closure-achieved"
                  rows={2}
                  maxLength={500}
                  value={closureDraft.achieved}
                  onChange={updateClosureDraft('achieved')}
                  placeholder={
                    showLearning
                      ? 'z. B. Mathe-Blatt fertig, 20 Karten geübt'
                      : 'z. B. Drei Aufgaben erledigt, Termin vorbereitet'
                  }
                />
              </div>
              <div className="day-closure__field">
                <label htmlFor="closure-hard">Was war schwer?</label>
                <textarea
                  id="closure-hard"
                  rows={2}
                  maxLength={500}
                  value={closureDraft.hard}
                  onChange={updateClosureDraft('hard')}
                  placeholder={
                    showLearning
                      ? 'z. B. Ableitungen waren noch unsicher'
                      : 'z. B. Der Nachmittag war zu voll'
                  }
                />
              </div>
              <div className="day-closure__field">
                <label htmlFor="closure-tomorrow">Was nimmst du dir für morgen vor?</label>
                <textarea
                  id="closure-tomorrow"
                  rows={2}
                  maxLength={500}
                  value={closureDraft.tomorrow}
                  onChange={updateClosureDraft('tomorrow')}
                  placeholder={
                    showLearning
                      ? 'z. B. 15 Minuten Vokabeln'
                      : 'z. B. Zwei Aufgaben vor dem Mittagessen'
                  }
                />
              </div>
              {closureNote ? (
                <p className="day-closure__note" role="status">
                  {closureNote}
                </p>
              ) : null}
              <div className="day-closure__actions">
                <button type="submit" className="btn btn--primary btn--sm">
                  <CircleCheckBig size={15} aria-hidden="true" />
                  Tag abschließen
                </button>
                {todayClosure ? (
                  <button
                    type="button"
                    className="btn btn--ghost btn--sm"
                    onClick={cancelClosureEdit}
                  >
                    Abbrechen
                  </button>
                ) : (
                  <button
                    type="button"
                    className="btn btn--ghost btn--sm"
                    onClick={() => setClosureHidden(true)}
                  >
                    Später
                  </button>
                )}
              </div>
            </form>
          ) : todayClosure && tomorrowPreview ? (
            <div className="day-closure__done">
              <p className="day-closure__lead">
                <strong>Tag abgeschlossen.</strong> Für morgen steht das an:
              </p>
              {tomorrowPreview.hasTomorrow ? (
                <ul className="day-closure__tomorrow">
                  {tomorrowPreview.openTaskCount > 0 ? (
                    <li>
                      <strong>Offen bis morgen:</strong>{' '}
                      {tomorrowPreview.openTasks.join(', ')}
                      {tomorrowPreview.openTaskCount > 3
                        ? ` und ${tomorrowPreview.openTaskCount - 3} weitere`
                        : ''}
                    </li>
                  ) : null}
                  {tomorrowPreview.eventCount > 0 ? (
                    <li>
                      <strong>
                        {tomorrowPreview.eventCount === 1 ? 'Termin' : 'Termine'}:
                      </strong>{' '}
                      {tomorrowPreview.events
                        .map((item) => (item.start ? `${item.start} ${item.title}` : item.title))
                        .join(' · ')}
                      {tomorrowPreview.eventCount > 3
                        ? ` und ${tomorrowPreview.eventCount - 3} weitere`
                        : ''}
                    </li>
                  ) : null}
                  {tomorrowPreview.learningDetails.length > 0 ? (
                    <li>
                      <strong>Lernen:</strong> {tomorrowPreview.learningDetails.join(' · ')}
                    </li>
                  ) : null}
                </ul>
              ) : (
                <p className="day-closure__quiet">
                  Für morgen ist nichts eingetragen. Ein freier Tag.
                </p>
              )}
              {tomorrowPreview.examLabel ? (
                <p className="day-closure__exam">
                  Nächste Prüfung: {tomorrowPreview.examLabel}
                </p>
              ) : null}
              <details className="day-closure__saved">
                <summary>Deinen Eintrag ansehen</summary>
                <dl>
                  <div>
                    <dt>Geschafft</dt>
                    <dd>{todayClosure.achieved || '–'}</dd>
                  </div>
                  <div>
                    <dt>Schwer</dt>
                    <dd>{todayClosure.hard || '–'}</dd>
                  </div>
                  <div>
                    <dt>Für morgen</dt>
                    <dd>{todayClosure.tomorrow || '–'}</dd>
                  </div>
                </dl>
              </details>
              <div className="day-closure__actions">
                <button
                  type="button"
                  className="btn btn--soft btn--sm"
                  onClick={startClosureEdit}
                >
                  Eintrag ändern
                </button>
                {showWeeklyLink ? (
                <button
                  type="button"
                  className="btn btn--ghost btn--sm"
                  onClick={() => onNavigate('weekly')}
                >
                  Wochenübersicht
                  <ArrowRight size={15} aria-hidden="true" />
                </button>
                ) : null}
              </div>
            </div>
          ) : null}
        </section>
      ) : null}

      <section
        className="today-streak glass tone-amber"
        aria-label={`Serie: ${streakTitle}. ${streakNote}`}
      >
        <span className="today-tile__icon" aria-hidden="true">
          <Flame size={18} />
        </span>
        <div className="today-streak__copy">
          <strong>{streakTitle}</strong>
          <p>{streakNote}</p>
        </div>
      </section>

      {showLearning && !nextExam ? (
        <p className="today-exam-hint">
          <GraduationCap size={16} aria-hidden="true" />
          <span>
            Noch keine Prüfung eingetragen. Trage Fach und Datum ein, dann läuft hier dein
            Countdown.
          </span>
          <button
            type="button"
            className="text-link"
            onClick={() => onNavigate('learn', 'exams')}
          >
            Prüfung eintragen
          </button>
        </p>
      ) : null}

      <section className="today-tiles" aria-label="Überblick für heute">
        {showLearning && nextExam ? (
          <article
            className="today-tile today-tile--wide today-tile--exam glass tone-violet"
            aria-labelledby="today-tile-exam-title"
            onClick={() => onNavigate('learn', showTrainerPlan ? 'plan' : 'exams')}
          >
            <header className="today-tile__head">
              <span className="today-tile__icon" aria-hidden="true">
                <GraduationCap size={18} />
              </span>
              <h3 id="today-tile-exam-title" className="today-tile__label">
                Nächste Prüfung
              </h3>
            </header>
            <strong className="today-tile__title today-tile__title--exam">
              {nextExamTitle}
            </strong>
            <p className="today-tile__meta">
              {formatWeekdayDate(nextExam.date)} · {examDisplayTitle(nextExam)}
            </p>
            <div className="today-tile__foot">
              <button
                type="button"
                className="btn btn--soft btn--sm"
                onClick={(event) => {
                  event.stopPropagation();
                  onNavigate('learn', showTrainerPlan ? 'plan' : 'exams');
                }}
              >
                {showTrainerPlan ? 'Zum Lernplan' : 'Zum Lernen'}
                <ArrowRight size={15} aria-hidden="true" />
              </button>
            </div>
          </article>
        ) : null}

        <article className="today-tile glass tone-blue" aria-labelledby="today-tile-now-title">
          <header className="today-tile__head">
            <span className="today-tile__icon" aria-hidden="true">
              <Clock size={18} />
            </span>
            <h3 id="today-tile-now-title" className="today-tile__label">
              Was jetzt ansteht
            </h3>
            <span className="pill pill--muted">
              {agenda.mode === 'live'
                ? 'Jetzt'
                : agenda.mode === 'allDay'
                  ? 'Ganztägig'
                  : agenda.mode === 'next'
                    ? 'Als Nächstes'
                    : selectedDate === today
                      ? 'Heute'
                      : formatWeekdayDate(selectedDate)}
            </span>
          </header>
          {nextAgenda ? (
            <>
              <strong className="today-tile__title">{nextAgenda.title}</strong>
              <p className="today-tile__meta">
                {[
                  nextAgenda.allDay
                    ? 'Ganztägig'
                    : `${nextAgenda.start}${nextAgenda.end ? `–${nextAgenda.end}` : ''}`,
                  nextAgenda.meta,
                  nextAgenda.sourceLabel,
                ]
                  .filter(Boolean)
                  .join(' · ')}
              </p>
              {minutesToAgenda !== null && minutesToAgenda > 0 ? (
                <p className="today-tile__sub">
                  Beginnt in {formatDuration(minutesToAgenda).replace(/\.$/, '')}.
                </p>
              ) : null}
            </>
          ) : (
            <>
              <strong className="today-tile__title today-tile__title--soft">
                {selectedDate === today
                  ? 'Für heute ist nichts mehr geplant.'
                  : 'Für diesen Tag ist nichts eingetragen.'}
              </strong>
              <p className="today-tile__meta">
                Du kannst in Ruhe Aufgaben erledigen oder einen Termin hinzufügen.
              </p>
            </>
          )}
        </article>

        <article className="today-tile glass tone-teal" aria-labelledby="today-tile-event-title">
          <header className="today-tile__head">
            <span className="today-tile__icon" aria-hidden="true">
              <CalendarClock size={18} />
            </span>
            <h3 id="today-tile-event-title" className="today-tile__label">
              Nächster Termin
            </h3>
          </header>
          {upcomingEvent ? (
            <>
              <strong className="today-tile__title">{upcomingEvent.title}</strong>
              <p className="today-tile__meta">
                {[upcomingEventDateLabel, upcomingEventTime, appointmentSourceLabel(upcomingEvent)]
                  .filter(Boolean)
                  .join(' · ')}
              </p>
              {upcomingEvent.note ? (
                <p className="today-tile__sub">{upcomingEvent.note}</p>
              ) : null}
            </>
          ) : (
            <>
              <strong className="today-tile__title today-tile__title--soft">
                Keine Termine geplant.
              </strong>
              <p className="today-tile__meta">
                Trage deinen nächsten Termin ein, dann siehst du ihn hier.
              </p>
              <div className="today-tile__foot">
                <button type="button" className="btn btn--ghost btn--sm" onClick={revealEventForm}>
                  <Plus size={15} aria-hidden="true" />
                  Termin eintragen
                </button>
              </div>
            </>
          )}
        </article>

        {showLearning ? (
        <article className="today-tile glass tone-violet" aria-labelledby="today-tile-learn-title">
          <header className="today-tile__head">
            <span className="today-tile__icon" aria-hidden="true">
              <GraduationCap size={18} />
            </span>
            <h3 id="today-tile-learn-title" className="today-tile__label">
              Heutiges Lernen
            </h3>
          </header>
          {learningToday.hasWork ? (
            <strong className="today-tile__value today-tile__value--text">
              {learningToday.headline}
            </strong>
          ) : (
            <strong className="today-tile__title today-tile__title--soft">
              {learningToday.hasContent ? learningToday.headline : 'Noch kein Lernen geplant'}
            </strong>
          )}
          {learningToday.details.length > 1 ? (
            <p className="today-tile__meta">{learningToday.details.slice(1).join(' · ')}</p>
          ) : null}
          {!learningToday.hasContent ? (
            <p className="today-tile__meta">
              Lege Fächer und Arbeiten an, dann siehst du hier, was heute ansteht.
            </p>
          ) : null}
          {learningToday.nextExam ? (
            <p className="today-tile__sub">Nächste Arbeit: {learningToday.examLabel}</p>
          ) : null}
          <div className="today-tile__foot">
            <button
              type="button"
              className="btn btn--ghost btn--sm"
              onClick={() => onNavigate('learn')}
            >
              Zum Lernen
              <ArrowRight size={15} aria-hidden="true" />
            </button>
          </div>
        </article>
        ) : null}

        {showTasks ? (
        <article className="today-tile glass tone-amber" aria-labelledby="today-tile-tasks-title">
          <header className="today-tile__head">
            <span className="today-tile__icon" aria-hidden="true">
              <ListTodo size={18} />
            </span>
            <h3 id="today-tile-tasks-title" className="today-tile__label">
              Offene Aufgaben
            </h3>
          </header>
          {openCountForDay > 0 ? (
            <>
              <strong className="today-tile__value">{openCountForDay}</strong>
              <p className="today-tile__meta">
                {overdue > 0 ? `${overdue} überfällig · ` : ''}
                offen bis {selectedDate === today ? 'heute' : formatWeekdayDate(selectedDate)}
              </p>
              <ul className="today-tile__mini-list">
                {openRelevant.slice(0, 2).map((task) => (
                  <li key={task.id}>
                    <span>{task.title}</span>
                    <span
                      className={`today-tile__due${task.dueDate < today ? ' is-overdue' : ''}`}
                    >
                      {task.dueDate < today
                        ? 'Überfällig'
                        : task.dueDate === today
                          ? 'Heute'
                          : formatShortDate(task.dueDate)}
                    </span>
                  </li>
                ))}
              </ul>
            </>
          ) : (
            <>
              <strong className="today-tile__title today-tile__title--soft">
                {state.tasks.length === 0 ? 'Noch keine Aufgaben' : 'Alles erledigt'}
              </strong>
              <p className="today-tile__meta">
                {state.tasks.length === 0
                  ? 'Trag in „Aufgaben“ deine erste Aufgabe ein.'
                  : 'Für diesen Tag gibt es keine offenen Aufgaben.'}
              </p>
            </>
          )}
          <div className="today-tile__foot">
            <button
              type="button"
              className="btn btn--ghost btn--sm"
              onClick={() => onNavigate('tasks')}
            >
              Alle Aufgaben
              <ArrowRight size={15} aria-hidden="true" />
            </button>
          </div>
        </article>
        ) : null}

        {glance ? (
          <article
            className="today-tile today-tile--wide glass today-tile--trading tone-amber"
            aria-labelledby="today-tile-trading-title"
          >
            <header className="today-tile__head">
              <span className="today-tile__icon" aria-hidden="true">
                <ChartCandlestick size={18} />
              </span>
              <h3 id="today-tile-trading-title" className="today-tile__label">
                Trading-Blick
              </h3>
              <span className="pill pill--muted">
                {glance.totalCount} {glance.totalCount === 1 ? 'Trade' : 'Trades'}
              </span>
            </header>
            <div className="today-trading">
              <div>
                <span>Ergebnis</span>
                <strong className={glance.closedCount ? pnlTone(glance.pnl) : 'is-flat'}>
                  {glance.closedCount ? formatMoney(glance.pnl, { signed: true }) : '–'}
                </strong>
                <p>
                  {glance.closedCount} geschlossen · {glance.openCount} offen
                  {glance.closedCount ? ` · ${formatPercent(glance.winRate)} Trefferquote` : ''}
                </p>
              </div>
              {glance.markets.map((market) => (
                <div key={market.id}>
                  <span>{market.label}</span>
                  <strong className={market.closedCount ? pnlTone(market.pnl) : 'is-flat'}>
                    {market.closedCount ? formatMoney(market.pnl, { signed: true }) : '–'}
                  </strong>
                  <p>
                    {market.openCount} offen · {market.closedCount} geschlossen
                  </p>
                </div>
              ))}
            </div>
            {glance.todayClosedCount ? (
              <p className="today-tile__sub">
                Heute: {formatMoney(glance.todayPnl, { signed: true })} aus{' '}
                {glance.todayClosedCount}{' '}
                {glance.todayClosedCount === 1 ? 'geschlossenem Trade' : 'geschlossenen Trades'}.
              </p>
            ) : null}
            <div className="today-tile__foot">
              <button
                type="button"
                className="btn btn--ghost btn--sm"
                onClick={() => onNavigate('trading')}
              >
                Zum Trading
                <ArrowRight size={15} aria-hidden="true" />
              </button>
            </div>
          </article>
        ) : null}
      </section>

      <div className="today-grid">
        <div className="today-col">
          <section className="card glass">
            <CardHead
              icon={Flag}
              tone="violet"
              title="Top 3 für heute"
              subtitle={dayKey}
              action={
                <span className="pill pill--accent">
                  {filledPriorities} von 3
                </span>
              }
            />
            <div className="priority-list">
              {priorities.map((value, index) => (
                <div className="priority-row" key={index}>
                  <span className="priority-row__num" aria-hidden="true">
                    {index + 1}
                  </span>
                  <input
                    ref={(element) => {
                      priorityRefs.current[index] = element;
                    }}
                    className="priority-row__input"
                    type="text"
                    value={value}
                    maxLength={90}
                    placeholder={PRIORITY_PLACEHOLDERS[index]}
                    aria-label={`Priorität ${index + 1}`}
                    enterKeyHint={index < 2 ? 'next' : 'done'}
                    autoComplete="off"
                    onChange={(event) => onSetPriority(index, event.target.value)}
                    onKeyDown={(event) => {
                      if (event.key !== 'Enter') return;
                      event.preventDefault();
                      if (index < 2) priorityRefs.current[index + 1]?.focus();
                      else priorityRefs.current[index]?.blur();
                    }}
                  />
                </div>
              ))}
            </div>
          </section>

          {showTasks ? (
          <section className="card glass">
            <CardHead
              icon={ListTodo}
              tone="teal"
              title="Offene Aufgaben"
              subtitle="Fällig bis einschließlich diesem Tag"
              action={
                <button
                  type="button"
                  className="btn btn--ghost btn--sm"
                  onClick={() => onNavigate('tasks')}
                >
                  Alle ansehen
                  <ArrowRight size={15} aria-hidden="true" />
                </button>
              }
            />

            {openRelevant.length === 0 ? (
              state.tasks.length === 0 ? (
                <EmptyState
                  icon={ListTodo}
                  tone="teal"
                  title="Noch keine Aufgaben"
                  text="Trag in „Aufgaben“ deine erste Aufgabe ein."
                />
              ) : (
                <EmptyState
                  icon={CircleCheckBig}
                  tone="teal"
                  title="Alles erledigt"
                  text="Für diesen Tag gibt es keine offenen Aufgaben."
                />
              )
            ) : (
              <>
                <ul className="task-list">
                  {openRelevant.slice(0, 6).map((task) => (
                    <TaskRow
                      key={task.id}
                      task={task}
                      today={today}
                      project={task.projectId ? projectById.get(task.projectId) : null}
                      onToggle={onToggleTask}
                      onDelete={onDeleteTask}
                    />
                  ))}
                </ul>
                {openRelevant.length > 6 ? (
                  <button
                    type="button"
                    className="text-link"
                    onClick={() => onNavigate('tasks')}
                  >
                    + {openRelevant.length - 6} weitere offene Aufgaben ansehen
                  </button>
                ) : null}
              </>
            )}
          </section>
          ) : null}
        </div>

        <div className="today-col">
          <section className="card glass" ref={eventsSectionRef}>
            <CardHead
              icon={CalendarClock}
              tone="blue"
              title="Nächste Termine"
              subtitle={formatWeekdayDate(selectedDate)}
              action={
                <button
                  type="button"
                  className="btn btn--soft btn--sm"
                  onClick={() => {
                    setEventFormOpen((value) => !value);
                    setEventError('');
                  }}
                  aria-expanded={eventFormOpen}
                >
                  <Plus size={16} aria-hidden="true" />
                  Termin
                </button>
              }
            />

            {eventFormOpen ? (
              <form className="event-form" onSubmit={handleEventSubmit}>
                <div className="field event-form__title">
                  <label htmlFor="event-title">Titel</label>
                  <input
                    id="event-title"
                    type="text"
                    value={eventTitle}
                    onChange={(event) => {
                      setEventTitle(event.target.value);
                      setEventError('');
                    }}
                    placeholder={
                      showLearning || showTimetable
                        ? 'z. B. Nachhilfe Mathe'
                        : 'z. B. Zahnarzt oder Teamrunde'
                    }
                    maxLength={60}
                    required
                    autoComplete="off"
                    data-autofocus
                  />
                </div>
                <div className="field">
                  <label htmlFor="event-start">Von</label>
                  <input
                    id="event-start"
                    type="time"
                    value={eventStart}
                    onChange={(event) => {
                      setEventStart(event.target.value);
                      setEventError('');
                    }}
                    required
                  />
                </div>
                <div className="field">
                  <label htmlFor="event-end">Bis (optional)</label>
                  <input
                    id="event-end"
                    type="time"
                    value={eventEnd}
                    onChange={(event) => {
                      setEventEnd(event.target.value);
                      setEventError('');
                    }}
                  />
                </div>
                {eventError ? (
                  <p className="form-error" role="alert">
                    {eventError}
                  </p>
                ) : null}
                <div className="event-form__actions">
                  <button type="submit" className="btn btn--primary btn--sm">
                    <Plus size={16} aria-hidden="true" />
                    Hinzufügen
                  </button>
                  <button
                    type="button"
                    className="btn btn--ghost btn--sm"
                    onClick={() => {
                      setEventFormOpen(false);
                      setEventError('');
                    }}
                  >
                    Abbrechen
                  </button>
                </div>
              </form>
            ) : null}

            {dayEvents.length === 0 ? (
              <EmptyState
                icon={CalendarDays}
                tone="blue"
                title="Keine Termine"
                text={
                  showTimetable
                    ? 'Für diesen Tag stehen keine Stunden oder Termine an.'
                    : 'Für diesen Tag stehen keine Termine an.'
                }
              />
            ) : (
              <ol className="agenda">
                {dayEvents.map((item) => (
                  <li
                    key={item.id}
                    className={`agenda-item${item.status === 'past' ? ' is-past' : ''}${
                      item.isNext ? ' is-next' : ''
                    }`}
                  >
                    <div className={`agenda-item__time${item.allDay ? ' is-allday' : ''}`}>
                      <strong>{item.allDay ? 'Ganztägig' : item.start}</strong>
                      {item.end && !item.allDay ? <span>{item.end}</span> : null}
                    </div>
                    <div className="agenda-item__rail" aria-hidden="true">
                      <span className={`agenda-dot agenda-dot--${item.kind}`} />
                    </div>
                    <div className="agenda-item__body">
                      <div className="agenda-item__title-row">
                        <p className="agenda-item__title">{item.title}</p>
                        {item.cancelled ? (
                          <span className="pill pill--muted">Entfall</span>
                        ) : null}
                        {item.status === 'live' && !item.cancelled ? (
                          <span className="pill pill--live">Jetzt</span>
                        ) : null}
                        {item.isNext && item.status !== 'live' ? (
                          <span className="pill pill--next">Als Nächstes</span>
                        ) : null}
                        {item.status === 'past' ? (
                          <span className="pill pill--muted">Vorbei</span>
                        ) : null}
                      </div>
                      <p className="agenda-item__meta">
                        {item.meta ? (
                          <>
                            {item.meta}
                            <span aria-hidden="true"> · </span>
                          </>
                        ) : null}
                        {item.sourceLabel}
                      </p>
                    </div>
                    {item.editable ? (
                      <button
                        type="button"
                        className="icon-btn icon-btn--quiet agenda-item__delete"
                        onClick={() => onDeleteEvent(item.id)}
                        aria-label={`Termin „${item.title}“ löschen`}
                        title="Termin löschen"
                      >
                        <Trash2 size={16} />
                      </button>
                    ) : null}
                  </li>
                ))}
              </ol>
            )}
          </section>

          {showProjects ? (
          <section className="card glass">
            <CardHead
              icon={FolderKanban}
              tone="indigo"
              title="Projekte im Blick"
              subtitle={
                state.projects.length
                  ? `${activeProjects.length} aktiv · ${state.projects.length} insgesamt`
                  : 'Noch keine Projekte'
              }
              action={
                <button
                  type="button"
                  className="btn btn--ghost btn--sm"
                  onClick={() => onNavigate('projects')}
                >
                  Öffnen
                  <ArrowUpRight size={15} aria-hidden="true" />
                </button>
              }
            />

            {activeProjects.length === 0 ? (
              <EmptyState
                icon={FolderKanban}
                tone="indigo"
                title="Noch keine aktiven Projekte"
                text="Lege unter „Projekte“ dein erstes Vorhaben an."
              />
            ) : (
              <div className="project-mini-list">
                {activeProjects.slice(0, 3).map((project) => {
                  const linked = state.tasks.filter((task) => task.projectId === project.id);
                  const done = linked.filter((task) => task.done).length;
                  const pct = linked.length ? Math.round((done / linked.length) * 100) : 0;
                  return (
                    <div className="project-mini" key={project.id}>
                      <div className="project-mini__top">
                        <span className="project-mini__title">{project.title}</span>
                        <span className="status-pill" data-status={project.status}>
                          {project.status}
                        </span>
                      </div>
                      <div className="bar" aria-hidden="true">
                        <span style={{ width: `${pct}%` }} />
                      </div>
                      <p className="project-mini__meta">
                        {linked.length
                          ? `${done} von ${linked.length} Aufgaben erledigt`
                          : 'Noch keine Aufgaben verknüpft'}
                      </p>
                    </div>
                  );
                })}
              </div>
            )}
          </section>
          ) : null}
        </div>
      </div>
    </div>
  );
}
