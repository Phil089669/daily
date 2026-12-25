import './css/examSimulation.css';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import {
  ArrowLeft,
  ArrowRight,
  BookOpen,
  CheckCircle2,
  Clock,
  GraduationCap,
  ListChecks,
  Play,
  RotateCcw,
  ShieldCheck,
  Timer,
  TriangleAlert,
  XCircle,
} from 'lucide-react';
import { GRADE_SCALE, formatPointNumber } from '../../src/lib/grades.js';
import { normalizeLearning } from '../../src/lib/learning.js';
import {
  SIMULATION_DEFAULT_DURATION,
  SIMULATION_MAX_DURATION,
  SIMULATION_MIN_DURATION,
  applySimulationAttempt,
  buildSimulationPool,
  clearActiveSimulation,
  clearPendingSimulation,
  createSimulationSession,
  filterSimulationTasks,
  formatSimulationClock,
  gradeSimulationSession,
  loadActiveSimulation,
  loadPendingSimulation,
  orderSimulationTasks,
  saveActiveSimulation,
  savePendingSimulation,
  setSimulationAnswer,
  shouldAutoSubmitSimulation,
  simulationAnswerCount,
  simulationClock,
  simulationDefaultTaskCount,
  simulationPointOptions,
  simulationResultSaved,
  simulationResultSummary,
  switchSimulationTask,
  validateSimulationSetup,
} from './examSimulation.js';
import { countWrongAttemptTasks, recordSimulationInStorage } from './mistakeBook.js';

function plural(count, one, many) {
  return count === 1 ? one : many;
}

export default function ExamSimulation({
  state,
  mutate,
  navigate,
  onPracticeTopic,
  selectedModules = [],
}) {
  const rawLearning = state?.learning || {};
  const learning = useMemo(() => normalizeLearning(rawLearning), [rawLearning]);
  const [boot] = useState(() => {
    const active = loadActiveSimulation();
    const pending = active ? null : loadPendingSimulation();
    return { active, pending };
  });
  const [session, setSession] = useState(boot.active);
  const [result, setResult] = useState(boot.pending?.attempt || null);
  const [resultReason, setResultReason] = useState(boot.pending?.submittedBecause || 'manual');
  const [restored, setRestored] = useState(Boolean(boot.active));
  const [nowMs, setNowMs] = useState(() => Date.now());
  const [savedFlag, setSavedFlag] = useState(false);
  const [confirmSave, setConfirmSave] = useState(false);
  const [submitConfirm, setSubmitConfirm] = useState(false);
  const [leaveConfirm, setLeaveConfirm] = useState(false);
  const [formError, setFormError] = useState('');

  const [subjectId, setSubjectId] = useState('');
  const [topic, setTopic] = useState('all');
  const [mode, setMode] = useState('count');
  const [taskCountInput, setTaskCountInput] = useState('');
  const [pointsChoice, setPointsChoice] = useState('');
  const [durationInput, setDurationInput] = useState(String(SIMULATION_DEFAULT_DURATION));

  const dialogRef = useRef(null);
  const stayRef = useRef(null);
  const submitCancelRef = useRef(null);
  const startRef = useRef(null);
  const answerRef = useRef(null);
  const savedRef = useRef(null);
  const saveButtonRef = useRef(null);
  const saveConfirmRef = useRef(null);
  const leaveReturnRef = useRef(null);
  const submitReturnRef = useRef(null);
  const saveReturnRef = useRef(null);
  const leaveButtonRef = useRef(null);
  const submitButtonRef = useRef(null);
  const pendingDialogFocusRef = useRef('');
  const overlayOpen = Boolean(session || result);
  const sessionId = session?.id || '';

  const captureFocusTarget = (fallbackRef) => {
    const active = document.activeElement;
    if (
      active instanceof HTMLElement &&
      active !== dialogRef.current &&
      dialogRef.current?.contains(active)
    ) {
      return active;
    }
    return fallbackRef?.current || null;
  };
  const restoreFocusTarget = (target, fallbackRef) => {
    const focusTarget = () => {
      const candidate =
        target && target.isConnected && target.getClientRects().length > 0
          ? target
          : fallbackRef?.current;
      if (candidate && candidate.isConnected && candidate.getClientRects().length > 0) {
        candidate.focus({ preventScroll: true });
      }
    };
    window.requestAnimationFrame(focusTarget);
    // Fallback for WebKit tabs where requestAnimationFrame is delayed.
    window.setTimeout(focusTarget, 70);
  };
  const openLeaveConfirm = (fromButton = false) => {
    // WebKit does not focus buttons on mouse click, so the trigger is passed
    // explicitly for button clicks and captured from focus for Escape.
    leaveReturnRef.current = fromButton
      ? leaveButtonRef.current
      : captureFocusTarget(answerRef);
    setSubmitConfirm(false);
    setLeaveConfirm(true);
  };
  const cancelLeaveConfirm = () => {
    const target = leaveReturnRef.current;
    // The running screen (and its buttons) remount after the confirmation
    // closes, so focus the fresh element by ref instead of the old node.
    pendingDialogFocusRef.current = target?.hasAttribute?.('data-exam-sim-leave')
      ? 'leave'
      : 'answer';
    setLeaveConfirm(false);
  };
  const openSubmitConfirm = () => {
    submitReturnRef.current = submitButtonRef.current || captureFocusTarget(answerRef);
    setLeaveConfirm(false);
    setSubmitConfirm(true);
  };
  const cancelSubmitConfirm = () => {
    const target = submitReturnRef.current;
    pendingDialogFocusRef.current = target?.hasAttribute?.('data-exam-sim-submit')
      ? 'submit'
      : 'answer';
    setSubmitConfirm(false);
  };
  const openSaveConfirm = () => {
    saveReturnRef.current = saveButtonRef.current;
    setConfirmSave(true);
  };
  const cancelSaveConfirm = () => {
    setConfirmSave(false);
    restoreFocusTarget(saveButtonRef.current, saveButtonRef);
  };

  const subjects = learning.subjects || [];
  const pools = useMemo(() => {
    const map = {};
    for (const subject of learning.subjects || []) {
      map[subject.id] = buildSimulationPool(rawLearning, subject.id);
    }
    return map;
  }, [learning, rawLearning]);
  const availableSubjectIds = subjects
    .filter((subject) => (pools[subject.id]?.tasks.length || 0) > 0)
    .map((subject) => subject.id);
  const effectiveSubjectId =
    subjectId || availableSubjectIds[0] || subjects[0]?.id || '';
  const pool = pools[effectiveSubjectId] || { subject: null, tasks: [], topics: [], totalPoints: 0 };
  const effectiveTopic =
    topic === 'all' || pool.topics.some((entry) => entry.title === topic) ? topic : 'all';
  const filteredTasks = useMemo(
    () => orderSimulationTasks(filterSimulationTasks(pool.tasks, effectiveTopic)),
    [pool.tasks, effectiveTopic],
  );
  const pointOptions = useMemo(() => simulationPointOptions(filteredTasks), [filteredTasks]);
  const defaultTaskCount = simulationDefaultTaskCount(filteredTasks.length);
  const effectiveTaskCount = taskCountInput !== '' ? taskCountInput : String(defaultTaskCount);
  const effectivePointsChoice = pointOptions.some(
    (option) => String(option.points) === String(pointsChoice),
  )
    ? pointsChoice
    : String(pointOptions[Math.min(2, pointOptions.length - 1)]?.points ?? '');
  const preview = useMemo(
    () =>
      validateSimulationSetup({
        learning: rawLearning,
        subjectId: effectiveSubjectId,
        topic: effectiveTopic,
        mode,
        taskCount: effectiveTaskCount,
        targetPoints: effectivePointsChoice,
        durationMinutes: durationInput,
      }),
    [
      rawLearning,
      effectiveSubjectId,
      effectiveTopic,
      mode,
      effectiveTaskCount,
      effectivePointsChoice,
      durationInput,
    ],
  );

  const finishSimulation = useCallback((current, reason = 'manual') => {
    if (!current || current.phase !== 'running') return;
    const now = Date.now();
    const attempt = gradeSimulationSession(current, {
      nowMs: now,
      completedAt: new Date(now).toISOString(),
      submittedBecause: reason,
    });
    if (!attempt) return;
    recordSimulationInStorage(attempt);
    clearActiveSimulation();
    savePendingSimulation({ attempt, submittedBecause: attempt.submittedBecause });
    setNowMs(now);
    setSession(null);
    setResult(attempt);
    setResultReason(attempt.submittedBecause);
    setSavedFlag(false);
    setConfirmSave(false);
    setSubmitConfirm(false);
    setLeaveConfirm(false);
    setRestored(false);
  }, []);

  // The running session is written on every change so an accidental reload
  // keeps all answers, the current task, the clock and the time per task.
  useEffect(() => {
    if (session) saveActiveSimulation(session);
  }, [session]);

  useEffect(() => {
    if (!session) return undefined;
    setNowMs(Date.now());
    const interval = window.setInterval(() => setNowMs(Date.now()), 500);
    return () => window.clearInterval(interval);
  }, [sessionId]);

  useEffect(() => {
    if (!session) return;
    if (shouldAutoSubmitSimulation(session, Date.now())) {
      finishSimulation(session, 'time');
    }
  }, [session, nowMs, finishSimulation]);

  useEffect(() => {
    if (!restored) return undefined;
    const timer = window.setTimeout(() => setRestored(false), 6000);
    return () => window.clearTimeout(timer);
  }, [restored]);

  useEffect(() => {
    if (!overlayOpen) return undefined;
    const previous = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => {
      document.body.style.overflow = previous;
    };
  }, [overlayOpen]);

  useEffect(() => {
    if (!overlayOpen) return;
    dialogRef.current?.focus({ preventScroll: true });
  }, [overlayOpen, Boolean(result)]);

  useEffect(() => {
    if (leaveConfirm) stayRef.current?.focus({ preventScroll: true });
  }, [leaveConfirm]);

  useEffect(() => {
    if (submitConfirm) submitCancelRef.current?.focus({ preventScroll: true });
  }, [submitConfirm]);

  useEffect(() => {
    if (confirmSave) saveConfirmRef.current?.focus({ preventScroll: true });
  }, [confirmSave]);

  useEffect(() => {
    if (submitConfirm || leaveConfirm) return undefined;
    const kind = pendingDialogFocusRef.current;
    if (!kind) return undefined;
    pendingDialogFocusRef.current = '';
    const focusTarget = () => {
      const target =
        kind === 'submit'
          ? submitButtonRef.current
          : kind === 'leave'
            ? leaveButtonRef.current
            : answerRef.current;
      if (target?.isConnected) target.focus({ preventScroll: true });
    };
    const frame = window.requestAnimationFrame(focusTarget);
    // WebKit can delay requestAnimationFrame in background/mobile; a short
    // timer guarantees the focus returns to the rebuilt running screen.
    const timer = window.setTimeout(focusTarget, 70);
    return () => {
      window.cancelAnimationFrame(frame);
      window.clearTimeout(timer);
    };
  }, [submitConfirm, leaveConfirm]);

  useEffect(() => {
    if (!savedFlag || confirmSave) return;
    window.requestAnimationFrame(() => {
      if (savedRef.current?.isConnected) savedRef.current.focus({ preventScroll: true });
    });
  }, [savedFlag, confirmSave]);

  useEffect(() => {
    if (!overlayOpen) return undefined;
    const onKeyDown = (event) => {
      if (event.key === 'Tab') {
        const root = dialogRef.current;
        if (!root) return;
        const focusable = [
          ...root.querySelectorAll(
            'a[href], button:not([disabled]), textarea:not([disabled]), input:not([disabled]), select:not([disabled]), [tabindex]:not([tabindex="-1"])',
          ),
        ].filter((element) => element.getClientRects().length > 0);
        if (!focusable.length) {
          event.preventDefault();
          root.focus({ preventScroll: true });
          return;
        }
        const first = focusable[0];
        const last = focusable[focusable.length - 1];
        const active = document.activeElement;
        if (event.shiftKey) {
          if (active === first || active === root || !root.contains(active)) {
            event.preventDefault();
            last.focus();
          }
          return;
        }
        if (active === last || active === root || !root.contains(active)) {
          event.preventDefault();
          first.focus();
        }
        return;
      }
      if (event.key !== 'Escape') return;
      if (session) {
        event.preventDefault();
        if (submitConfirm) {
          cancelSubmitConfirm();
          return;
        }
        if (leaveConfirm) {
          cancelLeaveConfirm();
          return;
        }
        openLeaveConfirm();
        return;
      }
      if (confirmSave) cancelSaveConfirm();
    };
    document.addEventListener('keydown', onKeyDown);
    return () => document.removeEventListener('keydown', onKeyDown);
  }, [overlayOpen, session, submitConfirm, leaveConfirm, confirmSave]);

  const resetChoices = () => {
    setTaskCountInput('');
    setPointsChoice('');
    setFormError('');
  };

  const changeSubject = (nextId) => {
    setSubjectId(nextId);
    setTopic('all');
    resetChoices();
  };

  const changeTopic = (nextTopic) => {
    setTopic(nextTopic);
    resetChoices();
  };

  const startSimulation = (event) => {
    event.preventDefault();
    const check = validateSimulationSetup({
      learning: rawLearning,
      subjectId: effectiveSubjectId,
      topic: effectiveTopic,
      mode,
      taskCount: effectiveTaskCount,
      targetPoints: effectivePointsChoice,
      durationMinutes: durationInput,
    });
    if (!check.ok) {
      setFormError(check.error);
      return;
    }
    const next = createSimulationSession({
      subject: check.subject,
      subjectName: check.subjectName,
      topic: check.topic,
      topicTitle: check.topicTitle,
      tasks: check.tasks,
      durationMinutes: check.durationMinutes,
      startedAtMs: Date.now(),
      mode: check.mode,
      targetPoints: mode === 'points' ? Number(effectivePointsChoice) : 0,
    });
    if (!next) {
      setFormError('Die Simulation konnte nicht gestartet werden. Prüfe bitte die Aufgaben.');
      return;
    }
    clearActiveSimulation();
    clearPendingSimulation();
    setFormError('');
    setSavedFlag(false);
    setConfirmSave(false);
    setSubmitConfirm(false);
    setLeaveConfirm(false);
    setRestored(false);
    setResult(null);
    setResultReason('manual');
    setNowMs(Date.now());
    setSession(next);
    saveActiveSimulation(next);
  };

  const answerTask = (taskId, value) => {
    setRestored(false);
    setSession((previous) => (previous ? setSimulationAnswer(previous, taskId, value) : previous));
  };

  const goToTask = (index) => {
    setRestored(false);
    setSubmitConfirm(false);
    setSession((previous) =>
      previous ? switchSimulationTask(previous, index, Date.now()) : previous,
    );
  };

  const leaveSimulation = () => {
    clearActiveSimulation();
    setSession(null);
    setLeaveConfirm(false);
    setSubmitConfirm(false);
    setRestored(false);
    restoreFocusTarget(startRef.current, null);
  };

  const closeResult = (returnFocus = true) => {
    clearPendingSimulation();
    setResult(null);
    setConfirmSave(false);
    setSavedFlag(false);
    setResultReason('manual');
    if (returnFocus !== false) restoreFocusTarget(startRef.current, null);
  };

  const saveResult = () => {
    if (!result) return;
    mutate((previous) => {
      const current = normalizeLearning(previous.learning || {});
      return { learning: applySimulationAttempt(current, result) };
    });
    setSavedFlag(true);
    setConfirmSave(false);
  };

  const openHistory = () => {
    closeResult(false);
    navigate('learn', 'library');
  };

  const summary = useMemo(() => (result ? simulationResultSummary(result) : null), [result]);
  const practiceTopic = summary ? summary.weakTopics[0] || summary.topicResults[0] || null : null;
  // Only answered, wrong tasks are recorded in the mistake book; empty tasks
  // are skipped there. Count exactly those so the honest look never promises
  // more entries than the notebook really gets.
  const mistakeResultCount = useMemo(
    () => countWrongAttemptTasks(result?.tasks),
    [result],
  );
  const isSaved = Boolean(
    result && (savedFlag || simulationResultSaved(learning, result.id)),
  );
  const canOpenLearn = selectedModules.includes('learn');
  const canOpenTrainer = selectedModules.includes('trainer');

  const openLearningUnit = () => {
    if (!result || !practiceTopic) return;
    const subjectName = result.subjectName || 'Fach';
    closeResult(false);
    if (onPracticeTopic) {
      onPracticeTopic({
        subjectId: result.subjectId || '',
        subjectName,
        topic: practiceTopic.title,
      });
    } else if (canOpenLearn) {
      navigate('learn', 'subjects');
    }
  };

  const clock = session ? simulationClock(session, nowMs) : null;
  const currentTask = session
    ? session.tasks[session.currentIndex] || session.tasks[0]
    : null;
  const answeredCount = session ? simulationAnswerCount(session) : 0;
  const openCount = session ? session.tasks.length - answeredCount : 0;
  const taskNumber = session
    ? Math.min(session.tasks.length, session.currentIndex + 1)
    : 0;
  const dialogLabelId = session
    ? leaveConfirm
      ? 'examsim-leave-title'
      : submitConfirm
        ? 'examsim-submit-title'
        : 'examsim-run-title'
    : 'examsim-result-title';

  return (
    <>
      <section
        className="card glass dc-examsim-card"
        aria-labelledby="examsim-setup-title"
        data-exam-sim
      >
        <header className="dc-examsim-card__head">
          <span className="icon-tile icon-tile--sm tone-violet" aria-hidden="true">
            <Timer size={16} />
          </span>
          <div>
            <h3 id="examsim-setup-title">Prüfungsmodus · Simulation</h3>
            <p>
              Echte Simulation unter Prüfungsbedingungen: Zeitlimit läuft, keine Hilfen, Auswertung
              nach Fach und Thema. Falsche Antworten landen automatisch im Fehlerheft. Der
              Zwischenstand bleibt bei einem versehentlichen Neuladen erhalten.
            </p>
          </div>
        </header>

        <ul className="dc-examsim-rules" aria-label="Regeln im Prüfungsmodus" data-exam-sim-rules>
          <li data-exam-sim-rule="time">
            <Clock size={15} aria-hidden="true" />
            Zeitlimit läuft sichtbar – bei Ablauf wird automatisch abgegeben.
          </li>
          <li data-exam-sim-rule="no-help">
            <ShieldCheck size={15} aria-hidden="true" />
            Keine Hilfen: keine Musterlösung, keine Tipps, keine KI, kein Nachschlagen.
          </li>
          <li data-exam-sim-rule="subject-topic">
            <ListChecks size={15} aria-hidden="true" />
            Auswertung nach Fach und Thema: was saß, was nicht.
          </li>
          <li data-exam-sim-rule="mistakes">
            <TriangleAlert size={15} aria-hidden="true" />
            Falsche Antworten kommen mit Abstand 1, 3, 7 und 14 Tagen ins Fehlerheft zurück.
          </li>
        </ul>

        {!subjects.length ? (
          <div className="dc-examsim-empty" data-exam-sim-no-subject>
            <GraduationCap size={20} aria-hidden="true" />
            <div>
              <strong>Noch keine Fächer angelegt.</strong>
              <p>
                Lege zuerst ein Fach im Lernbereich an und erstelle Aufgaben im Prüfungstrainer.
                Dayclear erfindet keine Aufgaben.
              </p>
            </div>
          </div>
        ) : (
          <form className="dc-examsim-form" onSubmit={startSimulation} noValidate>
            <div className="dc-examsim-form__grid">
              <div className="field">
                <label htmlFor="examsim-subject">Fach</label>
                <select
                  id="examsim-subject"
                  value={effectiveSubjectId}
                  onChange={(event) => changeSubject(event.target.value)}
                  data-exam-sim-subject
                >
                  {subjects.map((subject) => (
                    <option key={subject.id} value={subject.id}>
                      {subject.name}
                      {(pools[subject.id]?.tasks.length || 0) === 0
                        ? ' (noch keine Trainer-Aufgaben)'
                        : ''}
                    </option>
                  ))}
                </select>
              </div>
              <div className="field">
                <label htmlFor="examsim-topic">Thema</label>
                <select
                  id="examsim-topic"
                  value={effectiveTopic}
                  onChange={(event) => changeTopic(event.target.value)}
                  disabled={!pool.tasks.length}
                  data-exam-sim-topic
                >
                  <option value="all">
                    Alle Themen ({pool.tasks.length}{' '}
                    {plural(pool.tasks.length, 'Aufgabe', 'Aufgaben')})
                  </option>
                  {pool.topics.map((entry) => (
                    <option key={entry.title} value={entry.title}>
                      {entry.title} ({entry.taskCount}{' '}
                      {plural(entry.taskCount, 'Aufgabe', 'Aufgaben')})
                    </option>
                  ))}
                </select>
              </div>
              <div className="field">
                <label htmlFor="examsim-duration">Zeit in Minuten</label>
                <input
                  id="examsim-duration"
                  type="number"
                  min={SIMULATION_MIN_DURATION}
                  max={SIMULATION_MAX_DURATION}
                  step="1"
                  inputMode="numeric"
                  value={durationInput}
                  onChange={(event) => {
                    setDurationInput(event.target.value);
                    setFormError('');
                  }}
                  data-exam-sim-duration
                />
                <small>
                  {SIMULATION_MIN_DURATION} bis {SIMULATION_MAX_DURATION} Minuten
                </small>
              </div>
            </div>

            {!pool.tasks.length ? (
              <div className="dc-examsim-empty" role="status" data-exam-sim-empty>
                <TriangleAlert size={20} aria-hidden="true" />
                <div>
                  <strong>
                    Noch keine Aufgaben im Prüfungstrainer für{' '}
                    {pool.subject?.name || 'dieses Fach'}.
                  </strong>
                  <p>
                    Die Simulation nutzt nur vorhandene Aufgaben aus dem Prüfungstrainer des Fachs.
                    Erstelle zuerst eine Aufgabe im Prüfungstrainer oder wähle ein anderes Fach.
                  </p>
                  {canOpenTrainer ? (
                    <button
                      type="button"
                      className="btn btn--soft btn--sm"
                      onClick={() => navigate('trainer')}
                      data-exam-sim-to-trainer
                    >
                      Zum Prüfungstrainer
                    </button>
                  ) : null}
                </div>
              </div>
            ) : (
              <>
                <fieldset className="dc-examsim-mode">
                  <legend>Umfang</legend>
                  <label
                    className={`dc-examsim-mode__opt${mode === 'count' ? ' is-active' : ''}`}
                  >
                    <input
                      type="radio"
                      name="examsim-mode"
                      value="count"
                      checked={mode === 'count'}
                      onChange={() => {
                        setMode('count');
                        setFormError('');
                      }}
                      data-exam-sim-mode-count
                    />
                    <span>Anzahl Aufgaben</span>
                  </label>
                  <label
                    className={`dc-examsim-mode__opt${mode === 'points' ? ' is-active' : ''}`}
                  >
                    <input
                      type="radio"
                      name="examsim-mode"
                      value="points"
                      checked={mode === 'points'}
                      onChange={() => {
                        setMode('points');
                        setFormError('');
                      }}
                      data-exam-sim-mode-points
                    />
                    <span>Erreichbare Punkte</span>
                  </label>
                </fieldset>

                <div className="dc-examsim-form__grid">
                  {mode === 'count' ? (
                    <div className="field">
                      <label htmlFor="examsim-count">Anzahl Aufgaben</label>
                      <input
                        id="examsim-count"
                        type="number"
                        min="1"
                        max={filteredTasks.length}
                        step="1"
                        inputMode="numeric"
                        value={effectiveTaskCount}
                        onChange={(event) => {
                          setTaskCountInput(event.target.value);
                          setFormError('');
                        }}
                        data-exam-sim-count
                      />
                      <small>
                        1 bis {filteredTasks.length}{' '}
                        {plural(filteredTasks.length, 'Aufgabe verfügbar', 'Aufgaben verfügbar')}
                      </small>
                    </div>
                  ) : (
                    <div className="field">
                      <label htmlFor="examsim-points">Erreichbare Punkte</label>
                      <select
                        id="examsim-points"
                        value={effectivePointsChoice}
                        onChange={(event) => {
                          setPointsChoice(event.target.value);
                          setFormError('');
                        }}
                        data-exam-sim-points-select
                      >
                        {pointOptions.map((option) => (
                          <option key={option.points} value={String(option.points)}>
                            {formatPointNumber(option.points)} Punkte · {option.taskCount}{' '}
                            {plural(option.taskCount, 'Aufgabe', 'Aufgaben')}
                          </option>
                        ))}
                      </select>
                      <small>Genau erreichbar mit den vorhandenen Aufgaben.</small>
                    </div>
                  )}
                </div>

                <div className="dc-examsim-form__foot">
                  <p
                    className={`dc-examsim-summary${preview.ok ? '' : ' is-error'}`}
                    role="status"
                    data-exam-sim-summary
                  >
                    {preview.ok
                      ? `${preview.tasks.length} ${plural(preview.tasks.length, 'Aufgabe', 'Aufgaben')} · ${formatPointNumber(preview.totalPoints)} ${plural(preview.totalPoints, 'Punkt', 'Punkte')} erreichbar · ${preview.durationMinutes} Minuten`
                      : preview.error}
                  </p>
                  <button
                    type="submit"
                    className="btn btn--primary"
                    ref={startRef}
                    data-exam-sim-start
                  >
                    <Play size={16} aria-hidden="true" />
                    Simulation starten
                  </button>
                </div>
                {formError ? (
                  <p className="form-error" role="alert" data-exam-sim-error>
                    {formError}
                  </p>
                ) : null}
              </>
            )}
          </form>
        )}

        <p className="dc-examsim-hint">
          Die Aufgaben und Punkte stammen aus deinen gespeicherten Aufgaben im Prüfungstrainer.
          Es ist keine echte Prüfung; die Simulation sagt nichts über deine spätere Prüfung voraus.
        </p>
      </section>

      {overlayOpen && typeof document !== 'undefined'
        ? createPortal(
            <div
              className="dc-examsim-overlay"
              data-exam-sim-overlay
              data-exam-sim-phase={session ? 'running' : 'result'}
              data-exam-sim-warning={session ? clock?.level : undefined}
            >
              <div
                className="dc-examsim-shell"
                ref={dialogRef}
                tabIndex={-1}
                role="dialog"
                aria-modal="true"
                aria-labelledby={dialogLabelId}
                data-exam-sim-dialog
              >
                {session && leaveConfirm ? (
                  <div
                    className="dc-examsim-confirm"
                    role="alertdialog"
                    aria-modal="true"
                    aria-labelledby="examsim-leave-title"
                    aria-describedby="examsim-leave-text"
                    data-exam-sim-leave-dialog
                  >
                    <span className="icon-tile tone-violet" aria-hidden="true">
                      <TriangleAlert size={20} />
                    </span>
                    <h2 id="examsim-leave-title">Simulation verlassen?</h2>
                    <p id="examsim-leave-text">
                      Dein Zwischenstand wird verworfen und die Simulation nicht gewertet. Bei einem
                      versehentlichen Neuladen bleibt dein Zwischenstand erhalten.
                    </p>
                    <div className="dc-examsim-confirm__actions">
                      <button
                        type="button"
                        className="btn btn--soft"
                        onClick={cancelLeaveConfirm}
                        ref={stayRef}
                        data-exam-sim-stay
                      >
                        Weiter schreiben
                      </button>
                      <button
                        type="button"
                        className="btn btn--primary dc-examsim-danger"
                        onClick={leaveSimulation}
                        data-exam-sim-leave-confirm
                      >
                        Verlassen und verwerfen
                      </button>
                    </div>
                  </div>
                ) : session && submitConfirm ? (
                  <div
                    className="dc-examsim-confirm"
                    role="alertdialog"
                    aria-modal="true"
                    aria-labelledby="examsim-submit-title"
                    aria-describedby="examsim-submit-text"
                    data-exam-sim-submit-dialog
                  >
                    <span className="icon-tile tone-violet" aria-hidden="true">
                      <ListChecks size={20} />
                    </span>
                    <h2 id="examsim-submit-title">Simulation abgeben?</h2>
                    <p id="examsim-submit-text">
                      {openCount > 0
                        ? `Noch ${openCount} ${plural(openCount, 'Aufgabe ist', 'Aufgaben sind')} offen. `
                        : 'Alle Aufgaben sind bearbeitet. '}
                      Nach der Abgabe kannst du deine Antworten nicht mehr ändern.
                    </p>
                    <div className="dc-examsim-confirm__actions">
                      <button
                        type="button"
                        className="btn btn--soft"
                        onClick={cancelSubmitConfirm}
                        ref={submitCancelRef}
                        data-exam-sim-submit-cancel
                      >
                        Weiter schreiben
                      </button>
                      <button
                        type="button"
                        className="btn btn--primary"
                        onClick={() => finishSimulation(session, 'manual')}
                        data-exam-sim-submit-confirm
                      >
                        Jetzt abgeben
                      </button>
                    </div>
                  </div>
                ) : session ? (
                  <>
                    <header className="dc-examsim-runhead">
                      <div className="dc-examsim-runhead__copy">
                        <p className="dc-examsim-kicker">
                          <ShieldCheck size={14} aria-hidden="true" />
                          Prüfungssimulation · {session.subjectName}
                        </p>
                        <h2 id="examsim-run-title">{session.topicTitle || 'Alle Themen'}</h2>
                        <p className="dc-examsim-runhead__meta">
                          {session.tasks.length}{' '}
                          {plural(session.tasks.length, 'Aufgabe', 'Aufgaben')} ·{' '}
                          {formatPointNumber(session.totalPoints)} Punkte · {session.durationMinutes}{' '}
                          Minuten
                        </p>
                      </div>
                      <div
                        className={`dc-examsim-clock is-${clock?.tone || 'normal'}`}
                        role="timer"
                        aria-label={`Verbleibende Zeit: ${clock?.remainingSeconds ?? 0} Sekunden`}
                        data-exam-sim-clock
                        data-warning={clock?.level || 'none'}
                      >
                        <Clock size={20} aria-hidden="true" />
                        <strong data-exam-sim-clock-value>
                          {formatSimulationClock(clock?.remainingSeconds)}
                        </strong>
                        <span>von {session.durationMinutes} Min.</span>
                      </div>
                    </header>

                    {clock?.warningText ? (
                      <p
                        className={`dc-examsim-warn is-${clock.tone}`}
                        role="alert"
                        data-exam-sim-warning-banner={clock.level}
                      >
                        <TriangleAlert size={17} aria-hidden="true" />
                        <span>{clock.warningText}</span>
                      </p>
                    ) : null}

                    {restored ? (
                      <p className="dc-examsim-restored" role="status" data-exam-sim-restored>
                        <CheckCircle2 size={15} aria-hidden="true" />
                        Zwischenstand wiederhergestellt: Deine Antworten und die laufende Zeit sind
                        erhalten.
                      </p>
                    ) : null}

                    <p className="dc-examsim-nohelp" data-exam-sim-no-help>
                      <ShieldCheck size={15} aria-hidden="true" />
                      Prüfungsmodus: Zeitlimit läuft. Keine Hilfen, keine Musterlösung, keine Tipps.
                    </p>

                    <div className="dc-examsim-progress">
                      <div className="dc-examsim-progress__line">
                        <span>
                          Aufgabe {taskNumber} von {session.tasks.length}
                        </span>
                        <span>
                          {answeredCount} von {session.tasks.length} bearbeitet
                        </span>
                      </div>
                      <div
                        className="dc-examsim-progress__bar"
                        role="progressbar"
                        aria-label="Fortschritt der Aufgaben"
                        aria-valuemin={1}
                        aria-valuemax={session.tasks.length}
                        aria-valuenow={taskNumber}
                      >
                        <span
                          className={`dc-w-${Math.round((taskNumber / session.tasks.length) * 100)}`}
                        />
                      </div>
                    </div>

                    <div className="dc-examsim-body">
                      <nav className="dc-examsim-qnav" aria-label="Aufgaben der Simulation">
                        <ol>
                          {session.tasks.map((task, index) => {
                            const answered =
                              String(session.answers?.[task.id] ?? '').trim() !== '';
                            return (
                              <li key={task.id}>
                                <button
                                  type="button"
                                  className={`dc-examsim-qbtn${index === session.currentIndex ? ' is-active' : ''}${answered ? ' is-answered' : ''}`}
                                  aria-current={index === session.currentIndex ? 'step' : undefined}
                                  aria-label={`Aufgabe ${index + 1}: ${task.topic}, ${formatPointNumber(task.points)} ${plural(task.points, 'Punkt', 'Punkte')}, ${answered ? 'bearbeitet' : 'offen'}`}
                                  onClick={() => goToTask(index)}
                                  data-exam-sim-task={index + 1}
                                >
                                  <span>{index + 1}</span>
                                  <small>{formatPointNumber(task.points)} P.</small>
                                  {answered ? <CheckCircle2 size={13} aria-hidden="true" /> : null}
                                </button>
                              </li>
                            );
                          })}
                        </ol>
                      </nav>

                      {currentTask ? (
                        <section className="dc-examsim-task" aria-labelledby="examsim-task-title">
                          <div className="dc-examsim-task__head">
                            <h3 id="examsim-task-title">Aufgabe {taskNumber}</h3>
                            <div className="dc-examsim-task__chips">
                              <span className="dc-examsim-chip">{currentTask.topic}</span>
                              <span className="dc-examsim-chip dc-examsim-chip--points">
                                {formatPointNumber(currentTask.points)}{' '}
                                {plural(currentTask.points, 'Punkt', 'Punkte')}
                              </span>
                            </div>
                          </div>
                          <p className="dc-examsim-task__prompt">{currentTask.prompt}</p>

                          {currentTask.type === 'mc' ? (
                            <fieldset className="dc-examsim-mc">
                              <legend>Antwort auswählen</legend>
                              <div className="dc-examsim-mc__list">
                                {currentTask.options.map((option, index) => (
                                  <label key={index} className="dc-examsim-option">
                                    <input
                                      type="radio"
                                      name={`examsim-${session.id}-${currentTask.id}`}
                                      value={String(index)}
                                      checked={
                                        String(session.answers?.[currentTask.id] ?? '') ===
                                        String(index)
                                      }
                                      onChange={() =>
                                        answerTask(currentTask.id, String(index))
                                      }
                                    />
                                    <span>{option}</span>
                                  </label>
                                ))}
                              </div>
                            </fieldset>
                          ) : (
                            <div className="field dc-examsim-answer">
                              <label htmlFor="examsim-answer">
                                Deine Antwort zu Aufgabe {taskNumber}
                              </label>
                              <textarea
                                id="examsim-answer"
                                value={String(session.answers?.[currentTask.id] ?? '')}
                                onChange={(event) =>
                                  answerTask(currentTask.id, event.target.value)
                                }
                                rows={7}
                                maxLength={2000}
                                placeholder="Schreibe deine Antwort hier …"
                                ref={answerRef}
                                data-exam-sim-answer
                              />
                              <small>
                                Deine Antwort wird am Ende lokal mit der gespeicherten Musterlösung
                                verglichen.
                              </small>
                            </div>
                          )}

                          <div className="dc-examsim-tasknav">
                            <button
                              type="button"
                              className="btn btn--soft btn--sm"
                              onClick={() => goToTask(session.currentIndex - 1)}
                              disabled={session.currentIndex <= 0}
                              data-exam-sim-prev
                            >
                              <ArrowLeft size={15} aria-hidden="true" />
                              Zurück
                            </button>
                            {session.currentIndex < session.tasks.length - 1 ? (
                              <button
                                type="button"
                                className="btn btn--soft btn--sm"
                                onClick={() => goToTask(session.currentIndex + 1)}
                                data-exam-sim-next
                              >
                                Weiter
                                <ArrowRight size={15} aria-hidden="true" />
                              </button>
                            ) : (
                              <span className="dc-examsim-last">Letzte Aufgabe</span>
                            )}
                          </div>
                        </section>
                      ) : null}
                    </div>

                    <footer className="dc-examsim-runfoot">
                      <button
                        type="button"
                        className="btn btn--ghost"
                        onClick={() => openLeaveConfirm(true)}
                        ref={leaveButtonRef}
                        data-exam-sim-leave
                      >
                        <XCircle size={16} aria-hidden="true" />
                        Simulation verlassen
                      </button>
                      <button
                        type="button"
                        className="btn btn--primary"
                        onClick={openSubmitConfirm}
                        ref={submitButtonRef}
                        data-exam-sim-submit
                      >
                        <ListChecks size={16} aria-hidden="true" />
                        Simulation abgeben
                      </button>
                    </footer>
                  </>
                ) : result && summary ? (
                  <div className="dc-examsim-result" data-exam-sim-result>
                    <header className="dc-examsim-result__head">
                      <span className="icon-tile tone-violet" aria-hidden="true">
                        <GraduationCap size={20} />
                      </span>
                      <div>
                        <h2 id="examsim-result-title">Ergebnis der Prüfungssimulation</h2>
                        <p>
                          {result.title} · {summary.topicResults.length}{' '}
                          {plural(summary.topicResults.length, 'Thema', 'Themen')} ·{' '}
                          {result.durationMinutes} Minuten
                        </p>
                      </div>
                    </header>

                    {resultReason === 'time' || result.submittedBecause === 'time' ? (
                      <p className="dc-examsim-warn is-over" role="status" data-exam-sim-timeout>
                        <Clock size={16} aria-hidden="true" />
                        <span>Zeit abgelaufen – die Simulation wurde automatisch abgegeben.</span>
                      </p>
                    ) : null}

                    <div className="dc-examsim-result__stats">
                      <div>
                        <span>Erreichte Punkte</span>
                        <strong data-exam-sim-points>
                          {summary.earnedLabel} von {summary.totalLabel}
                        </strong>
                      </div>
                      <div>
                        <span>Punkte in Prozent (gerundet)</span>
                        <strong data-exam-sim-percent>{summary.percent} %</strong>
                      </div>
                      <div>
                        <span>Note</span>
                        <strong data-exam-sim-grade>
                          {summary.grade ? `Note ${summary.grade}` : 'Keine Note'}
                        </strong>
                        <small>
                          {summary.grade ? summary.gradeLabel : 'Keine Aufgabe beantwortet'}
                        </small>
                      </div>
                    </div>

                    <section
                      className="dc-examsim-honest"
                      aria-labelledby="examsim-honest-title"
                      data-exam-sim-honest
                    >
                      <h3 id="examsim-honest-title">Ehrlicher Blick: Was saß, was nicht</h3>
                      <p className="dc-examsim-honest__subject" data-exam-sim-subject-result>
                        <strong>Fach: {result.subjectName || 'Fach'}</strong>
                        <span>
                          {summary.earnedLabel} von {summary.totalLabel} P. · {summary.percent} % ·{' '}
                          {summary.grade ? `Note ${summary.grade}` : 'keine Note'}
                        </span>
                      </p>
                      <div className="dc-examsim-honest__grid">
                        <div className="is-strong" data-exam-sim-honest-sat>
                          <strong>Das saß</strong>
                          {summary.strongTopics.length ? (
                            <ul>
                              {summary.strongTopics.map((topic) => (
                                <li key={topic.title}>
                                  {topic.title} · {topic.percent} %
                                </li>
                              ))}
                            </ul>
                          ) : (
                            <p>Noch kein Thema lag bei mindestens 67 %.</p>
                          )}
                        </div>
                        <div className="is-weak" data-exam-sim-honest-missed>
                          <strong>Das saß noch nicht</strong>
                          {summary.weakTopics.length ? (
                            <ul>
                              {summary.weakTopics.map((topic) => (
                                <li key={topic.title}>
                                  {topic.title} · {topic.percent} %
                                </li>
                              ))}
                            </ul>
                          ) : (
                            <p>Alle Themen lagen bei mindestens 67 %.</p>
                          )}
                        </div>
                      </div>
                      <p className="dc-examsim-honest__mistakes" data-exam-sim-mistake-note>
                        {mistakeResultCount > 0
                          ? `${mistakeResultCount} ${plural(mistakeResultCount, 'Aufgabe', 'Aufgaben')} ${plural(mistakeResultCount, 'ist', 'sind')} automatisch im Fehlerheft gelandet – mit Wiederholung nach 1, 3, 7 und 14 Tagen.`
                          : 'Keine falsche Antwort – im Fehlerheft ist nichts Neues gelandet.'}
                      </p>
                      <p className="dc-examsim-honest__note">
                        Das ist dein Ergebnis in dieser Simulation, keine Prognose für die echte
                        Prüfung. Die Note zählt nur, wenn du sie in der Notenübersicht einträgst.
                      </p>
                    </section>

                    <p className="dc-examsim-result__verdict">
                      {summary.grade
                        ? `Aus ${summary.percent} % (gerundet) folgt nach dem Notenschlüssel Note ${summary.grade} (${summary.gradeLabel}).`
                        : 'Du hast keine Aufgabe beantwortet. Ohne Antwort gibt es keine Note.'}
                    </p>

                    <section
                      className="dc-examsim-panel"
                      aria-labelledby="examsim-key-title"
                      data-exam-sim-grade-table
                    >
                      <h3 id="examsim-key-title">Notenschlüssel</h3>
                      <p>
                        Offen sichtbar: Diese Tabelle ordnet Punkte in Prozent einer Note zu. Sie gilt
                        für diese Simulation, nicht für eine echte Prüfung.
                      </p>
                      <div className="dc-examsim-tablewrap">
                        <table className="dc-examsim-table">
                          <caption>Punkte in Prozent und Note</caption>
                          <thead>
                            <tr>
                              <th scope="col">Punkte in Prozent</th>
                              <th scope="col">Note</th>
                              <th scope="col">Bewertung</th>
                            </tr>
                          </thead>
                          <tbody>
                            {GRADE_SCALE.map((entry) => {
                              const active = summary.grade === entry.grade;
                              return (
                                <tr
                                  key={entry.grade}
                                  className={active ? 'is-active' : undefined}
                                  aria-current={active ? 'true' : undefined}
                                  data-exam-sim-key-row={entry.grade}
                                >
                                  <td>ab {entry.minPercent} %</td>
                                  <td>Note {entry.grade}</td>
                                  <td>{entry.label}</td>
                                </tr>
                              );
                            })}
                          </tbody>
                        </table>
                      </div>
                    </section>

                    <div className="dc-examsim-result__topics">
                      <section
                        className="dc-examsim-panel"
                        aria-labelledby="examsim-strong-title"
                        data-exam-sim-topic-strong
                      >
                        <h3 id="examsim-strong-title">Themen, die saßen</h3>
                        {summary.strongTopics.length ? (
                          <ul className="dc-examsim-topiclist">
                            {summary.strongTopics.map((entry) => (
                              <li key={entry.title}>
                                <CheckCircle2 size={16} aria-hidden="true" />
                                <div>
                                  <strong>{entry.title}</strong>
                                  <span>
                                    {formatPointNumber(entry.earnedPoints)} von{' '}
                                    {formatPointNumber(entry.totalPoints)} P. · {entry.percent} % (gerundet)
                                  </span>
                                </div>
                              </li>
                            ))}
                          </ul>
                        ) : (
                          <p>Kein Thema hat mindestens 67 % erreicht.</p>
                        )}
                      </section>
                      <section
                        className="dc-examsim-panel"
                        aria-labelledby="examsim-weak-title"
                        data-exam-sim-topic-weak
                      >
                        <h3 id="examsim-weak-title">Themen, die noch nicht saßen</h3>
                        {summary.weakTopics.length ? (
                          <ul className="dc-examsim-topiclist dc-examsim-topiclist--weak">
                            {summary.weakTopics.map((entry) => (
                              <li key={entry.title}>
                                <XCircle size={16} aria-hidden="true" />
                                <div>
                                  <strong>{entry.title}</strong>
                                  <span>
                                    {formatPointNumber(entry.earnedPoints)} von{' '}
                                    {formatPointNumber(entry.totalPoints)} P. · {entry.percent} % (gerundet)
                                  </span>
                                </div>
                              </li>
                            ))}
                          </ul>
                        ) : (
                          <p>Alle Themen lagen bei mindestens 67 %.</p>
                        )}
                      </section>
                    </div>
                    <p className="dc-examsim-hint">
                      Alle Prozentwerte sind gerundet. „Saß“ heißt hier: mindestens 67 % der Punkte in diesem Thema. Das ist dein
                      Ergebnis in dieser Simulation und keine Aussage über die echte
                      Abschlussprüfung.
                    </p>

                    <section
                      className="dc-examsim-panel"
                      aria-labelledby="examsim-times-title"
                      data-exam-sim-time-list
                    >
                      <h3 id="examsim-times-title">Zeit pro Aufgabe</h3>
                      <ol className="dc-examsim-timelist">
                        {result.tasks.map((task, index) => {
                          const seconds = Math.max(0, Math.round(Number(task.timeSeconds) || 0));
                          return (
                            <li key={task.id || index}>
                              <span className="dc-examsim-timelist__task">
                                <strong>Aufgabe {index + 1}</strong> · {task.topic}
                              </span>
                              <span className="dc-examsim-timelist__pts">
                                {formatPointNumber(task.earnedPoints)} von{' '}
                                {formatPointNumber(task.points)} P.
                              </span>
                              <span
                                className="dc-examsim-timelist__time"
                                aria-label={`Zeit für Aufgabe ${index + 1}: ${seconds} ${plural(seconds, 'Sekunde', 'Sekunden')}`}
                                data-exam-sim-task-time={seconds}
                              >
                                {formatSimulationClock(seconds)}
                              </span>
                            </li>
                          );
                        })}
                      </ol>
                      <p className="dc-examsim-hint">
                        Gesamtzeit: {formatSimulationClock(result.timeUsedSeconds)} von{' '}
                        {result.durationMinutes} Minuten. Die Zeit pro Aufgabe wird beim Wechseln und
                        bei der Abgabe gestoppt.
                      </p>
                    </section>

                    <section
                      className="dc-examsim-actions"
                      aria-labelledby="examsim-learn-title"
                    >
                      <h3 id="examsim-learn-title">Weiterlernen</h3>
                      {practiceTopic ? (
                        <>
                          <p>
                            Schwächstes Thema aus dieser Simulation:{' '}
                            <strong>{practiceTopic.title}</strong> ({practiceTopic.percent} % gerundet).
                          </p>
                          <button
                            type="button"
                            className="btn btn--primary"
                            onClick={openLearningUnit}
                            data-exam-sim-learn
                          >
                            <BookOpen size={17} aria-hidden="true" />
                            Lerneinheit zu „{practiceTopic.title}“ starten
                            <ArrowRight size={16} aria-hidden="true" />
                          </button>
                        </>
                      ) : (
                        <p>Keine Themen für eine Lerneinheit vorhanden.</p>
                      )}
                    </section>

                    <section
                      className="dc-examsim-panel dc-examsim-save"
                      aria-labelledby="examsim-save-title"
                      data-exam-sim-savebox
                    >
                      <h3 id="examsim-save-title">Notenübersicht</h3>
                      {isSaved ? (
                        <>
                          <p
                            className="dc-examsim-saved"
                            role="status"
                            tabIndex={-1}
                            ref={savedRef}
                            data-exam-sim-saved
                          >
                            <CheckCircle2 size={16} aria-hidden="true" />
                            In der Notenübersicht gespeichert.
                          </p>
                          <p className="dc-examsim-hint">
                            Der Eintrag steht im Notenverlauf unter „Meine Materialien“.
                          </p>
                          {canOpenLearn ? (
                            <button
                              type="button"
                              className="btn btn--soft"
                              onClick={openHistory}
                              data-exam-sim-open-history
                            >
                              Notenübersicht ansehen
                              <ArrowRight size={16} aria-hidden="true" />
                            </button>
                          ) : null}
                        </>
                      ) : confirmSave ? (
                        <div
                          className="dc-examsim-saveconfirm"
                          role="group"
                          aria-labelledby="examsim-save-confirm-title"
                          data-exam-sim-save-confirm-box
                        >
                          <p id="examsim-save-confirm-title">
                            <strong>Ergebnis in die Notenübersicht eintragen?</strong>
                            <br />
                            Gespeichert werden Titel, {summary.percent} % (gerundet),{' '}
                            {summary.grade ? `Note ${summary.grade}` : 'keine Note'} und deine
                            Aufgabenbewertungen aus dieser Simulation.
                          </p>
                          <div className="dc-examsim-confirm__actions">
                            <button
                              type="button"
                              className="btn btn--primary"
                              onClick={saveResult}
                              ref={saveConfirmRef}
                              data-exam-sim-save-confirm
                            >
                              <ShieldCheck size={16} aria-hidden="true" />
                              Ja, eintragen
                            </button>
                            <button
                              type="button"
                              className="btn btn--soft"
                              onClick={cancelSaveConfirm}
                              data-exam-sim-save-cancel
                            >
                              Nicht eintragen
                            </button>
                          </div>
                        </div>
                      ) : (
                        <>
                          <p>
                            Das Ergebnis ist noch nicht in der Notenübersicht. Erst nach deiner
                            Bestätigung wird ein Eintrag im Notenverlauf gespeichert.
                          </p>
                          <button
                            type="button"
                            className="btn btn--soft"
                            onClick={openSaveConfirm}
                            ref={saveButtonRef}
                            data-exam-sim-save
                          >
                            <ListChecks size={16} aria-hidden="true" />
                            Ergebnis in Notenübersicht eintragen
                          </button>
                        </>
                      )}
                    </section>

                    <footer className="dc-examsim-result__actions">
                      <button
                        type="button"
                        className="btn btn--soft"
                        onClick={closeResult}
                        data-exam-sim-close
                      >
                        Zur Übersicht
                      </button>
                      <button
                        type="button"
                        className="btn btn--primary"
                        onClick={closeResult}
                        data-exam-sim-new
                      >
                        <RotateCcw size={16} aria-hidden="true" />
                        Neue Simulation
                      </button>
                    </footer>
                  </div>
                ) : null}
              </div>
            </div>,
            document.body,
          )
        : null}
    </>
  );
}
