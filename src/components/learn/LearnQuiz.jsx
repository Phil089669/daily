import { useRef, useState } from 'react';
import {
  CheckCircle2,
  Info,
  ListChecks,
  Plus,
  RotateCcw,
  Sparkles,
  TriangleAlert,
  XCircle,
} from 'lucide-react';
import EmptyState from '../EmptyState.jsx';
import Modal from '../Modal.jsx';
import { AiCost } from '../AiPlanUi.jsx';
import SourcePickerFields, { useSourceSelection } from './SourcePickerFields.jsx';
import ReuseOffer from './ReuseOffer.jsx';
import { GradeDelta, GradeLegend, GradeRing } from './GradeUi.jsx';
import { formatWeekdayDate, toDateKey } from '../../lib/dates.js';
import {
  compareGradeResults,
  evaluateQuizSummary,
  findPreviousAttemptResult,
} from '../../lib/grades.js';
import { learnApi } from '../../lib/learnApi.js';
import { pickText } from '../../lib/runtime.js';
import { IS_PUBLIC_APP } from '../../lib/appVariant.js';
import { buildGenerationInput } from '../../lib/learnSources.js';
import { learnId, normalizeLearning, nowIso } from '../../lib/learning.js';
import {
  applyQuizAttempt,
  artifactQuizAttempts,
  buildGenerationContext,
  createQuizArtifact,
  findExistingArtifact,
  quizSessionFromArtifact,
  sourceHashFor,
} from '../../lib/library.js';
import {
  formatPoints,
  missedDueLabel,
  sourceLabelFor,
} from '../../lib/study.js';

function dayLabel(iso) {
  const date = new Date(iso || '');
  if (Number.isNaN(date.getTime())) return '';
  return formatWeekdayDate(toDateKey(date));
}

function sourceSections(sources, question) {
  if (!question) return null;
  const label = sourceLabelFor(sources, question.sourceIds);
  if (!label && !question.sourceQuote) return null;
  return (
    <div className="learn-source-box">
      <strong>Quelle</strong>
      {label ? <p>{label}</p> : null}
      {question.sourceQuote ? <blockquote>„{question.sourceQuote}“</blockquote> : null}
    </div>
  );
}

// ---------------------------------------------------------------------------
// Quiz erstellen
// ---------------------------------------------------------------------------

function QuizGenerateModal({ state, learning, ai, onAiState, onGenerated, onReuse, onClose, onOpenTab, onNavigate, quota = null, onRunAiAction }) {
  const selection = useSourceSelection(state, learning);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const quotaBlocked = Boolean(quota && quota.remaining <= 0);
  const nothingAvailable = !selection.notesAvailable && !selection.materialsAvailable;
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
            kind: 'quiz',
            subjectId: previewSubjectId,
            examId: previewExamId,
            topic: previewInput.topic,
            sources: previewInput.sources,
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
        learnApi.generateQuiz({
          topic: input.topic,
          subjectName: input.subjectName,
          examTitle: input.examTitle,
          sources: input.sources,
        });
      const data = await (onRunAiAction ? onRunAiAction('quiz', generate) : generate());
      if (data.state) onAiState(data.state);
      const questions = (data.result?.questions || []).map((question) => ({
        ...question,
        id: learnId('q'),
      }));
      if (!questions.length) {
        setError('Die KI hat keine Fragen erstellt. Bitte versuche es noch einmal.');
        return;
      }
      const subjectId =
        selection.mode === 'note'
          ? selection.selectedNote?.subjectId || ''
          : selection.subjectId;
      const examId =
        selection.mode === 'note'
          ? selection.selectedNote?.examId || null
          : selection.examId || null;
      onGenerated(
        {
          mode: 'new',
          title: `Quiz: ${input.examTitle || input.topic || 'Lernen'}`,
          subjectId,
          examId,
          sources: data.sources || [],
          questions,
          estimate: data.estimate || null,
        },
        {
          subjectName: input.subjectName,
          topic: input.topic,
          sourceHash: sourceHashFor(input.sources),
        },
      );
    } catch (err) {
      if (err?.data?.state) onAiState(err.data.state);
      setError(err?.message || 'Das Quiz konnte nicht erstellt werden.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <Modal
      title="Quiz erstellen"
      subtitle="Gemischte Fragen aus einem Lernzettel oder aus Materialien."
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

          <div className="learn-disclaimer" role="note">
            <TriangleAlert size={17} aria-hidden="true" />
            <p>
              <strong>Die KI kann Fehler machen.</strong> Die Grundlage wird an{' '}
              {IS_PUBLIC_APP ? 'deinen KI-Anbieter' : ai.providerName || 'den KI-Anbieter'} gesendet. Freie
              Antworten werden später von
              der KI nach dem Sinn bewertet.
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
                  Keine KI-Aktionen mehr übrig. Gespeicherte Quizze kannst du weiter wiederholen.{' '}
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
                  ? 'Quiz wird erstellt …'
                  : IS_PUBLIC_APP && existing
                    ? 'Neu erstellen'
                    : 'Quiz erstellen'}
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
// Quiz-Sitzung
// ---------------------------------------------------------------------------

function buildAttempt(session, questions) {
  const sanitized = questions.map((question) => ({
    id: question.id,
    type: question.type,
    topic: question.topic,
    prompt: question.prompt,
    options: question.options || [],
    correctIndex: question.correctIndex,
    answer: question.answer || '',
    explanation: question.explanation || '',
    sourceIds: question.sourceIds || [],
    sourceQuote: question.sourceQuote || '',
    points: question.points,
    userAnswer: question.userAnswer || '',
    correct: question.correct === true,
    earnedPoints: question.correct === true ? question.points : 0,
    ...(IS_PUBLIC_APP && question.aiFeedback ? { aiFeedback: question.aiFeedback } : {}),
  }));
  const totalPoints = sanitized.reduce((sum, question) => sum + question.points, 0);
  const earnedPoints = sanitized.reduce((sum, question) => sum + question.earnedPoints, 0);
  return {
    id: learnId('quiz'),
    libraryId: session.libraryId || null,
    mode: session.mode || '',
    title: session.title,
    subjectId: session.subjectId || '',
    examId: session.examId || null,
    sources: session.sources || [],
    questions: sanitized,
    totalPoints,
    earnedPoints,
    createdAt: session.startedAt || nowIso(),
    completedAt: nowIso(),
  };
}

export function QuizSession({ session, onComplete, onClose, quota = null, onRunAiAction, onNavigatePlans, gradeHistory = [] }) {
  const selfCheck = session.selfCheck === true;
  const quotaBlocked = Boolean(quota && quota.remaining <= 0 && !selfCheck);
  const [questions, setQuestions] = useState(() =>
    session.questions.map((question) => ({
      ...question,
      userAnswer: '',
      correct: null,
      earnedPoints: 0,
      aiFeedback: '',
    })),
  );
  const [index, setIndex] = useState(0);
  const [selected, setSelected] = useState(null);
  const [answerText, setAnswerText] = useState('');
  const [status, setStatus] = useState('answering');
  const [error, setError] = useState('');
  const [finished, setFinished] = useState(false);
  const [attempt, setAttempt] = useState(null);
  const finishedRef = useRef(false);

  const current = questions[index] || null;
  const totalPoints = questions.reduce((sum, question) => sum + question.points, 0);
  const earnedSoFar = questions.reduce(
    (sum, question) => sum + (question.correct === true ? question.points : 0),
    0,
  );
  const correctCount = questions.filter((question) => question.correct === true).length;

  const applyResult = (result, userAnswer) => {
    setQuestions((previous) =>
      previous.map((question, questionIndex) =>
        questionIndex === index
          ? {
              ...question,
              userAnswer: userAnswer || '',
              correct: result.correct === true,
              earnedPoints: result.correct === true ? question.points : 0,
              aiFeedback: result.feedback || '',
            }
          : question,
      ),
    );
    setStatus('checked');
    setError('');
  };

  const checkMc = () => {
    if (status !== 'answering' || selected === null || !current) return;
    const correct = selected === current.correctIndex;
    applyResult({ correct, feedback: '' }, current.options[selected] ?? '');
  };

  const checkOpen = async () => {
    if (status === 'grading' || !current) return;
    const text = answerText.trim();
    if (!text) {
      applyResult({ correct: false, feedback: 'Keine Antwort abgegeben.' }, '');
      return;
    }
    if (selfCheck) {
      setError('');
      setStatus('self');
      return;
    }
    if (quotaBlocked) {
      setError('Alle KI-Aktionen für diesen Monat sind aufgebraucht. Du kannst die Frage überspringen oder „Dayclear Pro“ öffnen.');
      return;
    }
    setError('');
    setStatus('grading');
    try {
      const grade = () =>
        learnApi.gradeQuizAnswer({
          prompt: current.prompt,
          modelAnswer: current.answer,
          explanation: current.explanation,
          userAnswer: text,
          maxPoints: current.points,
        });
      const data = await (onRunAiAction ? onRunAiAction('quiz-grade', grade) : grade());
      if (data.state) session.onAiState?.(data.state);
      applyResult(data.result || { correct: false, feedback: '' }, text);
    } catch (err) {
      if (err?.data?.state) session.onAiState?.(err.data.state);
      setError(err?.message || 'Die Antwort konnte nicht bewertet werden.');
      setStatus('answering');
    }
  };

  const skipOpen = () => {
    if (status === 'grading' || !current) return;
    applyResult({ correct: false, feedback: 'Ohne Bewertung übersprungen.' }, answerText.trim());
  };

  const selfGrade = (correct) => {
    if (status !== 'self' || !current) return;
    applyResult({ correct, feedback: 'Selbst eingeschätzt nach der Musterantwort.' }, answerText.trim());
  };

  const next = () => {
    if (finishedRef.current) return;
    if (index + 1 >= questions.length) {
      finishedRef.current = true;
      const saved = buildAttempt(session, questions);
      setAttempt(saved);
      setFinished(true);
      onComplete(saved);
      return;
    }
    setIndex((value) => value + 1);
    setSelected(null);
    setAnswerText('');
    setStatus('answering');
    setError('');
  };

  if (finished && attempt) {
    const replayMode = typeof session.mode === 'string' && session.mode.startsWith('library-');
    const percent = attempt.totalPoints
      ? Math.round((attempt.earnedPoints / attempt.totalPoints) * 100)
      : 0;
    const wrong = attempt.questions.filter((question) => !question.correct);
    const summary = IS_PUBLIC_APP ? evaluateQuizSummary(attempt) : null;
    const prevEntry = summary
      ? findPreviousAttemptResult(gradeHistory, {
          excludeAttemptId: attempt.id,
          kind: 'quiz',
          libraryId: attempt.libraryId || session.libraryId || '',
          subjectId: attempt.subjectId || '',
        })
      : null;
    const comparison = summary && prevEntry ? compareGradeResults(summary, prevEntry) : null;
    return (
      <Modal
        title="Quiz-Ergebnis"
        subtitle={session.title}
        onClose={onClose}
        size="lg"
      >
        {IS_PUBLIC_APP && summary ? (
          <>
            <section className="grade-hero glass" data-grade-hero>
              <GradeRing percent={summary.percent} grade={summary.grade} />
              <div className="grade-hero__copy">
                <span className="grade-hero__eyebrow">Quiz-Ergebnis</span>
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
                  {summary.questionCount} Fragen · {summary.correctCount} richtig · {summary.hitRate} %
                  {' '}Trefferquote
                </p>
                <div className="grade-hero__topics" aria-label="Themen zum Nachholen">
                  <span className="grade-chips__label">Themen zum Nachholen</span>
                  {summary.topicsToReview.length ? (
                    summary.topicsToReview.map((topic) => (
                      <span key={topic.topicKey} className="grade-chip is-weak">
                        <TriangleAlert size={12} aria-hidden="true" />
                        {topic.topic} · {topic.wrong} {topic.wrong === 1 ? 'Frage' : 'Fragen'}
                      </span>
                    ))
                  ) : (
                    <span className="grade-chip is-strong">
                      <CheckCircle2 size={12} aria-hidden="true" />
                      Keine Themen offen
                    </span>
                  )}
                </div>
              </div>
            </section>
            <GradeLegend />
          </>
        ) : (
          <div className="learn-practice-done learn-quiz-done">
            <span className="learn-practice-done__icon tone-teal" aria-hidden="true">
              <CheckCircle2 size={26} />
            </span>
            <h3>
              {formatPoints(attempt.earnedPoints)} von {formatPoints(attempt.totalPoints)} Punkten
            </h3>
            <p>
              {attempt.questions.length} Fragen · {attempt.questions.filter((q) => q.correct).length}{' '}
              richtig · {percent} %
            </p>
            {wrong.length > 0 ? (
              <p className="learn-quiet">
                {wrong.length} {wrong.length === 1 ? 'falsche Frage kommt' : 'falsche Fragen kommen'} morgen
                zur Wiederholung. Richtig beantwortet verschwinden sie aus der Liste.
              </p>
            ) : (
              <p className="learn-quiet">
                {session.mode === 'review'
                  ? 'Alle Fragen waren richtig. Die Liste der falschen Fragen ist leer.'
                  : 'Alle Fragen waren richtig.'}
              </p>
            )}
          </div>
        )}
        {IS_PUBLIC_APP && summary && wrong.length > 0 ? (
          <p className="learn-quiet">
            {wrong.length} {wrong.length === 1 ? 'falsche Frage kommt' : 'falsche Fragen kommen'} morgen
            zur Wiederholung. Richtig beantwortet verschwinden sie aus der Liste.
          </p>
        ) : null}
        {IS_PUBLIC_APP && summary && wrong.length === 0 ? (
          <p className="learn-quiet">
            {session.mode === 'review'
              ? 'Alle Fragen waren richtig. Die Liste der falschen Fragen ist leer.'
              : 'Alle Fragen waren richtig.'}
          </p>
        ) : null}

        <div className="learn-quiz-review">
          {attempt.questions.map((question, questionIndex) => (
            <article
              key={question.id}
              className={`learn-quiz-review__item${question.correct ? ' is-correct' : ' is-wrong'}`}
            >
              <div className="learn-quiz-review__head">
                <span className="learn-pill">{question.topic}</span>
                <span className="learn-quiz-review__points">
                  {question.correct ? (
                    <CheckCircle2 size={15} aria-hidden="true" />
                  ) : (
                    <XCircle size={15} aria-hidden="true" />
                  )}
                  {formatPoints(question.earnedPoints)} von {formatPoints(question.points)} Punkten
                </span>
              </div>
              <p className="learn-quiz-review__prompt">
                {questionIndex + 1}. {question.prompt}
              </p>
              {IS_PUBLIC_APP ? (
                <>
                  <p className="learn-quiz-review__answer">
                    <strong>Deine Antwort:</strong>{' '}
                    {question.userAnswer ? question.userAnswer : 'Keine Antwort abgegeben.'}
                  </p>
                  {!question.correct ? (
                    <p className="learn-quiz-review__answer">
                      <strong>Richtige Antwort:</strong> {question.answer}
                    </p>
                  ) : null}
                  {question.aiFeedback ? (
                    <p className="learn-quiz-review__explain">
                      <strong>Begründung:</strong> {question.aiFeedback}
                    </p>
                  ) : null}
                  {question.explanation ? (
                    <p className="learn-quiz-review__explain">{question.explanation}</p>
                  ) : null}
                  {sourceSections(attempt.sources, question)}
                </>
              ) : !question.correct ? (
                <>
                  <p className="learn-quiz-review__answer">
                    <strong>Richtige Antwort:</strong> {question.answer}
                  </p>
                  {question.explanation ? (
                    <p className="learn-quiz-review__explain">{question.explanation}</p>
                  ) : null}
                  {sourceSections(attempt.sources, question)}
                </>
              ) : null}
            </article>
          ))}
        </div>

        <div className="modal__actions">
          <button type="button" className="btn btn--primary" onClick={onClose}>
            Schließen
          </button>
        </div>
      </Modal>
    );
  }

  if (!current) return null;
  const isMc = current.type === 'mc';
  const sourceBlock = sourceSections(session.sources, current);
  const emptyCurrent = IS_PUBLIC_APP && !String(current.userAnswer || '').trim();

  return (
    <Modal
      title={session.mode === 'review' ? 'Falsche Fragen wiederholen' : 'Quiz'}
      subtitle={`Frage ${index + 1} von ${questions.length} · ${formatPoints(earnedSoFar)} von ${formatPoints(totalPoints)} Punkten`}
      onClose={onClose}
      size="lg"
    >
      <div className="learn-practice-progress" aria-hidden="true">
        <span style={{ width: `${Math.round((index / questions.length) * 100)}%` }} />
      </div>

      {selfCheck ? (
        <p className="ai-cost ai-cost--free ai-cost--block">
          Wiederholung ohne KI – kostet keine Aktion.
        </p>
      ) : null}

      <article className="learn-quiz-card">
        <div className="learn-practice-card__meta">
          <span className="learn-pill">{isMc ? 'Multiple Choice' : 'Freie Antwort'}</span>
          <span className="learn-pill">{current.topic}</span>
          <span className="learn-pill">
            {formatPoints(current.points)} {current.points === 1 ? 'Punkt' : 'Punkte'}
          </span>
        </div>
        <p className="learn-quiz-question">{current.prompt}</p>

        {isMc ? (
          <div className="learn-quiz-options" role="radiogroup" aria-label="Antwortmöglichkeiten">
            {current.options.map((option, optionIndex) => {
              const chosen = selected === optionIndex;
              const isCorrectOption = current.correctIndex === optionIndex;
              const stateClass =
                status === 'checked'
                  ? isCorrectOption
                    ? ' is-correct'
                    : chosen
                      ? ' is-wrong'
                      : ''
                  : chosen
                    ? ' is-selected'
                    : '';
              return (
                <label key={`${current.id}-${optionIndex}`} className={`learn-quiz-option${stateClass}`}>
                  <input
                    type="radio"
                    name={`quiz-answer-${current.id}`}
                    checked={chosen}
                    disabled={status !== 'answering'}
                    onChange={() => setSelected(optionIndex)}
                  />
                  <span className="learn-quiz-option__letter">
                    {String.fromCharCode(65 + optionIndex)}
                  </span>
                  <span>{option}</span>
                </label>
              );
            })}
          </div>
        ) : (
          <div className="field">
            <label htmlFor="learn-quiz-open-answer">Deine Antwort</label>
            <textarea
              id="learn-quiz-open-answer"
              rows={4}
              value={answerText}
              onChange={(event) => setAnswerText(event.target.value)}
              placeholder={
                selfCheck
                  ? 'Antwort in eigenen Worten. Danach vergleichst du mit der Musterantwort.'
                  : 'Antwort in eigenen Worten. Auf den Sinn kommt es an, nicht auf den genauen Wortlaut.'
              }
              maxLength={1500}
              disabled={status !== 'answering' && status !== 'grading'}
              data-autofocus
            />
          </div>
        )}

        {status === 'self' ? (
          <div className="learn-quiz-result" role="status">
            <p className="learn-quiz-result__title">
              <strong>Mit der Musterantwort vergleichen – ohne KI</strong>
            </p>
            <p className="learn-quiz-result__answer">
              <strong>Musterantwort:</strong> {current.answer || 'Keine Musterantwort gespeichert.'}
            </p>
            {current.explanation ? (
              <p className="learn-quiz-result__explain">{current.explanation}</p>
            ) : null}
            {sourceBlock}
          </div>
        ) : null}

        {status === 'checked' ? (
          <div className={`learn-quiz-result ${current.correct ? 'is-correct' : 'is-wrong'}`} role="status">
            <p className="learn-quiz-result__title">
              {current.correct ? (
                <CheckCircle2 size={18} aria-hidden="true" />
              ) : (
                <XCircle size={18} aria-hidden="true" />
              )}
              <strong>
                {emptyCurrent
                  ? `Keine Antwort abgegeben (0 von ${formatPoints(current.points)} ${current.points === 1 ? 'Punkt' : 'Punkten'}, keine Note)`
                  : current.correct
                    ? `Richtig (+${formatPoints(current.points)} ${current.points === 1 ? 'Punkt' : 'Punkte'})`
                    : `Nicht richtig (0 von ${formatPoints(current.points)} ${current.points === 1 ? 'Punkt' : 'Punkten'})`}
              </strong>
            </p>
            {!current.correct && isMc ? (
              <p className="learn-quiz-result__answer">
                <strong>Richtig ist:</strong> {current.answer}
              </p>
            ) : null}
            {!isMc && current.aiFeedback ? (
              <p className="learn-quiz-result__feedback">{current.aiFeedback}</p>
            ) : null}
            {!current.correct && !isMc ? (
              <p className="learn-quiz-result__answer">
                <strong>Musterantwort:</strong> {current.answer}
              </p>
            ) : null}
            {IS_PUBLIC_APP ? (
              emptyCurrent ? (
                <div className="learn-quiz-result__why">
                  <p>
                    <strong>Hinweis:</strong> Ohne Antwort gibt es 0 Punkte und keine Note. Die
                    Musterantwort zeigt dir den Lösungsweg.
                  </p>
                  {current.explanation ? (
                    <p>
                      <strong>Erklärung:</strong> {current.explanation}
                    </p>
                  ) : null}
                </div>
              ) : current.correct ? (
                current.explanation ? (
                  <p className="learn-quiz-result__explain">
                    <strong>Erklärung:</strong> {current.explanation}
                  </p>
                ) : null
              ) : (
                <div className="learn-quiz-result__why">
                  {!isMc && current.aiFeedback ? (
                    <p>
                      <strong>Warum die Antwort nicht reicht:</strong> {current.aiFeedback}
                    </p>
                  ) : null}
                  {current.explanation ? (
                    <p>
                      <strong>{isMc ? 'Warum die Wahl nicht passt:' : 'Worum es geht:'}</strong>{' '}
                      {current.explanation}
                    </p>
                  ) : null}
                </div>
              )
            ) : current.explanation ? (
              <p className="learn-quiz-result__explain">{current.explanation}</p>
            ) : null}
            {sourceBlock}
          </div>
        ) : null}

        {!isMc && !selfCheck && quotaBlocked ? (
          <div className="learn-hint" role="note">
            <Info size={17} aria-hidden="true" />
            <div>
              <p>
                Alle KI-Aktionen für diesen Monat sind aufgebraucht. Du kannst die Frage
                überspringen; die Musterlösung wird danach angezeigt.{' '}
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

        <div className="modal__actions learn-quiz-actions">
          {status === 'checked' ? (
            <button type="button" className="btn btn--primary" onClick={next} data-autofocus>
              {index + 1 >= questions.length ? 'Ergebnis ansehen' : 'Nächste Frage'}
            </button>
          ) : status === 'self' ? (
            <>
              <button type="button" className="btn btn--soft" onClick={() => selfGrade(false)}>
                Falsch
              </button>
              <button
                type="button"
                className="btn btn--primary"
                onClick={() => selfGrade(true)}
                data-autofocus
              >
                Richtig
              </button>
            </>
          ) : isMc ? (
            <button
              type="button"
              className="btn btn--primary"
              disabled={selected === null}
              onClick={checkMc}
            >
              Antwort prüfen
            </button>
          ) : (
            <>
              {error || quotaBlocked ? (
                <button type="button" className="btn btn--ghost" onClick={skipOpen}>
                  Überspringen
                </button>
              ) : null}
              <span className="ai-action-stack">
                <button
                  type="button"
                  className="btn btn--primary"
                  disabled={status === 'grading' || quotaBlocked}
                  onClick={checkOpen}
                >
                  {status === 'grading'
                    ? 'Antwort wird geprüft …'
                    : selfCheck
                      ? 'Mit Musterantwort vergleichen'
                      : 'Antwort prüfen'}
                </button>
                {selfCheck ? <AiCost free /> : <AiCost quota={quota} />}
              </span>
            </>
          )}
        </div>
      </article>
    </Modal>
  );
}

// ---------------------------------------------------------------------------
// Quiz-Bereich
// ---------------------------------------------------------------------------

export default function LearnQuiz({ state, learning, mutate, today, ai, onAiState, onNavigate, onOpenTab, quota = null, onRunAiAction }) {
  const [generateOpen, setGenerateOpen] = useState(false);
  const [session, setSession] = useState(null);
  const [feedback, setFeedback] = useState('');

  const quotaBlocked = Boolean(quota && quota.remaining <= 0);
  const aiReady = ai.hasKey && !ai.limitReached && !ai.offline && !quotaBlocked;
  const missed = [...learning.missedQuestions].sort(
    (a, b) => String(a.dueDate || '').localeCompare(String(b.dueDate || '')),
  );
  const recentQuizzes = [...learning.quizzes].sort((a, b) =>
    String(b.completedAt || '').localeCompare(String(a.completedAt || '')),
  );
  const subjectFor = (subjectId) => learning.subjects.find((subject) => subject.id === subjectId) || null;

  const recordAttempt = (attempt, mode) => {
    mutate((previous) => ({ learning: applyQuizAttempt(previous.learning, attempt, today) }));
    setFeedback(
      mode === 'review' || String(mode || '').startsWith('library-')
        ? 'Wiederholung gespeichert.'
        : 'Quiz-Ergebnis gespeichert.',
    );
  };

  const startReview = () => {
    if (!missed.length) return;
    const sourceList = [];
    for (const item of missed) {
      for (const source of item.sources || []) {
        if (!sourceList.some((entry) => entry.id === source.id)) sourceList.push(source);
      }
    }
    const subjectIds = new Set(missed.map((item) => item.subjectId || ''));
    const examIds = new Set(missed.map((item) => item.examId || ''));
    const questions = missed.map((item) => ({
      id: item.id,
      type: item.type,
      topic: item.topic,
      prompt: item.prompt,
      options: item.options || [],
      correctIndex: item.correctIndex,
      answer: item.answer,
      explanation: item.explanation,
      sourceIds: item.sourceIds || [],
      sourceQuote: item.sourceQuote || '',
      points: item.points,
    }));
    setSession({
      mode: 'review',
      selfCheck: true,
      title: 'Falsche Fragen wiederholen',
      subjectId: subjectIds.size === 1 ? [...subjectIds][0] : '',
      examId: examIds.size === 1 ? [...examIds][0] || null : null,
      sources: sourceList,
      questions,
      startedAt: nowIso(),
      onAiState,
    });
  };

  const lead = learning.quizzes.length
    ? `${learning.quizzes.length} Quiz absolviert${missed.length ? ` · ${missed.length} offene falsche ${missed.length === 1 ? 'Frage' : 'Fragen'}` : ' · keine falschen Fragen offen'}`
    : 'Noch kein Quiz absolviert.';

  const handleGenerated = (nextSession, meta = {}) => {
    const now = nowIso();
    let artifactId = null;
    if (IS_PUBLIC_APP) {
      const artifact = createQuizArtifact({
        title: nextSession.title,
        subjectId: nextSession.subjectId || '',
        subjectName: meta.subjectName || '',
        examId: nextSession.examId || null,
        topic: meta.topic || '',
        sources: nextSession.sources || [],
        sourceHash: meta.sourceHash || '',
        questions: nextSession.questions || [],
        createdAt: now,
      });
      artifactId = artifact.id;
      mutate((previous) => {
        const current = normalizeLearning(previous.learning);
        return {
          learning: { ...current, library: [artifact, ...current.library].slice(0, 200) },
        };
      });
    }
    setGenerateOpen(false);
    setFeedback(
      IS_PUBLIC_APP ? 'Quiz gespeichert. Du kannst es beliebig oft wiederholen.' : '',
    );
    setSession({ ...nextSession, libraryId: artifactId, startedAt: now, onAiState });
  };

  const handleReuse = (artifact) => {
    setGenerateOpen(false);
    setFeedback('');
    const next = quizSessionFromArtifact(
      artifact,
      'same',
      artifactQuizAttempts(learning, artifact.id),
      { onAiState },
    );
    if (next) {
      setSession(next);
      setFeedback('Gespeichertes Quiz geöffnet – ohne neuen KI-Aufruf.');
    }
  };

  return (
    <div className="learn-panel">
      <div className="view-toolbar">
        <p className="view-toolbar__lead">{lead}</p>
        <div className="learn-toolbar-actions">
          {missed.length > 0 ? (
            <span className="ai-action-stack ai-action-stack--toolbar">
              <button type="button" className="btn btn--soft" onClick={startReview}>
                <RotateCcw size={16} aria-hidden="true" />
                Falsche Fragen wiederholen ({missed.length})
              </button>
              <AiCost free />
            </span>
          ) : null}
          {learning.quizzes.length > 0 || missed.length > 0 ? (
            <span className="ai-action-stack ai-action-stack--toolbar">
              <button
                type="button"
                className="btn btn--primary"
                onClick={() => setGenerateOpen(true)}
                disabled={IS_PUBLIC_APP && !aiReady}
              >
                <Plus size={18} aria-hidden="true" />
                Quiz erstellen
              </button>
              <AiCost quota={quota} />
            </span>
          ) : null}
        </div>
      </div>

      {!ai.loading && !aiReady && (learning.materials.length > 0 || learning.notes.length > 0) ? (
        <div className="learn-hint" role="note">
          <Info size={17} aria-hidden="true" />
          <div>
            {ai.offline ? (
              <p>
                {pickText(
                  'Die KI-Einstellungen konnten in diesem Browser nicht geladen werden. Quiz und Bewertung sind gerade nicht erreichbar; lade die Seite neu und versuche es noch einmal.',
                  'Die KI-Einstellungen konnten nicht geladen werden. Quiz und Bewertung gehen gerade nicht; starte Tagesklar am PC neu.',
                )}
              </p>
            ) : !ai.hasKey ? (
              <p>
                Für Quiz und Bewertung fehlt ein KI-Schlüssel.{' '}
                <button type="button" className="text-link" onClick={() => onNavigate('settings')}>
                  KI in den Einstellungen einrichten
                </button>
              </p>
            ) : quotaBlocked ? (
              <p>
                Alle KI-Aktionen für diesen Monat sind aufgebraucht. Gespeicherte Quizze und
                falsche Fragen kannst du weiter ohne KI wiederholen.{' '}
                <button type="button" className="text-link" onClick={() => onNavigate('plans')}>
                  Dayclear Pro ansehen
                </button>
              </p>
            ) : (
              <p>
                Das Monatslimit für KI ist erreicht. Erhöhe das Limit in den Einstellungen, um
                weitere Quizze zu erstellen.{' '}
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

      {missed.length > 0 ? (
        <section className="glass panel-pad learn-missed" aria-labelledby="learn-missed-title">
          <div className="learn-section-head">
            <div>
              <h3 id="learn-missed-title" className="learn-section-title">
                Offene falsche Fragen
              </h3>
              <p className="learn-quiet">
                Richtig beantwortet verschwinden sie. Falsch beantwortet kommen sie am nächsten Tag
                wieder.
              </p>
            </div>
            <span className="ai-action-stack ai-action-stack--toolbar">
              <button type="button" className="btn btn--soft btn--sm" onClick={startReview}>
                <RotateCcw size={15} aria-hidden="true" />
                Jetzt wiederholen
              </button>
              <AiCost free />
            </span>
          </div>
          <ul className="learn-missed-list">
            {missed.slice(0, 5).map((item) => (
              <li key={item.id}>
                <span className="learn-pill">{item.topic}</span>
                <span className="learn-missed-list__prompt">{item.prompt}</span>
                <span className="learn-pill tone-amber">{missedDueLabel(item, today)}</span>
              </li>
            ))}
          </ul>
          {missed.length > 5 ? (
            <p className="learn-quiet">… und {missed.length - 5} weitere.</p>
          ) : null}
        </section>
      ) : null}

      {learning.quizzes.length === 0 && missed.length === 0 ? (
        <div className="glass panel-pad">
          <EmptyState
            icon={ListChecks}
            tone="blue"
            title="Noch keine Quizze"
            text="Erstelle ein Quiz aus einem Lernzettel oder aus Materialien. Es mischt Fragen mit Auswahl und freie Fragen. Falsche Fragen kommen später zur Wiederholung wieder."
          >
            <span className="ai-action-stack ai-action-stack--toolbar">
              <button
                type="button"
                className="btn btn--primary btn--sm"
                onClick={() => setGenerateOpen(true)}
                disabled={IS_PUBLIC_APP && !aiReady}
              >
                <Plus size={16} aria-hidden="true" />
                Quiz erstellen
              </button>
              <AiCost quota={quota} />
            </span>
          </EmptyState>
        </div>
      ) : recentQuizzes.length > 0 ? (
        <section className="glass panel-pad" aria-labelledby="learn-quiz-history-title">
          <h3 id="learn-quiz-history-title" className="learn-section-title">
            Letzte Quiz-Ergebnisse
          </h3>
          <ul className="learn-result-list">
            {recentQuizzes.slice(0, 6).map((attempt) => {
              const percent = attempt.totalPoints
                ? Math.round((attempt.earnedPoints / attempt.totalPoints) * 100)
                : 0;
              const subject = subjectFor(attempt.subjectId);
              return (
                <li key={attempt.id}>
                  <div className="learn-result-list__main">
                    <strong>{attempt.title}</strong>
                    <span className="learn-quiet">
                      {dayLabel(attempt.completedAt)}
                      {subject ? ` · ${subject.name}` : ''}
                    </span>
                  </div>
                  <span className="learn-result-list__score">
                    {formatPoints(attempt.earnedPoints)} / {formatPoints(attempt.totalPoints)} Pkt.
                    {' '}· {percent} %
                  </span>
                </li>
              );
            })}
          </ul>
        </section>
      ) : null}

      {generateOpen ? (
        <QuizGenerateModal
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
        <QuizSession
          key={`${session.mode}-${session.startedAt}`}
          session={session}
          quota={quota}
          onRunAiAction={onRunAiAction}
          onNavigatePlans={() => {
            setSession(null);
            onNavigate?.('plans');
          }}
          onComplete={(attempt) => recordAttempt(attempt, session.mode)}
          gradeHistory={learning.gradeHistory || []}
          onClose={() => setSession(null)}
        />
      ) : null}
    </div>
  );
}
