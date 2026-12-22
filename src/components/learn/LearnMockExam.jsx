import { useEffect, useRef, useState } from 'react';
import {
  BookOpenCheck,
  CheckCircle2,
  ClipboardCheck,
  Clock,
  Info,
  Plus,
  Sparkles,
  TriangleAlert,
  XCircle,
} from 'lucide-react';
import EmptyState from '../EmptyState.jsx';
import Modal from '../Modal.jsx';
import { AiCost } from '../AiPlanUi.jsx';
import SourcePickerFields, { useSourceSelection } from './SourcePickerFields.jsx';
import ReuseOffer from './ReuseOffer.jsx';
import { GradeDelta, GradeLegend, GradeRing, TaskGradeCard } from './GradeUi.jsx';
import { formatWeekdayDate, toDateKey } from '../../lib/dates.js';
import {
  compareGradeResults,
  ensureTaskRubric,
  evaluateAttemptSummary,
  evaluateTaskGrade,
  findPreviousAttemptResult,
  findPreviousTaskResult,
} from '../../lib/grades.js';
import { learnApi } from '../../lib/learnApi.js';
import { pickText } from '../../lib/runtime.js';
import { IS_PUBLIC_APP } from '../../lib/appVariant.js';
import { buildGenerationInput } from '../../lib/learnSources.js';
import {
  applyMockAttempt,
  artifactMockAttempts,
  buildGenerationContext,
  createMockArtifact,
  findExistingArtifact,
  sourceHashFor,
} from '../../lib/library.js';
import {
  costLine,
  examTypeLabel,
  getAllExams,
  learnId,
  normalizeLearning,
  nowIso,
} from '../../lib/learning.js';
import {
  formatPoints,
  mockTopicSummary,
  sourceLabelFor,
} from '../../lib/study.js';

function dayLabel(iso) {
  const date = new Date(iso || '');
  if (Number.isNaN(date.getTime())) return '';
  return formatWeekdayDate(toDateKey(date));
}

function formatClock(totalSeconds) {
  const seconds = Math.max(0, Math.round(Number(totalSeconds) || 0));
  const hours = Math.floor(seconds / 3600);
  const minutes = Math.floor((seconds % 3600) / 60);
  const rest = seconds % 60;
  const pad = (value) => String(value).padStart(2, '0');
  return hours > 0 ? `${hours}:${pad(minutes)}:${pad(rest)}` : `${pad(minutes)}:${pad(rest)}`;
}

function sourceLine(sources, task) {
  const label = sourceLabelFor(sources, task?.sourceIds);
  if (!label && !task?.sourceQuote) return null;
  return (
    <div className="learn-source-box">
      <strong>Quelle</strong>
      {label ? <p>{label}</p> : null}
      {task?.sourceQuote ? <blockquote>„{task.sourceQuote}“</blockquote> : null}
    </div>
  );
}

// ---------------------------------------------------------------------------
// Probeklausur erstellen
// ---------------------------------------------------------------------------

function MockGenerateModal({ state, learning, ai, onAiState, onGenerated, onReuse, onClose, onOpenTab, onNavigate, quota = null, onRunAiAction }) {
  const selection = useSourceSelection(state, learning);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const quotaBlocked = Boolean(quota && quota.remaining <= 0);
  const quotaNeedsSecondAction = Boolean(quota && quota.remaining === 1);
  const nothingAvailable = !selection.notesAvailable && !selection.materialsAvailable;
  const exams = getAllExams(state);
  const previewInput = nothingAvailable
    ? null
    : buildGenerationInput({
        state,
        learning,
        mode: selection.mode,
        note: selection.selectedNote,
        subjectId: selection.subjectId,
        examId: selection.examId,
        selectedIds: selection.selectedIds,
      });
  const previewSubjectId =
    selection.mode === 'note' ? selection.selectedNote?.subjectId || '' : selection.subjectId;
  const previewExamId =
    selection.mode === 'note' ? selection.selectedNote?.examId || null : selection.examId || null;
  const existing =
    previewInput && !previewInput.error && !(selection.mode === 'materials' && selection.tooLong)
      ? findExistingArtifact(
          learning,
          buildGenerationContext({
            kind: 'mock',
            subjectId: previewSubjectId,
            examId: previewExamId,
            topic: previewInput.topic,
            sources: previewInput.sources,
          }),
        )
      : null;
  const chosenExam =
    selection.mode === 'note'
      ? selection.selectedNote?.examId
        ? exams.find(
            (exam) =>
              exam.id === selection.selectedNote.examId || exam.refId === selection.selectedNote.examId,
          ) || null
        : null
      : exams.find((exam) => exam.id === selection.examId) || null;

  const handleGenerate = async (event) => {
    event.preventDefault();
    if (busy) return;
    if (quotaBlocked) {
      setError('Alle KI-Aktionen für diesen Monat sind aufgebraucht. Öffne „Dayclear Pro“ für die Pläne.');
      return;
    }
    setError('');
    const input = buildGenerationInput({
      state,
      learning,
      mode: selection.mode,
      note: selection.selectedNote,
      subjectId: selection.subjectId,
      examId: selection.examId,
      selectedIds: selection.selectedIds,
    });
    if (input.error) {
      setError(input.error);
      return;
    }
    if (selection.mode === 'materials' && selection.tooLong) {
      setError('Der ausgewählte Text ist zu lang. Wähle weniger Materialien aus.');
      return;
    }
    setBusy(true);
    try {
      const generate = () =>
        learnApi.generateMockExam({
          topic: input.topic,
          subjectName: input.subjectName,
          examTitle: input.examTitle,
          examType: chosenExam ? examTypeLabel(chosenExam.type) : '',
          sources: input.sources,
        });
      const data = await (onRunAiAction ? onRunAiAction('mock', generate) : generate());
      if (data.state) onAiState(data.state);
      const result = data.result;
      if (!result?.tasks?.length) {
        setError('Die KI hat keine Aufgaben erstellt. Bitte versuche es noch einmal.');
        return;
      }
      const subjectId =
        selection.mode === 'note' ? selection.selectedNote?.subjectId || '' : selection.subjectId;
      const examId =
        selection.mode === 'note' ? selection.selectedNote?.examId || null : selection.examId || null;
      onGenerated(
        {
          title: result.title || input.examTitle || input.topic || 'Probeklausur',
          subjectName: input.subjectName,
          examTitle: input.examTitle,
          subjectId,
          examId,
          durationMinutes: result.durationMinutes || 45,
          instructions: result.instructions || '',
          tasks: result.tasks.map((task, index) => ({
            ...task,
            id: task.id || `T${index + 1}`,
          })),
          sources: data.sources || [],
          estimate: data.estimate || null,
          createdAt: nowIso(),
        },
        {
          subjectName: input.subjectName,
          topic: input.topic,
          sourceHash: sourceHashFor(input.sources),
        },
      );
    } catch (err) {
      if (err?.data?.state) onAiState(err.data.state);
      setError(err?.message || 'Die Probeklausur konnte nicht erstellt werden.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <Modal
      title="Probeklausur erstellen"
      subtitle="Aufgaben im Stil einer echten Arbeit, mit Zeitvorgabe und Punkten."
      onClose={onClose}
      size="lg"
    >
      {nothingAvailable ? (
        <div className="form-stack">
          <div className="learn-hint" role="note">
            <Info size={17} aria-hidden="true" />
            <div>
              <p>
                Es gibt noch keine Lernzettel oder Materialien mit Text. Erstelle zuerst einen
                Lernzettel oder füge bei einem Material Text ein.
              </p>
            </div>
          </div>
          <div className="modal__actions">
            <button type="button" className="btn btn--ghost" onClick={onClose}>
              Schließen
            </button>
            <button
              type="button"
              className="btn btn--primary"
              onClick={() => {
                onClose();
                onOpenTab('materials');
              }}
            >
              Zu den Materialien
            </button>
          </div>
        </div>
      ) : (
        <form className="form-stack" onSubmit={handleGenerate}>
          <SourcePickerFields learning={learning} selection={selection} />

          {IS_PUBLIC_APP ? <ReuseOffer artifact={existing} onUse={onReuse} busy={busy} /> : null}

          {quotaNeedsSecondAction ? (
            <div className="learn-hint" role="note">
              <Info size={17} aria-hidden="true" />
              <div>
                <p>
                  Du hast noch 1 Aktion. Für die Auswertung nach der Abgabe wird eine weitere
                  Aktion benötigt. Ohne Auswertung bleiben deine Aufgaben gespeichert.
                </p>
              </div>
            </div>
          ) : null}

          <div className="learn-disclaimer" role="note">
            <TriangleAlert size={17} aria-hidden="true" />
            <p>
              <strong>Die KI kann Fehler machen.</strong> Die Grundlage wird an{' '}
              {IS_PUBLIC_APP ? 'deinen KI-Anbieter' : ai.providerName || 'den KI-Anbieter'} gesendet.
              Die Auswertung ist eine Übungshilfe
              und ersetzt keine Note.
            </p>
          </div>

          {error ? (
            <p className="form-error" role="alert">
              {error}
            </p>
          ) : null}

          {quotaBlocked ? (
            <div className="learn-hint" role="note">
              <Info size={17} aria-hidden="true" />
              <div>
                <p>
                  Keine KI-Aktionen mehr übrig. Gespeicherte Probeklausuren bleiben nutzbar.{' '}
                  <button
                    type="button"
                    className="text-link"
                    onClick={() => {
                      onClose();
                      onNavigate?.('plans');
                    }}
                  >
                    Dayclear Pro ansehen
                  </button>
                </p>
              </div>
            </div>
          ) : null}

          <div className="modal__actions">
            <button type="button" className="btn btn--ghost" onClick={onClose} disabled={busy}>
              Abbrechen
            </button>
            <span className="ai-action-stack">
              <button
                type="submit"
                className="btn btn--primary"
                disabled={
                  busy ||
                  quotaBlocked ||
                  (selection.mode === 'note'
                    ? !selection.selectedNote
                    : !selection.selectedMaterials.length || selection.tooLong)
                }
              >
                <Sparkles size={16} aria-hidden="true" />
                {busy
                  ? 'Probeklausur wird erstellt …'
                  : IS_PUBLIC_APP && existing
                    ? 'Neu erstellen'
                    : 'Probeklausur erstellen'}
              </button>
              <AiCost quota={quota} />
            </span>
          </div>
        </form>
      )}
    </Modal>
  );
}

// ---------------------------------------------------------------------------
// Probeklausur-Sitzung
// ---------------------------------------------------------------------------

export function MockSession({ session, onComplete, onClose, requestConfirm, onAiState, replay = false, previousAttempt = null, quota = null, onRunAiAction, onNavigatePlans, learning = null }) {
  const quotaBlocked = Boolean(quota && quota.remaining <= 0 && !replay);
  const [phase, setPhase] = useState('intro');
  const [durationMinutes, setDurationMinutes] = useState(session.durationMinutes || 45);
  const [introError, setIntroError] = useState('');
  const [remaining, setRemaining] = useState((session.durationMinutes || 45) * 60);
  const [endAt, setEndAt] = useState(null);
  const [startedAtMs, setStartedAtMs] = useState(null);
  const [answers, setAnswers] = useState(() =>
    Object.fromEntries(session.tasks.map((task) => [task.id, ''])),
  );
  const [error, setError] = useState('');
  const [result, setResult] = useState(null);
  const submittedRef = useRef(false);
  const submitExamRef = useRef(null);

  useEffect(() => {
    if (phase !== 'running' || !endAt) return undefined;
    const tick = () => setRemaining(Math.max(0, Math.ceil((endAt - Date.now()) / 1000)));
    tick();
    const timer = window.setInterval(tick, 475);
    return () => window.clearInterval(timer);
  }, [phase, endAt]);

  useEffect(() => {
    if (phase === 'running' && remaining === 0 && !submittedRef.current) {
      submittedRef.current = true;
      submitExamRef.current?.();
    }
  }, [phase, remaining]);

  const submitExam = async () => {
    const usedSeconds = startedAtMs
      ? Math.min(durationMinutes * 60, Math.round((Date.now() - startedAtMs) / 1000))
      : 0;
    if (replay) {
      const source = previousAttempt;
      const evaluated = session.tasks.map((task, index) => {
        const previousTask =
          (source?.tasks || []).find((entry) => entry.id === task.id) || source?.tasks?.[index] || null;
        const maxPoints = Number(task.points) || 0;
        return {
          id: task.id || `T${index + 1}`,
          topic: task.topic,
          prompt: task.prompt,
          points: maxPoints,
          answer: task.answer,
          explanation: task.explanation || '',
          sourceIds: task.sourceIds || [],
          sourceQuote: task.sourceQuote || '',
          userAnswer: String(answers[task.id] || '').trim() || previousTask?.userAnswer || '',
          earnedPoints: previousTask ? Number(previousTask.earnedPoints) || 0 : 0,
          feedback: previousTask?.feedback || '',
          missing: previousTask?.missing || '',
          repeat: previousTask?.repeat || '',
          criteria: previousTask?.criteria || task.criteria || [],
          grade: previousTask?.grade ?? null,
          percent: previousTask?.percent ?? null,
          verdict: previousTask?.verdict || '',
          reason: previousTask?.reason || '',
          strengths: previousTask?.strengths || [],
          improvements: previousTask?.improvements || [],
          example: previousTask?.example || '',
          empty: previousTask?.empty === true,
        };
      });
      const totalPoints = evaluated.reduce((sum, task) => sum + task.points, 0);
      const earnedPoints = source
        ? evaluated.reduce((sum, task) => sum + task.earnedPoints, 0)
        : 0;
      setResult({
        id: source?.id || learnId('mock'),
        title: session.title,
        subjectId: session.subjectId || '',
        examId: session.examId || null,
        sources: session.sources || [],
        tasks: evaluated,
        totalPoints,
        earnedPoints,
        durationMinutes,
        timeUsedSeconds: usedSeconds,
        instructions: session.instructions || '',
        createdAt: source?.createdAt || session.createdAt || nowIso(),
        completedAt: source?.completedAt || nowIso(),
      });
      setPhase('result');
      return;
    }
    const payloadTasks = session.tasks.map((task, index) => ({
      id: `T${index + 1}`,
      topic: task.topic,
      prompt: task.prompt,
      points: task.points,
      answer: task.answer,
      explanation: task.explanation || '',
      criteria: ensureTaskRubric(task),
      sourceIds: task.sourceIds || [],
      sourceQuote: task.sourceQuote || '',
    }));
    const answerPayload = Object.fromEntries(
      session.tasks.map((task, index) => [`T${index + 1}`, String(answers[task.id] || '').trim()]),
    );
    if (Object.values(answerPayload).every((value) => !value)) {
      const evaluated = payloadTasks.map((task, index) => {
        const maxPoints = Number(task.points) || 0;
        const emptyGrade = evaluateTaskGrade({
          task: { ...task, userAnswer: '' },
          earnedPoints: 0,
          empty: true,
        });
        return {
          id: `T${index + 1}`,
          topic: task.topic,
          prompt: task.prompt,
          points: maxPoints,
          answer: task.answer,
          explanation: task.explanation || '',
          sourceIds: task.sourceIds || [],
          sourceQuote: task.sourceQuote || '',
          userAnswer: '',
          earnedPoints: 0,
          feedback: emptyGrade.feedback || '',
          missing: emptyGrade.missing || '',
          repeat: emptyGrade.repeat || '',
          criteria: emptyGrade.criteria || [],
          grade: null,
          percent: 0,
          verdict: emptyGrade.verdict || '',
          reason: emptyGrade.reason || '',
          strengths: [],
          improvements: emptyGrade.improvements || [],
          example: emptyGrade.example || '',
          empty: true,
        };
      });
      const emptyAttempt = {
        id: learnId('mock'),
        libraryId: session.libraryId || null,
        title: session.title,
        subjectId: session.subjectId || '',
        examId: session.examId || null,
        sources: session.sources || [],
        tasks: evaluated,
        totalPoints: evaluated.reduce((sum, task) => sum + task.points, 0),
        earnedPoints: 0,
        durationMinutes,
        timeUsedSeconds: usedSeconds,
        instructions: session.instructions || '',
        createdAt: session.createdAt || nowIso(),
        completedAt: nowIso(),
      };
      setResult(emptyAttempt);
      setPhase('result');
      onComplete(emptyAttempt);
      return;
    }
    if (quotaBlocked) {
      setError(
        'Alle KI-Aktionen für diesen Monat sind aufgebraucht. Für die Auswertung wird 1 Aktion benötigt; öffne „Dayclear Pro“ für die Pläne.',
      );
      return;
    }
    setPhase('grading');
    setError('');
    try {
      const grade = () =>
        learnApi.gradeMockExam({
          tasks: payloadTasks,
          answers: answerPayload,
          subjectName: session.subjectName,
          examTitle: session.examTitle,
        });
      const data = await (onRunAiAction ? onRunAiAction('mock-grade', grade) : grade());
      if (data.state) onAiState(data.state);
      const results = data.result?.results || [];
      const evaluated = session.tasks.map((task, index) => {
        const id = `T${index + 1}`;
        const graded = results.find((entry) => entry.id === id) || results[index] || null;
        const maxPoints = Number(task.points) || 0;
        const earned = graded
          ? Math.min(maxPoints, Math.max(0, Number(graded.points) || 0))
          : 0;
        return {
          id,
          topic: task.topic,
          prompt: task.prompt,
          points: maxPoints,
          answer: task.answer,
          explanation: task.explanation || '',
          sourceIds: task.sourceIds || [],
          sourceQuote: task.sourceQuote || '',
          userAnswer: answerPayload[id] || '',
          earnedPoints: earned,
          feedback: graded?.feedback || '',
          missing: graded?.missing || '',
          repeat: graded?.repeat || '',
          criteria: graded?.criteria || [],
          grade: graded?.grade ?? null,
          percent: graded?.percent ?? null,
          verdict: graded?.verdict || '',
          reason: graded?.reason || '',
          strengths: graded?.strengths || [],
          improvements: graded?.improvements || [],
          example: graded?.example || '',
          empty: graded?.empty === true,
        };
      });
      const totalPoints = evaluated.reduce((sum, task) => sum + task.points, 0);
      const earnedPoints = evaluated.reduce((sum, task) => sum + task.earnedPoints, 0);
      const attempt = {
        id: learnId('mock'),
        libraryId: session.libraryId || null,
        title: session.title,
        subjectId: session.subjectId || '',
        examId: session.examId || null,
        sources: session.sources || [],
        tasks: evaluated,
        totalPoints,
        earnedPoints,
        durationMinutes,
        timeUsedSeconds: usedSeconds,
        instructions: session.instructions || '',
        createdAt: session.createdAt || nowIso(),
        completedAt: nowIso(),
      };
      setResult(attempt);
      setPhase('result');
      onComplete(attempt);
    } catch (err) {
      if (err?.data?.state) onAiState(err.data.state);
      setError(err?.message || 'Die Probeklausur konnte nicht ausgewertet werden.');
      setPhase('grading-error');
      submittedRef.current = false;
    }
  };
  submitExamRef.current = submitExam;

  const startExam = () => {
    if (!replay && quotaBlocked) {
      setIntroError(
        'Alle KI-Aktionen für diesen Monat sind aufgebraucht. Die Auswertung braucht 1 Aktion; öffne „Dayclear Pro“ für die Pläne.',
      );
      return;
    }
    const minutes = Number(durationMinutes);
    if (!Number.isFinite(minutes) || minutes < 10 || minutes > 180) {
      setIntroError('Bitte wähle eine Zeitvorgabe zwischen 10 und 180 Minuten.');
      return;
    }
    const cleanMinutes = Math.round(minutes);
    setDurationMinutes(cleanMinutes);
    setIntroError('');
    setRemaining(cleanMinutes * 60);
    setEndAt(Date.now() + cleanMinutes * 60 * 1000);
    setStartedAtMs(Date.now());
    submittedRef.current = false;
    setPhase('running');
  };

  const requestSubmit = () => {
    if (phase !== 'running' || submittedRef.current) return;
    const unanswered = session.tasks.filter((task) => !String(answers[task.id] || '').trim()).length;
    if (unanswered > 0 && requestConfirm) {
      requestConfirm({
        title: replay ? 'Probeklausur abgeben?' : 'Probeklausur abgeben?',
        message: replay
          ? `${unanswered} ${unanswered === 1 ? 'Aufgabe ist' : 'Aufgaben sind'} noch ohne Antwort. Danach siehst du die gespeicherten Musterlösungen – ohne KI.`
          : `${unanswered} ${unanswered === 1 ? 'Aufgabe ist' : 'Aufgaben sind'} noch ohne Antwort. Abgegebene Aufgaben werden ausgewertet und gespeichert.`,
        confirmLabel: replay ? 'Trotzdem ansehen' : 'Trotzdem abgeben',
        onConfirm: () => {
          submittedRef.current = true;
          submitExamRef.current?.();
        },
      });
    } else {
      submittedRef.current = true;
      submitExam();
    }
  };

  const requestClose = () => {
    if (phase === 'grading-error') {
      onClose();
      return;
    }
    if (phase === 'running' || phase === 'grading') {
      if (requestConfirm) {
        requestConfirm({
          title: 'Probeklausur abbrechen?',
          message: 'Die bisherigen Antworten werden nicht gespeichert.',
          confirmLabel: 'Abbrechen und schließen',
          onConfirm: onClose,
        });
      } else {
        onClose();
      }
      return;
    }
    onClose();
  };

  if (phase === 'intro') {
    const totalPoints = session.tasks.reduce((sum, task) => sum + (Number(task.points) || 0), 0);
    return (
      <Modal
        title={replay ? 'Probeklausur wiederholen' : 'Probeklausur'}
        subtitle={session.title}
        onClose={onClose}
        size="lg"
      >
        <div className="form-stack">
          <div className="learn-mock-intro">
            <div className="learn-mock-intro__stat">
              <Clock size={17} aria-hidden="true" />
              <span>Zeitvorgabe</span>
              <strong>
                <label className="learn-hidden-input" htmlFor="learn-mock-duration">
                  Zeitvorgabe in Minuten
                </label>
                <input
                  id="learn-mock-duration"
                  type="number"
                  min="10"
                  max="180"
                  value={durationMinutes}
                  onChange={(event) => setDurationMinutes(event.target.value)}
                />{' '}
                Min.
              </strong>
            </div>
            <div className="learn-mock-intro__stat">
              <ClipboardCheck size={17} aria-hidden="true" />
              <span>Aufgaben</span>
              <strong>{session.tasks.length}</strong>
            </div>
            <div className="learn-mock-intro__stat">
              <CheckCircle2 size={17} aria-hidden="true" />
              <span>Punkte</span>
              <strong>{formatPoints(totalPoints)}</strong>
            </div>
          </div>

          {session.instructions ? (
            <p className="learn-quiet">
              <strong>Hinweise:</strong> {session.instructions}
            </p>
          ) : null}

          <ol className="learn-mock-overview">
            {session.tasks.map((task, index) => (
              <li key={task.id || index}>
                <span className="learn-pill">{task.topic}</span>
                <span className="learn-mock-overview__text">
                  {task.prompt.length > 160 ? `${task.prompt.slice(0, 160)}…` : task.prompt}
                </span>
                <span className="learn-pill">
                  {formatPoints(task.points)} {Number(task.points) === 1 ? 'Punkt' : 'Punkte'}
                </span>
              </li>
            ))}
          </ol>

          {!replay && session.estimate ? <p className="learn-quiet">{costLine(session.estimate)}.</p> : null}
          {replay && previousAttempt ? (
            <p className="learn-quiet">
              Letzte Auswertung: {formatPoints(previousAttempt.earnedPoints)} von{' '}
              {formatPoints(previousAttempt.totalPoints)} Punkten
              {previousAttempt.totalPoints
                ? ` (${Math.round((previousAttempt.earnedPoints / previousAttempt.totalPoints) * 100)} %)`
                : ''}
              .
            </p>
          ) : null}

          {!replay && quotaBlocked ? (
            <div className="learn-hint" role="note">
              <Info size={17} aria-hidden="true" />
              <div>
                <p>
                  Keine KI-Aktionen mehr übrig: Die Auswertung nach der Abgabe braucht 1 Aktion.
                  Deine Aufgaben bleiben gespeichert.{' '}
                  <button
                    type="button"
                    className="text-link"
                    onClick={() => {
                      onClose();
                      onNavigatePlans?.();
                    }}
                  >
                    Dayclear Pro ansehen
                  </button>
                </p>
              </div>
            </div>
          ) : null}

          <div className="learn-hint" role="note">
            <Info size={17} aria-hidden="true" />
            <div>
              <p>
                {replay
                  ? 'Du gehst die gespeicherten Aufgaben noch einmal durch. Danach siehst du die Musterlösungen und deine letzte Auswertung – ohne KI und ohne neuen Aufruf.'
                  : 'Die Zeit läuft, sobald du startest. Du kannst deine Antworten bis zur Abgabe ändern. Bei Ablauf der Zeit wird automatisch abgegeben.'}
              </p>
            </div>
          </div>

          {replay ? (
            <p className="ai-cost ai-cost--free ai-cost--block">
              Wiederholung ohne KI – kostet keine Aktion.
            </p>
          ) : null}

          {introError ? (
            <p className="form-error" role="alert">
              {introError}
            </p>
          ) : null}

          <div className="modal__actions">
            <button type="button" className="btn btn--ghost" onClick={onClose}>
              Abbrechen
            </button>
            <button
              type="button"
              className="btn btn--primary"
              onClick={startExam}
              disabled={!replay && quotaBlocked}
              data-autofocus
            >
              <Clock size={16} aria-hidden="true" />
              {replay ? 'Erneut durchgehen' : 'Probeklausur starten'}
            </button>
          </div>
        </div>
      </Modal>
    );
  }

  if (phase === 'grading' || phase === 'grading-error') {
    const unanswered = session.tasks.filter((task) => !String(answers[task.id] || '').trim()).length;
    return (
      <Modal
        title="Probeklausur"
        subtitle={session.title}
        onClose={requestClose}
        size="lg"
      >
        <div className="learn-practice-done">
          <span className="learn-practice-done__icon tone-violet" aria-hidden="true">
            <Sparkles size={26} />
          </span>
          <h3>
            {phase === 'grading' ? 'Auswertung läuft …' : 'Auswertung nicht möglich'}
          </h3>
          <p>
            {phase === 'grading'
              ? 'Die KI bewertet deine Antworten nach dem Sinn und vergibt Punkte je Aufgabe.'
              : error}
          </p>
          {phase === 'grading-error' ? (
            <div className="modal__actions">
              <button type="button" className="btn btn--ghost" onClick={onClose}>
                Schließen
              </button>
              <span className="ai-action-stack">
                <button
                  type="button"
                  className="btn btn--primary"
                  onClick={() => {
                    submittedRef.current = true;
                    submitExam();
                  }}
                  disabled={!replay && quotaBlocked}
                >
                  Erneut auswerten
                </button>
                {replay ? <AiCost free /> : <AiCost quota={quota} />}
              </span>
            </div>
          ) : (
            <p className="learn-quiet">
              {unanswered > 0
                ? `${unanswered} ${unanswered === 1 ? 'Aufgabe bleibt' : 'Aufgaben bleiben'} ohne Antwort.`
                : 'Alle Aufgaben sind beantwortet.'}
            </p>
          )}
        </div>
      </Modal>
    );
  }

  if (phase === 'result' && result) {
    const percent = result.totalPoints
      ? Math.round((result.earnedPoints / result.totalPoints) * 100)
      : 0;
    const topics = mockTopicSummary(result.tasks);
    const strong = topics.filter((topic) => topic.strong);
    const weak = topics.filter((topic) => !topic.strong);
    const hasEvaluation = !(replay && !previousAttempt);
    const publicGrade = IS_PUBLIC_APP && hasEvaluation;
    const summary = publicGrade ? evaluateAttemptSummary(result, 'mock') : null;
    const history = learning?.gradeHistory || [];
    const previousAttemptEntry = summary
      ? findPreviousAttemptResult(history, {
          excludeAttemptId: result.id,
          kind: 'mock',
          libraryId: result.libraryId || '',
          subjectId: result.subjectId || '',
        })
      : null;
    const comparison =
      summary && previousAttemptEntry ? compareGradeResults(summary, previousAttemptEntry) : null;
    const previousTaskFor = (index) => {
      const taskSummary = summary?.tasks?.[index];
      if (!taskSummary) return null;
      const hit = findPreviousTaskResult(history, {
        excludeAttemptId: result.id,
        kind: 'mock',
        libraryId: result.libraryId || '',
        subjectId: result.subjectId || '',
        taskKey: taskSummary.taskKey,
        topicKey: taskSummary.topicKey,
      });
      return hit?.task
        ? {
            ...hit.task,
            completedAt: hit.entry?.completedAt || hit.task.completedAt || '',
          }
        : null;
    };
    return (
      <Modal
        title={replay ? 'Probeklausur durchgehen' : 'Auswertung der Probeklausur'}
        subtitle={result.title}
        onClose={onClose}
        size="lg"
      >
        {publicGrade && summary ? (
          <>
            <section className="grade-hero glass" data-grade-hero>
              <GradeRing percent={summary.percent} grade={summary.grade} />
              <div className="grade-hero__copy">
                <span className="grade-hero__eyebrow">
                  {replay ? 'Gespeicherte Auswertung · ohne neuen KI-Aufruf' : 'Auswertung der Probeklausur'}
                </span>
                <h3 className="grade-hero__key">
                  {formatPoints(summary.earnedPoints)} von {formatPoints(summary.totalPoints)},{' '}
                  {summary.grade ? `Note ${summary.grade}` : 'keine Note'}
                </h3>
                <p className="grade-hero__verdict">{summary.verdict}</p>
                <p className="grade-hero__reason">{summary.reason}</p>
                <div className="grade-hero__delta">
                  <GradeDelta comparison={comparison} />
                </div>
                <p className="grade-hero__meta">
                  {replay
                    ? `Letzte Auswertung · ${summary.percent} %`
                    : `${summary.percent} % · ${formatClock(result.timeUsedSeconds)} von ${result.durationMinutes} Min. genutzt`}
                </p>
              </div>
            </section>
            <GradeLegend />
          </>
        ) : replay && previousAttempt ? (
          <div className="learn-practice-done learn-mock-result-head">
            <span
              className={`learn-practice-done__icon ${percent >= 67 ? 'tone-teal' : 'tone-amber'}`}
              aria-hidden="true"
            >
              {percent >= 67 ? <CheckCircle2 size={26} /> : <BookOpenCheck size={26} />}
            </span>
            <h3>
              {formatPoints(result.earnedPoints)} von {formatPoints(result.totalPoints)} Punkten
            </h3>
            <p>Letzte Auswertung · {percent} % · ohne neuen KI-Aufruf</p>
          </div>
        ) : replay ? (
          <div className="learn-hint" role="note">
            <Info size={17} aria-hidden="true" />
            <div>
              <p>
                Musterlösungen der gespeicherten Probeklausur. Es wurde keine KI aufgerufen und
                keine neue Auswertung erzeugt.
              </p>
            </div>
          </div>
        ) : (
          <div className="learn-practice-done learn-mock-result-head">
            <span
              className={`learn-practice-done__icon ${percent >= 67 ? 'tone-teal' : 'tone-amber'}`}
              aria-hidden="true"
            >
              {percent >= 67 ? <CheckCircle2 size={26} /> : <BookOpenCheck size={26} />}
            </span>
            <h3>
              {formatPoints(result.earnedPoints)} von {formatPoints(result.totalPoints)} Punkten
            </h3>
            <p>
              {percent} % · {formatClock(result.timeUsedSeconds)} von {result.durationMinutes} Min.
              genutzt
            </p>
          </div>
        )}

        {!replay ? (
        <section className="learn-mock-topics" aria-label="Themenauswertung">
          <div>
            <h4 className="learn-mini-title">Das sitzt</h4>
            {strong.length ? (
              <div className="learn-chip-group">
                {strong.map((topic) => (
                  <span key={topic.topic} className="learn-topic-chip is-strong">
                    <CheckCircle2 size={13} aria-hidden="true" />
                    {topic.topic} · {topic.pct} %
                  </span>
                ))}
              </div>
            ) : (
              <p className="learn-quiet">Noch kein Thema über zwei Drittel der Punkte.</p>
            )}
          </div>
          <div>
            <h4 className="learn-mini-title">Das musst du noch üben</h4>
            {weak.length ? (
              <div className="learn-chip-group">
                {weak.map((topic) => (
                  <span key={topic.topic} className="learn-topic-chip is-weak">
                    <TriangleAlert size={13} aria-hidden="true" />
                    {topic.topic} · {topic.pct} %
                  </span>
                ))}
              </div>
            ) : (
              <p className="learn-quiet">Alle Themen sitzen über zwei Drittel der Punkte.</p>
            )}
          </div>
        </section>
        ) : null}

        {IS_PUBLIC_APP && hasEvaluation ? (
          <div className="grade-task-list">
            {result.tasks.map((task, index) => (
              <div key={task.id || index} className="grade-task-wrap">
                <TaskGradeCard
                  task={task}
                  number={index + 1}
                  previous={previousTaskFor(index)}
                  replay={replay}
                />
                {sourceLine(result.sources, task)}
              </div>
            ))}
          </div>
        ) : (
          <div className="learn-quiz-review">
            {result.tasks.map((task, index) => {
              const taskPercent = task.points ? Math.round((task.earnedPoints / task.points) * 100) : 0;
              const full = replay && !previousAttempt ? true : task.earnedPoints >= task.points;
              return (
                <article
                  key={task.id}
                  className={`learn-quiz-review__item${full ? ' is-correct' : ' is-wrong'}`}
                >
                  <div className="learn-quiz-review__head">
                    <span className="learn-pill">{task.topic}</span>
                    <span className="learn-quiz-review__points">
                      {full ? (
                        <CheckCircle2 size={15} aria-hidden="true" />
                      ) : (
                        <XCircle size={15} aria-hidden="true" />
                      )}
                      {replay && !previousAttempt
                        ? `${formatPoints(task.points)} ${Number(task.points) === 1 ? 'Punkt' : 'Punkte'}`
                        : `${formatPoints(task.earnedPoints)} von ${formatPoints(task.points)} Punkten (${taskPercent} %)`}
                    </span>
                  </div>
                  <p className="learn-quiz-review__prompt">
                    {index + 1}. {task.prompt}
                  </p>
                  <p className="learn-quiz-review__answer">
                    <strong>{replay ? 'Deine Antwort aus dem Durchgang:' : 'Deine Antwort:'}</strong>{' '}
                    {task.userAnswer ? task.userAnswer : 'Keine Antwort abgegeben.'}
                  </p>
                  {task.feedback ? (
                    <p className="learn-quiz-review__explain">{task.feedback}</p>
                  ) : null}
                  <p className="learn-quiz-review__answer">
                    <strong>Musterlösung:</strong> {task.answer}
                  </p>
                  {task.explanation ? (
                    <p className="learn-quiz-review__explain">{task.explanation}</p>
                  ) : null}
                  {sourceLine(result.sources, task)}
                </article>
              );
            })}
          </div>
        )}

        <div className="modal__actions">
          <button type="button" className="btn btn--primary" onClick={onClose}>
            Schließen
          </button>
        </div>
      </Modal>
    );
  }

  const unanswered = session.tasks.filter((task) => !String(answers[task.id] || '').trim()).length;
  return (
    <Modal
      title="Probeklausur läuft"
      subtitle={session.title}
      onClose={requestClose}
      size="lg"
    >
      <div className="learn-mock-bar">
        <div className="learn-mock-timer" role="timer" aria-label="Verbleibende Zeit">
          <Clock size={18} aria-hidden="true" />
          <strong>{formatClock(remaining)}</strong>
          <span>verbleibend</span>
        </div>
        <div className="learn-mock-bar__actions">
          <span className="learn-quiet">
            {session.tasks.length - unanswered} von {session.tasks.length} beantwortet
          </span>
          <span className="ai-action-stack">
            <button
              type="button"
              className="btn btn--primary"
              onClick={requestSubmit}
              disabled={!replay && quotaBlocked}
            >
              {replay ? 'Lösungen ansehen' : 'Abgeben'}
            </button>
            {replay ? <AiCost free /> : <AiCost quota={quota} />}
          </span>
        </div>
      </div>

      {!replay && quotaBlocked ? (
        <div className="learn-hint" role="note">
          <Info size={17} aria-hidden="true" />
          <div>
            <p>
              Die Auswertung braucht 1 Aktion, aber für diesen Monat ist keine mehr übrig.{' '}
              <button
                type="button"
                className="text-link"
                onClick={() => {
                  onClose();
                  onNavigatePlans?.();
                }}
              >
                Dayclear Pro ansehen
              </button>
            </p>
          </div>
        </div>
      ) : null}

      {error ? (
        <p className="form-error" role="alert">
          {error}
        </p>
      ) : null}

      <div className="learn-mock-tasks">
        {session.tasks.map((task, index) => (
          <article key={task.id} className="learn-mock-task">
            <div className="learn-mock-task__head">
              <strong>Aufgabe {index + 1}</strong>
              <span className="learn-pill">{task.topic}</span>
              <span className="learn-pill">
                {formatPoints(task.points)} {Number(task.points) === 1 ? 'Punkt' : 'Punkte'}
              </span>
            </div>
            <p className="learn-mock-task__prompt">{task.prompt}</p>
            <div className="field">
              <label htmlFor={`learn-mock-answer-${index}`}>Deine Antwort</label>
              <textarea
                id={`learn-mock-answer-${index}`}
                rows={4}
                value={answers[task.id] || ''}
                onChange={(event) =>
                  setAnswers((previous) => ({ ...previous, [task.id]: event.target.value }))
                }
                placeholder="Antwort, Rechenweg oder Stichpunkte"
                maxLength={2000}
              />
            </div>
          </article>
        ))}
      </div>

      <div className="modal__actions">
        <button type="button" className="btn btn--ghost" onClick={requestClose}>
          Abbrechen
        </button>
        <span className="ai-action-stack">
          <button
            type="button"
            className="btn btn--primary"
            onClick={requestSubmit}
            disabled={!replay && quotaBlocked}
          >
            {replay ? 'Lösungen ansehen' : 'Abgeben'}
          </button>
          {replay ? <AiCost free /> : <AiCost quota={quota} />}
        </span>
      </div>
    </Modal>
  );
}

// ---------------------------------------------------------------------------
// Probeklausur-Bereich
// ---------------------------------------------------------------------------

export default function LearnMockExam({
  state,
  learning,
  mutate,
  requestConfirm,
  ai,
  onAiState,
  onNavigate,
  onOpenTab,
  quota = null,
  onRunAiAction,
}) {
  const [generateOpen, setGenerateOpen] = useState(false);
  const [session, setSession] = useState(null);
  const [feedback, setFeedback] = useState('');

  const quotaBlocked = Boolean(quota && quota.remaining <= 0);
  const aiReady = ai.hasKey && !ai.limitReached && !ai.offline && !quotaBlocked;
  const attempts = [...learning.mockAttempts].sort((a, b) =>
    String(b.completedAt || '').localeCompare(String(a.completedAt || '')),
  );
  const subjectFor = (subjectId) => learning.subjects.find((subject) => subject.id === subjectId) || null;

  const recordAttempt = (attempt) => {
    mutate((previous) => ({ learning: applyMockAttempt(previous.learning, attempt) }));
    setFeedback('Probeklausur ausgewertet und gespeichert.');
  };

  const handleGenerated = (nextSession, meta = {}) => {
    const now = nowIso();
    let libraryId = null;
    if (IS_PUBLIC_APP) {
      const artifact = createMockArtifact({
        title: nextSession.title,
        subjectId: nextSession.subjectId || '',
        subjectName: meta.subjectName || nextSession.subjectName || '',
        examId: nextSession.examId || null,
        topic: meta.topic || '',
        sources: nextSession.sources || [],
        sourceHash: meta.sourceHash || '',
        tasks: nextSession.tasks || [],
        durationMinutes: nextSession.durationMinutes || 45,
        instructions: nextSession.instructions || '',
        createdAt: nextSession.createdAt || now,
      });
      libraryId = artifact.id;
      mutate((previous) => {
        const current = normalizeLearning(previous.learning);
        return {
          learning: { ...current, library: [artifact, ...current.library].slice(0, 200) },
        };
      });
    }
    setGenerateOpen(false);
    setFeedback(
      IS_PUBLIC_APP ? 'Probeklausur gespeichert. Du kannst sie ohne KI erneut durchgehen.' : '',
    );
    setSession({ ...nextSession, libraryId, replay: false });
  };

  const handleReuse = (artifact) => {
    setGenerateOpen(false);
    const latest = artifactMockAttempts(learning, artifact.id)[0] || null;
    setSession({
      replay: true,
      previousAttempt: latest,
      libraryId: artifact.id,
      title: artifact.title,
      subjectName: artifact.subjectName || '',
      examTitle: '',
      subjectId: artifact.subjectId || '',
      examId: artifact.examId || null,
      durationMinutes: artifact.durationMinutes || 45,
      instructions: artifact.instructions || '',
      tasks: artifact.tasks || [],
      sources: artifact.sources || [],
      createdAt: artifact.createdAt,
      startedAt: nowIso(),
    });
    setFeedback('Gespeicherte Probeklausur geöffnet – ohne neuen KI-Aufruf.');
  };

  const lead = attempts.length
    ? `${attempts.length} ${attempts.length === 1 ? 'Probeklausur' : 'Probeklausuren'} ausgewertet`
    : 'Noch keine Probeklausur geschrieben.';

  return (
    <div className="learn-panel">
      <div className="view-toolbar">
        <p className="view-toolbar__lead">{lead}</p>
        <span className="ai-action-stack ai-action-stack--toolbar">
          <button
            type="button"
            className="btn btn--primary"
            onClick={() => setGenerateOpen(true)}
            disabled={IS_PUBLIC_APP && !aiReady}
          >
            <Plus size={18} aria-hidden="true" />
            Probeklausur erstellen
          </button>
          <AiCost quota={quota} />
        </span>
      </div>

      {!ai.loading && !aiReady && (learning.materials.length > 0 || learning.notes.length > 0) ? (
        <div className="learn-hint" role="note">
          <Info size={17} aria-hidden="true" />
          <div>
            {ai.offline ? (
              <p>
                {pickText(
                  'Die KI-Einstellungen konnten in diesem Browser nicht geladen werden. Probeklausur und Auswertung sind gerade nicht erreichbar; lade die Seite neu und versuche es noch einmal.',
                  'Die KI-Einstellungen konnten nicht geladen werden. Probeklausur und Auswertung gehen gerade nicht; starte Tagesklar am PC neu.',
                )}
              </p>
            ) : !ai.hasKey ? (
              <p>
                Für Probeklausur und Auswertung fehlt ein KI-Schlüssel.{' '}
                <button type="button" className="text-link" onClick={() => onNavigate('settings')}>
                  KI in den Einstellungen einrichten
                </button>
              </p>
            ) : quotaBlocked ? (
              <p>
                Alle KI-Aktionen für diesen Monat sind aufgebraucht. Gespeicherte Probeklausuren
                kannst du weiter ohne KI durchgehen.{' '}
                <button type="button" className="text-link" onClick={() => onNavigate('plans')}>
                  Dayclear Pro ansehen
                </button>
              </p>
            ) : (
              <p>
                Das Monatslimit für KI ist erreicht. Erhöhe das Limit in den Einstellungen, um
                weitere Probeklausuren zu schreiben.{' '}
                <button type="button" className="text-link" onClick={() => onNavigate('settings')}>
                  Zu den KI-Einstellungen
                </button>
              </p>
            )}
          </div>
        </div>
      ) : null}

      {feedback ? (
        <p className="learn-feedback" role="status">
          {feedback}
        </p>
      ) : null}

      {attempts.length === 0 ? (
        <div className="glass panel-pad">
          <EmptyState
            icon={BookOpenCheck}
            tone="violet"
            title="Noch keine Probeklausur"
            text="Die KI erstellt Aufgaben im Stil deiner Arbeit, mit Zeitvorgabe und Punkten. Nach der Abgabe siehst du, welche Themen sitzen und welche nicht."
          >
            <span className="ai-action-stack ai-action-stack--toolbar">
              <button
                type="button"
                className="btn btn--soft btn--sm"
                onClick={() => setGenerateOpen(true)}
                disabled={IS_PUBLIC_APP && !aiReady}
              >
                <Plus size={16} aria-hidden="true" />
                Erste Probeklausur erstellen
              </button>
              <AiCost quota={quota} />
            </span>
          </EmptyState>
        </div>
      ) : (
        <section className="glass panel-pad" aria-labelledby="learn-mock-history-title">
          <h3 id="learn-mock-history-title" className="learn-section-title">
            Letzte Probeklausuren
          </h3>
          <ul className="learn-result-list learn-result-list--stack">
            {attempts.slice(0, 8).map((attempt) => {
              const percent = attempt.totalPoints
                ? Math.round((attempt.earnedPoints / attempt.totalPoints) * 100)
                : 0;
              const subject = subjectFor(attempt.subjectId);
              const topics = mockTopicSummary(attempt.tasks);
              const strong = topics.filter((topic) => topic.strong);
              const weak = topics.filter((topic) => !topic.strong);
              return (
                <li key={attempt.id}>
                  <div className="learn-result-list__main">
                    <strong>{attempt.title}</strong>
                    <span className="learn-quiet">
                      {dayLabel(attempt.completedAt)}
                      {subject ? ` · ${subject.name}` : ''} · {formatClock(attempt.timeUsedSeconds)}{' '}
                      von {attempt.durationMinutes} Min.
                    </span>
                  </div>
                  <span className="learn-result-list__score">
                    {formatPoints(attempt.earnedPoints)} / {formatPoints(attempt.totalPoints)} Pkt.
                    {' '}· {percent} %
                  </span>
                  <div className="learn-mock-topics learn-mock-topics--compact">
                    {strong.length ? (
                      <div>
                        <span className="learn-quiet">Sitzt:</span>{' '}
                        {strong.map((topic) => (
                          <span key={topic.topic} className="learn-topic-chip is-strong">
                            {topic.topic}
                          </span>
                        ))}
                      </div>
                    ) : null}
                    {weak.length ? (
                      <div>
                        <span className="learn-quiet">Üben:</span>{' '}
                        {weak.map((topic) => (
                          <span key={topic.topic} className="learn-topic-chip is-weak">
                            {topic.topic}
                          </span>
                        ))}
                      </div>
                    ) : null}
                  </div>
                </li>
              );
            })}
          </ul>
        </section>
      )}

      {generateOpen ? (
        <MockGenerateModal
          state={state}
          learning={learning}
          ai={ai}
          onAiState={onAiState}
          onGenerated={handleGenerated}
          onReuse={handleReuse}
          onClose={() => setGenerateOpen(false)}
          onOpenTab={onOpenTab}
          onNavigate={onNavigate}
          quota={quota}
          onRunAiAction={onRunAiAction}
        />
      ) : null}

      {session ? (
        <MockSession
          key={`${session.libraryId || 'new'}-${session.replay ? 'replay' : 'run'}-${session.startedAt || session.createdAt || session.title}`}
          session={session}
          replay={session.replay === true}
          previousAttempt={session.previousAttempt || null}
          requestConfirm={requestConfirm}
          onAiState={onAiState}
          onComplete={recordAttempt}
          onClose={() => setSession(null)}
          quota={quota}
          learning={learning}
          onRunAiAction={onRunAiAction}
          onNavigatePlans={() => {
            setSession(null);
            onNavigate?.('plans');
          }}
        />
      ) : null}
    </div>
  );
}
