import { lazy, Suspense, useMemo, useState } from 'react';
import {
  ArrowLeft,
  ArrowRight,
  BookOpen,
  CalendarDays,
  ChevronDown,
  GraduationCap,
  ListTodo,
  Sparkles,
} from 'lucide-react';
import TaskRow from '../../src/components/TaskRow.jsx';
import ViewLoading from '../../src/components/ViewLoading.jsx';
import PrintButton from './PrintButton.jsx';
const TodayOverview = lazy(() => import('./TodayOverview.jsx'));
const ExamPathFocus = lazy(() => import('./ExamPathFocus.jsx'));
const ExamDay = lazy(() => import('./ExamDay.jsx'));
const StudyReadiness = lazy(() => import('./StudyReadiness.jsx'));
const WeekAhead = lazy(() => import('./WeekAhead.jsx'));
// The secondary views (exam day, week ahead, readiness) load on demand.
// A tiny suggestion helper keeps the top card instant without the planner.
// The full examStudySuggestion helper loads with the lazy exam views below.
import { quickTodaySuggestion } from './todayQuickSuggestion.js';
import {
  examDisplayTitle,
  examTypeLabel,
  getAllExams,
  sortExamsByDate,
} from './app/learningLite.js';
import { dayDiff, formatShortDate, formatWeekdayDate, relativeDayLabel } from '../../src/lib/dates.js';
import { PRIORITY_ORDER } from '../../src/lib/format.js';

function examWhen(exam, today) {
  if (!exam?.date) return '';
  const relative = relativeDayLabel(exam.date, today);
  if (exam.date === today) return `Heute · ${formatShortDate(exam.date)}`;
  if (relative) return `${relative} · ${formatShortDate(exam.date)}`;
  return formatWeekdayDate(exam.date);
}

function planSuggestion(task, kind = 'practice') {
  if (!task) return null;
  const final = kind === 'exam' || task.kind === 'final' || task.planKind === 'final';
  return {
    kind: final ? 'exam' : 'practice',
    subjectName: task.subjectName || 'Fach',
    topic: final ? 'Alles wiederholen' : task.topic || 'Allgemein',
    reason: 'Heute im Lernplan',
    task: {
      ...task,
      planEntryId: task.planEntryId || task.entryId || '',
      minutes: task.minutes || 20,
    },
    label: final ? 'Prüfung starten' : 'Jetzt üben',
  };
}

/**
 * Public start page: the three things that matter today are open at the top
 * (next exam, tasks due today, one learning suggestion from the study plan or
 * readiness). Everything else lives in closed <details> sections so the page
 * stays short on a 390 px phone.
 */
export default function TodayPage({
  state,
  sharedState,
  today,
  selectedDate = today,
  showLearning = true,
  showTimetable = true,
  showClosureCard = true,
  showWeeklyLink = true,
  showTasks = true,
  showProjects = true,
  showTrainerPlan = true,
  hasCards = false,
  hasTrainer = false,
  mutate,
  onSetPriority,
  onToggleTask,
  onDeleteTask,
  onAddEvent,
  onDeleteEvent,
  onSaveDayClosure,
  onNavigate,
  onOpenPlan,
  onOpenMistakes,
  onPractice,
  onOpenExam,
  onSkipToday,
  onPracticeReadiness,
  onOpenCards,
  onOpenMock,
  initialMoreView = '',
}) {
  const [moreView, setMoreView] = useState(initialMoreView);
  const dayKey = selectedDate || today;
  const quickSuggestion = useMemo(
    () => (showLearning ? quickTodaySuggestion(state, today) : null),
    [state, today, showLearning],
  );

  const learning = state?.learning && typeof state.learning === 'object' ? state.learning : {};
  const subjects = Array.isArray(learning.subjects) ? learning.subjects : [];
  const hasLearningContent = [
    'subjects',
    'exams',
    'materials',
    'notes',
    'cards',
    'quizzes',
    'library',
    'trainerTopics',
    'trainerAttempts',
    'trainerReviews',
    'plans',
    'sessions',
    'mockAttempts',
    'gradeHistory',
  ].some((key) => Array.isArray(learning[key]) && learning[key].length > 0);

  const upcomingExams = useMemo(() => {
    if (!showLearning) return [];
    const all = getAllExams(state) || [];
    return sortExamsByDate(all.filter((exam) => exam?.date && exam.date >= today));
  }, [state, today, showLearning]);
  const nextExam = upcomingExams[0] || null;
  const nextExamSubject = nextExam
    ? subjects.find((subject) => subject.id === nextExam.subjectId) || null
    : null;
  const nextExamDays = nextExam ? dayDiff(nextExam.date, today) : null;
  const examStudy = useMemo(
    () =>
      showLearning && nextExam
        ? {
            action: 'exams',
            when: nextExamDays === 0 ? 'Heute' : nextExamDays === 1 ? 'Morgen' : `in ${nextExamDays} Tagen`,
            label: 'Prüfung öffnen',
            accessibleLabel: `Prüfung öffnen: ${examDisplayTitle(nextExam, nextExamSubject?.name || '')}`,
            note: 'Alle Unterlagen und der Lernplan stehen im Lernbereich bereit.',
            subjectId: nextExam.subjectId || '',
            subjectName: nextExamSubject?.name || 'Fach',
            topic: '',
          }
        : null,
    [showLearning, nextExam, nextExamDays, nextExamSubject],
  );

  const rawState = sharedState || state || {};
  const tasks = Array.isArray(rawState.tasks) ? rawState.tasks : [];
  const projects = Array.isArray(rawState.projects) ? rawState.projects : [];
  const projectById = useMemo(
    () => new Map(projects.map((project) => [project.id, project])),
    [projects],
  );
  const dueToday = useMemo(
    () =>
      tasks
        .filter((task) => task && !task.done && task.dueDate && task.dueDate <= dayKey)
        .slice()
        .sort((a, b) => {
          const dateDiffValue = String(a.dueDate).localeCompare(String(b.dueDate));
          if (dateDiffValue) return dateDiffValue;
          return (PRIORITY_ORDER?.[a.priority] ?? 9) - (PRIORITY_ORDER?.[b.priority] ?? 9);
        }),
    [tasks, dayKey],
  );

  const suggestion = quickSuggestion
    ? quickSuggestion.kind === 'practice' || quickSuggestion.kind === 'exam'
      ? planSuggestion(quickSuggestion.task, quickSuggestion.kind)
      : quickSuggestion
    : null;
  const showWeekTile = Boolean(showLearning || showTasks);

  const startSuggestion = () => {
    if (!suggestion) {
      onNavigate?.('learn');
      return;
    }
    if (suggestion.kind === 'exam') {
      onOpenExam?.(suggestion.task);
      return;
    }
    if (suggestion.kind === 'practice') {
      onPractice?.(suggestion.task);
      return;
    }
    if (suggestion.kind === 'recommendation' && onPracticeReadiness) {
      onPracticeReadiness(suggestion.recommendation);
      return;
    }
    onNavigate?.('learn', 'subjects');
  };

  const startExamStudy = () => {
    if (!examStudy) return;
    if (examStudy.action === 'practice' && typeof onPracticeReadiness === 'function') {
      onPracticeReadiness({
        subjectId: examStudy.subjectId,
        subjectName: examStudy.subjectName || 'Fach',
        topic: examStudy.topic,
      });
      return;
    }
    onNavigate?.('learn', showTrainerPlan ? 'plan' : 'exams');
  };

  const examDaySlot = showLearning ? (
    <Suspense fallback={<ViewLoading label="Prüfungstag wird geladen" />}>
    <ExamDay
      state={state}
      today={today}
      mutate={mutate}
      hideCountdown
      onStartExam={(exam) =>
        onOpenExam?.({
          subjectId: exam?.subjectId || '',
          examId: exam?.examId || exam?.id || '',
        })
      }
      onOpenPlan={onOpenPlan}
    />
    </Suspense>
  ) : null;

  const studyReadinessSlot = showLearning ? (
    <Suspense fallback={<ViewLoading label="Prüfungsreife wird geladen" />}>
    <StudyReadiness
      state={state}
      today={today}
      onOpenPlan={onOpenPlan}
      onPractice={onPracticeReadiness}
      onOpenCards={hasCards ? onOpenCards : undefined}
      onOpenMock={hasTrainer ? onOpenMock : undefined}
      hideRecommendations
    />
    </Suspense>
  ) : null;

  const weekAheadSlot = showWeekTile ? (
    <Suspense fallback={<ViewLoading label="Woche wird geladen" />}>
    <WeekAhead
      state={state}
      today={today}
      showLearning={showLearning}
      showTasks={showTasks}
      recommendations={[]}
      onOpenExams={showLearning ? () => onNavigate?.('learn', 'exams') : undefined}
      onOpenTopics={showLearning ? () => onNavigate?.('learn', 'subjects') : undefined}
      onOpenTasks={showTasks ? () => onNavigate?.('tasks') : undefined}
      onOpenPlan={showLearning ? onOpenPlan : undefined}
      onSkipToday={showLearning ? onSkipToday : undefined}
      onPracticeTask={onPractice}
      onOpenExam={onOpenExam}
      onToggleTask={showTasks ? onToggleTask : undefined}
      onPracticeReadiness={onPracticeReadiness}
      onOpenCards={hasCards ? onOpenCards : undefined}
      onOpenMock={hasTrainer ? onOpenMock : undefined}
    />
    </Suspense>
  ) : null;

  const todayViewSlot = (
    <Suspense fallback={<ViewLoading label="Tagesübersicht wird geladen" />}>
      <TodayOverview
        glanceProps={{
          state,
          today,
          showLearning,
          showTasks,
          showTimetable,
        }}
        viewProps={{
          state: sharedState,
          selectedDate,
          today,
          onSetPriority,
          onToggleTask,
          onDeleteTask,
          onAddEvent,
          onDeleteEvent,
          onSaveDayClosure,
          onNavigate,
          showTrading: false,
          showLearning,
          showTimetable,
          showClosureCard,
          showWeeklyLink,
          showTasks,
          showProjects,
          showTrainerPlan,
          hideWeekAheadOverlaps: true,
          weekAheadSlot: null,
          afterWeekSlot: null,
        }}
      />
    </Suspense>
  );

  const subTitle =
    moreView === 'exam'
      ? 'Prüfungstag & Countdown'
      : moreView === 'week'
        ? 'Was diese Woche ansteht'
        : moreView === 'readiness'
          ? 'Prüfungsreife'
          : 'Tagesübersicht, Termine & Projekte';

  const backToToday = () => {
    setMoreView('');
    window.requestAnimationFrame(() => {
      document.querySelector('[data-today-top]')?.scrollIntoView({ block: 'start' });
    });
  };

  const openMore = (view) => {
    setMoreView(view);
    window.scrollTo({ top: 0, behavior: 'auto' });
  };

  const openExamPath = () => {
    try {
      window.sessionStorage.setItem('dayclear.openExamPath.v1', '1');
    } catch {
      // Storage can be blocked; the normal plan still opens.
    }
    onOpenPlan?.();
  };

  if (moreView) {
    return (
      <div className="dc-today-sub" data-today-sub={moreView}>
        <div className="dc-today-sub__head glass">
          <button
            type="button"
            className="btn btn--ghost btn--sm"
            onClick={backToToday}
            data-today-back
          >
            <ArrowLeft size={15} aria-hidden="true" />
            Zurück zu Heute
          </button>
          <h2>{subTitle}</h2>
        </div>
        <div className="dc-today-sub__body">
          {moreView === 'exam' ? examDaySlot : null}
          {moreView === 'week' ? weekAheadSlot : null}
          {moreView === 'readiness' ? studyReadinessSlot : null}
          {moreView === 'overview' ? todayViewSlot : null}
        </div>
      </div>
    );
  }

  return (
    <>
      <section className="dc-today-top" aria-labelledby="dc-today-top-title" data-today-top>
        <header className="dc-today-top__head">
          <span className="pill pill--accent">
            <Sparkles size={13} aria-hidden="true" />
            Heute wichtig
          </span>
          <h2 id="dc-today-top-title">Dein Tag auf einen Blick</h2>
          <p>{dayKey === today ? formatWeekdayDate(today) : formatWeekdayDate(dayKey)}</p>
        </header>

        <div className="dc-today-print-row">
          <PrintButton
            kind="day"
            state={sharedState || state}
            today={today}
            selectedDate={selectedDate || today}
            label="Tagesplan drucken"
          />
        </div>

        {showLearning ? (
          <Suspense fallback={<ViewLoading label="Heute dran wird geladen" />}>
            <ExamPathFocus
              state={state}
              today={today}
              onPractice={onPractice}
              onOpenMistakes={onOpenMistakes}
              onOpenPlan={openExamPath}
              onOpenExam={onOpenExam}
              onNavigate={onNavigate}
            />
          </Suspense>
        ) : null}

        <div className="dc-today-top__grid">
          <article
            className="dc-today-essential glass tone-violet"
            aria-labelledby="dc-today-exam-title"
            data-today-essentials="exam"
          >
            <header className="dc-today-essential__head">
              <span className="dc-today-essential__icon" aria-hidden="true">
                <GraduationCap size={18} />
              </span>
              <h3 id="dc-today-exam-title">Nächste Prüfung</h3>
            </header>
            {nextExam ? (
              <>
                <strong className="dc-today-essential__title">
                  {examDisplayTitle(nextExam, nextExamSubject?.name || '')}
                </strong>
                <p className="dc-today-essential__meta">
                  {[nextExamSubject?.name, examTypeLabel(nextExam.type), examWhen(nextExam, today)]
                    .filter(Boolean)
                    .join(' · ')}
                </p>
                {nextExam.room ? (
                  <p className="dc-today-essential__sub" data-today-exam-room>
                    Raum {nextExam.room}
                  </p>
                ) : null}
                {examStudy ? (
                  <>
                    <button
                      type="button"
                      className="dc-today-exam-link"
                      onClick={startExamStudy}
                      aria-label={examStudy.accessibleLabel}
                      title={examStudy.note}
                      data-today-exam-countdown
                      data-today-exam-study-action={examStudy.action}
                      data-today-exam-study-topic={examStudy.topic}
                    >
                      <span className="dc-today-exam-link__when">{examStudy.when}</span>
                      <span className="dc-today-exam-link__label">
                        {examStudy.action === 'practice' ? examStudy.label : 'Prüfung öffnen'}
                      </span>
                      <ArrowRight size={15} aria-hidden="true" />
                    </button>
                    <p className="dc-today-exam-study-note" data-today-exam-study-note>
                      {examStudy.note}
                    </p>
                  </>
                ) : (
                  <p className="dc-today-essential__sub">
                    {nextExamDays === 0
                      ? 'Heute steht die Prüfung an.'
                      : nextExamDays === 1
                        ? 'Morgen ist es so weit.'
                        : `Noch ${nextExamDays} Tage bis zur Prüfung.`}
                  </p>
                )}
                <div className="dc-today-essential__actions">
                  <button
                    type="button"
                    className="btn btn--soft btn--sm"
                    onClick={() => onNavigate?.('learn', showTrainerPlan ? 'plan' : 'exams')}
                  >
                    {showTrainerPlan ? 'Zum Lernplan' : 'Zu den Arbeiten'}
                    <ArrowRight size={15} aria-hidden="true" />
                  </button>
                </div>
              </>
            ) : (
              <>
                <strong className="dc-today-essential__title is-soft">
                  {showLearning ? 'Keine Prüfung eingetragen.' : 'Lernbereich ist aus.'}
                </strong>
                {showLearning ? (
                  <>
                    <p className="dc-today-essential__meta">
                      Trage Fach und Datum ein, dann läuft hier dein Countdown.
                    </p>
                    <div className="dc-today-essential__actions">
                      <button
                        type="button"
                        className="btn btn--soft btn--sm"
                        onClick={() => onNavigate?.('learn', 'exams')}
                      >
                        Prüfung eintragen
                        <ArrowRight size={15} aria-hidden="true" />
                      </button>
                    </div>
                  </>
                ) : null}
              </>
            )}
          </article>

          <article
            className="dc-today-essential glass tone-amber"
            aria-labelledby="dc-today-tasks-title"
            data-today-essentials="tasks"
          >
            <header className="dc-today-essential__head">
              <span className="dc-today-essential__icon" aria-hidden="true">
                <ListTodo size={18} />
              </span>
              <h3 id="dc-today-tasks-title">
                {dayKey === today ? 'Heute fällige Aufgaben' : 'Fällige Aufgaben'}
              </h3>
              {showTasks && dueToday.length > 0 ? (
                <span className="pill pill--muted">{dueToday.length} offen</span>
              ) : null}
            </header>
            {!showTasks ? (
              <p className="dc-today-essential__meta">Aufgaben sind nicht aktiviert.</p>
            ) : dueToday.length > 0 ? (
              <>
                <ul className="task-list dc-today-essential__tasks">
                  {dueToday.slice(0, 3).map((task) => (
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
                {dueToday.length > 3 ? (
                  <p className="dc-today-essential__sub">
                    und {dueToday.length - 3} weitere offene{' '}
                    {dueToday.length - 3 === 1 ? 'Aufgabe' : 'Aufgaben'}
                  </p>
                ) : null}
              </>
            ) : (
              <p className="dc-today-essential__meta">
                {tasks.length === 0
                  ? 'Noch keine Aufgaben. Trag in „Aufgaben“ deine erste Aufgabe ein.'
                  : 'Für heute ist keine Aufgabe offen.'}
              </p>
            )}
            {showTasks ? (
              <div className="dc-today-essential__actions">
                <button
                  type="button"
                  className="btn btn--ghost btn--sm"
                  onClick={() => onNavigate?.('tasks')}
                >
                  Alle Aufgaben
                  <ArrowRight size={15} aria-hidden="true" />
                </button>
              </div>
            ) : null}
          </article>

          <article
            className="dc-today-essential glass tone-blue"
            aria-labelledby="dc-today-learning-title"
            data-today-essentials="learning"
          >
            <header className="dc-today-essential__head">
              <span className="dc-today-essential__icon" aria-hidden="true">
                <BookOpen size={18} />
              </span>
              <h3 id="dc-today-learning-title">Lernvorschlag</h3>
            </header>
            {!showLearning ? (
              <p className="dc-today-essential__meta">Der Lernbereich ist aus.</p>
            ) : suggestion ? (
              <>
                <strong className="dc-today-essential__title">{suggestion.topic}</strong>
                <p className="dc-today-essential__meta">
                  {suggestion.subjectName} · {suggestion.reason}
                </p>
                <div className="dc-today-essential__actions">
                  <button
                    type="button"
                    className="btn btn--primary btn--sm"
                    onClick={startSuggestion}
                    data-today-learning-action={suggestion.kind}
                  >
                    {suggestion.label}
                    <ArrowRight size={15} aria-hidden="true" />
                  </button>
                </div>
              </>
            ) : !hasLearningContent ? (
              <div data-today-learning-empty>
                <strong className="dc-today-essential__title is-soft">Noch kein Lernstoff</strong>
                <p className="dc-today-essential__meta">
                  Lege ein Fach an oder starte mit Karten und Probeprüfung. Die KI ist freiwillig
                  und braucht einen eigenen Schlüssel.
                </p>
                <div className="dc-today-essential__actions">
                  <button
                    type="button"
                    className="btn btn--primary btn--sm"
                    onClick={() => onNavigate?.('learn', 'subjects')}
                  >
                    Fach anlegen
                  </button>
                  <button
                    type="button"
                    className="btn btn--ghost btn--sm"
                    onClick={() => onNavigate?.('plans')}
                    data-today-promo-plans
                  >
                    KI &amp; Pläne
                  </button>
                </div>
              </div>
            ) : (
              <>
                <strong className="dc-today-essential__title is-soft">
                  Heute nichts Offenes.
                </strong>
                <p className="dc-today-essential__meta">
                  Wiederhole Karten oder schau in deinen Fächern nach dem nächsten Thema.
                </p>
                <div className="dc-today-essential__actions">
                  <button
                    type="button"
                    className="btn btn--soft btn--sm"
                    onClick={() => onNavigate?.('learn')}
                  >
                    Zum Lernen
                    <ArrowRight size={15} aria-hidden="true" />
                  </button>
                </div>
              </>
            )}
          </article>
        </div>
      </section>

      {showLearning || showTasks ? (
        <details className="dc-today-more glass" name="dc-today-details" data-today-details="learning">
          <summary>
            <span className="dc-today-more__title">
              <CalendarDays size={18} aria-hidden="true" />
              <strong>Lernstand, Woche &amp; Rückblick</strong>
            </span>
            <span className="dc-today-more__meta">
              Prüfungsreife, offene Themen, Lernplan, Prüfungstag, Morgen- und Abendblick
            </span>
            <ChevronDown className="dc-today-more__chevron" size={18} aria-hidden="true" />
          </summary>
          <div className="dc-today-more__body dc-today-more__tiles">
            {showLearning ? (
              <button
                type="button"
                className="dc-more-tile glass tone-violet"
                onClick={() => openMore('exam')}
                data-today-tile="exam"
              >
                <GraduationCap size={18} aria-hidden="true" />
                <span>
                  <strong>Prüfungstag &amp; Countdown</strong>
                  <small>Nächste Prüfung, Checkliste am Prüfungstag</small>
                </span>
                <ArrowRight size={16} aria-hidden="true" />
              </button>
            ) : null}
            {showWeekTile ? (
              <button
                type="button"
                className="dc-more-tile glass tone-blue"
                onClick={() => openMore('week')}
                data-today-tile="week"
              >
                <CalendarDays size={18} aria-hidden="true" />
                <span>
                  <strong>Was diese Woche ansteht</strong>
                  <small>Prüfungen, offene Themen, Aufgaben und Lernplan</small>
                </span>
                <ArrowRight size={16} aria-hidden="true" />
              </button>
            ) : null}
            {showLearning ? (
              <button
                type="button"
                className="dc-more-tile glass tone-teal"
                onClick={() => openMore('readiness')}
                data-today-tile="readiness"
              >
                <BookOpen size={18} aria-hidden="true" />
                <span>
                  <strong>Prüfungsreife</strong>
                  <small>Einschätzung je Fach, Abstand und nächste Schritte</small>
                </span>
                <ArrowRight size={16} aria-hidden="true" />
              </button>
            ) : null}
          </div>
        </details>
      ) : null}

      <details className="dc-today-more glass" name="dc-today-details" data-today-details="overview">
        <summary>
          <span className="dc-today-more__title">
            <ListTodo size={18} aria-hidden="true" />
            <strong>Tagesübersicht, Termine &amp; Projekte</strong>
          </span>
          <span className="dc-today-more__meta">
            Tagesziel, Top 3, Termine, Tagesabschluss, Serie und Projekte
          </span>
          <ChevronDown className="dc-today-more__chevron" size={18} aria-hidden="true" />
        </summary>
        <div className="dc-today-more__body dc-today-more__tiles">
          <button
            type="button"
            className="dc-more-tile glass tone-amber"
            onClick={() => openMore('overview')}
            data-today-tile="overview"
          >
            <ListTodo size={18} aria-hidden="true" />
            <span>
              <strong>Tagesübersicht, Termine &amp; Projekte</strong>
              <small>Tagesziel, Top 3, Aufgaben, Termine, Tagesabschluss, Serie, Projekte</small>
            </span>
            <ArrowRight size={16} aria-hidden="true" />
          </button>
        </div>
      </details>
    </>
  );
}
