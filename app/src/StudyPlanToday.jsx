import {
  BookOpen,
  CalendarDays,
  CheckCircle2,
  Clock,
  GraduationCap,
} from 'lucide-react';
import {
  formatPlanDate,
  planEntryLabel,
  todayStudyTasks,
} from './studyPlan.js';

/**
 * Calm block at the top of the start page: today's 1 to 3 study-plan tasks,
 * each with duration, subject and a direct button into the matching exercise
 * or exam. Completion is checked automatically when the unit is finished.
 */
export default function StudyPlanToday({
  state,
  today,
  onOpenPlan,
  onPractice,
  onOpenExam,
  onSkipToday,
}) {
  const summary = todayStudyTasks(state, today);
  const hasPlans = summary.plans.length > 0;
  const nearest = summary.nearestPlan;
  const nearestSubject = summary.nearestSubject;
  const examLine = nearest
    ? summary.daysToNearest === 0
      ? `Heute ist die Prüfung${nearestSubject?.name ? ` in ${nearestSubject.name}` : ''}.`
      : `Nächste Prüfung: ${nearestSubject?.name || 'Fach'} am ${formatPlanDate(nearest.examDate)}.`
    : '';

  return (
    <section className="glass dc-study-today" aria-labelledby="dc-study-today-title" data-study-today>
      <header className="dc-study-today__head">
        <div className="dc-study-today__copy">
          <span className="pill">
            <CalendarDays size={13} aria-hidden="true" />
            Lernplan
          </span>
          <h2 id="dc-study-today-title">
            {hasPlans ? 'Heute im Lernplan' : 'Lernplan bis zur Prüfung'}
          </h2>
          <p className="dc-study-today__lead">
            {hasPlans
              ? examLine || 'Dein Plan zeigt, was heute realistisch ansteht.'
              : 'Trage dein Prüfungsdatum ein. Die App verteilt nur Themen, die schon in deinen Fächern, Materialien, Themenpaketen oder Ergebnissen liegen.'}
          </p>
        </div>
        <button
          type="button"
          className="btn btn--soft btn--sm dc-study-today__open"
          onClick={onOpenPlan}
          data-study-plan-open
        >
          {hasPlans ? 'Plan ansehen' : 'Plan einrichten'}
        </button>
      </header>

      {!hasPlans ? (
        <div className="dc-study-today__empty">
          <p>
            In drei Schritten: Prüfungsdatum wählen, Themen prüfen, Plan speichern. Ohne Konto,
            änderbar und ruhig.
          </p>
          <button type="button" className="btn btn--primary btn--sm" onClick={onOpenPlan}>
            In 3 Schritten einrichten
          </button>
        </div>
      ) : summary.skipped ? (
        <div className="dc-study-today__status" role="status">
          <p>
            <strong>Heute ist ein freier Tag.</strong> Die offenen Aufgaben rutschen nach hinten.
            Nichts wird doppelt geplant.
          </p>
          {onSkipToday ? (
            <button
              type="button"
              className="btn btn--soft btn--sm"
              onClick={() => onSkipToday(false)}
            >
              Tag wieder aufnehmen
            </button>
          ) : null}
        </div>
      ) : summary.tasks.length === 0 ? (
        <div className="dc-study-today__status" role="status">
          <p>
            {summary.restDay
              ? 'Heute ist Ruhetag vor der Prüfung. Wiederholung steht an, keine neuen Themen.'
              : 'Für heute stehen keine Lernaufgaben an.'}
          </p>
          <button type="button" className="btn btn--ghost btn--sm" onClick={onOpenPlan}>
            Plan ansehen
          </button>
        </div>
      ) : (
        <>
          <ul className="dc-study-today__list" aria-label="Aufgaben für heute">
            {summary.tasks.map((task) => {
              const title = task.kind === 'final' ? 'Alles wiederholen' : task.topic;
              return (
                <li
                  key={`${task.planId}|${task.entryId}`}
                  className={`dc-study-today__item${task.done ? ' is-done' : ''}`}
                  data-study-task
                  data-study-task-done={task.done ? 'true' : 'false'}
                >
                  <div className="dc-study-today__info">
                    <div className="dc-study-today__meta">
                      <span className="learn-pill">{planEntryLabel(task)}</span>
                      <span className="learn-pill dc-study-today__subject">{task.subjectName}</span>
                      <span className="dc-study-today__minutes">
                        <Clock size={13} aria-hidden="true" />
                        {task.minutes} Min.
                      </span>
                    </div>
                    <strong className="dc-study-today__topic">{title}</strong>
                    {task.kind === 'final' ? (
                      <p className="dc-study-today__sub">
                        Wiederholung ohne neue Themen. Die Prüfung ist am {formatPlanDate(task.examDate)}.
                      </p>
                    ) : null}
                  </div>
                  {task.done ? (
                    <span className="dc-study-today__done" role="status">
                      <CheckCircle2 size={17} aria-hidden="true" />
                      Erledigt
                    </span>
                  ) : (
                    <button
                      type="button"
                      className="btn btn--primary btn--sm dc-study-today__action"
                      onClick={() =>
                        task.kind === 'final' ? onOpenExam(task) : onPractice(task)
                      }
                      data-study-task-action={task.kind === 'final' ? 'exam' : 'practice'}
                    >
                      {task.kind === 'final' ? (
                        <GraduationCap size={16} aria-hidden="true" />
                      ) : (
                        <BookOpen size={16} aria-hidden="true" />
                      )}
                      {task.kind === 'final' ? 'Prüfung starten' : 'Jetzt üben'}
                    </button>
                  )}
                </li>
              );
            })}
          </ul>
          <div className="dc-study-today__foot">
            <span className="dc-study-today__count">
              {summary.openCount === 0
                ? 'Für heute ist alles erledigt.'
                : summary.openCount > summary.visibleOpenCount
                  ? `${summary.openCount} offene Aufgaben für heute. Nach dem Abhaken rückt die nächste nach.`
                  : `${summary.openCount} ${summary.openCount === 1 ? 'Aufgabe' : 'Aufgaben'} für heute`}
            </span>
            {onSkipToday && summary.openCount > 0 ? (
              <button
                type="button"
                className="btn btn--ghost btn--sm"
                onClick={() => onSkipToday(true)}
                data-study-skip-today
              >
                Heute ausfallen lassen
              </button>
            ) : null}
          </div>
        </>
      )}
    </section>
  );
}
