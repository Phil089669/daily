import { useEffect, useState } from 'react';
import {
  CalendarDays,
  CheckCircle2,
  Flag,
  Info,
  Pause,
  RefreshCw,
  RotateCcw,
} from 'lucide-react';
import EmptyState from '../EmptyState.jsx';
import { SubjectBadge } from './SubjectGlyph.jsx';
import { addDays, formatWeekdayDate, toDateKey } from '../../lib/dates.js';
import {
  examCountdown,
  examDisplayTitle,
  getAllExams,
  learnId,
  normalizeLearning,
  sortExamsByDate,
} from '../../lib/learning.js';
import {
  normalizePlanTopics,
  planTaskTitle,
  rebuildPlanData,
  suggestTopicsForExam,
} from '../../lib/study.js';

function isValidDateKey(value) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value || '')) return false;
  const date = new Date(`${value}T12:00:00`);
  return !Number.isNaN(date.getTime()) && toDateKey(date) === value;
}

const KIND_LABELS = {
  learn: 'Lernen',
  review: 'Wiederholung',
  final: 'Alles wiederholen',
};

export default function LearnStudyPlan({
  state,
  learning,
  mutate,
  today,
  onOpenTab,
  onNavigate,
}) {
  const exams = getAllExams(state);
  const upcoming = sortExamsByDate(exams.filter((exam) => exam.date >= today));
  const [selectedExamId, setSelectedExamId] = useState(upcoming[0]?.id || '');
  const [dateDraft, setDateDraft] = useState('');
  const [topicsText, setTopicsText] = useState('');
  const [error, setError] = useState('');
  const [feedback, setFeedback] = useState('');

  const selectedExam = upcoming.find((exam) => exam.id === selectedExamId) || upcoming[0] || null;
  const plan = selectedExam
    ? learning.plans.find((entry) => entry.examId === selectedExam.id) || null
    : null;

  useEffect(() => {
    if (!selectedExam) {
      setDateDraft('');
      setTopicsText('');
      return;
    }
    const existing = learning.plans.find((entry) => entry.examId === selectedExam.id);
    setDateDraft(existing?.examDate || selectedExam.date);
    setTopicsText(
      (existing?.topics || suggestTopicsForExam(learning, selectedExam)).join('\n'),
    );
    setError('');
    setFeedback('');
    // Only reload the form when the chosen exam changes; edits stay while typing.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [selectedExam?.id]);

  if (!selectedExam) {
    return (
      <div className="learn-panel">
        <div className="glass panel-pad">
          <EmptyState
            icon={CalendarDays}
            tone="blue"
            title="Keine kommende Arbeit"
            text="Der Lernplan braucht eine Arbeit mit Datum. Lege zuerst eine Arbeit an; danach verteilt die App die Themen auf die Tage bis dahin."
          >
            <button
              type="button"
              className="btn btn--soft btn--sm"
              onClick={() => onOpenTab('exams')}
            >
              Zu den Arbeiten
            </button>
          </EmptyState>
        </div>
      </div>
    );
  }

  const subject = learning.subjects.find((entry) => entry.id === selectedExam.subjectId) || null;
  const subjectName = subject?.name || '';
  const countdown = examCountdown(selectedExam.date, today);
  const planCountdown = plan ? examCountdown(plan.examDate, today) : null;
  const planTasks = plan
    ? (state.tasks || []).filter((task) => task.planId === plan.id)
    : [];
  const taskByEntry = new Map(planTasks.map((task) => [task.planEntryId, task]));
  const openCount = planTasks.filter((task) => !task.done).length;
  const doneCount = planTasks.filter((task) => task.done).length;
  const overdueCount = plan
    ? planTasks.filter((task) => !task.done && task.dueDate < today).length
    : 0;
  const examDateMoved =
    Boolean(plan) &&
    selectedExam.date >= today &&
    plan.examDate !== selectedExam.date;

  const handleSavePlan = (event) => {
    event.preventDefault();
    setError('');
    setFeedback('');
    const examDate = String(dateDraft || '').trim();
    if (!isValidDateKey(examDate)) {
      setError('Bitte gib ein gültiges Datum für die Arbeit ein.');
      return;
    }
    if (examDate <= today) {
      setError('Das Datum der Arbeit muss nach heute liegen.');
      return;
    }
    const topics = normalizePlanTopics(topicsText);
    if (!topics.length) {
      setError('Bitte trage mindestens ein Thema ein (ein Thema pro Zeile).');
      return;
    }
    const planId = plan?.id || learnId('plan');
    const skipDates = plan?.skipDates || [];
    mutate((previous) => {
      const current = normalizeLearning(previous.learning);
      let currentExams = current.exams;
      if (!selectedExam.imported && selectedExam.date !== examDate) {
        const now = new Date().toISOString();
        currentExams = current.exams.map((exam) =>
          exam.id === selectedExam.id ? { ...exam, date: examDate, updatedAt: now } : exam,
        );
      }
      const rebuilt = rebuildPlanData({
        learning: { ...current, exams: currentExams },
        tasks: previous.tasks,
        plan: {
          id: planId,
          examId: selectedExam.id,
          subjectId: selectedExam.subjectId || '',
          examDate,
          topics,
          skipDates,
        },
        today,
      });
      return { learning: rebuilt.learning, tasks: rebuilt.tasks };
    });
    setTopicsText(topics.join('\n'));
    setFeedback(
      plan
        ? 'Lernplan aktualisiert. Die Einträge im Tagesplan wurden angepasst.'
        : 'Lernplan erstellt. Die Einträge stehen jetzt im Tagesplan.',
    );
  };

  const rebuildPlan = (nextPlan, message) => {
    mutate((previous) => {
      const current = normalizeLearning(previous.learning);
      const existing = current.plans.find((entry) => entry.id === nextPlan.id);
      if (!existing) return {};
      const rebuilt = rebuildPlanData({
        learning: current,
        tasks: previous.tasks,
        plan: { ...existing, ...nextPlan },
        today,
      });
      return { learning: rebuilt.learning, tasks: rebuilt.tasks };
    });
    setFeedback(message);
  };

  const toggleSkip = (date) => {
    if (!plan) return;
    const skipped = plan.skipDates.includes(date);
    const skipDates = skipped
      ? plan.skipDates.filter((entry) => entry !== date)
      : [...plan.skipDates, date].sort();
    rebuildPlan(
      { id: plan.id, skipDates },
      skipped
        ? 'Tag wieder freigegeben. Der Plan wurde angepasst.'
        : 'Tag fällt aus. Offene Themen wurden neu auf die verbleibenden Tage verteilt.',
    );
  };

  const adaptPlan = () => {
    if (!plan) return;
    const targetDate = selectedExam.date > today ? selectedExam.date : plan.examDate;
    setDateDraft(targetDate);
    rebuildPlan(
      { id: plan.id, examDate: targetDate },
      'Plan angepasst. Offene Themen wurden neu verteilt.',
    );
  };

  const days = [];
  let tooLong = false;
  if (plan && plan.examDate >= today) {
    let cursor = today;
    let guard = 0;
    while (cursor <= plan.examDate && guard < 370) {
      days.push(cursor);
      cursor = addDays(cursor, 1);
      guard += 1;
    }
    if (cursor <= plan.examDate) tooLong = true;
  }

  return (
    <div className="learn-panel">
      <section className="glass panel-pad learn-plan-builder" aria-labelledby="learn-plan-builder-title">
        <div className="learn-section-head">
          <div>
            <h3 id="learn-plan-builder-title" className="learn-section-title">
              Lernplan erstellen
            </h3>
            <p className="learn-quiet">
              Die App verteilt die Themen auf die Tage bis zur Arbeit, plant Wiederholungen nach
              1, 3 und 7 Tagen ein und lässt den Tag vor dem Termin als Pause frei. Die Einträge
              landen als Aufgaben im Tagesplan.
            </p>
          </div>
        </div>

        <form className="form-stack" onSubmit={handleSavePlan}>
          <div className="form-row">
            <div className="field">
              <label htmlFor="learn-plan-exam">Arbeit</label>
              <select
                id="learn-plan-exam"
                value={selectedExam.id}
                onChange={(event) => setSelectedExamId(event.target.value)}
              >
                {upcoming.map((exam) => {
                  const hasPlan = learning.plans.some((entry) => entry.examId === exam.id);
                  return (
                    <option key={exam.id} value={exam.id}>
                      {examDisplayTitle(exam)} · {formatWeekdayDate(exam.date)}
                      {hasPlan ? ' · Plan vorhanden' : ''}
                    </option>
                  );
                })}
              </select>
            </div>
            <div className="field">
              <label htmlFor="learn-plan-date">Datum der Arbeit</label>
              <input
                id="learn-plan-date"
                type="date"
                value={dateDraft}
                min={addDays(today, 1)}
                onChange={(event) => setDateDraft(event.target.value)}
              />
            </div>
          </div>

          {selectedExam.imported ? (
            <p className="learn-quiet">
              Der Termin aus WebUntis bleibt unverändert. Für den Plan gilt das hier eingetragene
              Datum.
            </p>
          ) : null}

          <div className="field">
            <label htmlFor="learn-plan-topics">Themen</label>
            <textarea
              id="learn-plan-topics"
              rows={5}
              value={topicsText}
              onChange={(event) => setTopicsText(event.target.value)}
              placeholder="Ein Thema pro Zeile, z. B. Ableitungsregeln"
              maxLength={2000}
            />
            <p className="learn-quiet">
              Ein Thema pro Zeile. Vorschläge kommen aus den Lernzetteln und Materialien der
              Arbeit; du kannst sie ändern oder ergänzen.
            </p>
          </div>

          {error ? (
            <p className="form-error" role="alert">
              {error}
            </p>
          ) : null}

          <div className="learn-plan-builder__actions">
            <button type="submit" className="btn btn--primary">
              <CalendarDays size={16} aria-hidden="true" />
              {plan ? 'Plan aktualisieren' : 'Plan erstellen'}
            </button>
            {selectedExam.subjectId ? <SubjectBadge subject={subject} /> : null}
            <span className="learn-quiet">
              {examDisplayTitle(selectedExam)} · {countdown.long}
            </span>
          </div>
        </form>

        {feedback ? (
          <p className="learn-feedback" role="status">
            {feedback}
          </p>
        ) : null}
      </section>

      {plan ? (
        <section className="glass panel-pad learn-plan" aria-labelledby="learn-plan-title">
          <div className="learn-section-head">
            <div>
              <h2 id="learn-plan-title" className="learn-section-title">
                Plan: {examDisplayTitle(selectedExam)}
              </h2>
              <p className="learn-quiet">
                {plan.entries.length} Einträge · {doneCount} erledigt · {openCount} offen
                {plan.pauseDates.length
                  ? ` · Pause am ${formatWeekdayDate(plan.pauseDates[plan.pauseDates.length - 1])}`
                  : ''}
              </p>
            </div>
            <div className="learn-toolbar-actions">
              {onNavigate ? (
                <button
                  type="button"
                  className="btn btn--ghost btn--sm"
                  onClick={() => onNavigate('today')}
                >
                  Zum Tagesplan
                </button>
              ) : null}
            </div>
          </div>

          {selectedExam.subjectId ? (
            <div className="learn-plan-meta">
              <SubjectBadge subject={subject} />
              <span className="learn-pill">
                Arbeit am {formatWeekdayDate(plan.examDate)}
              </span>
              <span className="learn-pill">{planCountdown?.long}</span>
            </div>
          ) : null}

          {examDateMoved || overdueCount > 0 ? (
            <div className="learn-hint learn-plan-adapt" role="note">
              <Info size={17} aria-hidden="true" />
              <div>
                <p>
                  {examDateMoved
                    ? `Der Termin der Arbeit wurde auf ${formatWeekdayDate(selectedExam.date)} geändert. Passe den Plan an, damit die offenen Themen neu verteilt werden.`
                    : `${overdueCount} geplante ${overdueCount === 1 ? 'Aufgabe ist' : 'Aufgaben sind'} überfällig. Passe den Plan an, damit offene Themen neu verteilt werden.`}
                </p>
                <button type="button" className="btn btn--soft btn--sm" onClick={adaptPlan}>
                  <RefreshCw size={15} aria-hidden="true" />
                  Plan anpassen
                </button>
              </div>
            </div>
          ) : null}

          {plan.pauseDates.length ? (
            <p className="learn-quiet">
              <strong>Pausen vor dem Termin:</strong>{' '}
              {plan.pauseDates.map((date) => formatWeekdayDate(date)).join(', ')} – kein neuer Stoff,
              nur ausruhen oder locker wiederholen.
            </p>
          ) : null}

          {tooLong ? (
            <p className="learn-quiet">
              Der Termin liegt weit in der Zukunft. Angezeigt werden die ersten 370 Tage.
            </p>
          ) : null}

          <div className="learn-plan-days">
            {days.map((date) => {
              const isExamDay = date === plan.examDate;
              const isPause = plan.pauseDates.includes(date);
              const isSkipped = plan.skipDates.includes(date);
              const entries = plan.entries.filter((entry) => entry.date === date);
              const overdue = entries.some((entry) => {
                const task = taskByEntry.get(entry.id);
                return date < today && task && !task.done;
              });

              if (isExamDay) {
                return (
                  <article key={date} className="learn-plan-day learn-plan-day--exam">
                    <div className="learn-plan-day__head">
                      <span className="learn-plan-day__date">
                        <CalendarDays size={14} aria-hidden="true" />
                        {formatWeekdayDate(date)}
                      </span>
                      <span className="learn-plan-day__tag">
                        <Flag size={13} aria-hidden="true" />
                        Arbeit
                      </span>
                    </div>
                    <strong className="learn-plan-day__exam-title">
                      {examDisplayTitle(selectedExam)}
                    </strong>
                    <p className="learn-quiet">
                      {subjectName ? `${subjectName} · ` : ''}
                      Heute zählt nur die Arbeit. Kein neuer Stoff.
                    </p>
                  </article>
                );
              }

              return (
                <article
                  key={date}
                  className={`learn-plan-day${isSkipped ? ' is-skipped' : ''}${isPause ? ' is-pause' : ''}${overdue ? ' is-overdue' : ''}`}
                >
                  <div className="learn-plan-day__head">
                    <span className="learn-plan-day__date">
                      <CalendarDays size={14} aria-hidden="true" />
                      {date === today ? 'Heute' : formatWeekdayDate(date)}
                    </span>
                    <span className="learn-plan-day__flags">
                      {isSkipped ? <span className="learn-pill">Fällt aus</span> : null}
                      {isPause && !isSkipped ? (
                        <span className="learn-pill tone-amber">
                          <Pause size={12} aria-hidden="true" />
                          Pause
                        </span>
                      ) : null}
                      <button
                        type="button"
                        className="btn btn--ghost btn--sm"
                        onClick={() => toggleSkip(date)}
                      >
                        {isSkipped ? (
                          <>
                            <RotateCcw size={13} aria-hidden="true" />
                            Tag wieder freigeben
                          </>
                        ) : (
                          <>
                            <Pause size={13} aria-hidden="true" />
                            Tag fällt aus
                          </>
                        )}
                      </button>
                    </span>
                  </div>

                  {isSkipped ? (
                    <p className="learn-quiet">
                      Dieser Tag fällt aus. Offene Themen wurden auf die anderen Tage verteilt.
                    </p>
                  ) : isPause ? (
                    <p className="learn-quiet">
                      Pause vor der Arbeit. Kein neuer Stoff – nur ausruhen oder locker
                      wiederholen.
                    </p>
                  ) : entries.length ? (
                    <ul className="learn-plan-entries">
                      {entries.map((entry) => {
                        const task = taskByEntry.get(entry.id);
                        const done = task?.done === true;
                        const late = date < today && task && !task.done;
                        return (
                          <li
                            key={entry.id}
                            className={`learn-plan-entry learn-plan-entry--${entry.kind}${done ? ' is-done' : ''}`}
                          >
                            <span className="learn-plan-entry__icon" aria-hidden="true">
                              {done ? <CheckCircle2 size={15} /> : <span className="learn-plan-entry__dot" />}
                            </span>
                            <div className="learn-plan-entry__body">
                              <strong>{planTaskTitle(entry, subjectName)}</strong>
                              <small>
                                {KIND_LABELS[entry.kind] || 'Lernen'}
                                {done ? ' · erledigt' : late ? ' · überfällig' : ' · offen im Tagesplan'}
                              </small>
                            </div>
                          </li>
                        );
                      })}
                    </ul>
                  ) : (
                    <p className="learn-quiet">Frei.</p>
                  )}
                </article>
              );
            })}
          </div>
        </section>
      ) : (
        <div className="learn-hint" role="note">
          <Info size={17} aria-hidden="true" />
          <div>
            <p>
              Für „{examDisplayTitle(selectedExam)}“ gibt es noch keinen Plan. Prüfe die Themen und
              das Datum und wähle dann „Plan erstellen“.
            </p>
          </div>
        </div>
      )}
    </div>
  );
}
