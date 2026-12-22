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
import SourcePickerFields, { useSourceSelection } from './SourcePickerFields.jsx';
import { formatWeekdayDate, toDateKey } from '../../lib/dates.js';
import { learnApi } from '../../lib/learnApi.js';
import { pickText } from '../../lib/runtime.js';
import { buildGenerationInput } from '../../lib/learnSources.js';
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

function MockGenerateModal({ state, learning, ai, onAiState, onGenerated, onClose, onOpenTab }) {
  const selection = useSourceSelection(state, learning);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const nothingAvailable = !selection.notesAvailable && !selection.materialsAvailable;
  const exams = getAllExams(state);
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
      const data = await learnApi.generateMockExam({
        topic: input.topic,
        subjectName: input.subjectName,
        examTitle: input.examTitle,
        examType: chosenExam ? examTypeLabel(chosenExam.type) : '',
        sources: input.sources,
      });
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
      onGenerated({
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
      });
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

          <div className="learn-disclaimer" role="note">
            <TriangleAlert size={17} aria-hidden="true" />
            <p>
              <strong>Die KI kann Fehler machen.</strong> Die Grundlage wird an{' '}
              {ai.providerName || 'den KI-Anbieter'} gesendet. Die Auswertung ist eine Übungshilfe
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
            <button
              type="submit"
              className="btn btn--primary"
              disabled={
                busy ||
                (selection.mode === 'note'
                  ? !selection.selectedNote
                  : !selection.selectedMaterials.length || selection.tooLong)
              }
            >
              <Sparkles size={16} aria-hidden="true" />
              {busy ? 'Probeklausur wird erstellt …' : 'Probeklausur erstellen'}
            </button>
          </div>
        </form>
      )}
    </Modal>
  );
}

// ---------------------------------------------------------------------------
// Probeklausur-Sitzung
// ---------------------------------------------------------------------------

function MockSession({ session, onComplete, onClose, requestConfirm, onAiState }) {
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
    setPhase('grading');
    setError('');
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
      sourceIds: task.sourceIds || [],
      sourceQuote: task.sourceQuote || '',
    }));
    const answerPayload = Object.fromEntries(
      session.tasks.map((task, index) => [`T${index + 1}`, String(answers[task.id] || '').trim()]),
    );
    try {
      const data = await learnApi.gradeMockExam({
        tasks: payloadTasks,
        answers: answerPayload,
        subjectName: session.subjectName,
        examTitle: session.examTitle,
      });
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
        };
      });
      const totalPoints = evaluated.reduce((sum, task) => sum + task.points, 0);
      const earnedPoints = evaluated.reduce((sum, task) => sum + task.earnedPoints, 0);
      const attempt = {
        id: learnId('mock'),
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
        title: 'Probeklausur abgeben?',
        message: `${unanswered} ${unanswered === 1 ? 'Aufgabe ist' : 'Aufgaben sind'} noch ohne Antwort. Abgegebene Aufgaben werden ausgewertet und gespeichert.`,
        confirmLabel: 'Trotzdem abgeben',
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
        title="Probeklausur"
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

          {session.estimate ? <p className="learn-quiet">{costLine(session.estimate)}.</p> : null}

          <div className="learn-hint" role="note">
            <Info size={17} aria-hidden="true" />
            <div>
              <p>
                Die Zeit läuft, sobald du startest. Du kannst deine Antworten bis zur Abgabe
                ändern. Bei Ablauf der Zeit wird automatisch abgegeben.
              </p>
            </div>
          </div>

          {introError ? (
            <p className="form-error" role="alert">
              {introError}
            </p>
          ) : null}

          <div className="modal__actions">
            <button type="button" className="btn btn--ghost" onClick={onClose}>
              Abbrechen
            </button>
            <button type="button" className="btn btn--primary" onClick={startExam} data-autofocus>
              <Clock size={16} aria-hidden="true" />
              Probeklausur starten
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
              <button
                type="button"
                className="btn btn--primary"
                onClick={() => {
                  submittedRef.current = true;
                  submitExam();
                }}
              >
                Erneut auswerten
              </button>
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
    return (
      <Modal title="Auswertung der Probeklausur" subtitle={result.title} onClose={onClose} size="lg">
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

        <div className="learn-quiz-review">
          {result.tasks.map((task, index) => {
            const taskPercent = task.points ? Math.round((task.earnedPoints / task.points) * 100) : 0;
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
          <button type="button" className="btn btn--primary" onClick={requestSubmit}>
            Abgeben
          </button>
        </div>
      </div>

      {error && phase === 'grading-error' ? (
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
        <button type="button" className="btn btn--primary" onClick={requestSubmit}>
          Abgeben
        </button>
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
}) {
  const [generateOpen, setGenerateOpen] = useState(false);
  const [session, setSession] = useState(null);
  const [feedback, setFeedback] = useState('');

  const aiReady = ai.hasKey && !ai.limitReached && !ai.offline;
  const attempts = [...learning.mockAttempts].sort((a, b) =>
    String(b.completedAt || '').localeCompare(String(a.completedAt || '')),
  );
  const subjectFor = (subjectId) => learning.subjects.find((subject) => subject.id === subjectId) || null;

  const recordAttempt = (attempt) => {
    mutate((previous) => {
      const current = normalizeLearning(previous.learning);
      return {
        learning: {
          ...current,
          mockAttempts: [attempt, ...current.mockAttempts].slice(0, 40),
        },
      };
    });
    setFeedback('Probeklausur ausgewertet und gespeichert.');
  };

  const handleGenerated = (nextSession) => {
    setGenerateOpen(false);
    setFeedback('');
    setSession(nextSession);
  };

  const lead = attempts.length
    ? `${attempts.length} ${attempts.length === 1 ? 'Probeklausur' : 'Probeklausuren'} ausgewertet`
    : 'Noch keine Probeklausur geschrieben.';

  return (
    <div className="learn-panel">
      <div className="view-toolbar">
        <p className="view-toolbar__lead">{lead}</p>
        <button type="button" className="btn btn--primary" onClick={() => setGenerateOpen(true)}>
          <Plus size={18} aria-hidden="true" />
          Probeklausur erstellen
        </button>
      </div>

      {!ai.loading && !aiReady && (learning.materials.length > 0 || learning.notes.length > 0) ? (
        <div className="learn-hint" role="note">
          <Info size={17} aria-hidden="true" />
          <div>
            {ai.offline ? (
              <p>
                {pickText(
                  'Die KI-Einstellungen konnten in diesem Browser nicht geladen werden. Probeklausur und Auswertung sind gerade nicht erreichbar; lade die Seite neu und versuche es noch einmal.',
                  'Der lokale Server ist nicht erreichbar. Probeklausur und Auswertung brauchen den lokalen Server; starte Tagesklar über start.cmd.',
                )}
              </p>
            ) : !ai.hasKey ? (
              <p>
                Für Probeklausur und Auswertung fehlt ein API-Schlüssel.{' '}
                <button type="button" className="text-link" onClick={() => onNavigate('settings')}>
                  KI in den Einstellungen einrichten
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
            <button
              type="button"
              className="btn btn--soft btn--sm"
              onClick={() => setGenerateOpen(true)}
            >
              <Plus size={16} aria-hidden="true" />
              Erste Probeklausur erstellen
            </button>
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
          onClose={() => setGenerateOpen(false)}
          onOpenTab={onOpenTab}
        />
      ) : null}

      {session ? (
        <MockSession
          key={session.createdAt || session.title}
          session={session}
          requestConfirm={requestConfirm}
          onAiState={onAiState}
          onComplete={recordAttempt}
          onClose={() => setSession(null)}
        />
      ) : null}
    </div>
  );
}
