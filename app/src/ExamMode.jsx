import './css/lazy.css';
import { useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowLeft,
  ArrowRight,
  BookOpenCheck,
  Bookmark,
  CheckCircle2,
  Clock,
  GraduationCap,
  Info,
  RotateCcw,
  Sparkles,
  Timer,
  TriangleAlert,
  X,
} from 'lucide-react';
import { GradeRing, TaskGradeCard } from '../../src/components/learn/GradeUi.jsx';
import TaskOrigin from './TaskOrigin.jsx';
import { aiApi } from '../../src/lib/aiApi.js';
import { cleanUserText } from '../../src/lib/cleanInput.js';
import { learnApi } from '../../src/lib/learnApi.js';
import { applyMockAttempt } from '../../src/lib/library.js';
import {
  aiSummaryFromState,
  EMPTY_AI_SUMMARY,
  normalizeLearning,
  nowIso,
} from '../../src/lib/learning.js';
import { eligibleMaterials } from '../../src/lib/learnSources.js';
import { findTopicPackage } from '../../src/lib/topicPackages.js';
import { formatPoints } from '../../src/lib/study.js';
import { toDateKey } from '../../src/lib/dates.js';
import { completeStudyPlanTasksForExam } from './studyPlan.js';
import {
  EXAM_ACTION_COST,
  EXAM_DEFAULT_DURATION,
  EXAM_DURATIONS,
  EXAM_MAX_DURATION,
  EXAM_MIN_DURATION,
  EXAM_STATUS_EVENT,
  buildCompactExamAttempt,
  buildExamGenerationInput,
  buildExamGradePayload,
  buildExamResult,
  buildExamTaskResults,
  clearActiveExam,
  compareExamAttempts,
  createExamDraft,
  evaluateEmptyExam,
  examAnswerCount,
  examConfirmText,
  examQuotaCheck,
  examQuotaMessage,
  examRemainingSeconds,
  examRepeatItems,
  examSummaries,
  examTimerTone,
  examUnansweredCount,
  findPreviousExamAttempt,
  formatExamClock,
  formatExamDate,
  formatExamDateTime,
  loadActiveExam,
  loadExamDetail,
  normalizeExamDuration,
  saveActiveExam,
  saveExamDetail,
  summarizeExam,
  wrongExamTasks,
} from './examMode.js';

function notifyExamChanged() {
  try {
    window.dispatchEvent(new Event(EXAM_STATUS_EVENT));
  } catch {
    // Status event is optional.
  }
}

function StatusLine({ text, tone = 'info' }) {
  if (!text) return null;
  const Icon = tone === 'warn' ? TriangleAlert : Info;
  return (
    <div className={`dc-exam-note is-${tone}`} role="note">
      <Icon size={17} aria-hidden="true" />
      <p>{text}</p>
    </div>
  );
}

function durationLabel(minutes) {
  return `${minutes} ${minutes === 1 ? 'Minute' : 'Minuten'}`;
}

// ---------------------------------------------------------------------------
// Ergebnis-Liste und Einrichtung
// ---------------------------------------------------------------------------

// ---------------------------------------------------------------------------
// Übersicht vor dem Start
// ---------------------------------------------------------------------------

function ExamPreview({ active, quota, busy, error, onStart, onDiscard }) {
  const startCheck = examQuotaCheck(quota, { reserveGrading: true });
  const totalPoints = active.tasks.reduce((sum, task) => sum + (Number(task.points) || 0), 0);
  return (
    <section className="glass panel-pad dc-exam-preview" aria-labelledby="dc-exam-preview-title">
      <div className="dc-exam-section-head">
        <div>
          <span className="pill">
            <Clock size={13} aria-hidden="true" />
            Vor dem Start
          </span>
          <h2 id="dc-exam-preview-title">{active.title}</h2>
          <p className="learn-quiet">
            {active.subjectName} · {active.sourceLabel || 'Grundlage'} · {durationLabel(active.durationMinutes)}
          </p>
        </div>
      </div>

      <div className="dc-exam-preview__stats">
        <div>
          <span className="learn-pill"><BookOpenCheck size={13} aria-hidden="true" /> Aufgaben</span>
          <strong>{active.tasks.length}</strong>
        </div>
        <div>
          <span className="learn-pill"><Timer size={13} aria-hidden="true" /> Dauer</span>
          <strong>{durationLabel(active.durationMinutes)}</strong>
        </div>
        <div>
          <span className="learn-pill"><CheckCircle2 size={13} aria-hidden="true" /> Punkte</span>
          <strong>{formatPoints(totalPoints)}</strong>
        </div>
      </div>

      <div className="dc-exam-overview" aria-label="Was in der Prüfung vorkommt">
        <h3 className="learn-mini-title">Das kommt</h3>
        <ol className="learn-mock-overview dc-exam-overview__list">
          {active.tasks.map((task, index) => (
            <li key={task.id}>
              <span className="learn-pill">{task.topic}</span>
              <span className="learn-mock-overview__text">
                {task.prompt.length > 180 ? `${task.prompt.slice(0, 180)}…` : task.prompt}
              </span>
              <span className="learn-pill">
                {formatPoints(task.points)} {Number(task.points) === 1 ? 'Punkt' : 'Punkte'}
              </span>
              <TaskOrigin
                compact
                subject={active.subjectName}
                grade={active.grade}
                topic={task.topic}
                origin={task.origin || 'ai'}
              />
            </li>
          ))}
        </ol>
      </div>

      {active.instructions ? (
        <p className="learn-quiet">
          <strong>Hinweise:</strong> {active.instructions}
        </p>
      ) : null}

      <div className="dc-exam-cost" role="note">
        <div>
          <strong>Kosten: {EXAM_ACTION_COST} Aktionen insgesamt</strong>
          <p>
            1 Aktion wurde für die Aufgaben bereits verbraucht. Beim Start werden 1 Aktion für
            die Auswertung reserviert. Abgeben kostet nichts extra. Ohne Antworten wird keine
            Auswertung berechnet und die reservierte Aktion zurückgegeben.
          </p>
        </div>
        {quota ? (
          <span
            className="learn-pill"
            data-exam-quota-remaining={quota.unlimited ? 'unlimited' : quota.remaining}
          >
            {quota.unlimited
              ? 'Keine Monatsgrenze'
              : `Noch ${quota.remaining} ${quota.remaining === 1 ? 'Aktion' : 'Aktionen'}`}
          </span>
        ) : null}
      </div>

      <div className="dc-exam-rules" role="note">
        <Info size={17} aria-hidden="true" />
        <p>
          Während der Prüfung gibt es keine Lösungshinweise, keine Sofort-Rückmeldung und keine
          KI-Hilfe. Du beantwortest Frage für Frage, kannst vor und zurück, markieren und jede
          Antwort wird gespeichert. Beim Verlassen läuft die Uhr weiter. Bei 0 Minuten wird
          automatisch abgegeben, was gespeichert ist.
        </p>
      </div>

      {!startCheck.ok ? (
        <StatusLine text={examQuotaMessage(startCheck, { phase: 'start' })} tone="warn" />
      ) : null}
      {error ? (
        <p className="form-error" role="alert">
          {error}
        </p>
      ) : null}

      <div className="dc-exam-actions dc-exam-actions--split">
        <button
          type="button"
          className="btn btn--ghost"
          onClick={onDiscard}
          disabled={Boolean(busy)}
        >
          Aufgaben verwerfen
        </button>
        <button
          type="button"
          className="btn btn--primary"
          onClick={onStart}
          disabled={Boolean(busy) || !startCheck.ok}
          data-exam-start
        >
          <Clock size={16} aria-hidden="true" />
          {busy === 'starting' ? 'Prüfung wird vorbereitet …' : 'Prüfung starten'}
        </button>
      </div>
    </section>
  );
}

// ---------------------------------------------------------------------------
// Laufende Prüfung
// ---------------------------------------------------------------------------

function ExamRunning({
  active,
  remaining,
  timerTone,
  error,
  onChange,
  onGoTo,
  onToggleFlag,
  onSubmit,
  onAbort,
  onLeave,
}) {
  const tasks = active.tasks;
  const currentIndex = Math.max(0, Math.min(tasks.length - 1, active.currentIndex || 0));
  const task = tasks[currentIndex];
  const answer = active.answers?.[task.id] || '';
  const answered = examAnswerCount(active);
  const unanswered = examUnansweredCount(active);
  const marked = active.flags?.[task.id] === true;
  const toneLabel =
    timerTone === 'red'
      ? 'rot – weniger als 5 Minuten'
      : timerTone === 'yellow'
        ? 'gelb – weniger als 10 Minuten'
        : timerTone === 'over'
          ? 'Zeit abgelaufen'
          : 'genug Zeit';

  return (
    <div className="dc-exam-running">
      <div className="dc-exam-bar glass">
        <div
          className={`dc-exam-timer is-${timerTone}`}
          role="timer"
          aria-label={`Verbleibende Zeit: ${formatExamClock(remaining)}, ${toneLabel}`}
          data-exam-timer
          data-exam-timer-tone={timerTone}
        >
          <Clock size={18} aria-hidden="true" />
          <strong>{formatExamClock(remaining)}</strong>
          <span>verbleibend</span>
        </div>
        <div className="dc-exam-bar__progress" aria-live="polite">
          <strong>
            Frage {currentIndex + 1} von {tasks.length}
          </strong>
          <span className="learn-quiet">
            {answered} beantwortet · {unanswered} offen
          </span>
        </div>
        <div className="dc-exam-bar__actions">
          <button type="button" className="btn btn--ghost btn--sm" onClick={onLeave}>
            Zurück
          </button>
          <button type="button" className="btn btn--primary btn--sm" onClick={onSubmit} data-exam-submit>
            Abgeben
          </button>
        </div>
      </div>

      <p className="learn-quiet dc-exam-running__note">
        <Info size={14} aria-hidden="true" />
        Keine Lösungshinweise, keine Rückmeldung. Deine Antwort wird bei jeder Eingabe gespeichert.
        Die Uhr läuft weiter, wenn du den Bereich verlässt.
      </p>

      {error ? (
        <p className="form-error" role="alert">
          {error}
        </p>
      ) : null}

      <div className="dc-exam-running__grid">
        <aside className="glass panel-pad dc-exam-qnav" aria-label="Fragenübersicht">
          <h3 className="learn-mini-title">Fragen</h3>
          <div className="dc-exam-qnav__grid">
            {tasks.map((entry, index) => {
              const isCurrent = index === currentIndex;
              const hasAnswer = Boolean(String(active.answers?.[entry.id] || '').trim());
              const isMarked = active.flags?.[entry.id] === true;
              return (
                <button
                  key={entry.id}
                  type="button"
                  className={`dc-exam-qnav__btn${isCurrent ? ' is-current' : ''}${
                    hasAnswer ? ' is-answered' : ''
                  }${isMarked ? ' is-marked' : ''}`}
                  aria-label={`Frage ${index + 1}${hasAnswer ? ', beantwortet' : ', offen'}${
                    isMarked ? ', markiert' : ''
                  }`}
                  aria-current={isCurrent ? 'step' : undefined}
                  aria-pressed={isMarked}
                  onClick={() => onGoTo(index)}
                  data-exam-qnav={index + 1}
                >
                  {index + 1}
                  {isMarked ? <Bookmark size={11} aria-hidden="true" /> : null}
                </button>
              );
            })}
          </div>
          <p className="learn-quiet">
            Markierte Fragen haben ein Lesezeichen. Du kannst jederzeit springen und deine
            Antworten ändern.
          </p>
        </aside>

        <article className="glass panel-pad dc-exam-question" aria-labelledby="dc-exam-question-title">
          <div className="dc-exam-question__head">
            <div className="dc-exam-question__heading">
              <span className="learn-pill">Aufgabe {currentIndex + 1}</span>
              <span className="learn-pill">{task.topic}</span>
              <span className="learn-pill">
                {formatPoints(task.points)} {Number(task.points) === 1 ? 'Punkt' : 'Punkte'}
              </span>
            </div>
            <button
              type="button"
              className={`btn btn--soft btn--sm dc-exam-mark${marked ? ' is-active' : ''}`}
              aria-pressed={marked}
              onClick={() => onToggleFlag(task.id)}
              data-exam-mark
            >
              <Bookmark size={15} aria-hidden="true" />
              {marked ? 'Markiert' : 'Frage markieren'}
            </button>
          </div>
          <TaskOrigin
            subject={active.subjectName}
            grade={active.grade}
            topic={task.topic}
            origin={task.origin || 'ai'}
          />
          <h2 id="dc-exam-question-title" className="dc-exam-question__prompt">
            {task.prompt}
          </h2>
          <div className="field">
            <label htmlFor={`dc-exam-answer-${task.id}`}>Deine Antwort</label>
            <textarea
              id={`dc-exam-answer-${task.id}`}
              rows={8}
              value={answer}
              onChange={(event) => onChange(task.id, event.target.value)}
              placeholder="Antwort, Rechenweg oder Stichpunkte"
              maxLength={2000}
              data-exam-answer
            />
          </div>
          <div className="dc-exam-question__foot">
            <button
              type="button"
              className="btn btn--soft"
              onClick={() => onGoTo(currentIndex - 1)}
              disabled={currentIndex === 0}
              data-exam-prev
            >
              <ArrowLeft size={16} aria-hidden="true" />
              Zurück
            </button>
            <span className="learn-quiet">
              {currentIndex + 1} / {tasks.length}
            </span>
            <button
              type="button"
              className="btn btn--soft"
              onClick={() => onGoTo(currentIndex + 1)}
              disabled={currentIndex >= tasks.length - 1}
              data-exam-next
            >
              Weiter
              <ArrowRight size={16} aria-hidden="true" />
            </button>
          </div>
        </article>
      </div>

      <div className="dc-exam-running__footer">
        <button type="button" className="btn btn--ghost" onClick={onAbort} data-exam-abort>
          Prüfung abbrechen
        </button>
        <button type="button" className="btn btn--primary" onClick={onSubmit}>
          Abgeben
        </button>
      </div>
    </div>
  );
}

// ---------------------------------------------------------------------------
// Auswertung und Wiederholungspaket
// ---------------------------------------------------------------------------

function ExamResult({
  result,
  hasDetail,
  learning,
  onRepeat,
  onBack,
  onNewExam,
}) {
  const summary = summarizeExam(result);
  const attempts = examSummaries(learning);
  const previous = findPreviousExamAttempt(attempts, result);
  const comparison = compareExamAttempts(result, previous);
  const wrong = wrongExamTasks(result.tasks);
  const repeatLines = [];
  for (const task of wrong) {
    const line =
      task.repeat ||
      task.missing ||
      task.improvements?.[0] ||
      task.verdict ||
      'Diese Aufgabe noch einmal lösen.';
    const cleanLine = String(line || '').trim();
    if (!cleanLine) continue;
    const text = `${task.topic || 'Aufgabe'}: ${cleanLine}`;
    if (!repeatLines.includes(text)) repeatLines.push(text);
    if (repeatLines.length >= 5) break;
  }
  const subjectName =
    result.subjectName ||
    learning.subjects.find((entry) => entry.id === result.subjectId)?.name ||
    'Fach';

  return (
    <div className="dc-exam-result" data-exam-result>
      <section className="grade-hero glass dc-exam-result__hero" data-exam-result-hero>
        <GradeRing percent={summary?.percent || 0} grade={summary?.grade ?? null} />
        <div className="grade-hero__copy">
          <span className="grade-hero__eyebrow">
            Auswertung der Prüfung · {subjectName} · {formatExamDate(result.completedAt)}
          </span>
          <h2 className="grade-hero__key">
            {formatPoints(summary?.earnedPoints || 0)} von {formatPoints(summary?.totalPoints || 0)} Punkten,
            {' '}
            {summary?.grade ? `Note ${summary.grade}` : 'keine Note'}
          </h2>
          <p className="grade-hero__verdict">{summary?.verdict}</p>
          <p className="grade-hero__reason">{summary?.reason}</p>
          <p className="grade-hero__meta">
            {summary?.percent || 0} % (gerundet) · {formatExamClock(result.timeUsedSeconds)} von{' '}
            {result.durationMinutes} Min. genutzt
            {result.submittedBecause === 'time' ? ' · Zeit abgelaufen, automatisch abgegeben' : ''}
          </p>
          {!hasDetail ? (
            <p className="learn-quiet">
              Aus der Sicherung geladen: Ergebnisse und Hinweise sind da, die Aufgaben selbst
              nicht.
            </p>
          ) : null}
        </div>
      </section>

      <section
        className={`glass panel-pad dc-exam-compare is-${comparison?.direction || 'none'}`}
        aria-labelledby="dc-exam-compare-title"
        data-exam-comparison={comparison?.direction || 'none'}
      >
        <h3 id="dc-exam-compare-title" className="learn-mini-title">
          Vergleich zur letzten Prüfung in {subjectName}
        </h3>
        <p className="dc-exam-compare__text">
          {comparison
            ? comparison.text
            : 'Erste Prüfung in diesem Fach – noch kein Vergleich.'}
        </p>
        {comparison ? (
          <div className="dc-exam-compare__numbers">
            <span className="learn-pill">{comparison.label}</span>
            <span className="learn-pill">
              {comparison.deltaPercent > 0 ? '+' : ''}
              {comparison.deltaPercent} Prozentpunkte
            </span>
            <span className="learn-pill">
              {comparison.previousPercent} % → {comparison.currentPercent} %
            </span>
          </div>
        ) : null}
      </section>

      <section className="glass panel-pad dc-exam-summary" aria-labelledby="dc-exam-summary-title">
        <h3 id="dc-exam-summary-title" className="learn-mini-title">
          Was zu wiederholen ist
        </h3>
        {wrong.length === 0 ? (
          <p className="learn-quiet">Keine falschen Aufgaben – alle Aufgaben sind voll gelöst.</p>
        ) : (
          <ul className="dc-exam-repeat-list">
            {repeatLines.map((line) => (
              <li key={line}>{line}</li>
            ))}
          </ul>
        )}
        <div className="dc-exam-result__actions">
          {wrong.length > 0 ? (
            hasDetail ? (
              <button
                type="button"
                className="btn btn--primary"
                onClick={onRepeat}
                data-exam-repeat-start
              >
                <RotateCcw size={16} aria-hidden="true" />
                Wiederholungspaket starten ({wrong.length} {wrong.length === 1 ? 'Aufgabe' : 'Aufgaben'})
              </button>
            ) : (
              <p className="learn-quiet">
                Das Wiederholungspaket braucht die Aufgaben auf diesem Gerät. In der Sicherung
                sind nur die Ergebnisse enthalten.
              </p>
            )
          ) : null}
          <button type="button" className="btn btn--soft" onClick={onNewExam}>
            Neue Prüfung
          </button>
          <button type="button" className="btn btn--ghost" onClick={onBack} data-exam-result-back>
            Zur Übersicht
          </button>
        </div>
      </section>

      <section className="dc-exam-result__tasks" aria-label="Bewertung je Aufgabe">
        <h3 className="learn-section-title">Punkte und Hinweise je Aufgabe</h3>
        {hasDetail ? (
          <div className="grade-task-list">
            {result.tasks.map((task, index) => (
              <div key={task.id || index} className="grade-task-wrap">
                <TaskOrigin
                  subject={result.subjectName || subjectName}
                  grade={result.grade}
                  topic={task.topic}
                  origin={task.origin || 'ai'}
                />
                <TaskGradeCard task={task} number={index + 1} />
              </div>
            ))}
          </div>
        ) : (
          <div className="dc-exam-result__compact-list">
            {result.tasks.map((task, index) => {
              const indexNumber = index + 1;
              const hint =
                task.missing ||
                task.improvements?.[0] ||
                task.verdict ||
                'Keine weiteren Hinweise gespeichert.';
              const repeat = task.repeat || task.improvements?.[1] || '';
              return (
                <article
                  key={task.id || indexNumber}
                  className={`glass panel-pad dc-exam-result__compact-task${
                    task.empty ? ' is-empty' : ''
                  }`}
                >
                  <div className="dc-exam-result__compact-head">
                    <span className="learn-pill">Aufgabe {indexNumber}</span>
                    <span className="learn-pill">{task.topic}</span>
                    <TaskOrigin
                      compact
                      subject={result.subjectName || subjectName}
                      grade={result.grade}
                      topic={task.topic}
                      origin={task.origin || 'ai'}
                    />
                    <strong>
                      {task.empty
                        ? `0 von ${formatPoints(task.points)} Punkten · keine Note`
                        : `${formatPoints(task.earnedPoints)} von ${formatPoints(task.points)} Punkten${
                            task.grade ? ` · Note ${task.grade}` : ''
                          }`}
                    </strong>
                  </div>
                  <p>
                    <strong>Hinweis:</strong> {hint}
                  </p>
                  {repeat ? (
                    <p>
                      <strong>Wiederholen:</strong> {repeat}
                    </p>
                  ) : null}
                </article>
              );
            })}
          </div>
        )}
      </section>
    </div>
  );
}

function ExamRepeat({ repeat, onBack }) {
  const [index, setIndex] = useState(0);
  const [revealed, setRevealed] = useState(false);
  const item = repeat.items[index] || repeat.items[0];
  if (!item) return null;
  const last = index >= repeat.items.length - 1;
  const move = (nextIndex) => {
    setIndex(Math.max(0, Math.min(repeat.items.length - 1, nextIndex)));
    setRevealed(false);
  };
  const hint =
    item.missing ||
    item.improvements?.[0] ||
    'Vergleiche deine Antwort mit der Musterlösung und benenne die fehlenden Schritte.';
  const repeatHint =
    item.repeat ||
    item.improvements?.[1] ||
    item.improvements?.[0] ||
    'Diese Aufgabe noch einmal ohne Hilfe lösen.';

  return (
    <section className="glass panel-pad dc-exam-repeat" aria-labelledby="dc-exam-repeat-title" data-exam-repeat>
      <div className="dc-exam-section-head">
        <div>
          <span className="pill">
            <RotateCcw size={13} aria-hidden="true" />
            Wiederholungspaket
          </span>
          <h2 id="dc-exam-repeat-title">
            Aufgabe {index + 1} von {repeat.items.length}
          </h2>
          <p className="learn-quiet">
            {repeat.subjectName} · nur die falschen Aufgaben aus dieser Prüfung · ohne KI und
            ohne weitere Aktion.
          </p>
        </div>
      </div>

      <article className="dc-exam-repeat__card">
        <div className="dc-exam-question__heading">
          <span className="learn-pill">{item.topic}</span>
          <span className="learn-pill">
            {formatPoints(item.earnedPoints)} von {formatPoints(item.points)} Punkten
          </span>
          {item.empty ? <span className="learn-pill">Keine Antwort</span> : null}
        </div>
        <TaskOrigin
          subject={item.subjectName || repeat.subjectName}
          grade={item.grade || repeat.grade}
          topic={item.topic}
          origin={item.origin || 'ai'}
        />
        <p className="dc-exam-repeat__prompt">{item.prompt}</p>
        {!revealed ? (
          <p className="learn-quiet">
            Versuche die Aufgabe zuerst noch einmal aus dem Kopf. Danach kannst du deine Antwort
            und die Musterlösung vergleichen.
          </p>
        ) : (
          <div className="dc-exam-repeat__solution">
            <p>
              <strong>Deine Antwort aus der Prüfung:</strong>{' '}
              {item.userAnswer || 'Keine Antwort abgegeben.'}
            </p>
            <p>
              <strong>Musterlösung:</strong> {item.answer || 'Keine Musterlösung gespeichert.'}
            </p>
            {item.explanation ? (
              <p>
                <strong>Erklärung:</strong> {item.explanation}
              </p>
            ) : null}
            <p>
              <strong>Hinweis:</strong> {hint}
            </p>
            <p>
              <strong>Wiederholen:</strong> {repeatHint}
            </p>
          </div>
        )}
      </article>

      <div className="dc-exam-actions dc-exam-actions--split">
        <button
          type="button"
          className="btn btn--soft"
          onClick={() => move(index - 1)}
          disabled={index === 0}
        >
          <ArrowLeft size={16} aria-hidden="true" />
          Vorherige
        </button>
        <div className="dc-exam-actions__right">
          {!revealed ? (
            <button type="button" className="btn btn--primary" onClick={() => setRevealed(true)}>
              Lösung zeigen
            </button>
          ) : last ? (
            <button type="button" className="btn btn--primary" onClick={onBack}>
              Zur Auswertung
            </button>
          ) : (
            <button type="button" className="btn btn--primary" onClick={() => move(index + 1)}>
              Nächste Aufgabe
              <ArrowRight size={16} aria-hidden="true" />
            </button>
          )}
        </div>
      </div>
      <div>
        <button type="button" className="text-link" onClick={onBack}>
          Zurück zur Auswertung
        </button>
      </div>
    </section>
  );
}

// ---------------------------------------------------------------------------
// Hauptkomponente
// ---------------------------------------------------------------------------

export default function ExamMode({
  state,
  mutate,
  requestConfirm,
  quota = null,
  onRunAiAction,
  onReserveAiAction,
  onReleaseAiAction,
  onRunReservedAiAction,
  onNavigate,
  onClose,
  initialSubjectId = '',
}) {
  const learning = useMemo(() => normalizeLearning(state.learning), [state.learning]);
  const [ai, setAi] = useState(EMPTY_AI_SUMMARY);
  const [active, setActive] = useState(() => loadActiveExam());
  const [resultDetail, setResultDetail] = useState(null);
  const [resultHasDetail, setResultHasDetail] = useState(false);
  const [repeatView, setRepeatView] = useState(null);
  const [nowMs, setNowMs] = useState(() => Date.now());
  const [busy, setBusy] = useState('');
  const [error, setError] = useState('');
  const [feedback, setFeedback] = useState('');
  const submittingRef = useRef(false);
  const activeRef = useRef(null);
  const closeButtonRef = useRef(null);
  activeRef.current = active;

  useEffect(() => {
    const frame = window.requestAnimationFrame(() => {
      if (closeButtonRef.current?.isConnected) {
        closeButtonRef.current.focus({ preventScroll: true });
      }
    });
    return () => window.cancelAnimationFrame(frame);
  }, []);

  useEffect(() => {
    let mounted = true;
    aiApi
      .getState()
      .then((data) => {
        if (mounted) setAi(aiSummaryFromState(data));
      })
      .catch(() => {
        if (mounted) setAi((previous) => ({ ...previous, loading: false, offline: true }));
      });
    return () => {
      mounted = false;
    };
  }, []);

  const persistActive = (next) => {
    if (next) saveActiveExam(next);
    else clearActiveExam();
    setActive(next);
    notifyExamChanged();
  };

  const commitActive = (updater) => {
    setActive((previous) => {
      if (!previous) return previous;
      const next = typeof updater === 'function' ? updater(previous) : { ...previous, ...updater };
      saveActiveExam(next);
      notifyExamChanged();
      return next;
    });
  };

  const remainingSeconds =
    active?.phase === 'running' ? examRemainingSeconds(active.endAtMs, nowMs) : 0;
  const timerTone = examTimerTone(remainingSeconds);

  const submitExam = async (sourceActive, reason = 'manual') => {
    if (!sourceActive || submittingRef.current) return;
    if (!['running', 'grading', 'grading-error'].includes(sourceActive.phase)) return;
    submittingRef.current = true;
    setError('');
    setFeedback('');
    persistActive({ ...sourceActive, phase: 'grading' });
    try {
      let evaluated;
      const answeredCount = examAnswerCount(sourceActive);
      if (answeredCount === 0) {
        evaluated = evaluateEmptyExam(sourceActive);
        if (sourceActive.reserved && onReleaseAiAction) {
          try {
            await onReleaseAiAction(sourceActive.reserved);
          } catch {
            // The result is still valid; a failed refund is reported by the quota counter.
          }
        }
      } else {
        const payload = buildExamGradePayload(sourceActive);
        const gradeTask = () =>
          learnApi.gradeMockExam({
            tasks: payload.tasks,
            answers: payload.answers,
            subjectName: sourceActive.subjectName,
            examTitle: '',
          });
        let data;
        if (sourceActive.reserved && onRunReservedAiAction) {
          data = await onRunReservedAiAction(sourceActive.reserved, gradeTask);
        } else if (onRunAiAction) {
          data = await onRunAiAction('exam-grade', gradeTask);
        } else {
          data = await gradeTask();
        }
        evaluated = buildExamTaskResults(sourceActive, data?.result?.results || []);
      }
      const completedAt = nowIso();
      const result = buildExamResult({
        active: sourceActive,
        tasks: evaluated,
        completedAt,
        nowMs: Date.now(),
        submittedBecause: reason,
      });
      const detail = {
        ...result,
        instructions: sourceActive.instructions || '',
        sources: sourceActive.sources || [],
      };
      saveExamDetail(detail);
      const compact = buildCompactExamAttempt(result);
      mutate((previous) => {
        const currentLearning = normalizeLearning(previous.learning);
        const existing = currentLearning.mockAttempts.some(
          (attempt) => attempt.id === compact.id,
        );
        const planDone = completeStudyPlanTasksForExam({
          learning: currentLearning,
          tasks: previous.tasks,
          subjectId: result.subjectId || '',
          topics: (result.tasks || []).map((task) => task.topic).filter(Boolean),
          dateKey: toDateKey(new Date(completedAt)),
          now: completedAt,
        });
        if (existing && planDone.completed === 0) return {};
        return {
          learning: existing
            ? previous.learning
            : applyMockAttempt(previous.learning, compact, { kind: 'mock' }),
          tasks: planDone.tasks,
        };
      });
      clearActiveExam();
      notifyExamChanged();
      submittingRef.current = false;
      setActive(null);
      setRepeatView(null);
      setResultDetail(detail);
      setResultHasDetail(true);
      setFeedback(
        reason === 'time'
          ? 'Zeit abgelaufen – die Prüfung wurde automatisch abgegeben und ausgewertet.'
          : 'Prüfung abgegeben und ausgewertet.',
      );
      window.scrollTo({ top: 0, behavior: 'auto' });
    } catch (err) {
      submittingRef.current = false;
      const message =
        err?.message ||
        'Die Prüfung konnte nicht ausgewertet werden. Bitte versuche es noch einmal.';
      const failed = { ...sourceActive, phase: 'grading-error', error: message };
      persistActive(failed);
      setError(message);
    }
  };

  useEffect(() => {
    if (active?.phase !== 'running') return undefined;
    const tick = () => setNowMs(Date.now());
    tick();
    const timer = window.setInterval(tick, 250);
    const onVisibility = () => {
      if (document.visibilityState === 'visible') tick();
    };
    document.addEventListener('visibilitychange', onVisibility);
    window.addEventListener('focus', tick);
    return () => {
      window.clearInterval(timer);
      document.removeEventListener('visibilitychange', onVisibility);
      window.removeEventListener('focus', tick);
    };
  }, [active?.phase, active?.id, active?.endAtMs]);

  useEffect(() => {
    if (active?.phase !== 'running' || remainingSeconds > 0) return;
    if (submittingRef.current) return;
    submitExam(active, 'time');
    // submitExam is stable enough for this guarded auto-submit effect.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [active, remainingSeconds]);

  useEffect(() => {
    if (active?.phase !== 'grading' || submittingRef.current) return;
    submitExam(active, 'manual');
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [active?.phase, active?.id]);

  const generateExam = async ({ subject, sourceType, material, pkg, durationMinutes }) => {
    if (busy) return;
    setError('');
    setFeedback('');
    if (!ai.hasKey) {
      setError('Für die Aufgaben und die Auswertung fehlt ein KI-Schlüssel. Richte ihn in den Einstellungen ein.');
      return;
    }
    const check = examQuotaCheck(quota);
    if (!check.ok) {
      setError(examQuotaMessage(check));
      return;
    }
    const input = buildExamGenerationInput({ subject, sourceType, material, pkg });
    if (input.error) {
      setError(input.error);
      return;
    }
    const minutes = normalizeExamDuration(durationMinutes);
    if (!minutes) {
      setError(`Bitte wähle eine Zeit zwischen ${EXAM_MIN_DURATION} und ${EXAM_MAX_DURATION} Minuten.`);
      return;
    }
    setBusy('generating');
    try {
      const generate = () =>
        learnApi.generateMockExam({
          topic: input.topic,
          subjectName: input.subjectName,
          examTitle: input.examTitle,
          examType: '',
          grade: state?.meta?.grade || '',
          sources: input.sources,
          durationMinutes: minutes,
        });
      const data = onRunAiAction ? await onRunAiAction('exam', generate) : await generate();
      const result = data?.result;
      if (!result?.tasks?.length) {
        throw new Error('Die KI hat keine Aufgaben erstellt. Bitte versuche es noch einmal.');
      }
      const draft = createExamDraft({
        result,
        subject,
        input,
        durationMinutes: minutes,
        grade: state?.meta?.grade || '',
      });
      if (!draft) {
        throw new Error('Die erstellten Aufgaben sind unvollständig. Bitte versuche es noch einmal.');
      }
      const next = { ...draft, title: `Prüfung: ${subject.name}` };
      persistActive(next);
      setFeedback('Aufgaben erstellt. Prüfe die Übersicht und starte die Prüfung, wenn du bereit bist.');
      window.scrollTo({ top: 0, behavior: 'auto' });
    } catch (err) {
      setError(err?.message || 'Die Prüfung konnte nicht erstellt werden.');
    } finally {
      setBusy('');
    }
  };

  const startExam = async () => {
    if (!active || active.phase !== 'preview' || busy) return;
    setError('');
    const check = examQuotaCheck(quota, { reserveGrading: true });
    if (!check.ok) {
      setError(examQuotaMessage(check, { phase: 'start' }));
      return;
    }
    setBusy('starting');
    try {
      let reserved = null;
      if (onReserveAiAction) {
        reserved = await onReserveAiAction('exam-grade');
      }
      const startedAtMs = Date.now();
      const started = {
        ...active,
        phase: 'running',
        startedAtMs,
        endAtMs: startedAtMs + active.durationMinutes * 60 * 1000,
        answers: active.answers || {},
        flags: active.flags || {},
        currentIndex: active.currentIndex || 0,
        reserved,
      };
      setNowMs(startedAtMs);
      persistActive(started);
      setFeedback('Die Prüfung läuft. Die Uhr läuft weiter, auch wenn du den Bereich verlässt.');
      window.scrollTo({ top: 0, behavior: 'auto' });
    } catch (err) {
      setError(err?.message || 'Die Prüfung konnte nicht gestartet werden.');
    } finally {
      setBusy('');
    }
  };

  const requestSubmit = () => {
    if (!active || active.phase !== 'running' || submittingRef.current) return;
    const snapshot = active;
    const unanswered = examUnansweredCount(snapshot);
    const confirmAndSubmit = () => {
      const current = activeRef.current;
      if (current && current.phase === 'running' && current.id === snapshot.id) {
        submitExam(current, 'manual');
      }
    };
    if (unanswered > 0 && requestConfirm) {
      requestConfirm({
        title: 'Prüfung abgeben?',
        message: examConfirmText(unanswered),
        confirmLabel: 'Trotzdem abgeben',
        onConfirm: confirmAndSubmit,
      });
    } else if (unanswered > 0) {
      if (window.confirm(examConfirmText(unanswered))) confirmAndSubmit();
    } else {
      confirmAndSubmit();
    }
  };

  const discardPreview = () => {
    if (!active || active.phase !== 'preview') return;
    const doDiscard = () => {
      clearActiveExam();
      notifyExamChanged();
      setActive(null);
      setError('');
      setFeedback('Übersicht verworfen. Die Aktion für die Erstellung bleibt verbraucht.');
    };
    if (requestConfirm) {
      requestConfirm({
        title: 'Aufgaben verwerfen?',
        message:
          'Die Übersicht wird verworfen. Die Aktion für die Erstellung bleibt verbraucht.',
        confirmLabel: 'Verwerfen',
        onConfirm: doDiscard,
      });
    } else {
      doDiscard();
    }
  };

  const abortExam = () => {
    if (!active) return;
    const doAbort = async () => {
      const current = activeRef.current;
      if (!current || current.id !== active.id) return;
      const reserved = active.reserved;
      clearActiveExam();
      notifyExamChanged();
      setActive(null);
      setError('');
      setBusy('');
      if (reserved && onReleaseAiAction) {
        try {
          await onReleaseAiAction(reserved);
        } catch {
          // The abort still stands; the quota counter reports a failed refund.
        }
      }
      setFeedback(
        active.phase === 'preview'
          ? 'Übersicht verworfen. Die Aktion für die Erstellung bleibt verbraucht.'
          : 'Prüfung abgebrochen. Die reservierte Aktion wurde zurückgegeben.',
      );
    };
    if (requestConfirm) {
      requestConfirm({
        title: active.phase === 'preview' ? 'Übersicht verwerfen?' : 'Prüfung abbrechen?',
        message:
          active.phase === 'preview'
            ? 'Die Übersicht wird verworfen. Die Aktion für die Erstellung bleibt verbraucht.'
            : active.phase === 'grading-error'
              ? 'Die Auswertung wird abgebrochen. Die reservierte Aktion wird zurückgegeben; die Antworten werden verworfen.'
              : 'Die Prüfung wird abgebrochen. Deine bisherigen Antworten gehen verloren; die reservierte Aktion für die Auswertung wird zurückgegeben.',
        confirmLabel: active.phase === 'preview' ? 'Verwerfen' : 'Abbrechen und beenden',
        onConfirm: doAbort,
      });
    } else {
      doAbort();
    }
  };

  const updateAnswer = (taskId, value) => {
    commitActive((previous) => ({
      ...previous,
      answers: {
        ...previous.answers,
        [taskId]: String(cleanUserText(value || '', { maxLength: 2000 }).text),
      },
    }));
  };

  const goToQuestion = (index) => {
    commitActive((previous) => ({
      ...previous,
      currentIndex: Math.max(0, Math.min(previous.tasks.length - 1, index)),
    }));
  };

  const toggleFlag = (taskId) => {
    commitActive((previous) => ({
      ...previous,
      flags: { ...previous.flags, [taskId]: !previous.flags?.[taskId] },
    }));
  };

  const leaveRunning = () => {
    if (onClose) onClose();
  };

  const openResultFromList = (attempt) => {
    const detail = loadExamDetail(attempt.id);
    if (detail) {
      setResultDetail(detail);
      setResultHasDetail(true);
    } else {
      setResultDetail(attempt);
      setResultHasDetail(false);
    }
    setRepeatView(null);
    setFeedback('');
    window.scrollTo({ top: 0, behavior: 'auto' });
  };

  const openRepeat = () => {
    if (!resultDetail || !resultHasDetail) return;
    const items = examRepeatItems(resultDetail);
    if (!items.length) return;
    setRepeatView({
      result: resultDetail,
      items,
      subjectName:
        resultDetail.subjectName ||
        learning.subjects.find((entry) => entry.id === resultDetail.subjectId)?.name ||
        'Fach',
    });
    window.scrollTo({ top: 0, behavior: 'auto' });
  };

  const backToHome = () => {
    setResultDetail(null);
    setResultHasDetail(false);
    setRepeatView(null);
    setError('');
    window.scrollTo({ top: 0, behavior: 'auto' });
  };

  useEffect(() => {
    const onKeyDown = (event) => {
      if (event.defaultPrevented || event.isComposing || event.repeat || event.key !== 'Escape') return;
      if (document.querySelector('dialog[open]')) return;
      event.preventDefault();
      if (repeatView) {
        setRepeatView(null);
        return;
      }
      if (resultDetail) {
        backToHome();
        return;
      }
      if (onClose) onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [onClose, repeatView, resultDetail]);

  // Generation needs the setup's local selection. ExamSetup is wrapped below so
  // it can pass its selected values up without storing secrets or drafts.
  return (
    <div className="view dc-exam">
      <div className="dc-exam__top">
        <div>
          <span className="pill">
            <GraduationCap size={13} aria-hidden="true" />
            Prüfungsmodus
          </span>
          <h1 className="dc-exam__title">Prüfung schreiben</h1>
          <p className="learn-quiet">
            Unter Prüfungsbedingungen, mit Uhr, gespeicherten Antworten und ehrlicher Auswertung.
          </p>
        </div>
        <button ref={closeButtonRef} type="button" className="btn btn--ghost btn--sm" onClick={onClose}>
          <X size={16} aria-hidden="true" />
          Zurück zum Lernen
        </button>
      </div>

      {feedback ? (
        <p className="learn-feedback dc-exam__feedback" role="status">
          {feedback}
        </p>
      ) : null}

      {resultDetail && !repeatView ? (
        <ExamResult
          result={resultDetail}
          hasDetail={resultHasDetail}
          learning={learning}
          onRepeat={openRepeat}
          onBack={backToHome}
          onNewExam={backToHome}
        />
      ) : repeatView ? (
        <ExamRepeat repeat={repeatView} onBack={() => setRepeatView(null)} />
      ) : active ? (
        active.phase === 'preview' ? (
          <ExamPreview
            active={active}
            quota={quota}
            busy={busy}
            error={error}
            onStart={startExam}
            onDiscard={discardPreview}
          />
        ) : active.phase === 'running' ? (
          <ExamRunning
            active={active}
            remaining={remainingSeconds}
            timerTone={timerTone}
            error={error}
            onChange={updateAnswer}
            onGoTo={goToQuestion}
            onToggleFlag={toggleFlag}
            onSubmit={requestSubmit}
            onAbort={abortExam}
            onLeave={leaveRunning}
          />
        ) : active.phase === 'grading' || active.phase === 'grading-error' ? (
          <section className="glass panel-pad dc-exam-grading" aria-labelledby="dc-exam-grading-title">
            <span className="learn-practice-done__icon tone-violet" aria-hidden="true">
              <Sparkles size={26} />
            </span>
            <h2 id="dc-exam-grading-title">
              {active.phase === 'grading' ? 'Auswertung läuft …' : 'Auswertung nicht möglich'}
            </h2>
            {active.phase === 'grading' ? (
              <p className="learn-quiet">
                Deine Antworten sind gespeichert. Die Auswertung wird nach der Abgabe erstellt;
                die Aktion dafür wurde beim Start reserviert.
              </p>
            ) : (
              <>
                <p className="form-error" role="alert">
                  {error || active.error || 'Die Auswertung konnte nicht erstellt werden.'}
                </p>
                <p className="learn-quiet">
                  Deine Antworten bleiben gespeichert. Die reservierte Aktion ist noch da; ein
                  neuer Versuch kostet nichts extra.
                </p>
                <div className="dc-exam-actions">
                  <button
                    type="button"
                    className="btn btn--primary"
                    onClick={() => submitExam(active, 'manual')}
                    disabled={submittingRef.current}
                  >
                    <Sparkles size={16} aria-hidden="true" />
                    Erneut auswerten
                  </button>
                  <button type="button" className="btn btn--ghost" onClick={abortExam}>
                    Abbrechen und Aktion zurückgeben
                  </button>
                </div>
              </>
            )}
          </section>
        ) : null
      ) : (
        <ExamSetupWrapper
          learning={learning}
          ai={ai}
          quota={quota}
          busy={busy}
          error={error}
          initialSubjectId={initialSubjectId}
          onGenerate={generateExam}
          onOpenResult={openResultFromList}
          onOpenPlans={onNavigate ? () => onNavigate('plans') : undefined}
          onOpenSettings={onNavigate ? () => onNavigate('settings') : undefined}
        />
      )}
    </div>
  );
}

/**
 * The setup keeps the current form selection locally and hands it to the parent
 * only when "Aufgaben erstellen" is clicked. This keeps the large setup form
 * isolated from the running exam state.
 */
function ExamSetupWrapper({
  learning,
  ai,
  quota,
  busy,
  error,
  initialSubjectId = '',
  onGenerate,
  onOpenResult,
  onOpenPlans,
  onOpenSettings,
}) {
  const subjects = learning.subjects;
  const initialSubject =
    subjects.find((entry) => entry.id === initialSubjectId) || subjects[0] || null;
  const [subjectId, setSubjectId] = useState(() => initialSubject?.id || '');
  const [sourceType, setSourceType] = useState(() => {
    const first = initialSubject;
    if (!first) return 'material';
    const materials = eligibleMaterials(learning, first.id, '');
    if (materials.length) return 'material';
    return findTopicPackage(first.name) ? 'package' : 'material';
  });
  const [materialId, setMaterialId] = useState(() => {
    const first = initialSubject;
    return first ? eligibleMaterials(learning, first.id, '')[0]?.id || '' : '';
  });
  const [durationMode, setDurationMode] = useState(String(EXAM_DEFAULT_DURATION));
  const [customDuration, setCustomDuration] = useState('60');

  const subject = subjects.find((entry) => entry.id === subjectId) || subjects[0] || null;
  const materials = useMemo(
    () => (subject ? eligibleMaterials(learning, subject.id, '') : []),
    [learning, subject],
  );
  const pkg = useMemo(() => (subject ? findTopicPackage(subject.name) : null), [subject]);
  const selectedMaterial =
    materials.find((material) => material.id === materialId) || materials[0] || null;
  const durationMinutes =
    durationMode === 'custom' ? normalizeExamDuration(customDuration) : Number(durationMode);

  const changeSubject = (value) => {
    const nextSubject = subjects.find((entry) => entry.id === value) || null;
    const nextMaterials = nextSubject ? eligibleMaterials(learning, nextSubject.id, '') : [];
    const nextPackage = nextSubject ? findTopicPackage(nextSubject.name) : null;
    setSubjectId(value);
    setMaterialId(nextMaterials[0]?.id || '');
    if (nextMaterials.length) setSourceType('material');
    else if (nextPackage) setSourceType('package');
    else setSourceType('material');
  };

  const quotaCheck = examQuotaCheck(quota);
  const aiBlocked = !ai.loading && (ai.offline || !ai.hasKey || ai.limitReached);
  const hasSource = sourceType === 'package' ? Boolean(pkg) : Boolean(selectedMaterial);
  const inputPreview = useMemo(
    () =>
      buildExamGenerationInput({
        subject,
        sourceType,
        material: selectedMaterial,
        pkg,
      }),
    [subject, sourceType, selectedMaterial, pkg],
  );
  const canGenerate =
    !busy &&
    !aiBlocked &&
    quotaCheck.ok &&
    hasSource &&
    Number.isFinite(durationMinutes) &&
    !inputPreview.error;

  let disabledReason = '';
  if (subjects.length === 0) {
    disabledReason = 'Lege zuerst im Lernbereich ein Fach an. Danach kannst du eine Prüfung schreiben.';
  } else if (ai.loading) {
    disabledReason = 'KI-Zugang wird geprüft …';
  } else if (ai.offline) {
    disabledReason =
      'Die KI-Einstellungen konnten in diesem Browser nicht geladen werden. Lade die Seite neu und versuche es noch einmal.';
  } else if (!ai.hasKey) {
    disabledReason =
      'Für die Aufgaben und die Auswertung fehlt ein KI-Schlüssel. Richte ihn in den Einstellungen ein.';
  } else if (ai.limitReached) {
    disabledReason =
      'Das Monatslimit für KI ist erreicht. Erhöhe das Limit in den Einstellungen, um eine Prüfung zu schreiben.';
  } else if (!quotaCheck.ok) {
    disabledReason = examQuotaMessage(quotaCheck);
  } else if (!hasSource) {
    disabledReason =
      sourceType === 'package'
        ? 'Für dieses Fach gibt es kein Themenpaket.'
        : 'Für dieses Fach gibt es noch kein Material mit Text. Wähle ein Themenpaket oder lege Material an.';
  } else if (!Number.isFinite(durationMinutes)) {
    disabledReason = `Bitte wähle eine Zeit zwischen ${EXAM_MIN_DURATION} und ${EXAM_MAX_DURATION} Minuten.`;
  } else if (inputPreview.error) {
    disabledReason = inputPreview.error;
  }

  const attempts = examSummaries(learning);
  const shortList = attempts.slice(0, 5);
  const gradedAttempts = attempts
    .map((attempt) => ({ attempt, summary: summarizeExam(attempt) }))
    .filter((entry) => entry.summary && !entry.summary.empty);
  const averagePercent = gradedAttempts.length
    ? Math.round(
        gradedAttempts.reduce((sum, entry) => sum + (Number(entry.summary.percent) || 0), 0) /
          gradedAttempts.length,
      )
    : null;
  const latestGraded = gradedAttempts[0] || null;

  const triggerGenerate = () => {
    if (!canGenerate) return;
    onGenerate({
      subject,
      sourceType,
      material: selectedMaterial,
      pkg,
      durationMinutes,
    });
  };

  return (
    <div className="dc-exam-home">
      <section className="glass panel-pad dc-exam-setup" aria-labelledby="dc-exam-setup-title">
        <div className="dc-exam-section-head">
          <div>
            <h2 id="dc-exam-setup-title">Neue Prüfung</h2>
            <p className="learn-quiet">
              Wähle Fach, Grundlage und Zeit. Vor dem Start siehst du, was kommt, wie lange es
              dauert und wie viele Aktionen es kostet.
            </p>
          </div>
        </div>

        {subjects.length === 0 ? (
          <StatusLine
            text="Es gibt noch kein Fach. Lege im Lernbereich zuerst ein Fach mit Material an oder nutze ein Themenpaket."
            tone="warn"
          />
        ) : (
          <div className="form-stack dc-exam-form">
            <div className="form-row">
              <div className="field">
                <label htmlFor="dc-exam-subject">Fach</label>
                <select
                  id="dc-exam-subject"
                  value={subject?.id || ''}
                  onChange={(event) => changeSubject(event.target.value)}
                  disabled={Boolean(busy)}
                >
                  {subjects.map((entry) => (
                    <option key={entry.id} value={entry.id}>
                      {entry.name}
                    </option>
                  ))}
                </select>
              </div>
              <div className="field">
                <label htmlFor="dc-exam-source-type">Grundlage</label>
                <select
                  id="dc-exam-source-type"
                  value={sourceType}
                  onChange={(event) => setSourceType(event.target.value)}
                  disabled={Boolean(busy)}
                >
                  {materials.length > 0 ? <option value="material">Material</option> : null}
                  {pkg ? <option value="package">Themenpaket</option> : null}
                  {materials.length === 0 && !pkg ? (
                    <option value="material">Kein Material und kein Themenpaket</option>
                  ) : null}
                </select>
              </div>
            </div>

            {sourceType === 'package' && pkg ? (
              <div className="dc-exam-package">
                <div className="dc-exam-package__head">
                  <strong>Themenpaket {pkg.subject}</strong>
                  <span className="learn-pill">{pkg.topics.length} Themen</span>
                </div>
                <p className="learn-quiet">
                  Die Prüfung nutzt das ganze Themenpaket als Grundlage. Du kannst die Themen
                  während der Prüfung nicht nachschlagen.
                </p>
                <ul className="dc-exam-package__topics">
                  {pkg.topics.map((topic) => (
                    <li key={topic.id}>{topic.title}</li>
                  ))}
                </ul>
              </div>
            ) : (
              <div className="field">
                <label htmlFor="dc-exam-material">Material</label>
                {materials.length > 0 ? (
                  <>
                    <select
                      id="dc-exam-material"
                      value={selectedMaterial?.id || ''}
                      onChange={(event) => setMaterialId(event.target.value)}
                      disabled={Boolean(busy)}
                    >
                      {materials.map((material) => (
                        <option key={material.id} value={material.id}>
                          {material.title}
                        </option>
                      ))}
                    </select>
                    <p className="learn-quiet">
                      {selectedMaterial
                        ? `${selectedMaterial.text.trim().length.toLocaleString('de-DE')} Zeichen als Grundlage.`
                        : ''}
                    </p>
                  </>
                ) : (
                  <p className="learn-quiet">
                    Für dieses Fach gibt es noch kein Material mit Text.
                    {pkg ? ' Wähle oben das Themenpaket.' : ''}
                  </p>
                )}
              </div>
            )}

            <fieldset className="learn-picker dc-exam-duration">
              <legend>Zeit</legend>
              <div className="dc-exam-duration__options" role="group" aria-label="Prüfungsdauer">
                {EXAM_DURATIONS.map((minutes) => (
                  <button
                    key={minutes}
                    type="button"
                    className={`dc-exam-chip${durationMode === String(minutes) ? ' is-active' : ''}`}
                    aria-pressed={durationMode === String(minutes)}
                    onClick={() => setDurationMode(String(minutes))}
                    disabled={Boolean(busy)}
                  >
                    {minutes} Min.
                  </button>
                ))}
                <button
                  type="button"
                  className={`dc-exam-chip${durationMode === 'custom' ? ' is-active' : ''}`}
                  aria-pressed={durationMode === 'custom'}
                  onClick={() => setDurationMode('custom')}
                  disabled={Boolean(busy)}
                >
                  Eigene Zeit
                </button>
              </div>
              {durationMode === 'custom' ? (
                <div className="field dc-exam-custom-time">
                  <label htmlFor="dc-exam-custom-duration">Eigene Zeit in Minuten</label>
                  <input
                    id="dc-exam-custom-duration"
                    type="number"
                    inputMode="numeric"
                    min={EXAM_MIN_DURATION}
                    max={EXAM_MAX_DURATION}
                    step="1"
                    value={customDuration}
                    onChange={(event) => setCustomDuration(event.target.value)}
                    disabled={Boolean(busy)}
                  />
                  <p className="learn-quiet">
                    Zwischen {EXAM_MIN_DURATION} und {EXAM_MAX_DURATION} Minuten.
                  </p>
                </div>
              ) : null}
              <p className="learn-quiet">
                Geplante Dauer:{' '}
                {Number.isFinite(durationMinutes)
                  ? durationLabel(durationMinutes)
                  : 'bitte gültige Zeit wählen'}
                . Die Uhr läuft ab dem Start und wird gelb bei 10 Minuten und rot bei 5 Minuten.
              </p>
            </fieldset>

            <div className="dc-exam-cost" role="note">
              <div>
                <strong>Kosten: {EXAM_ACTION_COST} Aktionen insgesamt</strong>
                <p>
                  1 Aktion für die Aufgaben und 1 Aktion für die Auswertung. Abgeben kostet nichts
                  extra. Ohne Antworten wird keine Auswertung berechnet und die reservierte
                  Aktion zurückgegeben.
                </p>
              </div>
              {quota ? (
                <span
                  className="learn-pill"
                  data-exam-quota-remaining={quota.unlimited ? 'unlimited' : quota.remaining}
                >
                  {quota.unlimited
                    ? 'Keine Monatsgrenze'
                    : `Noch ${quota.remaining} ${quota.remaining === 1 ? 'Aktion' : 'Aktionen'}`}
                </span>
              ) : null}
            </div>

            {disabledReason && !busy ? <StatusLine text={disabledReason} tone="warn" /> : null}

            {!ai.loading && (!ai.hasKey || ai.limitReached) && onOpenSettings ? (
              <div>
                <button type="button" className="text-link" onClick={onOpenSettings}>
                  Zu den KI-Einstellungen
                </button>
              </div>
            ) : null}

            {error ? (
              <p className="form-error" role="alert">
                {error}
              </p>
            ) : null}

            <div className="dc-exam-actions">
              <span className="ai-action-stack">
                <button
                  type="button"
                  className="btn btn--primary"
                  onClick={triggerGenerate}
                  disabled={!canGenerate}
                  data-exam-generate
                >
                  <Sparkles size={16} aria-hidden="true" />
                  {busy === 'generating'
                    ? 'Aufgaben werden erstellt …'
                    : 'Aufgaben erstellen (1 Aktion)'}
                </button>
              </span>
            </div>
          </div>
        )}
      </section>

      <section className="glass panel-pad dc-exam-history" aria-labelledby="dc-exam-history-title">
        <div className="dc-exam-section-head">
          <div>
            <h2 id="dc-exam-history-title">Letzte Prüfungen</h2>
            <p className="learn-quiet">
              Gespeichert werden Fach, Datum, Dauer, Note, Punkte und gebrauchte Zeit. Die
              Prüfungen zählen im Lernfortschritt mit. Prozentwerte und Schnitt sind gerundet.
            </p>
          </div>
          {attempts.length > 0 ? (
            <div className="dc-exam-history__stats" aria-label="Prüfungsstatistik">
              <span className="learn-pill">
                {attempts.length} {attempts.length === 1 ? 'Prüfung' : 'Prüfungen'}
              </span>
              {averagePercent !== null ? (
                <span className="learn-pill">Schnitt {averagePercent} % (gerundet)</span>
              ) : null}
              {latestGraded?.summary?.grade ? (
                <span className="learn-pill">Letzte Note {latestGraded.summary.grade}</span>
              ) : null}
            </div>
          ) : null}
        </div>

        {shortList.length === 0 ? (
          <div className="dc-exam-empty">
            <BookOpenCheck size={22} aria-hidden="true" />
            <p>
              Noch keine Prüfung geschrieben. Die erste Prüfung erscheint hier mit Note, Punkten
              und gebrauchter Zeit.
            </p>
          </div>
        ) : (
          <ul className="dc-exam-history__list">
            {shortList.map((attempt) => {
              const summary = summarizeExam(attempt);
              const subjectName =
                attempt.subjectName ||
                learning.subjects.find((entry) => entry.id === attempt.subjectId)?.name ||
                'Fach';
              return (
                <li key={attempt.id} className="dc-exam-history__item">
                  <div className="dc-exam-history__main">
                    <strong>{subjectName}</strong>
                    <span className="learn-quiet">
                      {formatExamDateTime(attempt.completedAt)}
                      {' · '}
                      {durationLabel(attempt.durationMinutes)}
                      {' · '}
                      {formatExamClock(attempt.timeUsedSeconds)} genutzt
                    </span>
                    <span className="learn-quiet">
                      {formatPoints(attempt.earnedPoints)} von {formatPoints(attempt.totalPoints)} Punkten
                      {' · '}
                      {summary?.grade ? `Note ${summary.grade}` : 'keine Note'}
                      {summary ? ` · ${summary.percent} % (gerundet)` : ''}
                    </span>
                  </div>
                  <button
                    type="button"
                    className="btn btn--soft btn--sm"
                    onClick={() => onOpenResult(attempt)}
                  >
                    Auswertung
                    <ArrowRight size={14} aria-hidden="true" />
                  </button>
                </li>
              );
            })}
          </ul>
        )}
      </section>
    </div>
  );
}
