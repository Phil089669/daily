import { useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowRight,
  CalendarDays,
  CheckCircle2,
  Info,
  Pencil,
  Play,
  XCircle,
} from 'lucide-react';
import Modal from '../../src/components/Modal.jsx';
import { nextDailyPlanRoundOnClose } from './publicRoundState.js';
import { updateTrainerReviews } from '../../src/lib/trainer.js';
import { addDays, fromDateKey } from '../../src/lib/dates.js';
import { loadMistakeBook, recordTrainerInStorage } from './mistakeBook.js';
import {
  EXERCISE_CLASSES,
  EXERCISE_SUBJECTS,
  buildExerciseBank,
  createExerciseRunId,
  defaultExerciseClass,
  difficultyLabel,
  exerciseSubjectTone,
  formatExerciseDate,
  gradeExerciseRound,
  nextExerciseReviewDate,
} from './uebungen.js';
import {
  DAILY_PLAN_MAX_MINUTES,
  DAILY_PLAN_MINUTES_PER_TASK,
  buildDailyPlan,
  dailyPlanExamOptions,
  dailyPlanSubjectName,
  loadDailyPlan,
  markDailyPlanDayDone,
  saveDailyPlan,
  saveDailyPlanSettings,
} from './lernplan.js';
import mathematik from '../../src/data/uebungen/mathematik.json';
import deutsch from '../../src/data/uebungen/deutsch.json';
import englisch from '../../src/data/uebungen/englisch.json';
import physik from '../../src/data/uebungen/physik.json';
import biologie from '../../src/data/uebungen/biologie.json';
import geschichte from '../../src/data/uebungen/geschichte.json';

const BANK = buildExerciseBank([mathematik, deutsch, englisch, physik, biologie, geschichte]);
const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;
const SUBJECT_OPTIONS = EXERCISE_SUBJECTS.map(({ key, fach }) => ({ key, fach }));
const dayFormatter = new Intl.DateTimeFormat('de-DE', {
  weekday: 'short',
  day: '2-digit',
  month: '2-digit',
});
const longDateFormatter = new Intl.DateTimeFormat('de-DE', {
  day: 'numeric',
  month: 'long',
  year: 'numeric',
});

function letterFor(index) {
  return String.fromCharCode(65 + index);
}

function plural(count, one, many) {
  return count === 1 ? one : many;
}

function formatDayLabel(dateKey) {
  return /^\d{4}-\d{2}-\d{2}$/.test(dateKey || '')
    ? dayFormatter.format(fromDateKey(dateKey))
    : dateKey;
}

function formatLongDate(dateKey) {
  return /^\d{4}-\d{2}-\d{2}$/.test(dateKey || '')
    ? longDateFormatter.format(fromDateKey(dateKey))
    : dateKey;
}

function todayKeyFor(today) {
  return DATE_RE.test(today || '') ? today : new Date().toISOString().slice(0, 10);
}

function initialDraft(settings, examOptions, state) {
  const savedExam = examOptions.find((option) => option.id === settings.examId) || null;
  const firstExam = savedExam || examOptions[0] || null;
  if (settings.examDate) {
    return {
      examChoice: savedExam ? savedExam.id : 'custom',
      examDate: settings.examDate,
      examLabel: savedExam?.label || settings.examLabel || '',
      subjects: [...settings.subjects],
      klasse: settings.klasse,
    };
  }
  if (firstExam) {
    return {
      examChoice: firstExam.id,
      examDate: firstExam.date,
      examLabel: firstExam.label,
      subjects: [firstExam.subjectKey],
      klasse: defaultExerciseClass(state),
    };
  }
  return {
    examChoice: 'custom',
    examDate: '',
    examLabel: '',
    subjects: [],
    klasse: defaultExerciseClass(state),
  };
}

function kindLabel(entry) {
  if (entry.kind === 'new') return 'Neu';
  if (entry.due) return 'Fällig';
  if (entry.kind === 'weak') return 'Üben';
  return 'Wiederholung';
}

/**
 * Runde 32: daily learning plan inside the Prüfungstrainer. It uses only the
 * built-in exercise bank, saved trainer attempts, simulation results, reviews
 * and the mistake book. No AI, no network, no extra tab.
 */
export default function PublicDailyPlan({
  state,
  learning,
  mutate,
  today = '',
  onNavigate,
}) {
  const todayKey = todayKeyFor(today);
  const [initial] = useState(() => loadDailyPlan());
  const [settings, setSettings] = useState(initial);
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState(() =>
    initialDraft(initial, dailyPlanExamOptions(state, todayKey), state),
  );
  const [formError, setFormError] = useState('');
  const [refresh, setRefresh] = useState(0);
  const [round, setRound] = useState(null);
  const questionRef = useRef(null);
  const feedbackRef = useRef(null);
  const resultRef = useRef(null);
  const continueRef = useRef(null);

  const examOptions = useMemo(
    () => dailyPlanExamOptions(state, todayKey),
    [state, todayKey],
  );

  const plan = useMemo(() => {
    const book = loadMistakeBook();
    return buildDailyPlan({
      bank: BANK,
      today: todayKey,
      settings,
      learning,
      mistakeBook: book,
    });
  }, [settings, learning, todayKey, refresh]);

  const reviews = Array.isArray(learning?.trainerReviews) ? learning.trainerReviews : [];
  const needsSetup =
    plan.status === 'setup' || plan.status === 'incomplete' || plan.status === 'past';
  const showForm = editing || needsSetup;

  function openEditor() {
    setDraft(initialDraft(settings, examOptions, state));
    setFormError('');
    setEditing(true);
  }

  function changeExamChoice(value) {
    if (value === 'custom') {
      setDraft((previous) => ({
        ...previous,
        examChoice: 'custom',
        examLabel: '',
      }));
      return;
    }
    const option = examOptions.find((entry) => entry.id === value);
    if (!option) return;
    setDraft((previous) => ({
      ...previous,
      examChoice: option.id,
      examDate: option.date,
      examLabel: option.label,
      subjects: [option.subjectKey],
    }));
  }

  function changeExamDate(value) {
    setDraft((previous) => ({
      ...previous,
      examChoice: 'custom',
      examDate: value,
      examLabel: '',
    }));
  }

  function toggleSubject(subjectKey, checked) {
    setDraft((previous) => {
      const next = checked
        ? [...new Set([...previous.subjects, subjectKey])]
        : previous.subjects.filter((key) => key !== subjectKey);
      return {
        ...previous,
        subjects: SUBJECT_OPTIONS.map((entry) => entry.key).filter((key) => next.includes(key)),
      };
    });
  }

  function submitPlan(event) {
    event.preventDefault();
    setFormError('');
    if (!DATE_RE.test(draft.examDate || '') || draft.examDate <= todayKey) {
      setFormError('Bitte wähle ein Prüfungsdatum nach heute.');
      return;
    }
    if (!draft.subjects.length) {
      setFormError('Bitte wähle mindestens ein Fach.');
      return;
    }
    const examOption =
      draft.examChoice !== 'custom'
        ? examOptions.find((entry) => entry.id === draft.examChoice) || null
        : null;
    const next = saveDailyPlanSettings(
      settings,
      {
        examDate: draft.examDate,
        examId: examOption?.id || '',
        examLabel: examOption?.label || '',
        subjects: draft.subjects,
        klasse: draft.klasse,
      },
      todayKey,
    );
    saveDailyPlan(next);
    setSettings(next);
    setEditing(false);
    setRefresh((value) => value + 1);
  }

  function startDay(day) {
    if (!day || day.status !== 'open' || !day.tasks.length) return;
    setRound({
      dayDate: day.date,
      dayEntries: day.entries.map((entry) => ({
        subjectKey: entry.subjectKey,
        fach: entry.fach,
        thema: entry.thema,
        count: entry.count,
        minutes: entry.minutes,
        kind: entry.kind,
        due: entry.due,
      })),
      items: day.tasks,
      index: 0,
      answers: {},
      result: null,
      closeAsk: false,
    });
  }

  function selectOption(optionIndex) {
    setRound((previous) => {
      if (!previous || previous.result || previous.closeAsk) return previous;
      const item = previous.items[previous.index];
      if (!item || Object.prototype.hasOwnProperty.call(previous.answers, item.id)) {
        return previous;
      }
      return { ...previous, answers: { ...previous.answers, [item.id]: optionIndex } };
    });
  }

  function finishRound() {
    if (!round || round.result) return;
    const now = new Date();
    const runId = createExerciseRunId('plan', now.getTime());
    const outcome = gradeExerciseRound({
      items: round.items,
      answers: round.answers,
      runId,
      now: now.toISOString(),
      today: todayKey,
    });
    const previewReviews = updateTrainerReviews(reviews, outcome.reviewEntries, {
      today: todayKey,
      at: outcome.completedAt,
    });
    const nextReviewDate = nextExerciseReviewDate(previewReviews, outcome.reviewEntries);
    let saved = typeof mutate === 'function';
    if (saved) {
      try {
        mutate((previous) => {
          const previousLearning =
            previous && previous.learning && typeof previous.learning === 'object'
              ? previous.learning
              : {};
          const previousAttempts = Array.isArray(previousLearning.trainerAttempts)
            ? previousLearning.trainerAttempts
            : [];
          const previousReviews = Array.isArray(previousLearning.trainerReviews)
            ? previousLearning.trainerReviews
            : [];
          return {
            learning: {
              ...previousLearning,
              trainerAttempts: [...outcome.records, ...previousAttempts].slice(0, 160),
              trainerReviews: updateTrainerReviews(previousReviews, outcome.reviewEntries, {
                today: todayKey,
                at: outcome.completedAt,
              }),
            },
          };
        });
      } catch {
        saved = false;
      }
      try {
        for (const attempt of outcome.attempts) {
          recordTrainerInStorage(attempt, { subjectName: attempt.subjectName });
        }
      } catch {
        // The round result still shows when storage is blocked.
      }
    }
    const nextSettings = markDailyPlanDayDone(settings, round.dayDate, {
      completedAt: outcome.completedAt,
      correct: outcome.correct,
      total: outcome.total,
      entries: round.dayEntries,
    });
    saveDailyPlan(nextSettings);
    setSettings(nextSettings);
    setRound((previous) =>
      previous
        ? { ...previous, result: { ...outcome, nextReviewDate, saved } }
        : previous,
    );
    setRefresh((value) => value + 1);
  }

  function goNext() {
    if (!round || round.result) return;
    const item = round.items[round.index];
    if (!item || !Object.prototype.hasOwnProperty.call(round.answers, item.id)) return;
    if (round.index < round.items.length - 1) {
      setRound((previous) => ({ ...previous, index: previous.index + 1 }));
      return;
    }
    finishRound();
  }

  function closeRound() {
    setRound(null);
  }

  function requestCloseRound() {
    if (!round) return;
    setRound(nextDailyPlanRoundOnClose(round));
  }

  const currentItem = round && !round.result && !round.closeAsk
    ? round.items[round.index] || null
    : null;
  const currentSelected = currentItem ? round.answers[currentItem.id] : undefined;
  const currentAnswered = Number.isInteger(currentSelected);

  useEffect(() => {
    if (!round) return undefined;
    const frame = window.requestAnimationFrame(() => {
      if (round.closeAsk) continueRef.current?.focus({ preventScroll: true });
      else if (round.result) resultRef.current?.focus({ preventScroll: true });
      else if (currentAnswered) feedbackRef.current?.focus({ preventScroll: true });
      else questionRef.current?.focus({ preventScroll: true });
    });
    return () => window.cancelAnimationFrame(frame);
  }, [round?.dayDate, round?.index, round?.result, round?.closeAsk, currentAnswered]);

  function handleDaysKeyDown(event) {
    if (event.altKey || event.ctrlKey || event.metaKey) return;
    const current = event.target?.closest?.('[data-dplan-day-start]');
    if (!current) return;
    const buttons = [...event.currentTarget.querySelectorAll('[data-dplan-day-start]')];
    const position = buttons.indexOf(current);
    if (position < 0) return;
    let next = -1;
    if (event.key === 'ArrowRight' || event.key === 'ArrowDown') next = (position + 1) % buttons.length;
    else if (event.key === 'ArrowLeft' || event.key === 'ArrowUp') {
      next = (position - 1 + buttons.length) % buttons.length;
    } else if (event.key === 'Home') next = 0;
    else if (event.key === 'End') next = buttons.length - 1;
    if (next < 0) return;
    event.preventDefault();
    buttons[next]?.focus({ preventScroll: false });
  }
  const roundSubtitle = round
    ? round.result
      ? `${round.result.correct} von ${round.result.total} richtig`
      : round.closeAsk
        ? 'Deine Antworten werden nicht gespeichert.'
        : `${formatDayLabel(round.dayDate)} · ${round.items.length} Aufgaben`
    : '';
  const roundTitle = round
    ? round.result
      ? 'Runde abgeschlossen'
      : round.closeAsk
        ? 'Runde schließen?'
        : `Runde für ${formatDayLabel(round.dayDate)}`
    : '';

  return (
    <section
      className="glass panel-pad dc-dplan"
      aria-labelledby="daily-plan-title"
      data-daily-plan
    >
      <div className="dc-dplan__head">
        <div>
          <p className="dc-bank__eyebrow">
            <CalendarDays size={16} aria-hidden="true" />
            Tages-Lernplan · ohne KI
          </p>
          <h2 id="daily-plan-title" className="learn-section-title">
            Dein Lernplan bis zur Prüfung
          </h2>
          <p className="learn-quiet dc-dplan__lead">
            Die App verteilt Mathe, Deutsch, Englisch, Physik, Biologie und Geschichte auf die
            Tage bis zur Prüfung. Schwache Themen kommen zuerst und öfter. Starke Themen kommen
            später nur zur Wiederholung.
          </p>
        </div>
        {!showForm && plan.examDate ? (
          <button
            type="button"
            className="btn btn--soft btn--sm"
            onClick={openEditor}
            data-dplan-edit
          >
            <Pencil size={15} aria-hidden="true" />
            Plan ändern
          </button>
        ) : null}
      </div>

      {showForm ? (
        <form className="dc-dplan-form" onSubmit={submitPlan} noValidate data-dplan-form>
          <div className="dc-dplan-form__head">
            <strong>{settings.examDate ? 'Plan ändern' : 'Plan einrichten'}</strong>
            <p className="learn-quiet">
              Wähle ein Prüfungsdatum und deine Fächer. Das Datum kann aus einer Klausur kommen
              oder von dir gesetzt werden.
            </p>
          </div>
          {plan.status === 'past' ? (
            <p className="dc-dplan-note" role="status" data-dplan-past-note>
              Das bisherige Prüfungsdatum liegt nicht mehr in der Zukunft. Wähle ein neues Datum.
            </p>
          ) : null}
          {Object.keys(settings.done || {}).length > 0 ? (
            <div className="dc-dplan-note dc-dplan-reset-note" role="note" data-dplan-reset-note>
              <Info size={17} aria-hidden="true" />
              <p>
                Wenn du Prüfungsdatum, Fächer oder Klasse änderst, werden erledigte Tage
                zurückgesetzt. Bleiben sie gleich, bleiben die Haken erhalten.
              </p>
            </div>
          ) : null}
          {formError ? (
            <p className="form-error" role="alert" data-dplan-error>
              {formError}
            </p>
          ) : null}
          <div className="dc-dplan-fields">
            {examOptions.length ? (
              <label className="dc-dplan-field" htmlFor="dc-dplan-exam">
                <span>Vorhandene Klausur</span>
                <select
                  id="dc-dplan-exam"
                  value={draft.examChoice}
                  onChange={(event) => changeExamChoice(event.target.value)}
                  data-dplan-exam
                >
                  <option value="custom">Eigenes Datum</option>
                  {examOptions.map((option) => (
                    <option key={`${option.id}-${option.date}`} value={option.id}>
                      {option.fach} · {formatLongDate(option.date)} · {option.title}
                    </option>
                  ))}
                </select>
              </label>
            ) : null}
            <label className="dc-dplan-field" htmlFor="dc-dplan-date">
              <span>Prüfungsdatum</span>
              <input
                id="dc-dplan-date"
                type="date"
                min={DATE_RE.test(todayKey) ? addDays(todayKey, 1) : todayKey}
                value={draft.examDate}
                onChange={(event) => changeExamDate(event.target.value)}
                data-dplan-date
              />
            </label>
            <label className="dc-dplan-field" htmlFor="dc-dplan-klasse">
              <span>Klasse</span>
              <select
                id="dc-dplan-klasse"
                value={String(draft.klasse)}
                onChange={(event) =>
                  setDraft((previous) => ({ ...previous, klasse: Number(event.target.value) }))
                }
                data-dplan-klasse
              >
                {EXERCISE_CLASSES.map((entry) => (
                  <option key={entry} value={String(entry)}>
                    Klasse {entry}
                  </option>
                ))}
              </select>
            </label>
          </div>
          <fieldset className="dc-dplan-subjects">
            <legend>Fächer</legend>
            <div className="dc-dplan-subjects__list">
              {SUBJECT_OPTIONS.map((subject) => (
                <label key={subject.key} className="dc-dplan-subject">
                  <input
                    type="checkbox"
                    checked={draft.subjects.includes(subject.key)}
                    onChange={(event) => toggleSubject(subject.key, event.target.checked)}
                    data-dplan-subject={subject.key}
                  />
                  <span>{subject.fach}</span>
                </label>
              ))}
            </div>
          </fieldset>
          <div className="dc-dplan-form__foot">
            <p className="dc-dplan-budget">
              Höchstens {DAILY_PLAN_MAX_MINUTES} Minuten pro Tag. Die Minuten sind geschätzt:{' '}
              {DAILY_PLAN_MINUTES_PER_TASK} Minuten pro Aufgabe.
            </p>
            <div className="dc-dplan-form__actions">
              {editing ? (
                <button
                  type="button"
                  className="btn btn--soft"
                  onClick={() => {
                    setEditing(false);
                    setFormError('');
                  }}
                  data-dplan-cancel
                >
                  Abbrechen
                </button>
              ) : null}
              <button type="submit" className="btn btn--primary" data-dplan-save>
                Plan {settings.examDate ? 'aktualisieren' : 'erstellen'}
              </button>
            </div>
          </div>
        </form>
      ) : null}

      {!showForm && plan.status === 'no-data' ? (
        <div className="dc-dplan-empty" role="status" data-dplan-no-data>
          <Info size={18} aria-hidden="true" />
          <div>
            <p>{plan.message}</p>
            <button type="button" className="btn btn--soft btn--sm" onClick={openEditor}>
              Auswahl ändern
            </button>
          </div>
        </div>
      ) : null}

      {!showForm && plan.status === 'nothing-left' ? (
        <>
          <div className="dc-dplan-summary">
            <span className="learn-pill">Noch {plan.daysLeft} Tage</span>
            <span className="learn-pill">Prüfung am {formatLongDate(plan.examDate)}</span>
            <span className="learn-pill">{plan.settings.subjects.map(dailyPlanSubjectName).join(', ')}</span>
          </div>
          <div className="dc-dplan-empty" role="status" data-dplan-nothing-left>
            <CheckCircle2 size={20} aria-hidden="true" />
            <div>
              <p>{plan.message}</p>
              <button type="button" className="btn btn--soft btn--sm" onClick={openEditor}>
                Plan ändern
              </button>
            </div>
          </div>
        </>
      ) : null}

      {!showForm && plan.status === 'ok' ? (
        <>
          <div className="dc-dplan-summary" data-dplan-summary>
            <span className="learn-pill" data-dplan-days-left>
              {plan.daysLeft === 1 ? 'Morgen ist die Prüfung' : `Noch ${plan.daysLeft} Tage`}
            </span>
            <span className="learn-pill">Prüfung am {formatLongDate(plan.examDate)}</span>
            <span className="learn-pill">{plan.settings.subjects.map(dailyPlanSubjectName).join(', ')}</span>
            <span className="learn-pill">Klasse {plan.settings.klasse}</span>
          </div>
          {plan.settings.examLabel && !/^Eigenes Datum$/i.test(plan.settings.examLabel) ? (
            <p className="dc-dplan-examline" data-dplan-exam-source>
              Datum aus Klausur: {plan.settings.examLabel}
            </p>
          ) : null}
          <div className="dc-dplan-sims" aria-label="Letzte Simulation je Fach" data-dplan-sims>
            {plan.subjectSummaries.map((subject) => (
              <span
                key={subject.key}
                className="dc-dplan-sim"
                data-dplan-last-sim={subject.key}
                data-dplan-last-grade={subject.lastSim?.grade || ''}
              >
                {subject.lastSim
                  ? `${subject.fach}: letzte Simulation Note ${subject.lastSim.grade} (${subject.lastSim.percent} %)`
                  : `${subject.fach}: noch keine Simulation`}
              </span>
            ))}
          </div>
          <div className="dc-dplan-note" role="note" data-dplan-note>
            <Info size={17} aria-hidden="true" />
            <p>
              Höchstens {DAILY_PLAN_MAX_MINUTES} Minuten pro Tag. Ein Tag ohne Aufgaben ist eine
              Pause. Neue Fehler und neue Simulationen ändern die restlichen Tage. Die Minuten sind
              geschätzt: {DAILY_PLAN_MINUTES_PER_TASK} Minuten pro Aufgabe.
            </p>
          </div>
          {plan.queueLeft > 0 ? (
            <div className="dc-dplan-note dc-dplan-overflow" role="status" data-dplan-overflow>
              <Info size={17} aria-hidden="true" />
              <p>
                Nicht alles passt bis zur Prüfung in den Plan. {plan.unplannedTasks}{' '}
                {plural(plan.unplannedTasks, 'Aufgabe', 'Aufgaben')} sind noch offen. Nimm ein
                Fach weniger, wähle ein späteres Datum oder übe zusätzlich.
              </p>
            </div>
          ) : null}
          <p className="dc-dplan-stats" data-dplan-stats>
            {plan.totalTasks} {plural(plan.totalTasks, 'Aufgabe', 'Aufgaben')} an{' '}
            {plan.days.filter((day) => day.status === 'open').length}{' '}
            {plural(plan.days.filter((day) => day.status === 'open').length, 'Tag', 'Tagen')} ·{' '}
            {plan.totalMinutes} Min. geplant · {plan.weakTopics.length}{' '}
            {plural(plan.weakTopics.length, 'schwaches Thema', 'schwache Themen')} · {plan.dueCount}{' '}
            {plural(plan.dueCount, 'fällige Wiederholung', 'fällige Wiederholungen')}
          </p>
          <p className="dc-dplan-keys" id="dc-dplan-keys" data-dplan-keys>
            Mit den Pfeiltasten wechselst du zwischen den offenen Tagen.
          </p>
          <ol
            className="dc-dplan-days"
            data-dplan-days
            aria-label="Lerntage bis zur Prüfung"
            aria-describedby="dc-dplan-keys"
            onKeyDown={handleDaysKeyDown}
          >
            {plan.days.map((day) => {
              if (day.status === 'done') {
                const info = day.doneInfo || { correct: 0, total: 0 };
                return (
                  <li
                    key={day.date}
                    className="dc-dplan-day is-done"
                    data-dplan-day={day.date}
                    data-dplan-status="done"
                    data-dplan-done="true"
                    data-dplan-minutes={day.minutes}
                  >
                    <div className="dc-dplan-day__head">
                      <strong>{formatDayLabel(day.date)}</strong>
                      <span className="dc-dplan-day__badges">
                        {day.isToday ? <span className="learn-pill">Heute</span> : null}
                        <span className="learn-pill dc-dplan-done-pill">
                          <CheckCircle2 size={14} aria-hidden="true" />
                          Erledigt
                        </span>
                      </span>
                    </div>
                    <p className="dc-dplan-day__done-line" data-dplan-done-line>
                      Abgehakt: {info.total} {plural(info.total, 'Aufgabe', 'Aufgaben')} ·{' '}
                      {info.correct} richtig
                    </p>
                    {day.entries.length ? (
                      <ul className="dc-dplan-done-entries">
                        {day.entries.map((entry, index) => (
                          <li key={`${day.date}-${entry.thema}-${index}`}>
                            <CheckCircle2 size={14} aria-hidden="true" />
                            <span>
                              {entry.fach} · {entry.thema} · {entry.count}{' '}
                              {plural(entry.count, 'Aufgabe', 'Aufgaben')} · {entry.minutes} Min.
                            </span>
                          </li>
                        ))}
                      </ul>
                    ) : null}
                  </li>
                );
              }
              if (day.status === 'pause') {
                return (
                  <li
                    key={day.date}
                    className="dc-dplan-day is-pause"
                    data-dplan-day={day.date}
                    data-dplan-status="pause"
                    data-dplan-pause="true"
                    data-dplan-review-only={day.reviewOnly ? 'true' : 'false'}
                  >
                    <div className="dc-dplan-day__head">
                      <strong>{formatDayLabel(day.date)}</strong>
                      <span className="dc-dplan-day__badges">
                        {day.isToday ? <span className="learn-pill">Heute</span> : null}
                        <span className="learn-pill">Pause</span>
                      </span>
                    </div>
                    <p className="dc-dplan-day__pause">
                      {day.isFinal
                        ? 'Pause vor der Prüfung. Keine neuen Themen.'
                        : 'Keine Aufgaben an diesem Tag. Gönn dir eine Pause.'}
                    </p>
                  </li>
                );
              }
              return (
                <li
                  key={day.date}
                  className="dc-dplan-day is-open"
                  data-dplan-day={day.date}
                  data-dplan-status="open"
                  data-dplan-minutes={day.minutes}
                  data-dplan-review-only={day.reviewOnly ? 'true' : 'false'}
                >
                  <button
                    type="button"
                    className="dc-dplan-day__card"
                    onClick={() => startDay(day)}
                    data-dplan-day-start={day.date}
                    aria-label={`Runde für ${formatDayLabel(day.date)} starten: ${day.tasks.length} Aufgaben, ${day.minutes} Minuten`}
                  >
                    <span className="dc-dplan-day__head">
                      <strong>{formatDayLabel(day.date)}</strong>
                      <span className="dc-dplan-day__badges">
                        {day.isToday ? <span className="learn-pill">Heute</span> : null}
                        {day.reviewOnly ? (
                          <span className="learn-pill">Nur Wiederholung</span>
                        ) : null}
                      </span>
                      <span className="dc-dplan-day__sum">
                        {day.tasks.length} {plural(day.tasks.length, 'Aufgabe', 'Aufgaben')} ·{' '}
                        {day.minutes} Min.
                      </span>
                    </span>
                    <span className="dc-dplan-entries">
                      {day.entries.map((entry, index) => (
                        <span
                          key={`${day.date}-${entry.thema}-${index}`}
                          className="dc-dplan-entry"
                          data-dplan-entry={`${day.date}-${index}`}
                          data-dplan-kind={entry.kind}
                          data-dplan-topic={entry.thema}
                        >
                          <span className={`dc-bank-tag tone-${exerciseSubjectTone(entry.subjectKey)}`}>
                            {entry.fach}
                          </span>
                          <span className="dc-dplan-entry__topic">{entry.thema}</span>
                          <span className="dc-dplan-entry__meta">
                            {entry.count} {plural(entry.count, 'Aufgabe', 'Aufgaben')} ·{' '}
                            {entry.minutes} Min.
                          </span>
                          <span className="learn-pill">{kindLabel(entry)}</span>
                        </span>
                      ))}
                    </span>
                    <span className="dc-dplan-day__cta">
                      <Play size={15} aria-hidden="true" />
                      Runde starten
                    </span>
                  </button>
                </li>
              );
            })}
          </ol>
        </>
      ) : null}

      {round ? (
        <Modal
          title={roundTitle}
          subtitle={roundSubtitle}
          onClose={requestCloseRound}
          onEscape={requestCloseRound}
          returnFocusSelector="[data-dplan-day-start]"
          size="lg"
        >
          {round.closeAsk ? (
            <div data-dplan-round-close-ask>
              <p className="confirm-text">
                Die Runde wird geschlossen. Deine Antworten werden nicht gespeichert. Der Tag
                bleibt offen.
              </p>
              <div className="modal__actions">
                <button
                  type="button"
                  className="btn btn--ghost"
                  ref={continueRef}
                  onClick={() =>
                    setRound((previous) =>
                      previous ? { ...previous, closeAsk: false } : previous,
                    )
                  }
                  data-dplan-round-continue
                >
                  Weiter üben
                </button>
                <button
                  type="button"
                  className="btn btn--danger"
                  onClick={closeRound}
                  data-dplan-round-discard
                >
                  Runde schließen
                </button>
              </div>
            </div>
          ) : round.result ? (
            <div
              className="dc-dplan-result"
              data-dplan-result
              tabIndex={-1}
              ref={resultRef}
              role="region"
              aria-label="Ergebnis der Lernplan-Runde"
            >
              <p className="dc-sr-only" role="status" aria-live="polite">
                Runde abgeschlossen: {round.result.correct} von {round.result.total} richtig.
              </p>
              <div className="dc-bank-result__score">
                <div className="dc-bank-result__ring" aria-hidden="true">
                  <strong>
                    {round.result.correct}/{round.result.total}
                  </strong>
                  <span>richtig</span>
                </div>
                <div>
                  <p className="dc-bank-result__lead">
                    {round.result.wrong === 0
                      ? 'Alles richtig. Der Tag ist abgehakt.'
                      : `${round.result.correct} von ${round.result.total} richtig. Schau dir die falschen Aufgaben unten an.`}
                  </p>
                  <p className="dc-bank-result__save" role="status" data-dplan-result-save>
                    {round.result.saved
                      ? `Ergebnis gespeichert.${
                          round.result.nextReviewDate
                            ? ` Nächste Wiederholung: ${formatExerciseDate(round.result.nextReviewDate)}.`
                            : ' Die Wiederholung ist eingeplant.'
                        }${round.result.wrong > 0 ? ' Falsche Antworten stehen im Fehlerheft.' : ''}`
                      : 'Ergebnis nicht gespeichert (Speicher nicht verfügbar).'}
                  </p>
                </div>
              </div>
              {round.result.results.some((item) => !item.correct) ? (
                <ul className="dc-dplan-result__list">
                  {round.result.results
                    .filter((item) => !item.correct)
                    .map((item) => (
                      <li key={item.id} data-dplan-result-row={item.id}>
                        <p className="dc-dplan-result__meta">
                          {item.fach} · {item.thema}
                        </p>
                        <p className="dc-dplan-result__question">{item.frage}</p>
                        <p className="dc-dplan-result__answer">
                          <b>Deine Antwort:</b>{' '}
                          {item.selectedIndex >= 0
                            ? `${letterFor(item.selectedIndex)}) ${item.selectedAnswer}`
                            : 'Keine Antwort'}
                        </p>
                        <p className="dc-dplan-result__answer">
                          <b>Richtig:</b> {letterFor(item.richtig)}) {item.correctAnswer}
                        </p>
                        <p className="dc-dplan-result__why">{item.erklaerung}</p>
                      </li>
                    ))}
                </ul>
              ) : null}
              <div className="dc-dplan-result__actions">
                {round.result.wrong > 0 && onNavigate ? (
                  <button
                    type="button"
                    className="btn btn--soft"
                    onClick={() => {
                      closeRound();
                      onNavigate('mistakes');
                    }}
                    data-dplan-result-mistakes
                  >
                    Zum Fehlerheft
                  </button>
                ) : null}
                <button
                  type="button"
                  className="btn btn--primary"
                  onClick={closeRound}
                  data-dplan-result-finish
                >
                  Fertig
                </button>
              </div>
            </div>
          ) : currentItem ? (
            <div className="dc-dplan-round" data-dplan-round>
              <div className="dc-bank-session__progress">
                <span data-dplan-round-progress>
                  Aufgabe {round.index + 1} von {round.items.length}
                </span>
                <progress
                  className="dc-bank-progress"
                  max={round.items.length}
                  value={round.index + (currentAnswered ? 1 : 0)}
                  aria-label={`Aufgabe ${round.index + 1} von ${round.items.length}`}
                />
              </div>
              <div className="dc-bank-session__meta">
                <span className={`dc-bank-tag tone-${exerciseSubjectTone(currentItem.fachKey)}`}>
                  {currentItem.fach}
                </span>
                <span>{currentItem.thema}</span>
                <span>{difficultyLabel(currentItem.schwierigkeit)}</span>
                <span>Klasse {currentItem.klasse}</span>
              </div>
              <p
                className="dc-bank-session__question"
                data-dplan-round-question
                tabIndex={-1}
                ref={questionRef}
                data-autofocus
              >
                {currentItem.frage}
              </p>
              <div className="dc-bank-options" role="group" aria-label="Antwortmöglichkeiten">
                {currentItem.antworten.map((answer, optionIndex) => {
                  const isPicked = currentSelected === optionIndex;
                  const isCorrectOption = currentAnswered && optionIndex === currentItem.richtig;
                  const isWrongPick =
                    currentAnswered && isPicked && optionIndex !== currentItem.richtig;
                  const stateClass = isCorrectOption
                    ? ' is-correct'
                    : isWrongPick
                      ? ' is-wrong'
                      : currentAnswered
                        ? ' is-muted'
                        : '';
                  return (
                    <button
                      key={optionIndex}
                      type="button"
                      className={`dc-bank-option${stateClass}`}
                      disabled={currentAnswered}
                      aria-pressed={isPicked}
                      onClick={() => selectOption(optionIndex)}
                      data-dplan-option={optionIndex}
                    >
                      <span className="dc-bank-option__letter" aria-hidden="true">
                        {letterFor(optionIndex)}
                      </span>
                      <span className="dc-bank-option__text">{answer}</span>
                      {isCorrectOption ? (
                        <CheckCircle2 size={18} aria-hidden="true" />
                      ) : isWrongPick ? (
                        <XCircle size={18} aria-hidden="true" />
                      ) : null}
                    </button>
                  );
                })}
              </div>
              {currentAnswered ? (
                <div
                  className={`dc-bank-feedback ${
                    currentSelected === currentItem.richtig ? 'is-correct' : 'is-wrong'
                  }`}
                  role="status"
                  aria-live="polite"
                  data-dplan-feedback
                  tabIndex={-1}
                  ref={feedbackRef}
                >
                  <div className="dc-bank-feedback__head">
                    {currentSelected === currentItem.richtig ? (
                      <CheckCircle2 size={19} aria-hidden="true" />
                    ) : (
                      <XCircle size={19} aria-hidden="true" />
                    )}
                    <strong>
                      {currentSelected === currentItem.richtig
                        ? 'Richtig!'
                        : 'Noch nicht richtig.'}
                    </strong>
                  </div>
                  {currentSelected !== currentItem.richtig ? (
                    <p className="dc-bank-feedback__right">
                      <b>Richtige Antwort:</b> {letterFor(currentItem.richtig)}){' '}
                      {currentItem.antworten[currentItem.richtig]}
                    </p>
                  ) : null}
                  <p className="dc-bank-feedback__why">{currentItem.erklaerung}</p>
                </div>
              ) : (
                <p className="learn-quiet dc-bank-hint">
                  Wähle eine Antwort. Danach siehst du die Lösung und die Erklärung.
                </p>
              )}
              <div className="dc-bank-session__actions">
                {currentAnswered ? (
                  <button
                    type="button"
                    className="btn btn--primary"
                    onClick={goNext}
                    data-dplan-round-next
                  >
                    {round.index === round.items.length - 1
                      ? 'Ergebnis ansehen'
                      : 'Nächste Aufgabe'}
                    <ArrowRight size={16} aria-hidden="true" />
                  </button>
                ) : null}
              </div>
            </div>
          ) : null}
        </Modal>
      ) : null}
    </section>
  );
}
