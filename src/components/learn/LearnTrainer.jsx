import { useEffect, useMemo, useRef, useState } from 'react';
import {
  BookOpenCheck,
  CalendarDays,
  CheckCircle2,
  ClipboardCheck,
  Clock,
  GraduationCap,
  Info,
  Layers,
  Play,
  Plus,
  RotateCcw,
  Sparkles,
  Trash2,
  TriangleAlert,
  XCircle,
} from 'lucide-react';
import EmptyState from '../EmptyState.jsx';
import Modal from '../Modal.jsx';
import { AiCost } from '../AiPlanUi.jsx';
import ReuseOffer from './ReuseOffer.jsx';
import { GradeDelta, GradeLegend, GradeRing, TaskGradeCard } from './GradeUi.jsx';
import { MockSession } from './LearnMockExam.jsx';
import {
  compareGradeResults,
  ensureTaskRubric,
  evaluateAttemptSummary,
  evaluateTaskGrade,
  findPreviousAttemptResult,
  findPreviousTaskResult,
} from '../../lib/grades.js';
import { SubjectBadge } from './SubjectGlyph.jsx';
import { formatWeekdayDate, toDateKey } from '../../lib/dates.js';
import { learnApi } from '../../lib/learnApi.js';
import { pickText } from '../../lib/runtime.js';
import {
  costLine,
  dueCards,
  examDisplayTitle,
  getAllExams,
  learnId,
  normalizeLearning,
  nowIso,
} from '../../lib/learning.js';
import {
  completePlanTasksForTrainer,
  formatPoints,
  mockTopicSummary,
  planEntryUnitLabel,
  sourceLabelFor,
  todayPlanEntries,
} from '../../lib/study.js';
import { findTopicPackage, mergePackageTopics } from '../../lib/topicPackages.js';
import { IS_PUBLIC_APP } from '../../lib/appVariant.js';
import {
  applyMockAttempt,
  artifactMockAttempts,
  buildGenerationContext,
  createMockArtifact,
  findExistingArtifact,
  sourceHashFor,
} from '../../lib/library.js';
import {
  buildTrainerReport,
  buildTrainerSources,
  suggestTrainerTopics,
  trainerStepLabel,
  trainerTopicSourceLabel,
  updateTrainerReviews,
} from '../../lib/trainer.js';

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

function aiUnavailableText(ai, online = true, quotaBlocked = false) {
  if (online === false) {
    return pickText(
      'Du bist offline. Aufgaben erzeugen und bewerten geht erst wieder mit Internetverbindung. Themen, gespeicherte Musterlösungen und Karteikarten bleiben nutzbar.',
      'Du bist offline. Aufgaben erzeugen und bewerten brauchen eine Internetverbindung. Themen, gespeicherte Musterlösungen und Karteikarten bleiben nutzbar.',
    );
  }
  if (ai.loading) return 'KI-Zugang wird geprüft …';
  if (ai.offline) {
    return pickText(
      'Die KI-Einstellungen konnten in diesem Browser nicht geladen werden. Aufgaben erzeugen und bewerten geht gerade nicht; lade die Seite neu.',
      'Die KI-Einstellungen konnten nicht geladen werden. Aufgaben erzeugen und bewerten gehen gerade nicht; starte Tagesklar am PC neu.',
    );
  }
  if (!ai.hasKey) return 'Für Aufgaben und Bewertung fehlt ein KI-Schlüssel.';
  if (quotaBlocked) return 'Alle KI-Aktionen für diesen Monat sind aufgebraucht.';
  if (ai.limitReached) return 'Das Monatslimit für KI ist erreicht.';
  return '';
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
// Aufgabe erzeugen
// ---------------------------------------------------------------------------

function TrainerGenerateModal({
  learning,
  report,
  initial,
  ai,
  online = true,
  publicGrade = '',
  onAiState,
  onGenerated,
  onReuse,
  onClose,
  onNavigate,
  quota = null,
  onRunAiAction,
}) {
  const subject = report.subject;
  const topics = useMemo(() => {
    const list = report.topics.map((topic) => topic.title);
    const wanted = String(initial.topic || '').replace(/\s+/g, ' ').trim().slice(0, 90);
    if (!wanted) return list;
    if (list.some((title) => title.toLowerCase() === wanted.toLowerCase())) return list;
    // A plan topic can be entered freely. Keep it selectable even when it is not
    // yet in the trainer topic list, so "Jetzt üben" opens the right topic.
    return [wanted, ...list];
  }, [report.topics, initial.topic]);
  const [mode, setMode] = useState(initial.mode === 'full' ? 'full' : 'single');
  const [topic, setTopic] = useState(() => {
    const wanted = String(initial.topic || '').replace(/\s+/g, ' ').trim().slice(0, 90);
    if (!wanted) return topics[0] || '';
    return topics.find((title) => title.toLowerCase() === wanted.toLowerCase()) || wanted;
  });
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const quotaBlocked = Boolean(quota && quota.remaining <= 0);
  const quotaNeedsSecondAction = Boolean(quota && quota.remaining === 1);
  const aiReady = Boolean(
    ai.hasKey &&
      !ai.limitReached &&
      !ai.offline &&
      !ai.loading &&
      online !== false &&
      !quotaBlocked,
  );
  const preview = useMemo(
    () => buildTrainerSources(learning, subject.id, mode === 'single' ? topic : ''),
    [learning, subject.id, mode, topic],
  );
  const hasSources = preview.sources.length > 0;
  const trainerTopic = mode === 'single' ? String(topic || '').trim() : 'Ganzer Durchlauf';
  const existing =
    IS_PUBLIC_APP && preview.sources.length
      ? findExistingArtifact(
          learning,
          buildGenerationContext({
            kind: 'mock',
            subjectId: subject.id,
            topic: trainerTopic,
            sources: preview.sources,
          }),
        )
      : null;

  const handleGenerate = async (event) => {
    event.preventDefault();
    if (busy) return;
    if (quotaBlocked) {
      setError('Alle KI-Aktionen für diesen Monat sind aufgebraucht. Öffne „Dayclear Pro“ für die Pläne.');
      return;
    }
    if (!aiReady) return;
    setError('');
    if (mode === 'single' && !topic) {
      setError('Bitte wähle ein Thema für die Aufgabe aus.');
      return;
    }
    setBusy(true);
    let session = null;
    try {
      const generate = () =>
        learnApi.generateMockExam({
          trainerMode: mode,
          focusTopic: mode === 'single' ? topic : '',
          subjectName: subject.name,
          examTitle: IS_PUBLIC_APP ? 'Abschlussprüfung' : 'Abschlussprüfung (10. Klasse)',
          examType: 'Abschlussprüfung',
          allowGeneralKnowledge: true,
          sources: preview.sources,
        });
      const data = await (onRunAiAction ? onRunAiAction('trainer', generate) : generate());
      if (data.state) onAiState(data.state);
      const result = data.result;
      if (!result?.tasks?.length) {
        setError('Die KI hat keine Aufgabe erstellt. Bitte versuche es noch einmal.');
      } else {
        const runId = learnId('trainer-run');
        const tasks = result.tasks.map((task, index) => ({
          ...task,
          id: `T${index + 1}`,
          minutes:
            Number(task.minutes) ||
            (mode === 'single' ? 20 : Math.max(5, Math.round((Number(task.points) || 5) * 1.5))),
        }));
        session = {
          runId,
          id: runId,
          title:
            result.title ||
            (mode === 'single' ? topic : `Abschlussprüfung · ${subject.name}`),
          subjectId: subject.id,
          subjectName: subject.name,
          examTitle: IS_PUBLIC_APP
            ? `Abschlussprüfung · ${subject.name}`
            : `Abschlussprüfung (10. Klasse) · ${subject.name}`,
          mode,
          focusTopic: mode === 'single' ? topic : '',
          durationMinutes:
            Number(result.durationMinutes) ||
            (mode === 'single' ? tasks[0].minutes : 60),
          instructions: result.instructions || '',
          tasks,
          sources: data.sources || [],
          estimate: data.estimate || null,
          createdAt: nowIso(),
        };
      }
    } catch (err) {
      if (err?.data?.state) onAiState(err.data.state);
      setError(err?.message || 'Die Aufgabe konnte nicht erstellt werden.');
    } finally {
      setBusy(false);
    }
    if (session) {
      onGenerated(session, {
        subjectName: subject.name,
        topic: mode === 'single' ? String(topic || '').trim() : 'Ganzer Durchlauf',
        sourceHash: sourceHashFor(preview.sources),
      });
    }
  };

  return (
    <Modal
      title="Aufgabe erzeugen"
      subtitle={
        IS_PUBLIC_APP
          ? `${subject.name} · Prüfungsaufgaben passend zu deinem Profil${publicGrade ? ` (Klasse ${publicGrade})` : ''}`
          : `${subject.name} · im Stil der deutschen Abschlussprüfung (10. Klasse)`
      }
      onClose={onClose}
      size="lg"
    >
      <form className="form-stack" onSubmit={handleGenerate}>
        <fieldset className="learn-picker">
          <legend>Umfang</legend>
          <div className="learn-trainer-mode">
            <button
              type="button"
              className={`btn ${mode === 'single' ? 'btn--primary' : 'btn--soft'}`}
              aria-pressed={mode === 'single'}
              onClick={() => setMode('single')}
            >
              Ein Thema
            </button>
            <button
              type="button"
              className={`btn ${mode === 'full' ? 'btn--primary' : 'btn--soft'}`}
              aria-pressed={mode === 'full'}
              onClick={() => setMode('full')}
            >
              Ganzer Durchlauf
            </button>
          </div>
        </fieldset>

        {mode === 'single' ? (
          <div className="field">
            <label htmlFor="trainer-modal-topic">Thema</label>
            <select
              id="trainer-modal-topic"
              value={topic}
              onChange={(event) => setTopic(event.target.value)}
            >
              {topics.map((title) => (
                <option key={title} value={title}>
                  {title}
                </option>
              ))}
            </select>
          </div>
        ) : (
          <p className="learn-quiet">
            Die KI erstellt 4 bis 6 Aufgaben quer durch die Themen des Fachs, mit Punkten,
            Zeitvorgabe und Musterlösungen.
          </p>
        )}

        {hasSources ? (
          <div className="learn-hint" role="note">
            <Info size={17} aria-hidden="true" />
            <div>
              <p>
                <strong>Quellen werden automatisch genutzt:</strong>{' '}
                {preview.noteCount > 0 ? `${preview.noteCount} Lernzettel` : ''}
                {preview.noteCount > 0 && preview.materialCount > 0 ? ' und ' : ''}
                {preview.materialCount > 0
                  ? `${preview.materialCount} ${preview.materialCount === 1 ? 'Material' : 'Materialien'}`
                  : ''}{' '}
                mit Text ({preview.totalChars.toLocaleString('de-DE')} Zeichen).
              </p>
              <p className="learn-quiet learn-trainer-source-titles">
                {preview.sources.map((source) => source.title).join(' · ')}
              </p>
            </div>
          </div>
        ) : (
          <div className="learn-disclaimer" role="note">
            <TriangleAlert size={17} aria-hidden="true" />
            <p>
              <strong>Keine Materialien mit Text gefunden.</strong>{' '}
              {IS_PUBLIC_APP
                ? `Die KI erstellt die Aufgabe aus allgemeinem Lehrplanwissen${
                    publicGrade ? ` für Klasse ${publicGrade}` : ''
                  } und nennt keine erfundenen Quellen.`
                : 'Die KI erstellt die Aufgabe aus allgemeinem Lehrplanwissen der 10. Klasse und nennt keine erfundenen Quellen.'}
            </p>
          </div>
        )}

        {IS_PUBLIC_APP ? <ReuseOffer artifact={existing} onUse={onReuse} busy={busy} /> : null}

        {quotaNeedsSecondAction ? (
          <div className="learn-hint" role="note">
            <Info size={17} aria-hidden="true" />
            <div>
              <p>
                Du hast noch 1 Aktion. Für die Bewertung nach der Abgabe wird eine weitere Aktion
                benötigt. Ohne Bewertung bleibt die Aufgabe gespeichert.
              </p>
            </div>
          </div>
        ) : null}

        {!aiReady ? (
          <div className="learn-hint" role="note">
            <Info size={17} aria-hidden="true" />
            <div>
              <p>
                {aiUnavailableText(ai, online, quotaBlocked)}{' '}
                {online !== false && !ai.loading && !ai.offline && quotaBlocked ? (
                  <button
                    type="button"
                    className="text-link"
                    onClick={() => {
                      onClose();
                      if (onNavigate) onNavigate('plans');
                    }}
                  >
                    Dayclear Pro ansehen
                  </button>
                ) : online !== false && !ai.loading && !ai.offline ? (
                  <button
                    type="button"
                    className="text-link"
                    onClick={() => {
                      onClose();
                      if (onNavigate) onNavigate('settings');
                    }}
                  >
                    {ai.hasKey ? 'Zu den KI-Einstellungen' : 'KI in den Einstellungen einrichten'}
                  </button>
                ) : null}
              </p>
            </div>
          </div>
        ) : null}

        <div className="learn-disclaimer" role="note">
          <TriangleAlert size={17} aria-hidden="true" />
          <p>
            <strong>Die KI kann Fehler machen.</strong> Deine Materialien werden an{' '}
            {IS_PUBLIC_APP ? 'deinen KI-Anbieter' : ai.providerName || 'den KI-Anbieter'} gesendet.
            Die Bewertung ist eine Übungshilfe
            und ersetzt keine Note.
          </p>
        </div>

        {error ? (
          <p className="form-error" role="alert">
            {error}
          </p>
        ) : null}

        <div className="modal__actions">
          <button type="button" className="btn btn--ghost" onClick={onClose} disabled={busy}>
            Abbrechen
          </button>
          <span className="ai-action-stack">
            <button
              type="submit"
              className="btn btn--primary"
              disabled={busy || !aiReady || quotaBlocked || (mode === 'single' && !topic)}
            >
              <Sparkles size={16} aria-hidden="true" />
              {busy
                ? 'Aufgabe wird erstellt …'
                : IS_PUBLIC_APP && existing
                  ? 'Neu erstellen'
                  : mode === 'single'
                    ? 'Aufgabe erzeugen'
                    : 'Durchlauf erzeugen'}
            </button>
            <AiCost quota={quota} />
          </span>
        </div>
      </form>
    </Modal>
  );
}

// ---------------------------------------------------------------------------
// Themen aus Materialien übernehmen
// ---------------------------------------------------------------------------

function TrainerSuggestModal({ subject, suggestions, onAdd, onClose }) {
  return (
    <Modal
      title="Themen aus Materialien"
      subtitle={`Aus Lernzetteln und Materialien von ${subject.name}`}
      onClose={onClose}
      size="lg"
    >
      {suggestions.length ? (
        <div className="form-stack">
          <p className="learn-quiet">
            Das sind Überschriften und Titel aus deinen eigenen Unterlagen. Übernimm nur, was du
            wirklich üben willst.
          </p>
          <ul className="learn-trainer-suggest-list">
            {suggestions.map((item) => (
              <li key={`${item.source}-${item.title}`}>
                <div>
                  <strong>{item.title}</strong>
                  <span className="learn-quiet">
                    {item.source === 'note' ? 'Lernzettel' : 'Material'} · {item.detail}
                  </span>
                </div>
                <button
                  type="button"
                  className="btn btn--soft btn--sm"
                  onClick={() => onAdd(item)}
                >
                  <Plus size={15} aria-hidden="true" />
                  Übernehmen
                </button>
              </li>
            ))}
          </ul>
          <div className="modal__actions">
            <button type="button" className="btn btn--ghost" onClick={onClose}>
              Fertig
            </button>
            <button
              type="button"
              className="btn btn--primary"
              onClick={() => {
                onAdd(null);
                onClose();
              }}
            >
              Alle übernehmen ({suggestions.length})
            </button>
          </div>
        </div>
      ) : (
        <div className="form-stack">
          <p className="learn-quiet">
            Keine weiteren Vorschläge gefunden. Lege Themen von Hand an oder erstelle zuerst
            Lernzettel und Materialien mit Text.
          </p>
          <div className="modal__actions">
            <button type="button" className="btn btn--primary" onClick={onClose}>
              Schließen
            </button>
          </div>
        </div>
      )}
    </Modal>
  );
}

// ---------------------------------------------------------------------------
// Trainer-Sitzung: Aufgabe schreiben, abgeben, bewerten lassen
// ---------------------------------------------------------------------------

function TrainerSession({ session, onComplete, onClose, requestConfirm, onAiState, quota = null, onRunAiAction, onNavigatePlans, learning = null }) {
  const quotaBlocked = Boolean(quota && quota.remaining <= 0);
  const defaultMinutes = useMemo(() => {
    const raw = Number(
      session.mode === 'single'
        ? session.tasks[0]?.minutes || session.durationMinutes
        : session.durationMinutes,
    );
    return Math.min(180, Math.max(5, Math.round(raw || (session.mode === 'single' ? 20 : 60))));
  }, [session]);
  const [phase, setPhase] = useState('intro');
  const [durationMinutes, setDurationMinutes] = useState(defaultMinutes);
  const [introError, setIntroError] = useState('');
  const [remaining, setRemaining] = useState(defaultMinutes * 60);
  const [endAt, setEndAt] = useState(null);
  const [startedAtMs, setStartedAtMs] = useState(null);
  const [answers, setAnswers] = useState(() =>
    Object.fromEntries(session.tasks.map((task) => [task.id, ''])),
  );
  const [error, setError] = useState('');
  const [result, setResult] = useState(null);
  const submittedRef = useRef(false);
  const submitRef = useRef(null);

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
      submitRef.current?.();
    }
  }, [phase, remaining]);

  const submitSession = async () => {
    const usedSeconds = startedAtMs
      ? Math.min(durationMinutes * 60, Math.round((Date.now() - startedAtMs) / 1000))
      : 0;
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
          minutes: Number(session.tasks[index]?.minutes) || 0,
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
        id: session.runId || learnId('trainer-run'),
        runId: session.runId || session.id || learnId('trainer-run'),
        libraryId: session.libraryId || null,
        examId: null,
        title: session.title,
        subjectId: session.subjectId || '',
        focusTopic: session.focusTopic || '',
        mode: session.mode === 'full' ? 'full' : 'single',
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
        'Alle KI-Aktionen für diesen Monat sind aufgebraucht. Für die Bewertung wird 1 Aktion benötigt; öffne „Dayclear Pro“ für die Pläne.',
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
      const data = await (onRunAiAction ? onRunAiAction('trainer-grade', grade) : grade());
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
          minutes: Number(task.minutes) || 0,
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
      const attempt = {
        id: session.runId || learnId('trainer-run'),
        runId: session.runId || session.id || learnId('trainer-run'),
        libraryId: session.libraryId || null,
        examId: null,
        title: session.title,
        subjectId: session.subjectId || '',
        focusTopic: session.focusTopic || '',
        mode: session.mode === 'full' ? 'full' : 'single',
        sources: session.sources || [],
        tasks: evaluated,
        totalPoints: evaluated.reduce((sum, task) => sum + task.points, 0),
        earnedPoints: evaluated.reduce((sum, task) => sum + task.earnedPoints, 0),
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
      setError(err?.message || 'Die Aufgabe konnte nicht ausgewertet werden.');
      setPhase('grading-error');
      submittedRef.current = false;
    }
  };
  submitRef.current = submitSession;

  const startSession = () => {
    if (quotaBlocked) {
      setIntroError(
        'Alle KI-Aktionen für diesen Monat sind aufgebraucht. Die Bewertung braucht 1 Aktion; öffne „Dayclear Pro“ für die Pläne.',
      );
      return;
    }
    const minutes = Number(durationMinutes);
    if (!Number.isFinite(minutes) || minutes < 5 || minutes > 180) {
      setIntroError('Bitte wähle eine Zeitvorgabe zwischen 5 und 180 Minuten.');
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
        title: session.mode === 'full' ? 'Probeklausur abgeben?' : 'Aufgabe abgeben?',
        message: `${unanswered} ${unanswered === 1 ? 'Aufgabe ist' : 'Aufgaben sind'} noch ohne Antwort. Abgegebenes wird ausgewertet und gespeichert.`,
        confirmLabel: 'Trotzdem abgeben',
        onConfirm: () => {
          submittedRef.current = true;
          submitRef.current?.();
        },
      });
    } else {
      submittedRef.current = true;
      submitSession();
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
          title: 'Aufgabe abbrechen?',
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

  const sessionLabel = session.mode === 'full' ? 'Probeklausur · Ganzer Durchlauf' : 'Aufgabe üben';

  if (phase === 'intro') {
    const totalPoints = session.tasks.reduce((sum, task) => sum + (Number(task.points) || 0), 0);
    return (
      <Modal title={sessionLabel} subtitle={session.title} onClose={onClose} size="lg">
        <div className="form-stack">
          <div className="learn-mock-intro">
            <div className="learn-mock-intro__stat">
              <Clock size={17} aria-hidden="true" />
              <span>Zeitvorgabe</span>
              <strong>
                <label className="learn-hidden-input" htmlFor="learn-trainer-duration">
                  Zeitvorgabe in Minuten
                </label>
                <input
                  id="learn-trainer-duration"
                  type="number"
                  min="5"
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

          {session.focusTopic ? (
            <p className="learn-quiet">
              <strong>Thema:</strong> {session.focusTopic}
            </p>
          ) : null}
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

          {session.estimate ? <p className="learn-quiet">{costLine(session.estimate)}.</p> : null}

          <div className="learn-hint" role="note">
            <Info size={17} aria-hidden="true" />
            <div>
              <p>
                Die Zeit läuft, sobald du startest. Du kannst deine Antwort bis zur Abgabe ändern.
                Bei Ablauf der Zeit wird automatisch abgegeben und bewertet.
              </p>
            </div>
          </div>

          {quotaBlocked ? (
            <div className="learn-hint" role="note">
              <Info size={17} aria-hidden="true" />
              <div>
                <p>
                  Keine KI-Aktionen mehr übrig: Die Bewertung nach der Abgabe braucht 1 Aktion.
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
              onClick={startSession}
              disabled={quotaBlocked}
              data-autofocus
            >
              <Clock size={16} aria-hidden="true" />
              {session.mode === 'full' ? 'Probeklausur starten' : 'Aufgabe starten'}
            </button>
          </div>
        </div>
      </Modal>
    );
  }

  if (phase === 'grading' || phase === 'grading-error') {
    return (
      <Modal title={sessionLabel} subtitle={session.title} onClose={requestClose} size="lg">
        <div className="learn-practice-done">
          <span className="learn-practice-done__icon tone-violet" aria-hidden="true">
            <Sparkles size={26} />
          </span>
          <h3>{phase === 'grading' ? 'Bewertung läuft …' : 'Bewertung nicht möglich'}</h3>
          <p>
            {phase === 'grading'
              ? session.mode === 'full'
                ? 'Die KI bewertet deine Antworten nach dem Sinn, vergibt Punkte und nennt je Aufgabe, was gefehlt hat und was du wiederholen solltest.'
                : 'Die KI bewertet deine Antwort nach dem Sinn, vergibt Punkte und nennt, was gefehlt hat und was du wiederholen solltest.'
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
                    submitSession();
                  }}
                  disabled={quotaBlocked}
                >
                  Erneut bewerten
                </button>
                <AiCost quota={quota} />
              </span>
            </div>
          ) : (
            <p className="learn-quiet">
              {session.mode === 'full'
                ? 'Deine Antworten sind abgegeben. Bitte warte einen Moment.'
                : 'Deine Antwort ist abgegeben. Bitte warte einen Moment.'}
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
    const summary = IS_PUBLIC_APP ? evaluateAttemptSummary(result, 'trainer') : null;
    const history = learning?.gradeHistory || [];
    let comparison = null;
    if (summary) {
      if (summary.tasks.length === 1) {
        const only = summary.tasks[0];
        const hit = findPreviousTaskResult(history, {
          excludeAttemptId: result.id,
          kind: 'trainer',
          libraryId: result.libraryId || '',
          subjectId: result.subjectId || '',
          taskKey: only.taskKey,
          topicKey: only.topicKey,
        });
        if (hit) comparison = compareGradeResults(only, hit);
        else {
          const prevAttempt = findPreviousAttemptResult(history, {
            excludeAttemptId: result.id,
            kind: 'trainer',
            libraryId: result.libraryId || '',
            subjectId: result.subjectId || '',
          });
          if (prevAttempt) comparison = compareGradeResults(only, prevAttempt);
        }
      } else {
        const prevAttempt = findPreviousAttemptResult(history, {
          excludeAttemptId: result.id,
          kind: 'trainer',
          libraryId: result.libraryId || '',
          subjectId: result.subjectId || '',
        });
        if (prevAttempt) comparison = compareGradeResults(summary, prevAttempt);
      }
    }
    const previousTaskFor = (index) => {
      const taskSummary = summary?.tasks?.[index];
      if (!taskSummary) return null;
      const hit = findPreviousTaskResult(history, {
        excludeAttemptId: result.id,
        kind: 'trainer',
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
        title={session.mode === 'full' ? 'Auswertung der Probeklausur' : 'Auswertung der Aufgabe'}
        subtitle={result.title}
        onClose={onClose}
        size="lg"
      >
        {IS_PUBLIC_APP && summary ? (
          <>
            <section className="grade-hero glass" data-grade-hero>
              <GradeRing percent={summary.percent} grade={summary.grade} />
              <div className="grade-hero__copy">
                <span className="grade-hero__eyebrow">
                  {session.mode === 'full' ? 'Auswertung der Probeklausur' : 'Auswertung der Aufgabe'}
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
                  {summary.percent} % · {formatClock(result.timeUsedSeconds)} von {result.durationMinutes}{' '}
                  Min. genutzt · bewertet und gespeichert.
                </p>
              </div>
            </section>
            <GradeLegend />
          </>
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
            <p className="learn-quiet">
              Bewertet und gespeichert. Die nächste Wiederholung ist eingeplant.
            </p>
          </div>
        )}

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
            <h4 className="learn-mini-title">{weak.length ? 'Das musst du noch üben' : 'Alles sitzt'}</h4>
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
              <p className="learn-quiet">
                Alle Themen liegen über zwei Drittel der Punkte. Wiederhole sie in ein paar Tagen
                noch einmal.
              </p>
            )}
          </div>
        </section>

        {IS_PUBLIC_APP ? (
          <div className="grade-task-list">
            {result.tasks.map((task, index) => (
              <div key={task.id || index} className="grade-task-wrap">
                <TaskGradeCard
                  task={task}
                  number={index + 1}
                  previous={previousTaskFor(index)}
                />
                {sourceLine(result.sources, task)}
              </div>
            ))}
          </div>
        ) : (
          <div className="learn-quiz-review">
            {result.tasks.map((task, index) => {
              const taskPercent = task.points
                ? Math.round((task.earnedPoints / task.points) * 100)
                : 0;
              const full = task.earnedPoints >= task.points;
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
                      {formatPoints(task.earnedPoints)} von {formatPoints(task.points)} Punkten (
                      {taskPercent} %)
                    </span>
                  </div>
                  <p className="learn-quiz-review__prompt">
                    {index + 1}. {task.prompt}
                  </p>
                  <p className="learn-quiz-review__answer">
                    <strong>Deine Antwort:</strong>{' '}
                    {task.userAnswer ? task.userAnswer : 'Keine Antwort abgegeben.'}
                  </p>
                  {task.feedback ? (
                    <p className="learn-quiz-review__explain">
                      <strong>Bewertung:</strong> {task.feedback}
                    </p>
                  ) : null}
                  {task.missing ? (
                    <p className="learn-quiz-review__explain">
                      <strong>Was gefehlt hat:</strong> {task.missing}
                    </p>
                  ) : null}
                  {task.repeat ? (
                    <p className="learn-quiz-review__explain">
                      <strong>Das solltest du wiederholen:</strong> {task.repeat}
                    </p>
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
            Fertig
          </button>
        </div>
      </Modal>
    );
  }

  const unanswered = session.tasks.filter((task) => !String(answers[task.id] || '').trim()).length;
  return (
    <Modal
      title={session.mode === 'full' ? 'Probeklausur läuft' : 'Aufgabe läuft'}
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
              disabled={quotaBlocked}
            >
              Abgeben
            </button>
            <AiCost quota={quota} />
          </span>
        </div>
      </div>

      {quotaBlocked ? (
        <div className="learn-hint" role="note">
          <Info size={17} aria-hidden="true" />
          <div>
            <p>
              Die Bewertung braucht 1 Aktion, aber für diesen Monat ist keine mehr übrig.{' '}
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
              <label htmlFor={`learn-trainer-answer-${index}`}>Deine Antwort</label>
              <textarea
                id={`learn-trainer-answer-${index}`}
                rows={session.mode === 'full' ? 4 : 6}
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
            disabled={quotaBlocked}
          >
            Abgeben
          </button>
          <AiCost quota={quota} />
        </span>
      </div>
    </Modal>
  );
}

// ---------------------------------------------------------------------------
// Prüfungstrainer-Bereich
// ---------------------------------------------------------------------------

export default function LearnTrainer({
  state,
  learning,
  mutate,
  today,
  requestConfirm,
  ai,
  onAiState,
  onNavigate,
  onOpenTab,
  onStartCards,
  online = true,
  showWeeklyLink = true,
  trainerRequest = null,
  onTrainerRequestHandled,
  quota = null,
  onRunAiAction,
}) {
  const [selectedId, setSelectedId] = useState('');
  const [generate, setGenerate] = useState(null);
  const [suggestOpen, setSuggestOpen] = useState(false);
  const [session, setSession] = useState(null);
  const [reuseMock, setReuseMock] = useState(null);
  const [feedback, setFeedback] = useState('');
  const [packageFeedback, setPackageFeedback] = useState('');
  const [topicDraft, setTopicDraft] = useState('');
  const [topicError, setTopicError] = useState('');
  const lastRequestRef = useRef('');

  const publicGrade = IS_PUBLIC_APP ? String(state?.meta?.grade || '') : '';
  const subjects = learning.subjects;
  const exams = useMemo(() => getAllExams(state), [state]);
  const nearestSubjectId = useMemo(() => {
    const upcoming = exams
      .filter((exam) => exam.date >= today && exam.subjectId)
      .sort((a, b) => a.date.localeCompare(b.date));
    return upcoming[0]?.subjectId || subjects[0]?.id || '';
  }, [exams, today, subjects]);
  const activeId = subjects.some((subject) => subject.id === selectedId)
    ? selectedId
    : nearestSubjectId;
  const quotaBlocked = Boolean(quota && quota.remaining <= 0);
  const aiReady = Boolean(
    ai.hasKey &&
      !ai.limitReached &&
      !ai.offline &&
      !ai.loading &&
      online !== false &&
      !quotaBlocked,
  );

  const report = useMemo(
    () => buildTrainerReport({ learning, exams, subjectId: activeId, today }),
    [learning, exams, activeId, today],
  );
  const suggestions = useMemo(
    () => (report ? suggestTrainerTopics(learning, report.subject.id) : []),
    [learning, report],
  );

  const topicPackage = useMemo(
    () => (report ? findTopicPackage(report.subject.name) : null),
    [report],
  );
  const packageExistingKeys = useMemo(
    () =>
      new Set(
        report
          ? report.topics
              .filter((topic) => topic.source !== 'attempt')
              .map((topic) => topic.key)
          : [],
      ),
    [report],
  );
  const packageNewCount = topicPackage
    ? topicPackage.topics.filter(
        (topic) => !packageExistingKeys.has(topic.title.toLowerCase()),
      ).length
    : 0;
  const todayEntries = useMemo(
    () =>
      report
        ? todayPlanEntries({
            learning,
            tasks: state.tasks,
            today,
            subjectId: report.subject.id,
          })
        : [],
    [learning, state.tasks, today, report],
  );
  const subjectHasPlan = useMemo(
    () => (report ? learning.plans.some((plan) => plan.subjectId === report.subject.id) : false),
    [learning.plans, report],
  );

  useEffect(() => {
    setPackageFeedback('');
  }, [activeId]);

  const subjectCards = useMemo(
    () =>
      report
        ? learning.cards.filter((card) => card.subjectId === report.subject.id)
        : [],
    [learning.cards, report],
  );
  const dueSubjectCards = useMemo(
    () => (report ? dueCards(subjectCards, today) : []),
    [subjectCards, report, today],
  );

  const solutionItems = useMemo(() => {
    if (!report) return [];
    const subjectId = report.subject.id;
    const own = learning.trainerAttempts
      .filter((attempt) => attempt.subjectId === subjectId)
      .map((attempt) => ({
        key: `trainer-${attempt.id}`,
        origin: 'Prüfungstrainer',
        topic: attempt.topic,
        prompt: attempt.prompt,
        points: attempt.points,
        earnedPoints: attempt.earnedPoints,
        userAnswer: attempt.userAnswer,
        feedback: attempt.feedback,
        missing: attempt.missing,
        repeat: attempt.repeat,
        answer: attempt.answer,
        explanation: attempt.explanation,
        sourceIds: attempt.sourceIds,
        sourceQuote: attempt.sourceQuote,
        sources: attempt.sources || [],
        completedAt: attempt.completedAt,
      }));
    const old = [];
    for (const attempt of learning.mockAttempts) {
      if (attempt.subjectId !== subjectId) continue;
      for (const task of attempt.tasks || []) {
        old.push({
          key: `mock-${attempt.id}-${task.id}`,
          origin: 'Probeklausur',
          topic: task.topic,
          prompt: task.prompt,
          points: task.points,
          earnedPoints: task.earnedPoints,
          userAnswer: task.userAnswer,
          feedback: task.feedback,
          missing: '',
          repeat: '',
          answer: task.answer,
          explanation: task.explanation,
          sourceIds: task.sourceIds,
          sourceQuote: task.sourceQuote,
          sources: attempt.sources || [],
          completedAt: attempt.completedAt,
        });
      }
    }
    return [...own, ...old]
      .sort((a, b) =>
        String(b.completedAt || '').localeCompare(String(a.completedAt || '')),
      )
      .slice(0, 10);
  }, [learning, report]);

  const subject = report?.subject || null;

  const addTopics = (picks) => {
    if (!subject) return;
    const now = nowIso();
    mutate((previous) => {
      const current = normalizeLearning(previous.learning);
      const existing = new Set(
        current.trainerTopics
          .filter((topic) => topic.subjectId === subject.id)
          .map((topic) => topic.title.toLowerCase()),
      );
      const records = [];
      for (const pick of picks) {
        const title = String(pick?.title || '').replace(/\s+/g, ' ').trim().slice(0, 90);
        const key = title.toLowerCase();
        if (!title || existing.has(key)) continue;
        existing.add(key);
        records.push({
          id: learnId('trainer-topic'),
          subjectId: subject.id,
          title,
          source:
            pick.source === 'note'
              ? 'note'
              : pick.source === 'material'
                ? 'material'
                : pick.source === 'package'
                  ? 'package'
                  : 'manual',
          createdAt: now,
          updatedAt: now,
        });
      }
      if (!records.length) return {};
      return {
        learning: { ...current, trainerTopics: [...current.trainerTopics, ...records] },
      };
    });
    setFeedback(
      picks.length === 1
        ? `Thema „${picks[0].title}“ übernommen.`
        : `${picks.length} Themen übernommen.`,
    );
  };

  const handleAddSuggestion = (item) => {
    if (item) {
      addTopics([item]);
      return;
    }
    if (suggestions.length) addTopics(suggestions);
  };

  const addTopic = (event) => {
    event.preventDefault();
    if (!report) return;
    const title = topicDraft.replace(/\s+/g, ' ').trim().slice(0, 90);
    if (!title) {
      setTopicError('Bitte gib ein Thema ein.');
      return;
    }
    if (report.topics.some((topic) => topic.key === title.toLowerCase())) {
      setTopicError('Dieses Thema gibt es in diesem Fach schon.');
      return;
    }
    const now = nowIso();
    mutate((previous) => {
      const current = normalizeLearning(previous.learning);
      return {
        learning: {
          ...current,
          trainerTopics: [
            ...current.trainerTopics,
            {
              id: learnId('trainer-topic'),
              subjectId: report.subject.id,
              title,
              source: 'manual',
              createdAt: now,
              updatedAt: now,
            },
          ],
        },
      };
    });
    setTopicDraft('');
    setTopicError('');
    setFeedback(`Thema „${title}“ angelegt.`);
  };

  const deleteTopic = (topic) => {
    if (!report || !topic.topicId || topic.count > 0) return;
    const subjectId = report.subject.id;
    const runDelete = () => {
      mutate((previous) => {
        const current = normalizeLearning(previous.learning);
        return {
          learning: {
            ...current,
            trainerTopics: current.trainerTopics.filter((entry) => entry.id !== topic.topicId),
            trainerReviews: current.trainerReviews.filter(
              (entry) =>
                !(
                  entry.subjectId === subjectId &&
                  entry.topic.toLowerCase() === topic.title.toLowerCase()
                ),
            ),
          },
        };
      });
      setFeedback(`Thema „${topic.title}“ aus der Liste entfernt.`);
    };
    if (requestConfirm) {
      requestConfirm({
        title: 'Thema entfernen?',
        message: 'Das noch nicht geübte Thema wird aus deiner Themenliste entfernt.',
        confirmLabel: 'Thema entfernen',
        onConfirm: runDelete,
      });
    } else {
      runDelete();
    }
  };

  const openGenerate = (mode, rawTopic = '') => {
    if (!report) return;
    if (!aiReady) return;
    setFeedback('');
    setGenerate({ mode, topic: rawTopic });
  };

  const runNextStep = () => {
    if (!report) return;
    const step = report.nextStep;
    if (step.action === 'topics') {
      document.getElementById('trainer-topic-input')?.focus();
      return;
    }
    if (step.action === 'full') {
      openGenerate('full');
      return;
    }
    openGenerate('single', step.topic);
  };

  const handleImportPackage = () => {
    if (!report || !topicPackage) return;
    const subjectId = report.subject.id;
    const now = nowIso();
    const preview = mergePackageTopics(learning.trainerTopics, subjectId, topicPackage, { now });
    mutate((previous) => {
      const current = normalizeLearning(previous.learning);
      const result = mergePackageTopics(current.trainerTopics, subjectId, topicPackage, { now });
      if (!result.addedCount) return {};
      return { learning: { ...current, trainerTopics: result.topics } };
    });
    if (preview.addedCount > 0) {
      const already =
        preview.skippedCount > 0
          ? ` ${preview.skippedCount} ${preview.skippedCount === 1 ? 'war' : 'waren'} schon in deiner Liste.`
          : '';
      setPackageFeedback(
        `Themenpaket übernommen: ${preview.addedCount} ${
          preview.addedCount === 1 ? 'neues Thema' : 'neue Themen'
        }.${already}`,
      );
    } else {
      setPackageFeedback(
        'Alle Themen des Pakets sind schon in deiner Liste. Es wurde nichts doppelt hinzugefügt.',
      );
    }
  };

  useEffect(() => {
    if (!trainerRequest) return;
    if (!report) {
      if (onTrainerRequestHandled) onTrainerRequestHandled();
      return;
    }
    const nonce = String(trainerRequest.nonce || '');
    if (lastRequestRef.current === nonce) return;
    if (trainerRequest.subjectId && trainerRequest.subjectId !== report.subject.id) {
      lastRequestRef.current = '';
      setSelectedId(trainerRequest.subjectId);
      return;
    }
    lastRequestRef.current = nonce;
    const mode = trainerRequest.mode === 'full' ? 'full' : 'single';
    if (aiReady) {
      openGenerate(mode, mode === 'single' ? trainerRequest.topic : '');
    } else {
      const label = mode === 'full' ? '„Alle Themen“' : `„${trainerRequest.topic}“`;
      setFeedback(`Heute dran: ${label}. ${aiUnavailableText(ai, online, quotaBlocked)}`);
    }
    if (onTrainerRequestHandled) onTrainerRequestHandled();
    // Only react to a new request from the study plan.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [trainerRequest, report, aiReady]);

  if (subjects.length === 0) {
    return (
      <div className="learn-panel learn-trainer">
        <div className="glass panel-pad">
          <EmptyState
            icon={GraduationCap}
            tone="blue"
            title="Noch kein Fach"
            text="Der Prüfungstrainer arbeitet je Fach. Lege zuerst deine Fächer an, dann kannst du Themen, Aufgaben und deinen Fortschritt pro Fach führen."
          >
            <button
              type="button"
              className="btn btn--primary btn--sm"
              onClick={() => onOpenTab && onOpenTab('subjects')}
            >
              Zu den Fächern
            </button>
          </EmptyState>
        </div>
      </div>
    );
  }

  const handleCompleted = (attempt) => {
    if (!attempt) return;
    const completedAt = attempt.completedAt || nowIso();
    const planMatch = completePlanTasksForTrainer({
      tasks: state.tasks,
      learning,
      subjectId: attempt.subjectId,
      topic: attempt.mode === 'full' ? '' : attempt.focusTopic || attempt.tasks?.[0]?.topic || '',
      mode: attempt.mode === 'full' ? 'full' : 'single',
      today,
      now: completedAt,
    });
    mutate((previous) => {
      const current = normalizeLearning(previous.learning);
      const planDone = completePlanTasksForTrainer({
        tasks: previous.tasks,
        learning: current,
        subjectId: attempt.subjectId,
        topic: attempt.mode === 'full' ? '' : attempt.focusTopic || attempt.tasks?.[0]?.topic || '',
        mode: attempt.mode === 'full' ? 'full' : 'single',
        today,
        now: completedAt,
      });
      const records = (attempt.tasks || []).map((task) => ({
        id: learnId('trainer'),
        runId: attempt.runId || attempt.id,
        subjectId: attempt.subjectId,
        mode: attempt.mode === 'full' ? 'full' : 'single',
        title: attempt.title,
        topic: task.topic || attempt.focusTopic || 'Allgemein',
        prompt: task.prompt,
        points: task.points,
        answer: task.answer,
        explanation: task.explanation || '',
        sourceIds: task.sourceIds || [],
        sourceQuote: task.sourceQuote || '',
        sources: attempt.sources || [],
        userAnswer: task.userAnswer || '',
        earnedPoints: task.earnedPoints,
        feedback: task.feedback || '',
        missing: task.missing || '',
        repeat: task.repeat || '',
        criteria: task.criteria || [],
        grade: task.grade ?? null,
        percent: task.percent ?? null,
        verdict: task.verdict || '',
        reason: task.reason || '',
        strengths: task.strengths || [],
        improvements: task.improvements || [],
        example: task.example || '',
        empty: task.empty === true,
        durationMinutes: attempt.durationMinutes,
        timeUsedSeconds: attempt.timeUsedSeconds || 0,
        createdAt: attempt.createdAt || completedAt,
        completedAt,
      }));
      const reviewEntries = records.map((record) => ({
        subjectId: record.subjectId,
        topic: record.topic,
        pct:
          record.points > 0
            ? Math.round((record.earnedPoints / record.points) * 100)
            : 0,
      }));
      const hasLibrary =
        Boolean(attempt.libraryId) &&
        current.library.some((entry) => entry.id === attempt.libraryId);
      const savedAttempt = IS_PUBLIC_APP
        ? applyMockAttempt(current, { ...attempt, examId: null }, {
            kind: 'trainer',
            recordAttempt: hasLibrary,
          })
        : current;
      return {
        learning: {
          ...savedAttempt,
          trainerAttempts: [...records, ...savedAttempt.trainerAttempts].slice(0, 160),
          trainerReviews: updateTrainerReviews(savedAttempt.trainerReviews, reviewEntries, {
            today,
            at: completedAt,
          }),
        },
        tasks: planDone.tasks,
      };
    });
    setFeedback(
      planMatch.completed > 0
        ? 'Aufgabe bewertet und gespeichert. Dein Eintrag für heute ist abgehakt, die Wiederholung ist geplant.'
        : 'Aufgabe bewertet und gespeichert. Die nächste Wiederholung ist eingeplant.',
    );
  };

  const handleTrainerGenerated = (nextSession, meta = {}) => {
    let libraryId = null;
    if (IS_PUBLIC_APP) {
      const artifact = createMockArtifact({
        title: nextSession.title,
        subjectId: nextSession.subjectId || '',
        subjectName: meta.subjectName || nextSession.subjectName || '',
        examId: null,
        topic: meta.topic || nextSession.focusTopic || '',
        sources: nextSession.sources || [],
        sourceHash: meta.sourceHash || '',
        tasks: nextSession.tasks || [],
        durationMinutes: nextSession.durationMinutes || 60,
        instructions: nextSession.instructions || '',
        createdAt: nextSession.createdAt || nowIso(),
      });
      libraryId = artifact.id;
      mutate((previous) => {
        const current = normalizeLearning(previous.learning);
        return {
          learning: { ...current, library: [artifact, ...current.library].slice(0, 200) },
        };
      });
      setFeedback(
        'Aufgabe gespeichert. Du kannst sie in „Meine Materialien“ beliebig oft wiederholen.',
      );
    }
    setGenerate(null);
    setSession({ ...nextSession, libraryId });
  };

  const handleTrainerReuse = (artifact) => {
    setGenerate(null);
    const latest = artifactMockAttempts(learning, artifact.id)[0] || null;
    setReuseMock({
      replay: true,
      previousAttempt: latest,
      libraryId: artifact.id,
      title: artifact.title,
      subjectName: artifact.subjectName || '',
      examTitle: '',
      subjectId: artifact.subjectId || '',
      examId: null,
      durationMinutes: artifact.durationMinutes || 45,
      instructions: artifact.instructions || '',
      tasks: artifact.tasks || [],
      sources: artifact.sources || [],
      createdAt: artifact.createdAt,
      startedAt: nowIso(),
    });
    setFeedback('Gespeicherte Aufgabe geöffnet – ohne neuen KI-Aufruf.');
  };

  const unavailable = aiUnavailableText(ai, online, quotaBlocked);
  const needsAiDisabled = !aiReady;

  return (
    <div className="learn-panel learn-trainer">
      <div className="learn-trainer__subjects" role="group" aria-label="Fach wählen">
        {subjects.map((entry) => {
          const active = entry.id === activeId;
          return (
            <button
              key={entry.id}
              type="button"
              className={`learn-trainer-subject${active ? ' is-active' : ''}`}
              aria-pressed={active}
              onClick={() => {
                setSelectedId(entry.id);
                setTopicError('');
                setFeedback('');
              }}
            >
              <SubjectBadge subject={entry} />
            </button>
          );
        })}
      </div>

      {online === false || (!ai.loading && !aiReady) ? (
        <div className="learn-hint" role="note">
          <Info size={17} aria-hidden="true" />
          <div>
            {online === false ? (
              <p>{unavailable}</p>
            ) : ai.offline ? (
              <p>
                {unavailable} Themen, gespeicherte Musterlösungen und Karteikarten bleiben
                nutzbar.
              </p>
            ) : !ai.hasKey ? (
              <p>
                Ohne KI-Schlüssel kannst du keine neuen Aufgaben erzeugen oder bewerten lassen.
                Themen, gespeicherte Musterlösungen und Karteikarten bleiben nutzbar.{' '}
                <button
                  type="button"
                  className="text-link"
                  onClick={() => onNavigate && onNavigate('settings')}
                >
                  KI in den Einstellungen einrichten
                </button>
              </p>
            ) : quotaBlocked ? (
              <p>
                Alle KI-Aktionen für diesen Monat sind aufgebraucht. Themen, gespeicherte
                Musterlösungen und Karteikarten bleiben nutzbar.{' '}
                <button
                  type="button"
                  className="text-link"
                  onClick={() => onNavigate && onNavigate('plans')}
                >
                  Dayclear Pro ansehen
                </button>
              </p>
            ) : (
              <p>
                Das Monatslimit für KI ist erreicht. Erhöhe das Limit in den Einstellungen, um
                weiter zu üben. Gespeicherte Musterlösungen und Karteikarten bleiben nutzbar.{' '}
                <button
                  type="button"
                  className="text-link"
                  onClick={() => onNavigate && onNavigate('settings')}
                >
                  Zu den KI-Einstellungen
                </button>
              </p>
            )}
          </div>
        </div>
      ) : null}
      {ai.loading && online !== false ? (
        <div className="learn-hint" role="note">
          <Info size={17} aria-hidden="true" />
          <div>
            <p>KI-Zugang wird geprüft …</p>
          </div>
        </div>
      ) : null}

      {feedback ? (
        <p className="learn-feedback" role="status">
          {feedback}
        </p>
      ) : null}

      {report && subject ? (
        <>
          <section className="glass panel-pad learn-trainer-hero" aria-labelledby="trainer-hero-title">
            <div className="learn-trainer-hero__head">
              <div>
                <h2 id="trainer-hero-title" className="learn-section-title">
                  Prüfungstrainer {subject.name}
                </h2>
                <p className="learn-quiet">
                  {IS_PUBLIC_APP
                    ? 'Von der Übung bis zur Prüfung – dein eigener Fortschritt zählt.'
                    : 'Von der Übung bis zur Abschlussprüfung (10. Klasse).'}
                </p>
              </div>
              {report.exam ? (
                <div
                  className={`learn-trainer-countdown tone-${subject.color || 'blue'}${
                    report.countdown.urgent ? ' is-urgent' : ''
                  }`}
                  aria-label={`${report.countdown.days} Tage bis zur Prüfung`}
                >
                  <strong>{report.countdown.days === 0 ? 'Heute' : report.countdown.days}</strong>
                  <span>
                    {report.countdown.days === 0
                      ? 'Prüfung ist heute'
                      : report.countdown.days === 1
                        ? 'Tag bis zur Prüfung'
                        : 'Tage bis zur Prüfung'}
                  </span>
                </div>
              ) : null}
            </div>

            {report.exam ? (
              <p className="learn-trainer-examline">
                <CalendarDays size={15} aria-hidden="true" />
                <span>
                  <strong>{examDisplayTitle(report.exam)}</strong> ·{' '}
                  {formatWeekdayDate(report.exam.date)} ({report.countdown.long})
                </span>
              </p>
            ) : (
              <div className="learn-empty-hint">
                <p className="learn-quiet">
                  Keine kommende Prüfung für dieses Fach eingetragen. Trage Datum und Art ein,
                  damit der Countdown läuft.
                </p>
                <button
                  type="button"
                  className="btn btn--ghost btn--sm"
                  onClick={() => onOpenTab && onOpenTab('exams')}
                >
                  <Plus size={15} aria-hidden="true" />
                  Arbeit eintragen
                </button>
              </div>
            )}

            <div className="learn-trainer-next">
              <span className="learn-trainer-next__label">Nächster sinnvoller Schritt</span>
              <strong>{report.nextStep.title}</strong>
              <p>{report.nextStep.text}</p>
              <div className="learn-trainer-next__actions">
                <span className="ai-action-stack ai-action-stack--toolbar">
                  <button
                    type="button"
                    className="btn btn--primary"
                    disabled={report.nextStep.action !== 'topics' && needsAiDisabled}
                    title={
                      report.nextStep.action !== 'topics' && needsAiDisabled
                        ? unavailable
                        : undefined
                    }
                    onClick={runNextStep}
                  >
                    {report.nextStep.action === 'topics' ? (
                      <Plus size={16} aria-hidden="true" />
                    ) : (
                      <Sparkles size={16} aria-hidden="true" />
                    )}
                    {report.nextStep.label}
                  </button>
                  {report.nextStep.action !== 'topics' ? <AiCost quota={quota} /> : null}
                </span>
                <span className="ai-action-stack ai-action-stack--toolbar">
                  <button
                    type="button"
                    className="btn btn--soft"
                    disabled={needsAiDisabled}
                    title={needsAiDisabled ? unavailable : undefined}
                    onClick={() => openGenerate('full')}
                  >
                    <BookOpenCheck size={16} aria-hidden="true" />
                    Ganzer Durchlauf
                  </button>
                  <AiCost quota={quota} />
                </span>
              </div>
            </div>
          </section>

          {todayEntries.length > 0 || subjectHasPlan ? (
            <section className="glass panel-pad learn-today" aria-labelledby="trainer-today-title">
              <div className="learn-section-head">
                <div>
                  <h3 id="trainer-today-title" className="learn-section-title">
                    Heute dran
                  </h3>
                  <p className="learn-quiet">
                    {todayEntries.length > 0
                      ? `Aus deinem Lernplan für ${subject.name}. Eine kleine Einheit, fertig.`
                      : `Für heute steht im Lernplan ${subject.name} nichts an.`}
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
                            ? `Alles wiederholen: ${subject.name}`
                            : entry.topic}
                        </strong>
                        <small>
                          {planEntryUnitLabel(entry)} · {entry.minutes} Min.
                          {entry.done ? ' · erledigt' : ''}
                        </small>
                      </div>
                      <span className="ai-action-stack ai-action-stack--toolbar">
                        <button
                          type="button"
                          className="btn btn--primary btn--sm"
                          disabled={needsAiDisabled}
                          title={needsAiDisabled ? unavailable : undefined}
                          onClick={() =>
                            entry.kind === 'final'
                              ? openGenerate('full')
                              : openGenerate('single', entry.topic)
                          }
                        >
                          <Play size={14} aria-hidden="true" />
                          Jetzt üben
                        </button>
                        <AiCost quota={quota} />
                      </span>
                    </li>
                  ))}
                </ul>
              ) : null}
              <button
                type="button"
                className="text-link learn-today__link"
                onClick={() => onOpenTab && onOpenTab('plan')}
              >
                Zum Lernplan
              </button>
            </section>
          ) : null}

          <section className="glass panel-pad learn-package" aria-labelledby="trainer-package-title">
            <div className="learn-section-head">
              <div>
                <h3 id="trainer-package-title" className="learn-section-title">
                  Themenpaket für {subject.name}
                </h3>
                <p className="learn-quiet">
                  {IS_PUBLIC_APP
                    ? `Vorschlag für Klasse 10: fertige Themen, direkt in der App gespeichert. Sie funktionieren auch ohne Internet.${
                        publicGrade && publicGrade !== '10'
                          ? ` Dein Profil steht auf Klasse ${publicGrade} – prüfe, ob die Themen zu deinem Unterricht passen.`
                          : ''
                      }`
                    : 'Fertige Themen für die 10. Klasse, direkt in der App gespeichert. Sie funktionieren auch ohne Internet.'}
                </p>
              </div>
              {topicPackage ? (
                <span className="learn-pill">
                  {IS_PUBLIC_APP ? 'Vorschlag · Klasse 10' : '10. Klasse'}
                </span>
              ) : null}
            </div>
            {topicPackage ? (
              <>
                <p className="learn-quiet learn-package__lead">
                  {topicPackage.topics.length} prüfungsrelevante Themen mit kurzer Erklärung. Du
                  musst dir nicht selbst überlegen, was du lernen sollst.
                </p>
                <details className="learn-package__details">
                  <summary>{topicPackage.topics.length} Themen ansehen</summary>
                  <ul className="learn-package__list">
                    {topicPackage.topics.map((topic) => (
                      <li key={topic.id}>
                        <strong>{topic.title}</strong>
                        <p>{topic.description}</p>
                      </li>
                    ))}
                  </ul>
                </details>
                <div className="learn-package__actions">
                  <button
                    type="button"
                    className="btn btn--primary"
                    onClick={handleImportPackage}
                  >
                    <ClipboardCheck size={16} aria-hidden="true" />
                    Themen übernehmen
                  </button>
                  <span className="learn-quiet">
                    {packageNewCount === 0
                      ? 'Alle Themen sind schon in deiner Liste.'
                      : `${packageNewCount} ${
                          packageNewCount === 1 ? 'neues Thema kommt' : 'neue Themen kommen'
                        } dazu. Eigene Themen bleiben erhalten.`}
                  </span>
                </div>
                {packageFeedback ? (
                  <p className="learn-feedback" role="status">
                    {packageFeedback}
                  </p>
                ) : null}
              </>
            ) : (
              <p className="learn-quiet">
                Für {subject.name} gibt es noch kein fertiges Themenpaket. Lege Themen von Hand an
                oder übernimm Überschriften aus deinen Lernzetteln und Materialien.
              </p>
            )}
          </section>

          <div className="learn-trainer-grid">
            <section
              className="glass panel-pad"
              aria-labelledby="trainer-progress-title"
            >
              <div className="learn-section-head">
                <div>
                  <h3 id="trainer-progress-title" className="learn-section-title">
                    Fortschritt in Zahlen
                  </h3>
                  <p className="learn-quiet">
                    Ehrliche Werte aus deinen bewerteten Aufgaben. Nichts wird beschönigt.
                  </p>
                </div>
                {onNavigate && showWeeklyLink ? (
                  <button
                    type="button"
                    className="btn btn--soft btn--sm"
                    onClick={() => onNavigate('weekly')}
                  >
                    Wochenübersicht
                  </button>
                ) : null}
              </div>
              <div className="learn-trainer-stats">
                <div className="learn-trainer-stat">
                  <span className="learn-trainer-stat__label">Aufgaben geschafft</span>
                  <strong>{report.completed}</strong>
                  <small>
                    {report.completed > 0
                      ? `${formatPoints(report.earnedPoints)} von ${formatPoints(report.totalPoints)} Punkten insgesamt`
                      : 'Noch keine Aufgabe bewertet.'}
                  </small>
                </div>
                <div className="learn-trainer-stat">
                  <span className="learn-trainer-stat__label">Punkte im Schnitt</span>
                  <strong>
                    {report.completed > 0 ? `${formatPoints(report.avgPoints)} P` : '–'}
                  </strong>
                  <small>
                    {report.completed > 0
                      ? `${report.avgPct} % der möglichen Punkte`
                      : 'Erst nach einer Bewertung gibt es Werte.'}
                  </small>
                </div>
                <div className="learn-trainer-stat">
                  <span className="learn-trainer-stat__label">Themen sitzen</span>
                  <strong>
                    {report.topics.length > 0
                      ? `${report.solidTopics.length} von ${report.topics.length}`
                      : '–'}
                  </strong>
                  <small>
                    {report.topics.length > 0
                      ? 'Ab 67 % der Punkte in allen Aufgaben zum Thema.'
                      : 'Noch keine Themen angelegt.'}
                  </small>
                </div>
                <div className="learn-trainer-stat">
                  <span className="learn-trainer-stat__label">Noch nicht sicher</span>
                  <strong>
                    {report.topics.length > 0
                      ? `${report.weakTopics.length + report.openTopics.length} von ${report.topics.length}`
                      : '–'}
                  </strong>
                  <small>
                    {report.topics.length > 0
                      ? `${report.weakTopics.length} schwach, ${report.openTopics.length} noch nicht geübt`
                      : 'Noch keine Themen angelegt.'}
                  </small>
                </div>
              </div>
              <div className="learn-trainer-topic-status">
                <div>
                  <h4 className="learn-mini-title">Das sitzt</h4>
                  {report.solidTopics.length ? (
                    <div className="learn-chip-group">
                      {report.solidTopics.map((topic) => (
                        <span key={topic.key} className="learn-topic-chip is-strong">
                          <CheckCircle2 size={13} aria-hidden="true" />
                          {topic.title} · {topic.pct} %
                        </span>
                      ))}
                    </div>
                  ) : (
                    <p className="learn-quiet">
                      {report.topics.length === 0
                        ? 'Noch keine Themen angelegt.'
                        : 'Noch kein Thema über 67 %.'}
                    </p>
                  )}
                </div>
                <div>
                  <h4 className="learn-mini-title">Das sitzt noch nicht</h4>
                  {report.weakTopics.length + report.openTopics.length > 0 ? (
                    <div className="learn-chip-group">
                      {report.weakTopics.map((topic) => (
                        <span key={topic.key} className="learn-topic-chip is-weak">
                          <TriangleAlert size={13} aria-hidden="true" />
                          {topic.title} · {topic.pct} %
                        </span>
                      ))}
                      {report.openTopics.map((topic) => (
                        <span key={topic.key} className="learn-pill">
                          {topic.title} · noch nicht geübt
                        </span>
                      ))}
                    </div>
                  ) : report.topics.length === 0 ? (
                    <p className="learn-quiet">Noch keine Themen angelegt.</p>
                  ) : (
                    <p className="learn-quiet">Alle Themen sitzen bei mindestens 67 %.</p>
                  )}
                </div>
              </div>
            </section>

            <section
              className="glass panel-pad"
              aria-labelledby="trainer-plan-title"
            >
              <div className="learn-section-head">
                <div>
                  <h3 id="trainer-plan-title" className="learn-section-title">
                    Das solltest du wiederholen
                  </h3>
                  <p className="learn-quiet">
                    Schwächste Themen zuerst. Wiederholungen laufen nach 1, 3 und 7 Tagen.
                  </p>
                </div>
                {report.dueCount > 0 ? (
                  <span className="learn-pill tone-amber">{report.dueCount} fällig</span>
                ) : null}
              </div>
              {report.reviewList.length ? (
                <ul className="learn-trainer-plan-list">
                  {report.reviewList.map((item) => (
                    <li
                      key={item.key}
                      className={item.due ? 'is-due' : undefined}
                    >
                      <div className="learn-trainer-plan-list__main">
                        <div className="learn-trainer-plan-list__title">
                          <strong>{item.title}</strong>
                          <span
                            className={`learn-topic-chip ${
                              item.strong ? 'is-strong' : 'is-weak'
                            }`}
                          >
                            {item.pct} %
                          </span>
                        </div>
                        <span className="learn-quiet">
                          {formatPoints(item.earnedPoints)} von {formatPoints(item.totalPoints)} P.
                          {' '}· {item.count} {item.count === 1 ? 'Aufgabe' : 'Aufgaben'} ·{' '}
                          {item.review
                            ? trainerStepLabel(item.review, today)
                            : 'Wiederholung wird nach der nächsten Aufgabe geplant'}
                        </span>
                      </div>
                      <span className="ai-action-stack ai-action-stack--toolbar">
                        <button
                          type="button"
                          className="btn btn--soft btn--sm"
                          disabled={needsAiDisabled}
                          title={needsAiDisabled ? unavailable : undefined}
                          onClick={() => openGenerate('single', item.title)}
                        >
                          <RotateCcw size={15} aria-hidden="true" />
                          Jetzt üben
                        </button>
                        <AiCost quota={quota} />
                      </span>
                    </li>
                  ))}
                </ul>
              ) : (
                <p className="learn-quiet">
                  Noch keine Ergebnisse. Sobald du eine Aufgabe abgibst und bewerten lässt, steht
                  hier, was du zuerst wiederholen solltest.
                </p>
              )}
              {!aiReady && report.reviewList.length ? (
                <p className="learn-quiet learn-trainer-ai-note">
                  {unavailable} Die Musterlösungen unten bleiben lesbar.
                </p>
              ) : null}
            </section>
          </div>

          <section className="glass panel-pad" aria-labelledby="trainer-topics-title">
            <div className="learn-section-head">
              <div>
                <h3 id="trainer-topics-title" className="learn-section-title">
                  Themen für {subject.name}
                </h3>
                <p className="learn-quiet">
                  Lege Themen selbst an, übernimm das Themenpaket oben oder übernimm Überschriften
                  und Titel aus deinen Lernzetteln und Materialien.
                </p>
              </div>
              <button
                type="button"
                className="btn btn--soft btn--sm"
                onClick={() => setSuggestOpen(true)}
              >
                <ClipboardCheck size={15} aria-hidden="true" />
                Aus Materialien übernehmen
              </button>
            </div>

            <form className="learn-trainer-topic-form" onSubmit={addTopic}>
              <div className="field">
                <label htmlFor="trainer-topic-input">Thema hinzufügen</label>
                <input
                  id="trainer-topic-input"
                  type="text"
                  value={topicDraft}
                  onChange={(event) => {
                    setTopicDraft(event.target.value);
                    setTopicError('');
                  }}
                  placeholder={`z. B. ${subject.name === 'Mathematik' ? 'Lineare Funktionen' : 'ein Thema aus dem Unterricht'}`}
                  maxLength={90}
                  autoComplete="off"
                />
              </div>
              <button
                type="submit"
                className="btn btn--soft"
                disabled={!topicDraft.trim()}
              >
                <Plus size={16} aria-hidden="true" />
                Hinzufügen
              </button>
            </form>
            {topicError ? (
              <p className="form-error" role="alert">
                {topicError}
              </p>
            ) : null}

            {report.topics.length ? (
              <ul className="learn-trainer-topic-list">
                {report.topics.map((topic) => (
                  <li key={topic.key}>
                    <div className="learn-trainer-topic-list__main">
                      <strong>{topic.title}</strong>
                      <span className="learn-trainer-topic-list__meta">
                        <span className="learn-pill">
                          {trainerTopicSourceLabel(topic.source)}
                        </span>
                        {topic.count > 0 ? (
                          <span
                            className={`learn-pill ${
                              topic.strong ? 'tone-teal' : 'tone-amber'
                            }`}
                          >
                            {topic.strong ? 'Sitzt' : 'Noch üben'} · {topic.pct} %
                          </span>
                        ) : (
                          <span className="learn-pill">Noch nicht geübt</span>
                        )}
                        <span className="learn-quiet learn-trainer-topic-list__count">
                          {topic.count} {topic.count === 1 ? 'Aufgabe' : 'Aufgaben'} ·{' '}
                          {topic.review
                            ? `Wiederholung ${topic.review.step} von 3`
                            : '0 von 3 Wiederholungen'}
                        </span>
                      </span>
                    </div>
                    <div className="learn-trainer-topic-list__actions">
                      <span className="ai-action-stack ai-action-stack--toolbar">
                        <button
                          type="button"
                          className="btn btn--soft btn--sm"
                          disabled={needsAiDisabled}
                          title={needsAiDisabled ? unavailable : undefined}
                          onClick={() => openGenerate('single', topic.title)}
                        >
                          Üben
                        </button>
                        <AiCost quota={quota} />
                      </span>
                      {topic.topicId && topic.count === 0 ? (
                        <button
                          type="button"
                          className="icon-btn"
                          aria-label={`Thema ${topic.title} entfernen`}
                          title="Thema entfernen"
                          onClick={() => deleteTopic(topic)}
                        >
                          <Trash2 size={16} aria-hidden="true" />
                        </button>
                      ) : null}
                    </div>
                  </li>
                ))}
              </ul>
            ) : (
              <p className="learn-quiet">
                Noch keine Themen. Lege oben eins an oder übernimm Vorschläge aus deinen
                Materialien.
              </p>
            )}
            {report.topics.some((topic) => topic.count > 0) ? (
              <p className="learn-quiet learn-trainer-ai-note">
                Geübte Themen bleiben wegen deiner Ergebnisse in der Liste und lassen sich
                nicht entfernen.
              </p>
            ) : null}
          </section>

          <section className="glass panel-pad" aria-labelledby="trainer-cards-title">
            <div className="learn-section-head">
              <div>
                <h3 id="trainer-cards-title" className="learn-section-title">
                  Karten aus deinen Materialien
                </h3>
                <p className="learn-quiet">
                  Karteikarten funktionieren ohne KI-Schlüssel und offline.
                </p>
              </div>
            </div>
            {subjectCards.length ? (
              <div className="learn-empty-hint">
                <p className="learn-quiet">
                  <strong>{subjectCards.length}</strong>{' '}
                  {subjectCards.length === 1 ? 'Karte' : 'Karten'} für {subject.name},{' '}
                  davon <strong>{dueSubjectCards.length}</strong> heute fällig.
                </p>
                <button
                  type="button"
                  className="btn btn--soft btn--sm"
                  onClick={() => {
                    if (onStartCards) {
                      onStartCards(dueSubjectCards.length ? dueSubjectCards : subjectCards);
                    } else if (onOpenTab) {
                      onOpenTab('cards');
                    }
                  }}
                >
                  <Layers size={15} aria-hidden="true" />
                  {dueSubjectCards.length ? 'Fällige Karten üben' : 'Karten üben'}
                </button>
              </div>
            ) : (
              <div className="learn-empty-hint">
                <p className="learn-quiet">
                  Noch keine Karteikarten für dieses Fach. Im Bereich Karteikarten kannst du
                  Karten aus Lernzetteln erstellen; üben geht auch ohne Schlüssel.
                </p>
                <button
                  type="button"
                  className="btn btn--soft btn--sm"
                  onClick={() => onOpenTab && onOpenTab('cards')}
                >
                  Zu den Karteikarten
                </button>
              </div>
            )}
          </section>

          <section className="glass panel-pad" aria-labelledby="trainer-solutions-title">
            <div className="learn-section-head">
              <div>
                <h3 id="trainer-solutions-title" className="learn-section-title">
                  Musterlösungen
                </h3>
                <p className="learn-quiet">
                  Gespeicherte Aufgaben aus dem Prüfungstrainer und deinen Probeklausuren.
                  Aufklappen geht immer, auch ohne Schlüssel und offline.
                </p>
              </div>
            </div>
            {solutionItems.length ? (
              <ul className="learn-trainer-solutions">
                {solutionItems.map((item) => {
                  const label = dayLabel(item.completedAt);
                  return (
                    <li key={item.key}>
                      <details className="learn-trainer-solution">
                        <summary>
                          <span className="learn-trainer-solution__title">
                            <strong>{item.topic}</strong>
                            <small>
                              {item.origin}
                              {label ? ` · ${label}` : ''} · {formatPoints(item.earnedPoints)} von{' '}
                              {formatPoints(item.points)} P.
                            </small>
                          </span>
                          <span className="learn-pill">Musterlösung</span>
                        </summary>
                        <div className="learn-trainer-solution__body">
                          <p className="learn-quiz-review__prompt">{item.prompt}</p>
                          <p className="learn-quiz-review__answer">
                            <strong>Deine Antwort:</strong>{' '}
                            {item.userAnswer || 'Keine Antwort abgegeben.'}
                          </p>
                          {item.feedback ? (
                            <p className="learn-quiz-review__explain">
                              <strong>Bewertung:</strong> {item.feedback}
                            </p>
                          ) : null}
                          {item.missing ? (
                            <p className="learn-quiz-review__explain">
                              <strong>Was gefehlt hat:</strong> {item.missing}
                            </p>
                          ) : null}
                          {item.repeat ? (
                            <p className="learn-quiz-review__explain">
                              <strong>Das solltest du wiederholen:</strong> {item.repeat}
                            </p>
                          ) : null}
                          <p className="learn-quiz-review__answer">
                            <strong>Musterlösung:</strong> {item.answer}
                          </p>
                          {item.explanation ? (
                            <p className="learn-quiz-review__explain">{item.explanation}</p>
                          ) : null}
                          {sourceLine(item.sources, item)}
                        </div>
                      </details>
                    </li>
                  );
                })}
              </ul>
            ) : (
              <p className="learn-quiet">
                Hier erscheinen Musterlösungen, sobald du eine Aufgabe bewertest oder eine
                frühere Probeklausur für dieses Fach gespeichert ist. Lesen kannst du sie immer.
              </p>
            )}
          </section>
        </>
      ) : null}

      {suggestOpen && report ? (
        <TrainerSuggestModal
          subject={report.subject}
          suggestions={suggestions}
          onAdd={handleAddSuggestion}
          onClose={() => setSuggestOpen(false)}
        />
      ) : null}

      {generate && report ? (
        <TrainerGenerateModal
          learning={learning}
          report={report}
          initial={generate}
          ai={ai}
          online={online}
          publicGrade={publicGrade}
          onAiState={onAiState}
          onGenerated={handleTrainerGenerated}
          onReuse={handleTrainerReuse}
          onClose={() => setGenerate(null)}
          onNavigate={onNavigate}
          quota={quota}
          onRunAiAction={onRunAiAction}
        />
      ) : null}

      {session ? (
        <TrainerSession
          session={session}
          onComplete={handleCompleted}
          onClose={() => setSession(null)}
          requestConfirm={requestConfirm}
          onAiState={onAiState}
          quota={quota}
          learning={learning}
          onRunAiAction={onRunAiAction}
          onNavigatePlans={() => {
            setSession(null);
            onNavigate?.('plans');
          }}
        />
      ) : null}

      {reuseMock ? (
        <MockSession
          key={`${reuseMock.libraryId}-${reuseMock.startedAt}`}
          session={reuseMock}
          replay
          previousAttempt={reuseMock.previousAttempt}
          requestConfirm={requestConfirm}
          learning={learning}
          onComplete={() => {}}
          onClose={() => setReuseMock(null)}
        />
      ) : null}
    </div>
  );
}
