import { useEffect, useState } from 'react';
import { Info, Pause, Play, Square, Timer } from 'lucide-react';
import { formatWeekdayDate, toDateKey } from '../../lib/dates.js';
import {
  examDisplayTitle,
  getAllExams,
  learnId,
  normalizeLearning,
} from '../../lib/learning.js';
import { STUDY_RHYTHMS, formatStudyTime } from '../../lib/study.js';

import { STORAGE_KEYS } from '../../lib/appVariant.js';

const TIMER_STORAGE_KEY = STORAGE_KEYS.timer;

function isValidStoredSession(value) {
  if (!value || typeof value !== 'object') return false;
  if (!STUDY_RHYTHMS.some((entry) => entry.id === value.rhythmId)) return false;
  if (value.phase !== 'focus' && value.phase !== 'break') return false;
  if (typeof value.running !== 'boolean' || typeof value.startedAtIso !== 'string') return false;
  const numbers = ['phaseBaseMs', 'completedFocusMs', 'completedBreakMs'];
  if (numbers.some((key) => !Number.isFinite(value[key]) || value[key] < 0)) return false;
  if (value.running) return Number.isFinite(value.phaseStartedAt);
  return value.phaseStartedAt === null || Number.isFinite(value.phaseStartedAt);
}

function readStoredSession() {
  if (typeof window === 'undefined') return null;
  try {
    const raw = window.localStorage.getItem(TIMER_STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw);
    return isValidStoredSession(parsed) ? parsed : null;
  } catch {
    return null;
  }
}

function formatClock(totalSeconds) {
  const seconds = Math.max(0, Math.round(Number(totalSeconds) || 0));
  const hours = Math.floor(seconds / 3600);
  const minutes = Math.floor((seconds % 3600) / 60);
  const rest = seconds % 60;
  const pad = (value) => String(value).padStart(2, '0');
  return hours > 0 ? `${hours}:${pad(minutes)}:${pad(rest)}` : `${pad(minutes)}:${pad(rest)}`;
}

/** Calm study timer with optional fixed breaks; ended sessions count as study time. */
export default function StudyTimer({ state, learning, mutate, hidden = false, focusMode = false }) {
  const [subjectId, setSubjectId] = useState('');
  const [examId, setExamId] = useState('');
  const [rhythmId, setRhythmId] = useState('off');
  const [session, setSession] = useState(() => readStoredSession());
  const [clock, setClock] = useState(() => Date.now());
  const [error, setError] = useState('');
  const [feedback, setFeedback] = useState('');

  // Keep a running session across view changes and reloads.
  useEffect(() => {
    try {
      if (session) window.localStorage.setItem(TIMER_STORAGE_KEY, JSON.stringify(session));
      else window.localStorage.removeItem(TIMER_STORAGE_KEY);
    } catch {
      // Storage can be full or blocked; the timer still works in this tab.
    }
  }, [session]);

  const exams = getAllExams(state);
  const availableExams = subjectId
    ? exams.filter((exam) => exam.subjectId === subjectId)
    : exams;
  const selectedSubject = learning.subjects.find((subject) => subject.id === subjectId) || null;
  const selectedExam = exams.find((exam) => exam.id === examId) || null;
  const sessionRhythm = STUDY_RHYTHMS.find((entry) => entry.id === (session?.rhythmId || rhythmId)) || STUDY_RHYTHMS[0];

  useEffect(() => {
    if (!session?.running) return undefined;
    const timer = window.setInterval(() => setClock(Date.now()), 250);
    return () => window.clearInterval(timer);
  }, [session?.running]);

  // Fixed rhythm: switch between focus and break when the phase time is over.
  useEffect(() => {
    if (!session?.running) return;
    const rhythm = STUDY_RHYTHMS.find((entry) => entry.id === session.rhythmId);
    if (!rhythm || rhythm.id === 'off') return;
    const limitMs = (session.phase === 'focus' ? rhythm.focusMinutes : rhythm.breakMinutes) * 60000;
    const elapsed = session.phaseBaseMs + Math.max(0, Date.now() - session.phaseStartedAt);
    if (elapsed < limitMs) return;
    setSession((previous) => {
      if (!previous?.running) return previous;
      const previousRhythm = STUDY_RHYTHMS.find((entry) => entry.id === previous.rhythmId);
      if (!previousRhythm || previousRhythm.id === 'off') return previous;
      const previousLimit =
        (previous.phase === 'focus' ? previousRhythm.focusMinutes : previousRhythm.breakMinutes) * 60000;
      const previousElapsed =
        previous.phaseBaseMs + Math.max(0, Date.now() - previous.phaseStartedAt);
      if (previousElapsed < previousLimit) return previous;
      const overflow = Math.min(5000, Math.max(0, previousElapsed - previousLimit));
      const now = Date.now();
      if (previous.phase === 'focus') {
        return {
          ...previous,
          phase: 'break',
          completedFocusMs: previous.completedFocusMs + previousLimit,
          phaseBaseMs: overflow,
          phaseStartedAt: now,
        };
      }
      return {
        ...previous,
        phase: 'focus',
        completedBreakMs: previous.completedBreakMs + previousLimit,
        phaseBaseMs: overflow,
        phaseStartedAt: now,
      };
    });
    setClock(Date.now());
  }, [clock, session]);

  const elapsedPhaseMs = session
    ? session.phaseBaseMs + (session.running ? Math.max(0, clock - session.phaseStartedAt) : 0)
    : 0;
  const phaseLimitMs = session
    ? (session.phase === 'focus' ? sessionRhythm.focusMinutes : sessionRhythm.breakMinutes) * 60000
    : 0;
  const focusMs = session
    ? session.completedFocusMs + (session.phase === 'focus' ? elapsedPhaseMs : 0)
    : 0;
  const breakMs = session
    ? session.completedBreakMs + (session.phase === 'break' ? elapsedPhaseMs : 0)
    : 0;

  const startSession = () => {
    setError('');
    setFeedback('');
    const now = Date.now();
    setClock(now);
    setSession({
      startedAtIso: new Date(now).toISOString(),
      subjectId: focusMode ? '' : subjectId,
      examId: focusMode ? null : examId || null,
      rhythmId,
      phase: 'focus',
      running: true,
      phaseBaseMs: 0,
      phaseStartedAt: now,
      completedFocusMs: 0,
      completedBreakMs: 0,
    });
  };

  const pauseSession = () => {
    setClock(Date.now());
    setSession((previous) => {
      if (!previous || !previous.running) return previous;
      const elapsed = previous.phaseBaseMs + Math.max(0, Date.now() - previous.phaseStartedAt);
      return { ...previous, running: false, phaseBaseMs: elapsed, phaseStartedAt: null };
    });
  };

  const resumeSession = () => {
    const now = Date.now();
    setClock(now);
    setSession((previous) =>
      previous && !previous.running
        ? { ...previous, running: true, phaseStartedAt: now }
        : previous,
    );
  };

  const skipBreak = () => {
    const now = Date.now();
    setClock(now);
    setSession((previous) => {
      if (!previous || previous.phase !== 'break') return previous;
      const elapsed = previous.phaseBaseMs + (previous.running ? Math.max(0, now - previous.phaseStartedAt) : 0);
      return {
        ...previous,
        phase: 'focus',
        completedBreakMs: previous.completedBreakMs + elapsed,
        phaseBaseMs: 0,
        phaseStartedAt: previous.running ? now : null,
        running: previous.running,
      };
    });
  };

  const endSession = () => {
    if (!session) return;
    const now = Date.now();
    const elapsed = session.phaseBaseMs + (session.running ? Math.max(0, now - session.phaseStartedAt) : 0);
    const totalFocusMs = session.completedFocusMs + (session.phase === 'focus' ? elapsed : 0);
    const totalBreakMs = session.completedBreakMs + (session.phase === 'break' ? elapsed : 0);
    const focusSeconds = Math.round(totalFocusMs / 1000);
    if (focusSeconds < 1) {
      setError(
        focusMode
          ? 'Die Sitzung ist noch keine Sekunde lang. Arbeite kurz weiter oder beende sie später.'
          : 'Die Sitzung ist noch keine Sekunde lang. Lerne kurz weiter oder beende sie später.',
      );
      return;
    }
    const record = {
      id: learnId('session'),
      subjectId:
        !focusMode && learning.subjects.some((subject) => subject.id === session.subjectId)
          ? session.subjectId
          : '',
      examId: !focusMode && exams.some((exam) => exam.id === session.examId) ? session.examId : null,
      startedAt: session.startedAtIso,
      endedAt: new Date(now).toISOString(),
      day: toDateKey(new Date(now)),
      focusSeconds,
      breakSeconds: Math.round(totalBreakMs / 1000),
      rhythm: session.rhythmId,
    };
    mutate((previous) => {
      const current = normalizeLearning(previous.learning);
      return {
        learning: {
          ...current,
          sessions: [record, ...current.sessions].slice(0, 500),
        },
      };
    });
    setSession(null);
    setError('');
    setFeedback(
      focusMode
        ? `Fokus-Sitzung gespeichert: ${formatStudyTime(focusSeconds)} Fokuszeit. Der Eintrag steht in der Wochenübersicht.`
        : `Sitzung gespeichert: ${formatStudyTime(focusSeconds)} Lernen. Der Eintrag steht im Lernfortschritt.`,
    );
  };

  const recentSessions = [...learning.sessions]
    .sort((a, b) => String(b.endedAt || '').localeCompare(String(a.endedAt || '')))
    .slice(0, 5);

  const subjectFor = (id) => learning.subjects.find((subject) => subject.id === id) || null;
  const examFor = (id) => exams.find((exam) => exam.id === id) || null;

  return (
    <div className="learn-panel" hidden={hidden}>
      <section className="glass panel-pad learn-timer" aria-labelledby="learn-timer-title">
        <div className="learn-section-head">
          <div>
            <h2 id="learn-timer-title" className="learn-section-title">
              {focusMode ? 'Fokus-Sitzung' : 'Lern-Sitzung'}
            </h2>
            <p className="learn-quiet">
              {focusMode
                ? 'Ruhig an einer Sache arbeiten, ohne Ablenkung. Pausen sind optional und werden nicht als Fokuszeit gezählt.'
                : 'Ruhig lernen, ohne Ablenkung. Pausen sind optional und werden nicht als Lernzeit gezählt.'}
            </p>
          </div>
          <span className="learn-pill">
            <Timer size={13} aria-hidden="true" />
            {STUDY_RHYTHMS.find((entry) => entry.id === (session?.rhythmId || rhythmId))?.label ||
              'Ohne feste Pausen'}
          </span>
        </div>

        {!session ? (
          <>
            {!focusMode ? (
            <div className="form-row">
              <div className="field">
                <label htmlFor="learn-timer-subject">Fach (optional)</label>
                <select
                  id="learn-timer-subject"
                  value={subjectId}
                  onChange={(event) => {
                    setSubjectId(event.target.value);
                    setExamId('');
                    setError('');
                  }}
                >
                  <option value="">Ohne Fach</option>
                  {learning.subjects.map((subject) => (
                    <option key={subject.id} value={subject.id}>
                      {subject.name}
                    </option>
                  ))}
                </select>
              </div>
              <div className="field">
                <label htmlFor="learn-timer-exam">Arbeit (optional)</label>
                <select
                  id="learn-timer-exam"
                  value={examId}
                  onChange={(event) => setExamId(event.target.value)}
                >
                  <option value="">Ohne Arbeit</option>
                  {availableExams.map((exam) => (
                    <option key={exam.id} value={exam.id}>
                      {examDisplayTitle(exam)}
                    </option>
                  ))}
                </select>
              </div>
            </div>
            ) : null}

            <fieldset className="learn-picker">
              <legend>Pausen im festen Rhythmus</legend>
              <div className="learn-timer-rhythms" role="group" aria-label="Pausenrhythmus">
                {STUDY_RHYTHMS.map((entry) => (
                  <button
                    key={entry.id}
                    type="button"
                    className={`learn-choice${rhythmId === entry.id ? ' is-active' : ''}`}
                    aria-pressed={rhythmId === entry.id}
                    onClick={() => setRhythmId(entry.id)}
                  >
                    {entry.label}
                  </button>
                ))}
              </div>
            </fieldset>

            <div className="learn-timer-start">
              <div className="learn-timer-preview" aria-hidden="true">
                <Timer size={26} />
                <strong>{rhythmId === 'off' ? '00:00' : formatClock(STUDY_RHYTHMS.find((entry) => entry.id === rhythmId)?.focusMinutes * 60)}</strong>
              </div>
              <button type="button" className="btn btn--primary" onClick={startSession}>
                <Play size={17} aria-hidden="true" />
                {focusMode ? 'Fokus starten' : 'Sitzung starten'}
              </button>
            </div>

            {error ? (
              <p className="form-error" role="alert">
                {error}
              </p>
            ) : null}
            {feedback ? (
              <p className="learn-feedback" role="status">
                {feedback}
              </p>
            ) : null}
          </>
        ) : (
          <>
            <div className="learn-timer-active">
              <div className="learn-timer-status">
                <span className={`learn-timer-phase${session.phase === 'break' ? ' is-break' : ''}`}>
                  {session.phase === 'break'
                    ? 'Pause'
                    : sessionRhythm.id === 'off'
                      ? focusMode
                        ? 'Fokuszeit'
                        : 'Lernzeit'
                      : focusMode
                        ? 'Fokus'
                        : 'Lernen'}
                </span>
                {!focusMode && (selectedSubject || selectedExam || session.subjectId || session.examId) ? (
                  <span className="learn-quiet">
                    {subjectFor(session.subjectId)?.name || 'Ohne Fach'}
                    {session.examId
                      ? ` · ${examFor(session.examId) ? examDisplayTitle(examFor(session.examId)) : 'Arbeit'}`
                      : ''}
                  </span>
                ) : null}
              </div>

              <div className="learn-timer-clock" role="timer" aria-live="off">
                {sessionRhythm.id === 'off'
                  ? formatClock(focusMs / 1000)
                  : formatClock(Math.max(0, phaseLimitMs - elapsedPhaseMs) / 1000)}
              </div>

              {sessionRhythm.id === 'off' ? (
                <p className="learn-quiet">
                  {formatStudyTime(Math.round(focusMs / 1000))}{' '}
                  {focusMode ? 'Fokuszeit' : 'gelernt'} · läuft ohne feste Pausen
                </p>
              ) : (
                <>
                  <div className="learn-timer-progress" aria-hidden="true">
                    <span
                      style={{
                        width: `${phaseLimitMs > 0 ? Math.min(100, Math.round((elapsedPhaseMs / phaseLimitMs) * 100)) : 0}%`,
                      }}
                    />
                  </div>
                  <p className="learn-quiet">
                    Fokuszeit in dieser Sitzung: {formatStudyTime(Math.round(focusMs / 1000))}
                    {session.completedFocusMs > 0
                      ? ` · ${Math.floor(session.completedFocusMs / 60000)} Min. Fokusblöcke geschafft`
                      : ''}
                  </p>
                </>
              )}

              {!session.running ? (
                <p className="learn-pill tone-amber">Pausiert</p>
              ) : null}

              <div className="learn-timer-actions">
                {session.running ? (
                  <button type="button" className="btn btn--soft" onClick={pauseSession}>
                    <Pause size={16} aria-hidden="true" />
                    Pause
                  </button>
                ) : (
                  <button type="button" className="btn btn--soft" onClick={resumeSession}>
                    <Play size={16} aria-hidden="true" />
                    Fortsetzen
                  </button>
                )}
                {session.phase === 'break' ? (
                  <button type="button" className="btn btn--ghost" onClick={skipBreak}>
                    Pause überspringen
                  </button>
                ) : null}
                <button type="button" className="btn btn--primary" onClick={endSession}>
                  <Square size={15} aria-hidden="true" />
                  Sitzung beenden
                </button>
              </div>

              {error ? (
                <p className="form-error" role="alert">
                  {error}
                </p>
              ) : null}
            </div>
          </>
        )}
      </section>

      <section className="glass panel-pad" aria-labelledby="learn-timer-recent-title">
        <h3 id="learn-timer-recent-title" className="learn-section-title">
          Letzte Sitzungen
        </h3>
        {recentSessions.length ? (
          <ul className="learn-result-list">
            {recentSessions.map((entry) => {
              const subject = subjectFor(entry.subjectId);
              const exam = entry.examId ? examFor(entry.examId) : null;
              return (
                <li key={entry.id}>
                  <div className="learn-result-list__main">
                    <strong>
                      {focusMode
                        ? 'Fokus-Sitzung'
                        : `${subject?.name || 'Ohne Fach'}${exam ? ` · ${examDisplayTitle(exam)}` : ''}`}
                    </strong>
                    <span className="learn-quiet">
                      {entry.day ? formatWeekdayDate(entry.day) : ''} ·{' '}
                      {STUDY_RHYTHMS.find((rhythm) => rhythm.id === entry.rhythm)?.label ||
                        'Ohne feste Pausen'}
                    </span>
                  </div>
                  <span className="learn-result-list__score">
                    {formatStudyTime(entry.focusSeconds)}
                  </span>
                </li>
              );
            })}
          </ul>
        ) : (
          <p className="learn-quiet">Noch keine Sitzung gespeichert.</p>
        )}
        <div className="learn-hint" role="note">
          <Info size={17} aria-hidden="true" />
          <div>
            <p>
              Jede beendete Sitzung zählt nur mit der tatsächlichen Fokuszeit. Pausen und
              abgebrochene Sitzungen ohne {focusMode ? 'Fokuszeit' : 'Lernzeit'} werden nicht
              eingetragen.
            </p>
          </div>
        </div>
      </section>
    </div>
  );
}
