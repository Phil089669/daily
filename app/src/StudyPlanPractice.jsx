import './css/lazy.css';
import { useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowRight,
  BookOpen,
  CheckCircle2,
  Clock,
  Layers,
  RotateCcw,
  Settings,
  Sparkles,
} from 'lucide-react';
import Modal from '../../src/components/Modal.jsx';
import { AiCost } from '../../src/components/AiPlanUi.jsx';
import { aiApi } from '../../src/lib/aiApi.js';
import { learnApi } from '../../src/lib/learnApi.js';
import { aiSummaryFromState, EMPTY_AI_SUMMARY } from '../../src/lib/learning.js';
import { formatPointNumber } from '../../src/lib/grades.js';
import { planEntryLabel } from './studyPlan.js';
import { READINESS_NO_AI } from './readiness.js';
import TaskOrigin from './TaskOrigin.jsx';
import {
  PRACTICE_ROUND_TASKS,
  buildLocalPracticeRound,
  buildPracticeRound,
  cancelPracticeSession,
  createPracticeSession,
  evaluatePracticeRound,
  localPracticeNote,
  markPracticeError,
  markPracticeGrading,
  markPracticeResult,
  practiceNextStep,
  setPracticeAnswer,
  setPracticeStep,
} from './practiceRound.js';

/**
 * "Jetzt üben" as a real round: three short tasks on one topic, light to
 * medium. With AI access one call grades all answers at the end and creates a
 * real grade with feedback per task; the result is saved like other trainer
 * attempts. Without a key, quota, network or with the cost brake, the round
 * runs locally with stored tasks and topic templates; a clear sentence says
 * so. Cancelling mid-round uses no action because the single AI call only
 * starts on submit.
 */
export default function StudyPlanPractice({
  entry,
  state,
  today,
  quota = null,
  onAssess,
  onRunAiAction,
  onComplete,
  onClose,
  onPracticeNext,
  onCards,
  onOpenSettings,
}) {
  const [ai, setAi] = useState(EMPTY_AI_SUMMARY);
  const [session, setSession] = useState(null);
  const [cancelConfirm, setCancelConfirm] = useState(false);
  const answerRef = useRef(null);
  const cancelNoRef = useRef(null);
  const resultCloseRef = useRef(null);
  const cancelOpenRef = useRef(false);
  const aiReady = !ai.loading && !ai.offline && ai.hasKey && !ai.limitReached;
  const aiMissing = !ai.loading && !ai.offline && !ai.hasKey;
  const aiLimitReached = !ai.loading && !ai.offline && ai.hasKey && ai.limitReached;
  const quotaBlocked = Boolean(quota && quota.remaining <= 0);
  const localReason = ai.loading
    ? ''
    : aiMissing
      ? 'missing-key'
      : quotaBlocked
        ? 'quota'
        : ai.offline
          ? 'offline'
          : aiLimitReached
            ? 'limit'
            : '';
  const localMode = Boolean(localReason);
  const round = useMemo(
    () =>
      entry
        ? localReason
          ? buildLocalPracticeRound(state, entry, { today })
          : buildPracticeRound(state, entry, { today })
        : null,
    [state, entry, today, localReason],
  );

  useEffect(() => {
    let active = true;
    aiApi
      .getState()
      .then((data) => {
        if (active) setAi(aiSummaryFromState(data));
      })
      .catch(() => {
        if (active) setAi((previous) => ({ ...previous, loading: false, offline: true }));
      });
    return () => {
      active = false;
    };
  }, []);

  const hookPhase = session?.phase || 'intro';
  const hookIndex = session
    ? Math.max(0, Math.min(session.step, Math.max(0, (round?.tasks?.length || 1) - 1)))
    : 0;

  useEffect(() => {
    if (!entry || !round) return undefined;
    const target = hookPhase === 'running' ? answerRef : hookPhase === 'result' ? resultCloseRef : null;
    if (!target) return undefined;
    const focusTarget = () => {
      const element = target.current;
      if (!element || !element.isConnected) return;
      const dialog = element.closest('dialog[open]');
      if (!dialog) return;
      const active = document.activeElement;
      if (dialog.contains(active) && active !== document.body) return;
      element.focus({ preventScroll: true });
    };
    focusTarget();
    const frame = window.requestAnimationFrame(focusTarget);
    const timerA = window.setTimeout(focusTarget, 120);
    const timerB = window.setTimeout(focusTarget, 320);
    return () => {
      window.cancelAnimationFrame(frame);
      window.clearTimeout(timerA);
      window.clearTimeout(timerB);
    };
  }, [hookPhase, hookIndex, entry, round]);

  useEffect(() => {
    if (cancelConfirm && !cancelOpenRef.current) {
      cancelOpenRef.current = true;
      const focusConfirm = () => {
        const element = cancelNoRef.current;
        if (!element || !element.isConnected) return;
        const box = element.closest('[data-practice-cancel-confirm]');
        if (box && !box.contains(document.activeElement)) {
          element.focus({ preventScroll: true });
        }
      };
      focusConfirm();
      const frame = window.requestAnimationFrame(focusConfirm);
      const timer = window.setTimeout(focusConfirm, 90);
      return () => {
        window.cancelAnimationFrame(frame);
        window.clearTimeout(timer);
      };
    }
    if (!cancelConfirm && cancelOpenRef.current) {
      cancelOpenRef.current = false;
      const focusAnswer = () => {
        const element = answerRef.current;
        if (!element || !element.isConnected) return;
        const dialog = element.closest('dialog[open]');
        if (dialog && !dialog.contains(document.activeElement)) {
          element.focus({ preventScroll: true });
        }
      };
      focusAnswer();
      const frame = window.requestAnimationFrame(focusAnswer);
      const timer = window.setTimeout(focusAnswer, 90);
      return () => {
        window.cancelAnimationFrame(frame);
        window.clearTimeout(timer);
      };
    }
    return undefined;
  }, [cancelConfirm]);

  if (!entry || !round) return null;

  const isFinal = entry.kind === 'final';
  const title = isFinal ? 'Alles wiederholen' : `Jetzt üben: ${entry.topic}`;
  const subtitle = `${entry.subjectName || 'Fach'} · ${entry.minutes || 15} Min. · ${planEntryLabel(entry)}`;
  const phase = hookPhase;
  const hasTasks = round.tasks.length === PRACTICE_ROUND_TASKS;
  const canStart = ((aiReady && !quotaBlocked) || localMode) && hasTasks;
  const canCompletePlan = Boolean(entry.planId && entry.planEntryId);
  const tasks = round.tasks;
  const currentIndex = hookIndex;
  const currentTask = session ? tasks[currentIndex] : null;
  const currentAnswer = currentTask ? session.answers?.[currentTask.id] || '' : '';
  const isLastStep = session ? currentIndex >= tasks.length - 1 : false;
  const isGrading = phase === 'grading';
  const answeredCount = session
    ? tasks.filter((task) => String(session.answers?.[task.id] || '').trim()).length
    : 0;

  const startRound = () => {
    if (!canStart) return;
    setCancelConfirm(false);
    setSession(createPracticeSession(round));
  };

  const restartRound = () => {
    if (!canStart) return;
    setCancelConfirm(false);
    setSession(createPracticeSession(round));
  };

  const changeAnswer = (value) => {
    if (!currentTask) return;
    setSession((previous) => setPracticeAnswer(previous, currentTask.id, value));
  };

  const goBack = () => {
    if (!session || isGrading) return;
    setCancelConfirm(false);
    setSession((previous) => setPracticeStep(previous, previous.step - 1, tasks.length));
  };

  const submitRound = async () => {
    if (!session || session.phase !== 'running') return;
    const snapshot = session;
    setCancelConfirm(false);
    setSession(markPracticeGrading(snapshot));
    try {
      const outcome = await evaluatePracticeRound({
        round,
        answers: snapshot.answers,
        entry,
        subjectName: entry.subjectName || '',
        learnApi: localMode ? null : learnApi,
        runAiAction: localMode ? null : onRunAiAction,
        local: localMode,
        today,
        now: new Date().toISOString(),
      });
      setSession(markPracticeResult(snapshot, outcome));
      onAssess?.(entry, outcome.attempt);
    } catch (err) {
      setSession(
        markPracticeError(
          snapshot,
          err?.message ||
            'Die Runde konnte nicht bewertet werden. Bitte versuche es noch einmal.',
        ),
      );
    }
  };

  const goNext = () => {
    if (!session || isGrading) return;
    if (isLastStep) {
      submitRound();
      return;
    }
    setCancelConfirm(false);
    setSession((previous) => setPracticeStep(previous, previous.step + 1, tasks.length));
  };

  const requestClose = () => {
    if (isGrading) return;
    if (cancelConfirm) {
      setCancelConfirm(false);
      return;
    }
    if (phase === 'running') {
      setCancelConfirm(true);
      return;
    }
    onClose?.();
  };

  const confirmCancel = () => {
    if (session) cancelPracticeSession(session);
    setCancelConfirm(false);
    onClose?.();
  };

  const openSettings = () => {
    onClose?.();
    onOpenSettings?.();
  };

  const finishWithoutRound = () => {
    if (canCompletePlan) onComplete?.(entry);
    else onClose?.();
  };

  const result = session?.result || null;
  const view = result?.view || null;
  const hasFallbackTasks = (result?.tasks || []).some((task) => task.referenceFallback === true);
  const next =
    phase === 'result' && result
      ? practiceNextStep({
          state,
          today,
          entry,
          outcome: result,
          cardsAvailable: typeof onCards === 'function',
        })
      : null;

  const followNext = () => {
    if (!next) return;
    if (next.kind === 'cards' && onCards) {
      onCards(next);
      return;
    }
    if (next.kind === 'practice' && onPracticeNext) {
      onPracticeNext(next.entry);
      return;
    }
    onClose?.();
  };

  const renderIntro = () => (
    <>
      <p className="learn-quiet">
        {localMode
          ? 'Drei kurze Aufgaben zum selben Thema, leicht bis mittel. Du antwortest aus dem Kopf. Ohne KI werden deine Antworten lokal mit der Musterlösung verglichen; daraus entsteht eine echte Note mit Rückmeldung. Die Runde kostet keine KI-Aktion und zählt zur Prüfungsreife und zum Notenverlauf.'
          : 'Drei kurze Aufgaben zum selben Thema, leicht bis mittel. Du antwortest aus dem Kopf. Am Ende bewertet die KI alle drei Antworten in einem Aufruf; daraus entsteht eine echte Note mit Rückmeldung. Die Runde zählt zur Prüfungsreife und zum Notenverlauf.'}
      </p>

      <ol className="dc-practice__plan" aria-label="Aufgaben der Runde">
        {tasks.map((task, index) => (
          <li key={task.id}>
            <span className="dc-practice__plan-number">{index + 1}</span>
            <div>
              <strong>{task.difficultyLabel}</strong>
              <span>{task.focusLabel}</span>
              <TaskOrigin
                compact
                subject={entry.subjectName || round.subjectName}
                grade={state?.meta?.grade}
                topic={task.topic}
                origin={task.origin || (localMode ? 'stored' : 'local')}
              />
            </div>
          </li>
        ))}
      </ol>

      {round.fallbackReference ? (
        <p className="dc-practice__ai" data-practice-fallback>
          {localMode
            ? 'Für dieses Thema liegt kein Materialtext in der App. Gespeicherte Aufgaben werden mit ihrer Musterlösung verglichen; Vorlagen prüft die App nur formal (Umfang, Themenbezug, Beispiel, Aufbau). Die fachliche Richtigkeit bleibt dort offen.'
            : 'Für dieses Thema liegt kein Materialtext in der App. Die KI bewertet deine Antworten nach allgemeinem Erwartungshorizont zum Thema.'}
        </p>
      ) : null}

      {aiMissing ? (
        <p
          className="dc-practice__ai dc-practice__local"
          role="status"
          data-practice-ai="none"
          data-practice-local-note="missing-key"
        >
          <strong>{READINESS_NO_AI}</strong> {localPracticeNote('missing-key', { prefix: false })}
        </p>
      ) : ai.offline ? (
        <p
          className="dc-practice__ai dc-practice__local"
          role="status"
          data-practice-ai="offline"
          data-practice-local-note="offline"
        >
          <strong>KI gerade offline.</strong> {localPracticeNote('offline', { prefix: false })}
        </p>
      ) : ai.loading ? (
        <p className="dc-practice__ai">KI-Zugang wird geprüft …</p>
      ) : quotaBlocked ? (
        <p
          className="dc-practice__ai dc-practice__local"
          role="status"
          data-practice-quota="empty"
          data-practice-local-note="quota"
        >
          <strong>Keine KI-Aktion mehr frei.</strong> {localPracticeNote('quota', { prefix: false })}
        </p>
      ) : aiLimitReached ? (
        <p
          className="dc-practice__ai dc-practice__local"
          role="status"
          data-practice-local-note="limit"
        >
          <strong>KI-Kostenbremse erreicht.</strong> {localPracticeNote('limit', { prefix: false })}
        </p>
      ) : null}

      <div className="dc-practice__actions">
        {quota && !localMode ? (
          <span className="dc-practice__cost" data-practice-cost>
            <AiCost quota={quota} />
          </span>
        ) : null}
        {canStart ? (
          <button
            type="button"
            className="btn btn--primary"
            onClick={startRound}
            data-practice-start
            data-practice-mode={localMode ? 'local' : 'ai'}
          >
            <BookOpen size={17} aria-hidden="true" />
            {localMode ? 'Runde ohne KI starten' : 'Runde starten'}
          </button>
        ) : null}
        {aiMissing && onOpenSettings ? (
          <button
            type="button"
            className="btn btn--soft"
            onClick={openSettings}
            data-practice-open-settings
          >
            <Settings size={17} aria-hidden="true" />
            KI-Schlüssel einrichten
          </button>
        ) : null}
        {!aiMissing && localMode && onOpenSettings ? (
          <button
            type="button"
            className="btn btn--soft"
            onClick={openSettings}
            data-practice-open-settings
          >
            <Settings size={17} aria-hidden="true" />
            Zu den Einstellungen
          </button>
        ) : null}
        {canCompletePlan && !canStart ? (
          <button
            type="button"
            className="btn btn--soft"
            onClick={finishWithoutRound}
            data-practice-complete
          >
            <CheckCircle2 size={17} aria-hidden="true" />
            Ohne Runde als erledigt markieren
          </button>
        ) : null}
        <button type="button" className="btn btn--ghost" onClick={onClose} data-practice-close-intro>
          {canStart ? 'Später weiter' : 'Schließen'}
        </button>
      </div>

      {canStart && localMode ? (
        <p className="learn-quiet dc-practice__hint" data-practice-local-hint>
          Diese Runde kostet keine KI-Aktion und funktioniert auch ohne Internet. Gespeicherte
          Aufgaben werden wiederverwendet, der Rest kommt aus dem Thema.
        </p>
      ) : canStart ? (
        <p className="learn-quiet dc-practice__hint">
          Die ganze Runde kostet 1 Aktion. Abbrechen vor der Abgabe kostet keine Aktion.
        </p>
      ) : null}
    </>
  );

  const renderRunning = () => (
    <>
      <div className="dc-practice__progress-head">
        <span>
          Aufgabe {currentIndex + 1} von {tasks.length}
        </span>
        <span className="dc-practice__step-meta">
          <Clock size={13} aria-hidden="true" />
          {entry.minutes || 15} Min.
        </span>
      </div>
      <div
        className="dc-practice__progress"
        role="progressbar"
        aria-label="Fortschritt der Runde"
        aria-valuemin={1}
        aria-valuemax={tasks.length}
        aria-valuenow={currentIndex + 1}
      >
        <span className={`dc-w-${Math.max(0, Math.min(100, Math.round(tasks.length ? ((currentIndex + 1) / tasks.length) * 100 : 0)))}`} />
      </div>

      {currentTask ? (
        <div className="dc-practice__task">
          <div className="dc-practice__task-meta">
            <span className="learn-pill">{currentTask.difficultyLabel}</span>
            <span>{currentTask.focusLabel}</span>
          </div>
          <TaskOrigin
            subject={entry.subjectName || round.subjectName}
            grade={state?.meta?.grade}
            topic={currentTask.topic}
            origin={currentTask.origin || (localMode ? 'stored' : 'local')}
          />
          <p className="dc-practice__prompt">{currentTask.prompt}</p>
          <div className="field">
            <label htmlFor="dc-study-practice-answer">
              Deine Antwort zu Aufgabe {currentIndex + 1}
            </label>
            <textarea
              ref={answerRef}
              id="dc-study-practice-answer"
              rows={6}
              value={currentAnswer}
              onChange={(event) => changeAnswer(event.target.value)}
              placeholder="Stichpunkte, Regeln, Beispiel oder Rechenweg"
              data-study-practice-answer
              disabled={isGrading}
            />
          </div>
          <p className="learn-quiet dc-practice__input-hint">
            Leer lassen ergibt 0 Punkte. Du kannst die Aufgabe auch überspringen und am Ende alle
            Antworten zusammen abgeben.
          </p>
        </div>
      ) : null}

      {session?.error ? (
        <p className="form-error" role="alert" data-practice-error>
          {session.error}
        </p>
      ) : null}

      {isGrading ? (
        <p className="dc-practice__ai" role="status" data-practice-grading>
          {localMode
            ? 'Deine Antworten werden lokal mit der Musterlösung verglichen. Es wird keine KI-Aktion verbraucht.'
            : 'Deine Antworten werden zusammen bewertet. Das dauert einen Moment und kostet 1 Aktion.'}
        </p>
      ) : null}

      {cancelConfirm ? (
        <div
          className="dc-practice__confirm"
          role="alertdialog"
          aria-label="Runde abbrechen?"
          data-practice-cancel-confirm
        >
          <p>
            <strong>Runde abbrechen?</strong> Deine Antworten werden nicht gespeichert. Es wird
            keine Aktion verbraucht.
          </p>
          <div className="dc-practice__actions">
            <button
              ref={cancelNoRef}
              type="button"
              className="btn btn--primary btn--sm"
              onClick={() => setCancelConfirm(false)}
              data-practice-cancel-no
            >
              Weiter lernen
            </button>
            <button
              type="button"
              className="btn btn--ghost btn--sm"
              onClick={confirmCancel}
              data-practice-cancel-yes
            >
              Runde abbrechen
            </button>
          </div>
        </div>
      ) : (
        <div className="dc-practice__actions">
          <button
            type="button"
            className="btn btn--ghost"
            onClick={() => setCancelConfirm(true)}
            disabled={isGrading}
            data-practice-cancel
          >
            Abbrechen
          </button>
          {currentIndex > 0 ? (
            <button
              type="button"
              className="btn btn--ghost"
              onClick={goBack}
              disabled={isGrading}
              data-practice-back
            >
              Zurück
            </button>
          ) : null}
          <button
            type="button"
            className="btn btn--primary"
            onClick={goNext}
            disabled={isGrading}
            data-practice-next={isLastStep ? 'submit' : 'step'}
            data-practice-submit={isLastStep ? '' : undefined}
          >
            {isGrading ? (
              'Wird bewertet …'
            ) : isLastStep ? (
              <>
                <Sparkles size={17} aria-hidden="true" />
                {localMode ? 'Runde abgeben' : 'Runde abgeben und bewerten'}
              </>
            ) : (
              <>
                Weiter
                <ArrowRight size={17} aria-hidden="true" />
              </>
            )}
          </button>
        </div>
      )}

      {!cancelConfirm && isLastStep && !isGrading ? (
        <p className="learn-quiet dc-practice__hint">
          {localMode
            ? `${answeredCount} von ${tasks.length} Aufgaben beantwortet. Die Abgabe ist kostenlos und vergleicht lokal mit der Musterlösung.`
            : `${answeredCount} von ${tasks.length} Aufgaben beantwortet. Die Abgabe kostet 1 Aktion und bewertet alle Antworten zusammen.`}
        </p>
      ) : null}
    </>
  );

  const renderResult = () => (
    <>
      <div
        className="dc-practice__result"
        role="status"
        data-practice-result
        data-practice-grade={view?.grade ?? 'none'}
      >
        <div className="dc-practice__result-head">
          <Sparkles size={17} aria-hidden="true" />
          <strong>{view?.pointsLabel}</strong>
          <span className="pill">{view?.gradeLabel || 'Keine Note'}</span>
        </div>
        <p>{view?.feedback}</p>
        <p className="dc-practice__grade-note">{view?.gradeNote}</p>
        <p className="dc-practice__counted">
          {view?.grade
            ? 'Zählt jetzt zur Prüfungsreife und zum Notenverlauf.'
            : 'Ohne Antwort keine Wertung: Die Runde wird ohne Note gespeichert.'}
        </p>
        {view?.mode === 'local' ? (
          <p className="dc-practice__local-result" data-practice-local-result>
            <CheckCircle2 size={15} aria-hidden="true" />
            {hasFallbackTasks
              ? 'Diese Runde lief ohne KI: Gespeicherte Aufgaben wurden mit der Musterlösung verglichen, Vorlagen ohne Materialtext nur formal geprüft. Es wurde keine KI-Aktion verbraucht.'
              : 'Diese Runde lief ohne KI: Deine Antworten wurden lokal mit der Musterlösung verglichen. Es wurde keine KI-Aktion verbraucht.'}
          </p>
        ) : null}
      </div>

      <ol className="dc-practice__round-results" aria-label="Ergebnis je Aufgabe">
        {(result?.tasks || []).map((task, index) => (
          <li key={task.id} data-practice-task-result={task.id} data-practice-points={task.earnedPoints}>
            <div className="dc-practice__task-result-head">
              <span className="learn-pill">
                {index + 1} · {task.difficultyLabel || `Aufgabe ${index + 1}`}
              </span>
              <strong>
                {formatPointNumber(task.earnedPoints)} von {formatPointNumber(task.points)} Punkten
              </strong>
            </div>
            <TaskOrigin
              compact
              subject={entry.subjectName || round.subjectName}
              grade={state?.meta?.grade}
              topic={task.topic}
              origin={task.origin || (localMode ? 'stored' : 'local')}
            />
            <p className="dc-practice__task-prompt">{task.prompt}</p>
            <p className="dc-practice__task-feedback">
              {task.empty ? 'Keine Antwort abgegeben.' : task.feedback}
            </p>
            <p className="dc-practice__task-hint">
              <strong>Verbesserung:</strong> {task.hint}
            </p>
          </li>
        ))}
      </ol>

      <div className="dc-practice__actions">
        {next ? (
          <button
            type="button"
            className="btn btn--primary"
            onClick={followNext}
            data-practice-next-action={next.kind}
          >
            {next.kind === 'cards' ? (
              <Layers size={17} aria-hidden="true" />
            ) : (
              <BookOpen size={17} aria-hidden="true" />
            )}
            {next.label}
          </button>
        ) : null}
        <button
          type="button"
          className="btn btn--soft"
          onClick={restartRound}
          data-practice-restart
        >
          <RotateCcw size={16} aria-hidden="true" />
          Nochmal üben
        </button>
        <button
          ref={resultCloseRef}
          type="button"
          className="btn btn--ghost"
          onClick={onClose}
          data-practice-close-result
        >
          Fertig
        </button>
      </div>
    </>
  );

  return (
    <Modal
      title={title}
      subtitle={subtitle}
      onClose={requestClose}
      returnFocusSelector='[data-modal-return-focus="plan-practice"]'
      size="md"
    >
      <div className="dc-practice" data-study-practice data-practice-phase={phase}>
        {phase === 'intro' ? renderIntro() : null}
        {phase === 'running' || phase === 'grading' ? renderRunning() : null}
        {phase === 'result' ? renderResult() : null}
      </div>
    </Modal>
  );
}
