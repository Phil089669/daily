import { useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowLeft,
  ArrowRight,
  BookOpenCheck,
  CheckCircle2,
  Clock3,
  Flag,
  Info,
  ListChecks,
  Play,
  RotateCcw,
} from 'lucide-react';
import Modal from '../../src/components/Modal.jsx';
import { examFocusKey } from './publicRoundState.js';
import ConfirmDialog from '../../src/components/ConfirmDialog.jsx';
import { updateTrainerReviews } from '../../src/lib/trainer.js';
import { recordTrainerInStorage } from './mistakeBook.js';
import {
  EXERCISE_CLASSES,
  EXERCISE_CLASS_RANGE_TEXT,
  buildExerciseBank,
  defaultExerciseClass,
  difficultyLabel,
  formatExerciseDate,
  nextExerciseReviewDate,
} from './uebungen.js';
import {
  EXAM_DURATIONS,
  EXAM_SUBJECTS,
  applyExamAnswer,
  clearExamSession,
  createExamSession,
  examGradeKeyText,
  examPool,
  examResultWasSaved,
  examStageForClass,
  examTaskLimit,
  finishExamSession,
  formatExamTimer,
  gradeExamSession,
  loadExamSession,
  normalizeExamSession,
  remainingExamSeconds,
  saveExamSession,
  setExamIndex,
  toggleExamMark,
} from './pruefung.js';
import mathematik from '../../src/data/uebungen/mathematik.json';
import deutsch from '../../src/data/uebungen/deutsch.json';
import englisch from '../../src/data/uebungen/englisch.json';
import physik from '../../src/data/uebungen/physik.json';
import biologie from '../../src/data/uebungen/biologie.json';
import geschichte from '../../src/data/uebungen/geschichte.json';

const BANK = buildExerciseBank([mathematik, deutsch, englisch, physik, biologie, geschichte]);

function letterFor(index) {
  return String.fromCharCode(65 + index);
}

function plural(count, one, many) {
  return count === 1 ? one : many;
}

function readInitialExam() {
  if (typeof window === 'undefined') {
    return { session: null, result: null, modalOpen: false, restored: false };
  }
  const raw = loadExamSession();
  if (!raw) return { session: null, result: null, modalOpen: false, restored: false };
  const session = normalizeExamSession(raw, BANK);
  if (!session) {
    clearExamSession();
    return { session: null, result: null, modalOpen: false, restored: false };
  }
  if (session.finished) {
    const outcome = gradeExamSession(session, BANK, { now: session.finishedAt });
    let wasSaved = false;
    try {
      wasSaved = examResultWasSaved(session, window.localStorage);
    } catch {
      wasSaved = false;
    }
    return {
      session,
      result: { ...outcome, saved: wasSaved },
      modalOpen: true,
      restored: false,
    };
  }
  return { session, result: null, modalOpen: true, restored: true };
}

/**
 * R31: exam simulation inside the Prüfungstrainer. No new tab, no AI.
 * A running simulation lives in localStorage and continues after a reload.
 */
export default function PublicExamSim({ state, learning, mutate, today = '', onNavigate }) {
  const initialRef = useRef(null);
  if (initialRef.current === null) initialRef.current = readInitialExam();
  const [exam, setExam] = useState(initialRef.current);
  const [restored, setRestored] = useState(Boolean(initialRef.current.restored));
  const [nowMs, setNowMs] = useState(() => Date.now());
  const [form, setForm] = useState(() => ({
    fach: 'Mathematik',
    klasse: String(defaultExerciseClass(state)),
    minutes: '45',
  }));
  const [startError, setStartError] = useState('');
  const [confirmState, setConfirmState] = useState(null);
  const finishingRef = useRef(Boolean(initialRef.current.session?.finished));
  const questionRef = useRef(null);
  const resultRef = useRef(null);

  const session = exam.session;
  const result = exam.result;
  const modalOpen = exam.modalOpen;
  const reviews = Array.isArray(learning?.trainerReviews) ? learning.trainerReviews : [];
  const todayKey = /^\d{4}-\d{2}-\d{2}$/.test(today || '')
    ? today
    : new Date(nowMs).toISOString().slice(0, 10);

  const byId = useMemo(() => new Map(BANK.map((item) => [item.id, item])), []);
  const items = useMemo(
    () => (session ? session.taskIds.map((id) => byId.get(id)).filter(Boolean) : []),
    [session, byId],
  );
  const availableCount = examPool(BANK, {
    fach: form.fach,
    klasse: Number(form.klasse),
  }).length;
  const plannedCount = Math.min(examTaskLimit(Number(form.minutes)), availableCount);
  const stage = examStageForClass(Number(form.klasse));
  const resultStage = result ? examStageForClass(result.klasse) : null;
  const remaining = session && !session.finished ? remainingExamSeconds(session, nowMs) : 0;

  const nextReviewDate = useMemo(() => {
    if (!result) return '';
    const entries = Array.isArray(result.reviewEntries) ? result.reviewEntries : [];
    const nextReviews = updateTrainerReviews(reviews, entries, {
      today: todayKey,
      at: result.completedAt,
    });
    return nextExerciseReviewDate(nextReviews, entries);
  }, [result, reviews, todayKey]);

  useEffect(() => {
    if (!session || session.finished) return undefined;
    const tick = () => setNowMs(Date.now());
    tick();
    const timer = window.setInterval(tick, 500);
    const onVisible = () => tick();
    document.addEventListener('visibilitychange', onVisible);
    window.addEventListener('focus', onVisible);
    return () => {
      window.clearInterval(timer);
      document.removeEventListener('visibilitychange', onVisible);
      window.removeEventListener('focus', onVisible);
    };
  }, [session?.id, session?.finished]);

  useEffect(() => {
    if (!exam.session || exam.session.finished) return;
    if (remainingExamSeconds(exam.session, nowMs) > 0) return;
    commitExam(exam.session, 'time');
  }, [exam.session, nowMs]);

  function updateRunning(updater) {
    if (!session || session.finished) return;
    const next = updater(session);
    if (!next || next === session) return;
    saveExamSession(next);
    setExam((previous) => ({ ...previous, session: next }));
  }

  function startExam() {
    const next = createExamSession({
      bank: BANK,
      fach: form.fach,
      klasse: Number(form.klasse),
      minutes: Number(form.minutes),
      now: Date.now(),
    });
    if (!next) {
      setStartError('Für diese Auswahl gibt es keine Aufgaben. Wähle ein anderes Fach oder eine andere Klasse.');
      return;
    }
    setStartError('');
    setConfirmState(null);
    finishingRef.current = false;
    saveExamSession(next);
    setExam({ session: next, result: null, modalOpen: true, restored: false });
    setRestored(false);
    setNowMs(Date.now());
  }

  function commitExam(sessionArg, reason) {
    if (!sessionArg || sessionArg.finished || finishingRef.current) return;
    finishingRef.current = true;
    const finished = finishExamSession(sessionArg, { now: Date.now(), reason });
    if (!finished.finished) {
      finishingRef.current = false;
      return;
    }
    const outcome = gradeExamSession(finished, BANK, { now: finished.finishedAt });
    saveExamSession(finished);
    setConfirmState(null);
    let saved = typeof mutate === 'function';
    const canSave = saved;
    const day = /^\d{4}-\d{2}-\d{2}$/.test(today || '') ? today : outcome.dayKey;
    if (canSave) {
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
                today: day,
                at: outcome.completedAt,
              }),
            },
          };
        });
      } catch {
        saved = false;
        // The result still shows when storage is unavailable.
      }
      try {
        for (const attempt of outcome.attempts) {
          recordTrainerInStorage(attempt, { subjectName: attempt.subjectName });
        }
      } catch {
        // Storage can be blocked; the result still shows on screen.
      }
    }
    setExam((previous) => ({
      ...previous,
      session: finished,
      result: { ...outcome, saved },
      modalOpen: true,
    }));
    setRestored(false);
    setNowMs(Date.now());
  }

  function requestSubmit() {
    if (!session || session.finished) return;
    const unanswered = session.taskIds.filter((id) => !(id in session.answers)).length;
    const message =
      unanswered > 0
        ? `${unanswered} ${plural(unanswered, 'Aufgabe ist', 'Aufgaben sind')} noch unbeantwortet. Nach dem Abgeben siehst du Punkte, Note und Lösungen. Deine Antworten kannst du dann nicht mehr ändern.`
        : 'Nach dem Abgeben siehst du Punkte, Note und Lösungen. Deine Antworten kannst du dann nicht mehr ändern.';
    setConfirmState({
      title: 'Simulation abgeben?',
      message,
      confirmLabel: 'Abgeben',
      onConfirm: () => {
        setConfirmState(null);
        commitExam(session, 'manual');
      },
    });
  }

  function closeResult() {
    clearExamSession();
    finishingRef.current = false;
    setConfirmState(null);
    setExam({ session: null, result: null, modalOpen: false, restored: false });
    setRestored(false);
    setNowMs(Date.now());
  }

  function requestCloseRunning() {
    const closeModal = () => {
      setConfirmState(null);
      setExam((previous) =>
        previous.session?.finished
          ? { ...previous, modalOpen: true }
          : { ...previous, modalOpen: false },
      );
    };
    setConfirmState({
      title: 'Simulation schließen?',
      message:
        'Die Zeit läuft weiter. Über „Fortsetzen“ kommst du zurück. Abgeben kannst du nur in der Simulation.',
      confirmLabel: 'Schließen',
      onConfirm: closeModal,
    });
  }

  function requestCloseModal() {
    if (result) closeResult();
    else requestCloseRunning();
  }

  function discardRunning() {
    const discard = () => {
      setConfirmState(null);
      if (finishingRef.current) return;
      clearExamSession();
      finishingRef.current = false;
      setExam({ session: null, result: null, modalOpen: false, restored: false });
      setRestored(false);
      setNowMs(Date.now());
    };
    setConfirmState({
      title: 'Simulation abbrechen?',
      message: 'Die laufende Simulation wird gelöscht. Deine Antworten werden nicht gespeichert.',
      confirmLabel: 'Simulation abbrechen',
      onConfirm: discard,
    });
  }

  function goToMistakes() {
    setConfirmState(null);
    clearExamSession();
    finishingRef.current = false;
    setExam({ session: null, result: null, modalOpen: false, restored: false });
    setRestored(false);
    onNavigate?.('mistakes');
  }

  const focusKey = examFocusKey(session, result);
  useEffect(() => {
    if (!modalOpen || !session) return undefined;
    const frame = window.requestAnimationFrame(() => {
      if (result) resultRef.current?.focus({ preventScroll: true });
      else if (!session.finished) questionRef.current?.focus({ preventScroll: true });
    });
    return () => window.cancelAnimationFrame(frame);
  }, [modalOpen, focusKey]);

  function hideRunning() {
    setExam((previous) =>
      previous.session?.finished ? previous : { ...previous, modalOpen: false },
    );
  }

  function handleRunKeyDown(event) {
    if (event.defaultPrevented || event.altKey || event.ctrlKey || event.metaKey) return;
    if (!session || session.finished || confirmState) return;
    const target = event.target;
    if (
      target &&
      typeof target.closest === 'function' &&
      target.closest('input, textarea, select, [contenteditable="true"]')
    ) {
      return;
    }
    if (event.key === 'ArrowRight') {
      if (session.index >= session.taskIds.length - 1) return;
      event.preventDefault();
      updateRunning((current) => setExamIndex(current, current.index + 1));
    } else if (event.key === 'ArrowLeft') {
      if (session.index <= 0) return;
      event.preventDefault();
      updateRunning((current) => setExamIndex(current, current.index - 1));
    }
  }

  const currentItem = session && !session.finished ? items[session.index] || null : null;
  const currentSelected = currentItem ? session.answers[currentItem.id] : undefined;
  const answeredCount = session
    ? session.taskIds.filter((id) => Number.isInteger(session.answers[id])).length
    : 0;
  const markedCount = session && Array.isArray(session.marked) ? session.marked.length : 0;
  const unanswered = session ? session.taskIds.length - answeredCount : 0;
  const isMarked = Boolean(currentItem && session?.marked?.includes(currentItem.id));
  const modalTitle = result
    ? 'Simulation abgeschlossen'
    : session
      ? `${session.fach} · Klasse ${session.klasse}`
      : '';
  const modalSubtitle = result
    ? result.autoSubmitted
      ? 'Zeit abgelaufen – automatisch abgegeben'
      : `${result.fach} · Klasse ${result.klasse} · ${result.minutes} Minuten`
    : session
      ? `${session.minutes} Minuten · ${session.taskIds.length} Aufgaben · ${formatExamTimer(remaining)}`
      : '';
  const saveNote = result
    ? result.saved === false
      ? 'Ergebnis nicht gespeichert (Speicher nicht verfügbar).'
      : `Ergebnis gespeichert.${
          nextReviewDate
            ? ` Nächste Wiederholung: ${formatExerciseDate(nextReviewDate)}.`
            : ' Die Wiederholung ist eingeplant.'
        }${result.wrongAnswered > 0 ? ' Falsche Antworten stehen im Fehlerheft.' : ''}${
          result.openCount > 0 ? ' Nicht beantwortete Aufgaben stehen nicht im Fehlerheft.' : ''
        }`
    : '';

  return (
    <section
      className="glass panel-pad dc-exam"
      aria-labelledby="exam-sim-title"
      data-exam-sim
    >
      <div className="dc-exam__head">
        <div>
          <p className="dc-bank__eyebrow">
            <BookOpenCheck size={16} aria-hidden="true" />
            Prüfungs-Simulation · {EXERCISE_CLASS_RANGE_TEXT}
          </p>
          <h2 id="exam-sim-title" className="learn-section-title">
            Prüfung simulieren – wie im Ernstfall
          </h2>
          <p className="learn-quiet">
            Wähle Fach, Klasse und Zeit. Die Aufgaben kommen nacheinander, der Timer läuft
            rückwärts. Du kannst vor- und zurückblättern und Fragen markieren. Lösungen und
            Erklärungen siehst du erst nach dem Abgeben.
          </p>
        </div>
      </div>

      <div className="dc-exam-honesty" data-exam-honesty>
        <Info size={17} aria-hidden="true" />
        <p>
          Die Note am Ende ist eine Übungsnote auf genau diese Aufgaben. Sie sagt nichts über
          deine Abschlussprüfung voraus. Bei 0:00 wird automatisch abgegeben. Eine laufende
          Simulation bleibt nach einem Neuladen erhalten und läuft offline weiter.
        </p>
      </div>

      {!session ? (
        <form
          className="dc-exam-form"
          onSubmit={(event) => {
            event.preventDefault();
            startExam();
          }}
          noValidate
          data-exam-form
        >
          <div className="dc-exam-fields">
            <label className="dc-exam-field" htmlFor="dc-exam-fach">
              <span>Fach</span>
              <select
                id="dc-exam-fach"
                value={form.fach}
                onChange={(event) => {
                  setForm((previous) => ({ ...previous, fach: event.target.value }));
                  setStartError('');
                }}
                data-exam-fach
              >
                {EXAM_SUBJECTS.map((subject) => (
                  <option key={subject.key} value={subject.fach}>
                    {subject.fach}
                  </option>
                ))}
              </select>
            </label>
            <label className="dc-exam-field" htmlFor="dc-exam-klasse">
              <span>Klasse</span>
              <select
                id="dc-exam-klasse"
                value={form.klasse}
                onChange={(event) => {
                  setForm((previous) => ({ ...previous, klasse: event.target.value }));
                  setStartError('');
                }}
                data-exam-klasse
              >
                {EXERCISE_CLASSES.map((entry) => (
                  <option key={entry} value={String(entry)}>
                    Klasse {entry}
                  </option>
                ))}
              </select>
            </label>
            <label className="dc-exam-field" htmlFor="dc-exam-zeit">
              <span>Zeit</span>
              <select
                id="dc-exam-zeit"
                value={form.minutes}
                onChange={(event) => {
                  setForm((previous) => ({ ...previous, minutes: event.target.value }));
                  setStartError('');
                }}
                data-exam-zeit
              >
                {EXAM_DURATIONS.map((minutes) => (
                  <option key={minutes} value={String(minutes)}>
                    {minutes} Minuten
                  </option>
                ))}
              </select>
            </label>
          </div>
          <p className="learn-quiet" data-exam-stage>
            <strong>Prüfungsniveau:</strong> {stage?.label}
            {stage?.key === 'oberstufe' ? ' · Aufgaben aus den Klassen 11 bis 13' : ''}
          </p>
          <div className="dc-exam-form__foot">
            <p className="dc-exam-pool" role="status" data-exam-pool-info>
              {availableCount} {plural(availableCount, 'Aufgabe', 'Aufgaben')} verfügbar · diese
              Simulation nutzt {plannedCount} {plural(plannedCount, 'Aufgabe', 'Aufgaben')}.
            </p>
            <button
              type="submit"
              className="btn btn--primary"
              data-exam-start
            >
              <Play size={16} aria-hidden="true" />
              Simulation starten
            </button>
          </div>
          {startError ? (
            <p className="form-error" role="alert" data-exam-error>
              {startError}
            </p>
          ) : null}
        </form>
      ) : session.finished ? null : !modalOpen ? (
        <div className="dc-exam-resume" data-exam-resume-panel>
          <div className="dc-exam-resume__text">
            <p className="dc-bank__eyebrow">
              <Clock3 size={15} aria-hidden="true" />
              Laufende Simulation
            </p>
            <strong>
              {session.fach} · Klasse {session.klasse} · {session.taskIds.length} Aufgaben
            </strong>
            <p className="learn-quiet">
              Die Zeit läuft weiter. Öffne die Simulation, um weiterzumachen oder abzugeben.
            </p>
          </div>
          <div className="dc-exam-resume__time">
            <span>Restzeit</span>
            <b data-exam-resume-timer>{formatExamTimer(remaining)}</b>
          </div>
          <div className="dc-exam-resume__actions">
            <button
              type="button"
              className="btn btn--primary"
              onClick={() => {
                setNowMs(Date.now());
                setExam((previous) => ({ ...previous, modalOpen: true }));
              }}
              data-exam-resume
            >
              <Play size={16} aria-hidden="true" />
              Fortsetzen
            </button>
            <button
              type="button"
              className="btn btn--ghost"
              onClick={discardRunning}
              data-exam-discard
            >
              <RotateCcw size={15} aria-hidden="true" />
              Abbrechen
            </button>
          </div>
        </div>
      ) : null}

      {modalOpen && session ? (
        <Modal
          title={modalTitle}
          subtitle={modalSubtitle}
          onClose={requestCloseModal}
          onEscape={result ? closeResult : hideRunning}
          returnFocusSelector={result ? '[data-exam-start]' : '[data-exam-resume]'}
        >
          {result ? (
            <div
              className="dc-exam-result"
              data-exam-result
              tabIndex={-1}
              ref={resultRef}
              role="region"
              aria-label="Ergebnis der Simulation"
            >
              <p className="dc-sr-only" role="status" aria-live="polite">
                {result.autoSubmitted ? 'Zeit abgelaufen. Simulation automatisch abgegeben. ' : ''}
                Simulation abgeschlossen: {result.points} von {result.maxPoints} Punkten,
                Übungsnote {result.grade}.
              </p>
              {result.autoSubmitted ? (
                <p className="dc-exam-autonote" role="status" data-exam-auto-note>
                  <Clock3 size={18} aria-hidden="true" />
                  Die Zeit ist abgelaufen. Die Simulation wurde automatisch abgegeben.
                </p>
              ) : null}
              <p className="dc-exam-result__honesty" data-exam-result-note>
                <Info size={16} aria-hidden="true" />
                Übungsnote auf genau diese Aufgaben. Das ist keine Vorhersage für deine{' '}
                {resultStage?.key === 'oberstufe'
                  ? 'Prüfungen in der Oberstufe.'
                  : 'Abschlussprüfung.'}
              </p>
              <div className="dc-exam-result__score">
                <div className="dc-exam-result__ring" aria-hidden="true">
                  <strong>
                    {result.points}/{result.maxPoints}
                  </strong>
                  <span>Punkte</span>
                </div>
                <div className="dc-exam-result__main">
                  <p className="dc-exam-result__lead">
                    <strong>
                      {result.points} von {result.maxPoints} Punkten
                    </strong>{' '}
                    · {result.percent} % richtig
                  </p>
                  <p className="dc-exam-result__grade">
                    <span className="dc-exam-grade" data-exam-grade>
                      Übungsnote {result.grade}
                    </span>
                    <span className="dc-exam-grade__label">auf diese Aufgaben</span>
                  </p>
                  <p className="dc-exam-result__time" data-exam-time-per-task>
                    Zeit: {formatExamTimer(result.timeUsedSeconds)} insgesamt · Ø{' '}
                    {formatExamTimer(result.timePerTaskSeconds)} pro Aufgabe
                  </p>
                  <p className="dc-exam-result__key" data-exam-grade-key>
                    Punkteschlüssel: {examGradeKeyText()}.
                  </p>
                </div>
              </div>

              <div className="dc-exam-topics" data-exam-topics>
                <h3>Themen im Überblick</h3>
                <p className="dc-exam-topics__hint">
                  Ein Thema sitzt ab 67 % der Aufgaben in diesem Thema.
                </p>
                <ul>
                  {result.topicStats.map((stats) => (
                    <li
                      key={stats.thema}
                      className={stats.strong ? 'is-strong' : 'is-weak'}
                      data-exam-topic={stats.thema}
                    >
                      <div>
                        <strong>{stats.thema}</strong>
                        <span>
                          {stats.correct} von {stats.total} richtig · {stats.pct} %
                        </span>
                      </div>
                      <span className="dc-exam-topic__badge">
                        {stats.strong ? 'sitzt' : 'sitzt noch nicht'}
                      </span>
                    </li>
                  ))}
                </ul>
              </div>

              {result.wrong > 0 ? (
                <div className="dc-exam-wrong" data-exam-wrong>
                                      <h3>Falsche oder offene Aufgaben ({result.wrong})</h3>
                  <ul>
                    {result.results
                      .filter((item) => !item.correct)
                      .map((item) => (
                        <li key={item.id} data-exam-wrong-row={item.id}>
                          <p className="dc-exam-result__meta">
                            {item.thema} · {difficultyLabel(item.schwierigkeit)} · Klasse{' '}
                            {item.klasse}
                          </p>
                          <p className="dc-exam-result__question">{item.frage}</p>
                          <p className="dc-exam-result__answer">
                            <b>Deine Antwort:</b>{' '}
                            {item.selectedIndex >= 0
                              ? `${letterFor(item.selectedIndex)}) ${item.selectedAnswer}`
                              : 'Keine Antwort'}
                          </p>
                          <p className="dc-exam-result__answer">
                            <b>Richtig:</b> {letterFor(item.richtig)}) {item.correctAnswer}
                          </p>
                          <p className="dc-exam-result__why">{item.erklaerung}</p>
                        </li>
                      ))}
                  </ul>
                </div>
              ) : (
                <p className="dc-exam-allright" data-exam-allright>
                  <CheckCircle2 size={18} aria-hidden="true" />
                  Alle Aufgaben richtig beantwortet.
                </p>
              )}

              <details className="dc-exam-correct" data-exam-correct>
                <summary>
                  <ListChecks size={16} aria-hidden="true" />
                  Richtige Aufgaben ansehen ({result.correct})
                </summary>
                <ul>
                  {result.results
                    .filter((item) => item.correct)
                    .map((item) => (
                      <li key={item.id}>
                        <div>
                          <p className="dc-exam-result__meta">
                            {item.thema} · {difficultyLabel(item.schwierigkeit)}
                          </p>
                          <p className="dc-exam-result__question">{item.frage}</p>
                        </div>
                        <span className="dc-exam-correct__check">
                          <CheckCircle2 size={16} aria-hidden="true" />
                          Richtig
                        </span>
                      </li>
                    ))}
                </ul>
              </details>

              <p className="dc-exam-save" role="status" data-exam-save-note>
                {saveNote}
              </p>
              <div className="dc-exam-result__actions">
                {result.wrongAnswered > 0 && onNavigate ? (
                  <button
                    type="button"
                    className="btn btn--soft"
                    onClick={goToMistakes}
                    data-exam-to-mistakes
                  >
                    Zum Fehlerheft
                  </button>
                ) : null}
                <button
                  type="button"
                  className="btn btn--primary"
                  onClick={closeResult}
                  data-exam-finish
                >
                  Fertig
                </button>
              </div>
            </div>
          ) : currentItem ? (
            <div className="dc-exam-run" data-exam-run onKeyDown={handleRunKeyDown}>
              {restored ? (
                <p className="dc-exam-restored" role="status" data-exam-restored>
                  Diese Simulation wurde nach dem Neuladen fortgesetzt. Die Zeit läuft weiter.
                </p>
              ) : null}
              <div className="dc-exam-bar">
                <div
                  className={`dc-exam-timer${remaining <= 300 ? ' is-low' : ''}`}
                  role="timer"
                  aria-label={`Verbleibende Zeit: ${formatExamTimer(remaining)}`}
                  data-exam-timer
                >
                  <Clock3 size={18} aria-hidden="true" />
                  <span>{formatExamTimer(remaining)}</span>
                </div>
                <p className="dc-exam-status" data-exam-progress>
                  Beantwortet: <strong>{answeredCount}</strong> von {session.taskIds.length} ·
                  Markiert: {markedCount}
                </p>
              </div>
              <progress
                className="dc-bank-progress"
                max={session.taskIds.length}
                value={answeredCount}
                aria-label={`${answeredCount} von ${session.taskIds.length} Aufgaben beantwortet`}
              />
              <div className="dc-exam-palette" role="group" aria-label="Fragenübersicht">
                {items.map((task, itemIndex) => {
                  const isAnswered = Number.isInteger(session.answers[task.id]);
                  const isTaskMarked = session.marked.includes(task.id);
                  const stateClass = [
                    itemIndex === session.index ? ' is-current' : '',
                    isAnswered ? ' is-answered' : '',
                    isTaskMarked ? ' is-marked' : '',
                  ].join('');
                  return (
                    <button
                      key={task.id}
                      type="button"
                      className={`dc-exam-palette__btn${stateClass}`}
                      onClick={() =>
                        updateRunning((current) => setExamIndex(current, itemIndex))
                      }
                      data-exam-nav={itemIndex}
                      aria-current={itemIndex === session.index ? 'step' : undefined}
                      aria-label={`Aufgabe ${itemIndex + 1}${isAnswered ? ', beantwortet' : ', offen'}${
                        isTaskMarked ? ', markiert' : ''
                      }`}
                    >
                      {itemIndex + 1}
                      {isTaskMarked ? <Flag size={11} aria-hidden="true" /> : null}
                    </button>
                  );
                })}
              </div>
              <div className="dc-exam-qhead">
                <p className="dc-bank-preview__meta">
                  <span className="dc-exam-tag">Frage {session.index + 1}</span>
                  <span>{currentItem.fach}</span>
                  <span>{currentItem.thema}</span>
                  <span>{difficultyLabel(currentItem.schwierigkeit)}</span>
                  <span>Klasse {currentItem.klasse}</span>
                </p>
              </div>
              <p
                className="dc-exam-question"
                data-exam-question
                tabIndex={-1}
                ref={questionRef}
                data-autofocus
              >
                {currentItem.frage}
              </p>
              <div className="dc-exam-options" role="group" aria-label="Antwortmöglichkeiten">
                {currentItem.antworten.map((answer, optionIndex) => {
                  const selected = currentSelected === optionIndex;
                  return (
                    <button
                      key={optionIndex}
                      type="button"
                      className={`dc-exam-option${selected ? ' is-selected' : ''}`}
                      aria-pressed={selected}
                      onClick={() =>
                        updateRunning((current) =>
                          applyExamAnswer(current, currentItem.id, optionIndex),
                        )
                      }
                      data-exam-option={optionIndex}
                    >
                      <span className="dc-exam-option__letter" aria-hidden="true">
                        {letterFor(optionIndex)}
                      </span>
                      <span className="dc-exam-option__text">{answer}</span>
                      {selected ? <CheckCircle2 size={18} aria-hidden="true" /> : null}
                    </button>
                  );
                })}
              </div>
              <div className="dc-exam-tools">
                <button
                  type="button"
                  className={`btn btn--soft btn--sm dc-exam-mark${isMarked ? ' is-marked' : ''}`}
                  aria-pressed={isMarked}
                  onClick={() =>
                    updateRunning((current) => toggleExamMark(current, currentItem.id))
                  }
                  data-exam-mark
                >
                  <Flag size={15} aria-hidden="true" />
                  {isMarked ? 'Markiert' : 'Frage markieren'}
                </button>
                <p className="dc-exam-rule">
                  <Info size={15} aria-hidden="true" />
                  Keine Lösung und keine Erklärung während der Simulation.
                </p>
              </div>
              <div className="dc-exam-nav">
                <button
                  type="button"
                  className="btn btn--soft"
                  disabled={session.index === 0}
                  onClick={() =>
                    updateRunning((current) => setExamIndex(current, current.index - 1))
                  }
                  data-exam-prev
                  aria-keyshortcuts="ArrowLeft"
                >
                  <ArrowLeft size={16} aria-hidden="true" />
                  Zurück
                </button>
                <span className="dc-exam-nav__count">
                  Frage {session.index + 1} von {session.taskIds.length}
                  <small className="dc-exam-keys">Pfeiltasten ← → blättern</small>
                </span>
                <button
                  type="button"
                  className="btn btn--soft"
                  disabled={session.index === session.taskIds.length - 1}
                  onClick={() =>
                    updateRunning((current) => setExamIndex(current, current.index + 1))
                  }
                  data-exam-next
                  aria-keyshortcuts="ArrowRight"
                >
                  Weiter
                  <ArrowRight size={16} aria-hidden="true" />
                </button>
              </div>
              <div className="dc-exam-submitbar">
                <p className="dc-exam-submitnote" data-exam-unanswered>
                  {unanswered > 0
                    ? `Noch ${unanswered} ${plural(unanswered, 'Aufgabe', 'Aufgaben')} unbeantwortet.`
                    : 'Alle Aufgaben beantwortet.'}{' '}
                  Automatische Abgabe bei 0:00.
                </p>
                <button
                  type="button"
                  className="btn btn--primary"
                  onClick={requestSubmit}
                  data-exam-submit
                >
                  <CheckCircle2 size={16} aria-hidden="true" />
                  Abgeben
                </button>
              </div>
            </div>
          ) : (
            <p className="learn-quiet" data-exam-missing>
              Die gespeicherte Simulation konnte nicht geladen werden.
            </p>
          )}
        </Modal>
      ) : null}
      {confirmState ? (
        <ConfirmDialog
          title={confirmState.title}
          message={confirmState.message}
          confirmLabel={confirmState.confirmLabel}
          onConfirm={confirmState.onConfirm}
          onCancel={() => setConfirmState(null)}
        />
      ) : null}
    </section>
  );
}
