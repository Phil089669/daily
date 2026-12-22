import { useEffect, useState } from 'react';
import {
  CalendarDays,
  CheckCircle2,
  Clock,
  Flag,
  GraduationCap,
  Info,
  Pause,
  Play,
  Plus,
  RefreshCw,
  RotateCcw,
  TriangleAlert,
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
  buildPlanTopicProgress,
  normalizePlanTopics,
  planEntryUnitLabel,
  planShortfall,
  planTaskTitle,
  rebuildPlanData,
  suggestTopicsForExam,
  todayPlanEntries,
} from '../../lib/study.js';
import { findTopicPackage } from '../../lib/topicPackages.js';
import { IS_PUBLIC_APP } from '../../lib/appVariant.js';

function isValidDateKey(value) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value || '')) return false;
  const date = new Date(`${value}T12:00:00`);
  return !Number.isNaN(date.getTime()) && toDateKey(date) === value;
}

export default function LearnStudyPlan({
  state,
  learning,
  mutate,
  today,
  onOpenTab,
  onNavigate,
  onOpenTrainerTopic,
}) {
  const exams = getAllExams(state);
  const upcoming = sortExamsByDate(exams.filter((exam) => exam.date >= today));
  const [selectedExamId, setSelectedExamId] = useState(() => {
    const plannedExam = upcoming.find((exam) =>
      (learning.plans || []).some((entry) => entry.examId === exam.id),
    );
    return plannedExam?.id || upcoming[0]?.id || '';
  });
  const [dateDraft, setDateDraft] = useState('');
  const [topicsText, setTopicsText] = useState('');
  const [error, setError] = useState('');
  const [feedback, setFeedback] = useState('');

  const selectedExam = upcoming.find((exam) => exam.id === selectedExamId) || upcoming[0] || null;
  const plan = selectedExam
    ? learning.plans.find((entry) => entry.examId === selectedExam.id) || null
    : null;
  const trainerTitles = selectedExam?.subjectId
    ? learning.trainerTopics
        .filter((topic) => topic.subjectId === selectedExam.subjectId)
        .map((topic) => topic.title)
    : [];

  useEffect(() => {
    if (!selectedExam) {
      setDateDraft('');
      setTopicsText('');
      return;
    }
    const existing = learning.plans.find((entry) => entry.examId === selectedExam.id);
    setDateDraft(existing?.examDate || selectedExam.date);
    const topicsFromTrainer = learning.trainerTopics
      .filter((topic) => topic.subjectId === selectedExam.subjectId)
      .map((topic) => topic.title);
    const topics = existing?.topics?.length
      ? existing.topics
      : topicsFromTrainer.length
        ? topicsFromTrainer
        : suggestTopicsForExam(learning, selectedExam);
    setTopicsText(topics.join('\n'));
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
  const subjectPackage = findTopicPackage(subjectName);
  const todayEntries = todayPlanEntries({ learning, tasks: state.tasks, today });
  const hasPlans = learning.plans.length > 0;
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
  const shortfall = plan ? planShortfall(plan) : null;
  const topicProgress = plan ? buildPlanTopicProgress(plan, planTasks) : [];
  const startedTopics = topicProgress.filter((item) => item.done > 0).length;
  const finishedTopics = topicProgress.filter(
    (item) => item.total > 0 && item.done === item.total,
  ).length;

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
  const availableLearningDays = plan
    ? days.filter(
        (date) =>
          date < plan.examDate &&
          !plan.pauseDates.includes(date) &&
          !plan.skipDates.includes(date),
      ).length
    : 0;

  return (
    <div className="learn-panel">
      {hasPlans ? (
        <section className="glass panel-pad learn-today" aria-labelledby="learn-today-title">
          <div className="learn-section-head">
            <div>
              <h2 id="learn-today-title" className="learn-section-title">
                Heute dran
              </h2>
              <p className="learn-quiet">
                {todayEntries.length > 0
                  ? 'Deine kleinen Einheiten für heute. Ein Klick öffnet die passende Aufgabe im Prüfungstrainer.'
                  : 'Für heute steht nichts im Lernplan. Genieße den freien Tag oder wiederhole locker.'}
              </p>
            </div>
            {todayEntries.length > 0 ? (
              <span className="learn-pill">
                {todayEntries.filter((entry) => !entry.done).length} offen
              </span>
            ) : null}
          </div>
          {todayEntries.length > 0 ? (
            <ul className="learn-today-list">
              {todayEntries.map((entry) => (
                <li
                  key={entry.id}
                  className={`learn-today-item${entry.done ? ' is-done' : ''}`}
                >
                  <span className="learn-today-item__icon" aria-hidden="true">
                    {entry.done ? <CheckCircle2 size={16} /> : <Clock size={16} />}
                  </span>
                  <div className="learn-today-item__body">
                    <strong>
                      {entry.kind === 'final'
                        ? `Alles wiederholen${entry.subjectName ? `: ${entry.subjectName}` : ''}`
                        : entry.topic}
                    </strong>
                    <small>
                      {entry.subjectName ? `${entry.subjectName} · ` : ''}
                      {planEntryUnitLabel(entry)} · {entry.minutes} Min.
                      {entry.done ? ' · erledigt' : ''}
                    </small>
                  </div>
                  <button
                    type="button"
                    className="btn btn--primary btn--sm"
                    onClick={() =>
                      onOpenTrainerTopic &&
                      onOpenTrainerTopic(
                        entry.kind === 'final' ? 'Alle Themen' : entry.topic,
                        entry.kind === 'final' ? 'full' : 'single',
                        entry.subjectId,
                      )
                    }
                  >
                    <Play size={14} aria-hidden="true" />
                    Jetzt üben
                  </button>
                </li>
              ))}
            </ul>
          ) : null}
        </section>
      ) : null}

      <section className="glass panel-pad learn-plan-builder" aria-labelledby="learn-plan-builder-title">
        <div className="learn-section-head">
          <div>
            <h3 id="learn-plan-builder-title" className="learn-section-title">
              Lernplan erstellen
            </h3>
            <p className="learn-quiet">
              Die App verteilt die Themen ruhig auf die Tage bis zur Arbeit: höchstens ein neues
              Thema pro Tag, kleine Einheiten von 15 bis 25 Minuten, Wiederholungen nach 1, 3 und
              7 Tagen und ein Pausentag vor dem Termin. Reicht die Zeit nicht für alle Themen,
              sagt der Plan offen, welche knapp werden. Die Einträge landen als Aufgaben im
              Tagesplan.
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
              Ein Thema pro Zeile. Vorschläge kommen aus dem Prüfungstrainer (übernommene
              Themen), sonst aus Lernzetteln und Materialien; du kannst sie ändern oder ergänzen.
            </p>
            {trainerTitles.length ? (
              <div className="learn-plan-builder__topics-actions">
                <button
                  type="button"
                  className="btn btn--ghost btn--sm"
                  onClick={() =>
                    setTopicsText(
                      normalizePlanTopics([
                        ...String(topicsText || '').split(/\r?\n/),
                        ...trainerTitles,
                      ]).join('\n'),
                    )
                  }
                >
                  <Plus size={14} aria-hidden="true" />
                  Themen aus Prüfungstrainer ergänzen ({trainerTitles.length})
                </button>
              </div>
            ) : subjectPackage ? (
              <div className="learn-plan-builder__topics-actions">
                <button
                  type="button"
                  className="btn btn--ghost btn--sm"
                  onClick={() => onOpenTab && onOpenTab('trainer')}
                >
                  <GraduationCap size={14} aria-hidden="true" />
                  {IS_PUBLIC_APP
                    ? `Themenpaket (Vorschlag für Klasse 10) im Prüfungstrainer öffnen (${subjectPackage.topics.length} Themen)`
                    : `Themenpaket im Prüfungstrainer öffnen (${subjectPackage.topics.length} Themen)`}
                </button>
              </div>
            ) : null}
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

          {shortfall && shortfall.unscheduled.length > 0 ? (
            <div className="learn-hint learn-plan-tight" role="note">
              <TriangleAlert size={17} aria-hidden="true" />
              <div>
                <p>
                  <strong>Die Zeit wird knapp.</strong> Es bleiben {availableLearningDays}{' '}
                  {availableLearningDays === 1 ? 'Lerntag' : 'Lerntage'} bis zur Arbeit. Bei einem
                  neuen Thema pro Tag passen nicht alle Themen in den Plan. Nicht geplant:{' '}
                  {shortfall.unscheduled.join(', ')}.
                </p>
                <p className="learn-quiet">
                  Tipp: Kürze die Themenliste oder trage einen früheren Beginn ein. Fällt ein Tag
                  aus, verschiebt sich der Rest.
                </p>
              </div>
            </div>
          ) : shortfall && shortfall.missingReviews.length > 0 ? (
            <div className="learn-hint learn-plan-tight" role="note">
              <TriangleAlert size={17} aria-hidden="true" />
              <div>
                <p>
                  <strong>Alle Themen kommen dran, die Wiederholungen werden knapp.</strong> Nicht
                  alle Wiederholungen nach 1, 3 und 7 Tagen passen vor die Arbeit:{' '}
                  {shortfall.missingReviews
                    .map((item) => `${item.topic} (${item.reviews} von 3)`)
                    .join(', ')}
                  .
                </p>
              </div>
            </div>
          ) : shortfall ? (
            <div className="learn-hint" role="note">
              <CheckCircle2 size={17} aria-hidden="true" />
              <div>
                <p>
                  <strong>Der Plan passt.</strong> Alle {plan.topics.length} Themen kommen dran,
                  mit Wiederholungen nach 1, 3 und 7 Tagen und Pause vor der Arbeit.
                </p>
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

          {topicProgress.length ? (
            <div className="learn-plan-progress">
              <div className="learn-plan-progress__head">
                <h3 className="learn-mini-title">Fortschritt pro Thema</h3>
                <span className="learn-pill">
                  {startedTopics} von {topicProgress.length} angefangen · {finishedTopics} fertig
                </span>
              </div>
              <ul className="learn-plan-progress__list">
                {topicProgress.map((item) => (
                  <li
                    key={item.topic}
                    className={
                      item.total > 0 && item.done === item.total ? 'is-done' : undefined
                    }
                  >
                    <span>{item.topic}</span>
                    <strong>
                      {item.total === 0
                        ? 'nicht im Plan'
                        : `${item.done} von ${item.total} ${
                            item.total === 1 ? 'Einheit' : 'Einheiten'
                          } erledigt`}
                    </strong>
                  </li>
                ))}
              </ul>
            </div>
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
                                {planEntryUnitLabel(entry)}
                                {entry.minutes ? ` · ${entry.minutes} Min.` : ''}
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
