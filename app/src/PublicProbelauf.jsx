import { useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import {
  BookOpenCheck,
  Clock3,
  FileText,
  Info,
  Play,
  Printer,
} from 'lucide-react';
import ProbelaufPrintSheet from './ProbelaufPrintSheet.jsx';
import ProbelaufRunner from './ProbelaufRunner.jsx';
import { updateTrainerReviews } from '../../src/lib/trainer.js';
import { recordProbelaufInStorage } from './mistakeBook.js';
import {
  PROBELAUF_EXAMS,
  PROBELAUF_SOURCE_NOTE,
  probelaufExam,
} from './probelaufData.js';
import {
  clearProbelaufSession,
  createProbelaufSession,
  finishProbelaufSession,
  formatProbelaufClock,
  gradeProbelauf,
  loadProbelaufSession,
  pauseProbelauf,
  probelaufGradeRows,
  probelaufStructure,
  probelaufTasks,
  remainingProbelaufSeconds,
  resumeProbelauf,
  saveProbelaufSession,
  setProbelaufAnswer,
  setProbelaufIndex,
} from './probelauf.js';
import './css/probelauf.css';

function readInitialRun() {
  if (typeof window === 'undefined') return null;
  const stored = loadProbelaufSession();
  if (!stored) return null;
  const exam = probelaufExam(stored.examId);
  if (!exam) {
    clearProbelaufSession();
    return null;
  }
  if (stored.finished) {
    const outcome = gradeProbelauf(stored, exam, { now: stored.finishedAt });
    return {
      session: stored,
      result: {
        ...outcome,
        saved: true,
        mistakeBookSaved: null,
        finishReason: stored.finishReason,
      },
      open: true,
    };
  }
  return { session: stored, result: null, open: false };
}

/**
 * Runde 40: sechs vollständige Probeläufe in der Form der Abschlussprüfung
 * Klasse 10. Start im Prüfungsmodus, Pause, Abgabe, Auswertung, Fehlerheft
 * und A4-Druck. Eigenständig neben dem bisherigen Prüfungstrainer.
 */
export default function PublicProbelauf({ mutate, onNavigate }) {
  const initialRef = useRef(null);
  if (initialRef.current === null) initialRef.current = readInitialRun();
  const [run, setRun] = useState(initialRef.current);
  const [nowMs, setNowMs] = useState(() => Date.now());
  const [confirm, setConfirm] = useState('');
  const [printJob, setPrintJob] = useState(null);
  const finishingRef = useRef(false);
  const resultRef = useRef(null);
  const questionRef = useRef(null);

  const session = run?.session || null;
  const result = run?.result || null;
  const open = Boolean(run?.open);
  const exam = session ? probelaufExam(session.examId) : null;
  const tasks = useMemo(() => (exam ? probelaufTasks(exam) : []), [exam]);
  const remaining = session && !session.finished ? remainingProbelaufSeconds(session, nowMs) : 0;
  const currentIndex = session
    ? Math.min(tasks.length - 1, Math.max(0, Number(session.index) || 0))
    : 0;
  const currentTask = tasks[currentIndex] || null;
  const currentAnswer = currentTask ? session?.answers?.[currentTask.id] : undefined;

  useEffect(() => {
    if (!session || session.finished) return undefined;
    const tick = () => setNowMs(Date.now());
    tick();
    const timer = window.setInterval(tick, 500);
    document.addEventListener('visibilitychange', tick);
    window.addEventListener('focus', tick);
    return () => {
      window.clearInterval(timer);
      document.removeEventListener('visibilitychange', tick);
      window.removeEventListener('focus', tick);
    };
  }, [session?.id, session?.finished, session?.paused]);

  useEffect(() => {
    if (!session || session.finished || session.paused) return;
    if (remaining <= 0) commitFinish(session, 'time');
    // commitFinish ist eine stabile Funktionsdeklaration dieses Bausteins.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [remaining, session]);

  useEffect(() => {
    if (!open || typeof document === 'undefined') return undefined;
    const previous = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => {
      document.body.style.overflow = previous;
    };
  }, [open]);

  // Der Prüfungsdialog liegt als Portal außerhalb von #root. Während er offen
  // ist, wird die App dahinter gesperrt, damit die Tastatur nicht in den
  // Hintergrund springt (aria-modal = true).
  useEffect(() => {
    if (!open || typeof document === 'undefined') return undefined;
    const root = document.getElementById('root');
    if (!root) return undefined;
    const hadInert = root.hasAttribute('inert');
    const previousHidden = root.getAttribute('aria-hidden');
    root.setAttribute('inert', '');
    root.setAttribute('aria-hidden', 'true');
    return () => {
      if (!hadInert) root.removeAttribute('inert');
      if (previousHidden === null) root.removeAttribute('aria-hidden');
      else root.setAttribute('aria-hidden', previousHidden);
    };
  }, [open]);

  const focusKey = result
    ? 'result'
    : session?.paused
      ? 'paused'
      : currentTask
        ? `${currentTask.id}-${confirm}`
        : '';
  useEffect(() => {
    if (!open || confirm) return undefined;
    const frame = window.requestAnimationFrame(() => {
      if (result) resultRef.current?.focus({ preventScroll: true });
      else if (!session?.paused) questionRef.current?.focus({ preventScroll: true });
    });
    return () => window.cancelAnimationFrame(frame);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, focusKey]);

  useEffect(() => {
    if (!printJob) return undefined;
    let closed = false;
    let fallback = 0;
    const clear = () => {
      if (closed) return;
      closed = true;
      setPrintJob(null);
    };
    window.addEventListener('afterprint', clear);
    const timer = window.setTimeout(() => {
      try {
        window.print();
      } catch {
        clear();
        return;
      }
      if (!closed) fallback = window.setTimeout(clear, 3000);
    }, 90);
    return () => {
      window.clearTimeout(timer);
      window.clearTimeout(fallback);
      window.removeEventListener('afterprint', clear);
    };
  }, [printJob]);

  function updateSession(updater) {
    setRun((previous) => {
      if (!previous?.session || previous.session.finished) return previous;
      const target = probelaufExam(previous.session.examId);
      const next = updater(previous.session, target);
      if (!next || next === previous.session) return previous;
      saveProbelaufSession(next);
      return { ...previous, session: next };
    });
  }

  function startExam(examId) {
    const target = probelaufExam(examId);
    if (!target) return;
    const next = createProbelaufSession(target, { now: Date.now() });
    if (!next) return;
    saveProbelaufSession(next);
    setConfirm('');
    setNowMs(Date.now());
    setRun({ session: next, result: null, open: true });
  }

  function openRunning() {
    if (!session || session.finished) return;
    setNowMs(Date.now());
    setRun((previous) => (previous ? { ...previous, open: true } : previous));
  }

  function togglePause() {
    if (!session || session.finished) return;
    const now = Date.now();
    setNowMs(now);
    if (session.paused) {
      updateSession((current) => resumeProbelauf(current, now));
      return;
    }
    const paused = pauseProbelauf(session, now);
    if (!paused.paused) {
      commitFinish(session, 'time');
      return;
    }
    saveProbelaufSession(paused);
    setRun((previous) => (previous ? { ...previous, session: paused } : previous));
  }

  function selectAnswer(taskId, value) {
    updateSession((current, target) => setProbelaufAnswer(current, target, taskId, value));
  }

  function goTo(index) {
    updateSession((current, target) => setProbelaufIndex(current, target, index));
  }

  function goPrev() {
    if (currentIndex > 0) goTo(currentIndex - 1);
  }

  function goNext() {
    if (currentIndex < tasks.length - 1) goTo(currentIndex + 1);
  }

  function commitFinish(sessionArg, reason) {
    if (!sessionArg || sessionArg.finished || finishingRef.current) return;
    const target = probelaufExam(sessionArg.examId);
    if (!target) return;
    finishingRef.current = true;
    const finished = finishProbelaufSession(sessionArg, target, {
      now: Date.now(),
      reason,
    });
    const outcome = gradeProbelauf(finished, target);
    saveProbelaufSession(finished);

    let saved = typeof mutate === 'function';
    let mistakeBookSaved = false;
    if (typeof mutate === 'function') {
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
                today: outcome.dayKey,
                at: outcome.completedAt,
              }),
            },
          };
        });
      } catch {
        saved = false;
      }
    }
    try {
      const book = recordProbelaufInStorage(outcome.mistakeAttempt);
      mistakeBookSaved = Boolean(book);
    } catch {
      mistakeBookSaved = false;
    }

    setConfirm('');
    setNowMs(Date.now());
    setRun({
      session: finished,
      result: {
        ...outcome,
        saved,
        mistakeBookSaved,
        finishReason: finished.finishReason,
      },
      open: true,
    });
    finishingRef.current = false;
  }

  function closeResult() {
    clearProbelaufSession();
    setConfirm('');
    setRun(null);
  }

  function confirmAbort() {
    clearProbelaufSession();
    finishingRef.current = false;
    setConfirm('');
    setRun(null);
  }

  function goToMistakes() {
    closeResult();
    onNavigate?.('mistakes');
  }

  function openPrint(mode, examId) {
    setPrintJob({ examId, mode });
  }

  return (
    <section
      className="glass panel-pad dc-probelauf"
      aria-labelledby="dc-probelauf-title"
      data-probelauf
    >
      <div className="dc-pl-head">
        <div>
          <p className="dc-bank__eyebrow">
            <BookOpenCheck size={16} aria-hidden="true" />
            Abschlussprüfung Klasse 10 · Probeläufe
          </p>
          <h2 id="dc-probelauf-title" className="learn-section-title">
            Probeläufe wie in der Abschlussprüfung
          </h2>
          <p className="learn-quiet">
            Sechs vollständige Prüfungen – je ein Probelauf in Mathematik, Deutsch, Englisch,
            Physik, Biologie und Geschichte. Mit echter Prüfungszeit, Punkten pro Aufgabe,
            Punkteverteilung, offenem Notenschlüssel, Pause, Auswertung nach Themen, Fehlerheft
            und A4-Druck als Aufgaben- oder Lösungsblatt.
          </p>
        </div>
      </div>

      <div className="dc-pl-honesty" data-probelauf-honesty>
        <Info size={17} aria-hidden="true" />
        <p>{PROBELAUF_SOURCE_NOTE}</p>
      </div>

      {session && !session.finished && !open && exam ? (
        <div className="dc-pl-resume" data-probelauf-resume>
          <div>
            <strong>Laufender Probelauf: {exam.fach}</strong>
            <p>
              {session.paused ? 'Pausiert' : 'Läuft'} · noch{' '}
              {formatProbelaufClock(remaining)} · {tasks.length} Aufgaben · Klasse 10
            </p>
          </div>
          <button
            type="button"
            className="btn btn--primary"
            onClick={openRunning}
            data-probelauf-resume-open
          >
            <Play size={16} aria-hidden="true" />
            Fortsetzen
          </button>
        </div>
      ) : null}

      <div className="dc-pl-grid">
        {PROBELAUF_EXAMS.map((entry) => {
          const structure = probelaufStructure(entry);
          const rows = probelaufGradeRows(entry);
          return (
            <article key={entry.id} className="dc-pl-card" data-probelauf-card={entry.id}>
              <header className="dc-pl-card__head">
                <div>
                  <p className="dc-pl-card__eyebrow">Abschlussprüfung · Klasse 10</p>
                  <h3>{entry.fach}</h3>
                </div>
                <span className="dc-pl-card__time">
                  <Clock3 size={15} aria-hidden="true" />
                  {entry.minutes} Min.
                </span>
              </header>
              <dl className="dc-pl-card__facts">
                <div>
                  <dt>Aufgaben</dt>
                  <dd>{structure.taskCount}</dd>
                </div>
                <div>
                  <dt>Punkte</dt>
                  <dd>{structure.totalPoints}</dd>
                </div>
                <div>
                  <dt>Themen</dt>
                  <dd>{structure.topics.length}</dd>
                </div>
              </dl>
              <p className="dc-pl-card__note">{entry.zeitHinweis}</p>

              <details className="dc-pl-card__details" data-probelauf-details={entry.id}>
                <summary>Aufbau, Punkteverteilung und Notenschlüssel ansehen</summary>
                <div className="dc-pl-card__detailbody">
                  <p className="dc-pl-card__detailtime">
                    {entry.minutes} Minuten Prüfungszeit · {entry.totalPoints} Punkte insgesamt ·{' '}
                    {structure.taskCount} Aufgaben
                  </p>
                  <p>{entry.aufbauHinweis}</p>
                  <h4>Teile und Punkte</h4>
                  <ul className="dc-pl-card__list">
                    {structure.sections.map((section) => (
                      <li key={section.id}>
                        <span>{section.title}</span>
                        <strong>
                          {section.taskCount} Aufg. · {section.totalPoints} P.
                          {section.minutes ? ` · ca. ${section.minutes} Min.` : ''}
                        </strong>
                      </li>
                    ))}
                  </ul>
                  <h4>Themen und Punkte</h4>
                  <ul className="dc-pl-card__list">
                    {structure.topics.map((topic) => (
                      <li key={topic.topic}>
                        <span>{topic.topic}</span>
                        <strong>
                          {topic.tasks} Aufg. · {topic.points} P.
                        </strong>
                      </li>
                    ))}
                  </ul>
                  <h4>Aufgabentypen</h4>
                  <p>
                    {structure.types
                      .map((type) => `${type.label}: ${type.tasks} Aufgaben, ${type.points} Punkte`)
                      .join(' · ')}
                  </p>
                  <h4>Notenschlüssel – offen erklärt</h4>
                  <p>
                    Die Note ergibt sich aus dem Anteil der erreichten Punkte, ohne Rundung.
                    Bestanden ab 50 % (Note 4). Der Schlüssel gilt für diesen Probelauf und ist kein
                    amtlicher Schlüssel deines Bundeslands.
                  </p>
                  <div className="dc-pl-tablewrap">
                    <table>
                      <thead>
                        <tr>
                          <th>Note</th>
                          <th>ab Prozent</th>
                          <th>ab Punkten (von {entry.totalPoints})</th>
                        </tr>
                      </thead>
                      <tbody>
                        {rows.map((row) => (
                          <tr key={row.note}>
                            <td>
                              Note {row.note} ({row.label})
                            </td>
                            <td>{row.minPercent} %</td>
                            <td>{row.minPoints}</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </div>
              </details>

              <div className="dc-pl-card__actions">
                <button
                  type="button"
                  className="btn btn--primary btn--sm"
                  onClick={() => startExam(entry.id)}
                  data-probelauf-start={entry.id}
                >
                  <Play size={15} aria-hidden="true" />
                  Probelauf starten
                </button>
                <button
                  type="button"
                  className="btn btn--soft btn--sm"
                  onClick={() => openPrint('tasks', entry.id)}
                  data-probelauf-print-tasks={entry.id}
                >
                  <Printer size={15} aria-hidden="true" />
                  Aufgabenblatt
                </button>
                <button
                  type="button"
                  className="btn btn--soft btn--sm"
                  onClick={() => openPrint('solutions', entry.id)}
                  data-probelauf-print-solutions={entry.id}
                >
                  <FileText size={15} aria-hidden="true" />
                  Lösungsblatt
                </button>
              </div>
            </article>
          );
        })}
      </div>

      <p className="dc-pl-foot">
        Jeder Probelauf bleibt nach einem Neuladen erhalten und läuft offline weiter. Während der
        Prüfung gibt es keine Lösungshinweise; falsche Antworten landen automatisch im Fehlerheft.
      </p>

      {open && session && exam && typeof document !== 'undefined'
        ? createPortal(
            <ProbelaufRunner
              exam={exam}
              session={session}
              tasks={tasks}
              currentIndex={currentIndex}
              currentTask={currentTask}
              currentAnswer={currentAnswer}
              remaining={remaining}
              result={result}
              confirm={confirm}
              onSelectAnswer={selectAnswer}
              onGoTo={goTo}
              onPrev={goPrev}
              onNext={goNext}
              onTogglePause={togglePause}
              onRequestSubmit={() => setConfirm('submit')}
              onConfirmSubmit={() => {
                setConfirm('');
                commitFinish(session, 'manual');
              }}
              onCancelConfirm={() => setConfirm('')}
              onRequestAbort={() => setConfirm('abort')}
              onConfirmAbort={confirmAbort}
              onCloseResult={closeResult}
              onPrint={(mode) => openPrint(mode, result?.examId || exam.id)}
              onToMistakes={goToMistakes}
              resultRef={resultRef}
              questionRef={questionRef}
            />,
            document.body,
          )
        : null}

      {printJob && typeof document !== 'undefined'
        ? createPortal(
            <ProbelaufPrintSheet
              exam={probelaufExam(printJob.examId)}
              mode={printJob.mode}
            />,
            document.body,
          )
        : null}
    </section>
  );
}
