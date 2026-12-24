import './css/lazy.css';
import {
  ArrowRight,
  BookOpen,
  BookOpenCheck,
  CalendarDays,
  CalendarRange,
  Clock,
  GraduationCap,
  Layers,
  ListTodo,
} from 'lucide-react';
import { formatShortDate, formatWeekdayDate, relativeDayLabel } from '../../src/lib/dates.js';
import { todayStudyTasks } from './studyPlan.js';
import { buildWeekAhead } from './weekAhead.js';

const GROUP_LIMIT = 4;

function dueLabel(date, today) {
  const relative = relativeDayLabel(date, today);
  if (relative) return `${relative} · ${formatShortDate(date)}`;
  return formatWeekdayDate(date);
}

function Group({ kind, title, icon: Icon, items, emptyText, moreLabel, onOpen, children }) {
  return (
    <details
      className="dc-fold dc-week-ahead__group"
      name="dc-week-groups"
      data-week-ahead-group={kind}
      aria-label={title}
    >
      <summary className="dc-week-ahead__group-head">
        <h3>
          <Icon size={15} aria-hidden="true" />
          {title}
        </h3>
        <span className="learn-pill">{items.length}</span>
      </summary>
      {items.length ? (
        <ul className="dc-week-ahead__list">
          {items.slice(0, GROUP_LIMIT).map((item) => (
            <li key={item.key} className="dc-week-ahead__item" data-week-ahead-item={kind}>
              {children(item)}
            </li>
          ))}
        </ul>
      ) : (
        <p className="dc-week-ahead__none">{emptyText}</p>
      )}
      {items.length > GROUP_LIMIT ? (
        <p className="dc-week-ahead__more">
          und {items.length - GROUP_LIMIT} {moreLabel}
        </p>
      ) : null}
      {onOpen ? (
        <button type="button" className="btn btn--ghost btn--sm dc-week-ahead__open" onClick={onOpen}>
          {kind === 'exams' ? 'Zu den Arbeiten' : kind === 'topics' ? 'Zu den Themen' : 'Zu den Aufgaben'}
          <ArrowRight size={14} aria-hidden="true" />
        </button>
      ) : null}
    </details>
  );
}

/**
 * "Was steht diese Woche an": Prüfungen, offene Themen und Aufgaben in einer
 * ruhigen Karte. Die Daten kommen fertig entdoppelt aus buildWeekAhead().
 * Aktionen für Empfehlungen und Lernplan-Aufgaben liegen direkt in den
 * Einträgen, damit auf der Heute-Seite keine zweite Kachel nötig ist.
 */
export default function WeekAhead({
  state,
  today,
  showLearning = true,
  showTasks = true,
  recommendations = [],
  onOpenExams,
  onOpenTopics,
  onOpenTasks,
  onOpenPlan,
  onSkipToday,
  onPracticeTask,
  onOpenExam,
  onToggleTask,
  onPracticeReadiness,
  onOpenCards,
  onOpenMock,
}) {
  if (!showLearning && !showTasks) return null;
  const week = buildWeekAhead(state, today, { showLearning, showTasks, recommendations });
  const planSummary = showLearning ? todayStudyTasks(state, today) : null;

  const startPlanTask = (task) => {
    if (!task) return;
    if (task.kind === 'final' || task.planKind === 'final') onOpenExam?.(task);
    else onPracticeTask?.(task);
  };

  return (
    <section className="glass dc-week-ahead" aria-labelledby="dc-week-ahead-title" data-week-ahead>
      <header className="dc-week-ahead__head">
        <span className="dc-week-ahead__icon" aria-hidden="true">
          <CalendarRange size={19} />
        </span>
        <div className="dc-week-ahead__copy">
          <span className="learn-pill">Diese Woche</span>
          <h2 id="dc-week-ahead-title">Was steht diese Woche an</h2>
          {!week.empty ? <p>{week.summary}</p> : null}
        </div>
      </header>

      {week.empty ? (
        <p className="dc-week-ahead__empty" data-week-ahead-empty>
          {week.summary}
        </p>
      ) : (
        <div className="dc-week-ahead__groups">
          {showLearning ? (
            <Group
              kind="exams"
              title="Prüfungen"
              icon={CalendarDays}
              items={week.exams}
              emptyText="Diese Woche keine Prüfung."
              moreLabel="weitere"
              onOpen={onOpenExams}
            >
              {(exam) => (
                <>
                  <div className="dc-week-ahead__item-main">
                    <strong>{exam.title}</strong>
                    <span>
                      {exam.subjectName} · {exam.typeLabel}
                    </span>
                  </div>
                  <span className="dc-week-ahead__when">{dueLabel(exam.date, today)}</span>
                </>
              )}
            </Group>
          ) : null}

          {showLearning ? (
            <Group
              kind="topics"
              title="Offene Themen"
              icon={BookOpenCheck}
              items={week.topics}
              emptyText="Keine offenen schwachen Themen."
              moreLabel="weitere"
              onOpen={onOpenTopics}
            >
              {(topic) => (
                <>
                  <div className="dc-week-ahead__item-main">
                    <strong>{topic.title}</strong>
                    <span>
                      {topic.subjectName}
                      {topic.recommendation?.reason ? ` · ${topic.recommendation.reason}` : ''}
                    </span>
                  </div>
                  <span className={`dc-week-ahead__status is-${topic.status}`}>
                    {topic.statusLabel}
                    {topic.hasExamThisWeek ? ' · Prüfung diese Woche' : ''}
                  </span>
                  {topic.planTask || topic.recommendation ? (
                    <div className="dc-week-ahead__actions dc-week-ahead__actions--topic">
                      {(Array.isArray(topic.planTasks) && topic.planTasks.length
                        ? topic.planTasks
                        : topic.planTask
                          ? [topic.planTask]
                          : []
                      ).map((planTask, planIndex) => (
                        <button
                          key={planTask.planEntryId || planTask.id || planIndex}
                          type="button"
                          className="btn btn--primary btn--sm"
                          onClick={() => startPlanTask(planTask)}
                          data-week-ahead-action="plan"
                          data-week-ahead-entry={planTask.entryId || planTask.planEntryId || ''}
                        >
                          {planTask.kind === 'final' ? (
                            <GraduationCap size={14} aria-hidden="true" />
                          ) : (
                            <BookOpen size={14} aria-hidden="true" />
                          )}
                          {planTask.kind === 'final'
                            ? 'Prüfung starten'
                            : planIndex === 0 && planTask.kind !== 'review'
                              ? 'Jetzt üben'
                              : planTask.kind === 'review'
                                ? `Wiederholen · ${formatShortDate(planTask.dueDate)}`
                                : `Jetzt üben · ${formatShortDate(planTask.dueDate)}`}
                        </button>
                      ))}
                      {!topic.planTask && topic.recommendation && onPracticeReadiness ? (
                        <button
                          type="button"
                          className="btn btn--primary btn--sm"
                          onClick={() => onPracticeReadiness(topic.recommendation)}
                          data-week-ahead-action="practice"
                        >
                          <BookOpen size={14} aria-hidden="true" />
                          Jetzt üben
                        </button>
                      ) : null}
                      {topic.recommendation && onOpenCards ? (
                        <button
                          type="button"
                          className="btn btn--ghost btn--sm"
                          onClick={() => onOpenCards(topic.recommendation)}
                          data-week-ahead-action="cards"
                        >
                          <Layers size={14} aria-hidden="true" />
                          Karten
                        </button>
                      ) : null}
                      {topic.recommendation && onOpenMock ? (
                        <button
                          type="button"
                          className="btn btn--ghost btn--sm"
                          onClick={() => onOpenMock(topic.recommendation)}
                          data-week-ahead-action="mock"
                        >
                          <BookOpenCheck size={14} aria-hidden="true" />
                          Probeklausur
                        </button>
                      ) : null}
                    </div>
                  ) : null}
                </>
              )}
            </Group>
          ) : null}

          {showTasks ? (
            <Group
              kind="tasks"
              title="Aufgaben"
              icon={ListTodo}
              items={week.tasks}
              emptyText="Keine offenen Aufgaben in den nächsten 7 Tagen."
              moreLabel="weitere"
              onOpen={onOpenTasks}
            >
              {(task) => (
                <>
                  {!task.plan && onToggleTask ? (
                    <input
                      type="checkbox"
                      className="dc-week-ahead__check"
                      checked={false}
                      onChange={() => onToggleTask(task.id)}
                      aria-label={`${task.title} als erledigt markieren`}
                      data-week-ahead-task-check={task.id}
                    />
                  ) : null}
                  <div className="dc-week-ahead__item-main">
                    <strong>{task.title}</strong>
                    <span>
                      {task.subjectName ? `${task.subjectName} · ` : ''}
                      {task.kindLabel}
                      {task.plan && task.minutes ? (
                        <>
                          {' · '}
                          <Clock size={11} aria-hidden="true" /> {task.minutes} Min.
                        </>
                      ) : null}
                    </span>
                  </div>
                  <span className={`dc-week-ahead__when${task.overdue ? ' is-overdue' : ''}`}>
                    {dueLabel(task.dueDate, today)}
                  </span>
                  {task.plan ? (
                    <div className="dc-week-ahead__actions dc-week-ahead__actions--task">
                      <button
                        type="button"
                        className="btn btn--primary btn--sm"
                        onClick={() => startPlanTask(task)}
                        data-week-ahead-action="plan"
                      >
                        {task.planKind === 'final' ? (
                          <GraduationCap size={14} aria-hidden="true" />
                        ) : (
                          <BookOpen size={14} aria-hidden="true" />
                        )}
                        {task.planKind === 'final' ? 'Prüfung starten' : 'Jetzt üben'}
                      </button>
                    </div>
                  ) : null}
                </>
              )}
            </Group>
          ) : null}
        </div>
      )}

      {showLearning && week.laterExam ? (
        <p className="dc-week-ahead__later" data-week-ahead-later-exam>
          Nächste Prüfung danach: {week.laterExam.title} am{' '}
          {formatWeekdayDate(week.laterExam.date)} (
          {week.laterExam.daysUntil === 1 ? 'morgen' : `in ${week.laterExam.daysUntil} Tagen`}).
        </p>
      ) : null}

      {showLearning && planSummary ? (
        <div className="dc-week-ahead__plan" data-week-ahead-plan>
          <p>
            {planSummary.plans.length === 0
              ? 'Noch kein Lernplan. Er verteilt deine Themen ruhig bis zur Prüfung.'
              : planSummary.skipped
                ? 'Heute ist im Lernplan ein freier Tag.'
                : planSummary.restDay
                  ? 'Heute ist Ruhetag vor der Prüfung.'
                  : planSummary.openCount > 0
                    ? `${planSummary.openCount} ${
                        planSummary.openCount === 1 ? 'Aufgabe' : 'Aufgaben'
                      } für heute im Lernplan.`
                    : 'Für heute ist im Lernplan alles erledigt.'}
          </p>
          <div className="dc-week-ahead__actions">
            {planSummary.plans.length === 0 && onOpenPlan ? (
              <button
                type="button"
                className="btn btn--primary btn--sm"
                onClick={onOpenPlan}
                data-week-ahead-plan-action="setup"
              >
                Lernplan einrichten
              </button>
            ) : null}
            {planSummary.plans.length > 0 && planSummary.skipped && onSkipToday ? (
              <button
                type="button"
                className="btn btn--soft btn--sm"
                onClick={() => onSkipToday(false)}
                data-week-ahead-plan-action="resume"
              >
                Tag wieder aufnehmen
              </button>
            ) : null}
            {planSummary.plans.length > 0 &&
            !planSummary.skipped &&
            planSummary.openCount > 0 &&
            onSkipToday ? (
              <button
                type="button"
                className="btn btn--ghost btn--sm"
                onClick={() => onSkipToday(true)}
                data-week-ahead-plan-action="skip"
              >
                Heute ausfallen lassen
              </button>
            ) : null}
            {planSummary.plans.length > 0 && onOpenPlan ? (
              <button
                type="button"
                className="btn btn--ghost btn--sm"
                onClick={onOpenPlan}
                data-week-ahead-plan-action="open"
              >
                Plan ansehen
              </button>
            ) : null}
          </div>
        </div>
      ) : null}

    </section>
  );
}
