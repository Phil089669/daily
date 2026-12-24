import { useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowLeft,
  ArrowRight,
  BookOpenCheck,
  Check,
  CheckCircle2,
  Clock,
  GraduationCap,
  Info,
  Play,
  RotateCcw,
  Sparkles,
  TriangleAlert,
  X,
} from 'lucide-react';
import { GradeRing } from '../../src/components/learn/GradeUi.jsx';
import TaskOrigin from './TaskOrigin.jsx';
import { learnApi } from '../../src/lib/learnApi.js';
import { applyMockAttempt } from '../../src/lib/library.js';
import { evaluateAttemptSummary } from '../../src/lib/grades.js';
import { formatPoints } from '../../src/lib/study.js';
import { nowIso, normalizeLearning } from '../../src/lib/learning.js';
import { formatWeekdayDate } from '../../src/lib/dates.js';
import { cleanUserText } from '../../src/lib/cleanInput.js';
import { TOPIC_STATUS_LABELS, withTopicStatuses } from './topicList.js';
import { scrollProbeIntoView } from './viewportScroll.js';
import { recordMockInStorage } from './mistakeBook.js';
import {
  MOCK_EXAM_DEFAULT_DURATION,
  MOCK_EXAM_MAX_DURATION,
  MOCK_EXAM_MIN_DURATION,
  MOCK_EXAM_NO_KEY_NOTE,
  applyMockTopicProposal,
  buildLocalMockQuestions,
  buildMockExamAiRequest,
  buildMockExamAttemptFromTasks,
  buildMockExamTopicProposal,
  buildMockExamTopics,
  buildMockTopicResults,
  clearActiveMockSession,
  clearPendingMockProposal,
  createMockSession,
  formatMockClock,
  gradeMockTaskLocally,
  loadActiveMockSession,
  loadPendingMockProposal,
  missingHintForTask,
  mergeMockQuestions,
  mockAnswerCount,
  mockRemainingSeconds,
  mockTimerTone,
  mockWarningLevel,
  mockWarningText,
  normalizeMockExamDuration,
  preselectMockTopics,
  questionsFromAiResult,
  saveActiveMockSession,
  savePendingMockProposal,
  setMockAnswer,
  setMockCurrentIndex,
  shouldAutoSubmitMock,
  taskResultFromAiGrade,
  toggleMockTopicProposal,
  validateMockExamSetup,
} from './mockExam.js';

const DURATION_CHIPS = [30, 45, 60, 90];

function quotaNumber(quota) {
  if (!quota || !Number.isFinite(Number(quota.remaining))) return null;
  return Math.max(0, Math.floor(Number(quota.remaining)));
}

function aiUsable(ai, quotaValue) {
  if (!ai?.hasKey) return false;
  if (ai.limitReached || ai.offline || ai.loading) return false;
  return quotaValue === null || quotaValue > 0;
}

function resultDate(iso) {
  const date = String(iso || '').slice(0, 10);
  return /^\d{4}-\d{2}-\d{2}$/.test(date) ? formatWeekdayDate(date) : '';
}

/**
 * Public "Probeprüfung schreiben": choose subject, topics and duration, write
 * question by question under a real clock, get an exam-grade result saved in
 * the grade history, and accept or skip a weaker-only topic proposal.
 */
export default function PublicMockExam({
  state,
  learning: learningProp,
  mutate,
  requestConfirm,
  ai,
  onAiState,
  onOpenTab,
  quota = null,
  onRunAiAction,
}) {
  const rawLearning = state?.learning || learningProp || {};
  const learning = useMemo(
    () => withTopicStatuses(rawLearning, normalizeLearning(rawLearning)),
    [rawLearning],
  );
  const subjects = learning.subjects || [];

  const firstSubjectId = useMemo(() => {
    const withTopics = subjects.find((subject) => buildMockExamTopics(learning, subject.id).length > 0);
    return withTopics?.id || subjects[0]?.id || '';
  }, [learning, subjects]);

  const [subjectId, setSubjectId] = useState(firstSubjectId);
  const [selectedTopicIds, setSelectedTopicIds] = useState(() =>
    preselectMockTopics(buildMockExamTopics(learning, firstSubjectId)),
  );
  const [durationInput, setDurationInput] = useState(String(MOCK_EXAM_DEFAULT_DURATION));
  const [busy, setBusy] = useState('');
  const [setupError, setSetupError] = useState('');
  const [feedback, setFeedback] = useState('');
  const [session, setSession] = useState(() => loadActiveMockSession());
  const [pendingInitial] = useState(() => (session ? null : loadPendingMockProposal()));
  const [sourceNote, setSourceNote] = useState(() => pendingInitial?.sourceNote || '');
  const [grading, setGrading] = useState(false);
  const [nowMs, setNowMs] = useState(() => Date.now());
  const [result, setResult] = useState(() => pendingInitial?.result || null);
  const [proposal, setProposal] = useState(() => pendingInitial?.proposal || []);
  const [proposalDone, setProposalDone] = useState(false);
  const [proposalMessage, setProposalMessage] = useState('');

  const sessionRef = useRef(session);
  sessionRef.current = session;
  const submittingRef = useRef(false);
  const submitRef = useRef(null);

  const topics = useMemo(() => buildMockExamTopics(learning, subjectId), [learning, subjectId]);
  const selectedTopics = useMemo(
    () => topics.filter((topic) => selectedTopicIds.includes(topic.id)),
    [topics, selectedTopicIds],
  );
  const selectedKey = selectedTopics.map((topic) => topic.id).join('|');
  const localPreview = useMemo(
    () => buildLocalMockQuestions(learning, subjectId, selectedTopics),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [learning, subjectId, selectedKey],
  );

  const quotaValue = quotaNumber(quota);
  const canUseAi = aiUsable(ai, quotaValue);
  const canAiGenerate = canUseAi && (quotaValue === null || quotaValue >= 1);
  const durationValid = Boolean(normalizeMockExamDuration(durationInput));
  const canStart =
    Boolean(subjectId) &&
    selectedTopics.length > 0 &&
    durationValid &&
    (localPreview.questions.length > 0 || canAiGenerate);

  const remaining = session?.phase === 'running' ? mockRemainingSeconds(session.endAtMs, nowMs) : 0;
  const warningLevel = mockWarningLevel(remaining);
  const warningText = session?.phase === 'running' ? mockWarningText(remaining) : '';
  const timerTone = mockTimerTone(remaining);
  const currentTask = session?.tasks?.[session.currentIndex] || null;
  const currentIndex = session?.currentIndex || 0;
  const answeredCount = session ? mockAnswerCount(session) : 0;
  const unansweredCount = session ? Math.max(0, session.tasks.length - answeredCount) : 0;
  const localMissing = localPreview.missingTopics || [];
  const summary = useMemo(() => (result ? evaluateAttemptSummary(result, 'mock') : null), [result]);
  const topicResults = useMemo(
    () => (result ? buildMockTopicResults(result, result.topics || []) : []),
    [result],
  );
  const strongTopics = topicResults.filter((topic) => topic.strong);
  const weakTopics = topicResults.filter((topic) => !topic.strong);
  const checkedProposal = proposal.filter((item) => item.checked !== false);

  // Countdown ticker. The deadline is fixed in the saved session, so a reload
  // or a sleeping tab stays honest.
  useEffect(() => {
    if (!session || session.phase !== 'running' || grading) return undefined;
    const tick = () => setNowMs(Date.now());
    tick();
    const timer = window.setInterval(tick, 250);
    window.addEventListener('focus', tick);
    document.addEventListener('visibilitychange', tick);
    return () => {
      window.clearInterval(timer);
      window.removeEventListener('focus', tick);
      document.removeEventListener('visibilitychange', tick);
    };
  }, [session?.id, session?.phase, grading]);

  async function generateAiQuestions(subject, chosenTopics) {
    const request = buildMockExamAiRequest(
      learning,
      subject,
      chosenTopics,
      String(state?.meta?.grade || ''),
    );
    if (request.error) throw new Error(request.error);
    const run = () =>
      request.kind === 'quiz'
        ? learnApi.generateQuiz(request.payload)
        : learnApi.generateMockExam(request.payload);
    const data = onRunAiAction ? await onRunAiAction('mock', run) : await run();
    if (data?.state) onAiState?.(data.state);
    return questionsFromAiResult(request.kind, data?.result, chosenTopics);
  }

  async function startExam() {
    if (busy || grading) return;
    setSetupError('');
    setFeedback('');
    const validation = validateMockExamSetup({
      subjectId,
      topics,
      selectedTopicIds,
      durationMinutes: durationInput,
    });
    if (!validation.ok) {
      setSetupError(validation.error);
      return;
    }
    const subject = subjects.find((entry) => entry.id === subjectId) || {
      id: subjectId,
      name: learning.subjects.find((entry) => entry.id === subjectId)?.name || 'Fach',
    };
    const chosen = validation.topics;
    const local = buildLocalMockQuestions(learning, subjectId, chosen);
    const quotaNow = quotaValue;
    const aiNow = canUseAi;
    const preferAi = aiNow && (quotaNow === null || quotaNow >= 2 || local.questions.length === 0);
    let questions = [];
    let note = '';

    setBusy('generating');
    try {
      if (preferAi) {
        try {
          const built = await generateAiQuestions(subject, chosen);
          if (built.questions.length) {
            const merged = mergeMockQuestions(built.questions, local.questions, chosen);
            if (merged.questions.length) {
              questions = merged.questions;
              note = 'Fragen mit der vorhandenen Quiz- und Prüfungstrainer-Funktion für deine Themen erstellt.';
              if (merged.missingTopics.length) {
                note += ` Zu ${merged.missingTopics.map((topic) => topic.title).join(', ')} gab es keine Fragen.`;
              }
            }
          }
        } catch (error) {
          if (error?.data?.state) onAiState?.(error.data.state);
          questions = [];
        }
      }
      if (!questions.length && local.questions.length) {
        questions = local.questions;
        note = 'Fragen kommen aus vorhandenen Inhalten: gespeicherten Quizfragen und Prüfungstrainer-Aufgaben zu deinen Themen.';
        if (local.missingTopics.length) {
          note += ` Für ${local.missingTopics.map((topic) => topic.title).join(', ')} gab es keine gespeicherten Fragen.`;
        }
      }
      if (!questions.length) {
        if (!aiNow) {
          if (quotaNow === 0) {
            throw new Error(
              'Alle KI-Aktionen sind aufgebraucht, und zu diesen Themen gibt es noch keine gespeicherten Fragen. Nimm weitere Themen oder löse zuerst ein Quiz dazu.',
            );
          }
          throw new Error(
            'Für die gewählten Themen gibt es noch keine gespeicherten Fragen. Ohne KI-Schlüssel kommen die Fragen aus vorhandenen Inhalten – löse zuerst ein Quiz oder eine Trainingsaufgabe zu diesen Themen.',
          );
        }
        throw new Error('Die Fragen konnten nicht erstellt werden. Bitte versuche es noch einmal.');
      }
      const nextSession = createMockSession({
        subject,
        topics: chosen,
        questions,
        durationMinutes: validation.durationMinutes,
        startedAtMs: Date.now(),
        createdAt: nowIso(),
        sourceNote: note,
        grade: String(state?.meta?.grade || ''),
      });
      clearPendingMockProposal();
      saveActiveMockSession(nextSession);
      setSourceNote(note);
      setNowMs(Date.now());
      setSession(nextSession);
      setResult(null);
      setProposal([]);
      setProposalDone(false);
      setProposalMessage('');
      setFeedback('');
      scrollProbeIntoView('[data-probe-running]');
    } catch (error) {
      setSetupError(error?.message || 'Die Probeprüfung konnte nicht gestartet werden.');
    } finally {
      setBusy('');
    }
  }

  async function submitSession(reason = 'manual') {
    const snapshot = sessionRef.current;
    if (!snapshot || snapshot.phase !== 'running' || submittingRef.current) return;
    submittingRef.current = true;
    setGrading(true);
    setSetupError('');
    scrollProbeIntoView('[data-probe-grading]');
    const answers = snapshot.answers || {};
    const tasks = Array.isArray(snapshot.tasks) ? snapshot.tasks : [];
    const evaluated = new Array(tasks.length).fill(null);
    const openForAi = [];
    tasks.forEach((task, index) => {
      const answer = answers[task.id] ?? '';
      if (task.type === 'mc') {
        evaluated[index] = gradeMockTaskLocally(task, answer);
      } else {
        const cleanAnswer = cleanUserText(answer, { maxLength: 2000 }).text.trim();
        if (!cleanAnswer) {
          evaluated[index] = gradeMockTaskLocally(task, '');
        } else {
          openForAi.push({ task, index, userAnswer: cleanAnswer });
        }
      }
    });

    let aiNote = '';
    const quotaNow = quotaNumber(quota);
    const canAiGrade =
      openForAi.length > 0 &&
      Boolean(ai?.hasKey) &&
      !ai?.limitReached &&
      !ai?.offline &&
      !ai?.loading &&
      (quotaNow === null || quotaNow > 0);

    if (openForAi.length) {
      if (canAiGrade) {
        try {
          const gradeTasks = openForAi.map(({ task }, position) => ({
            id: `T${position + 1}`,
            topic: task.topic,
            prompt: task.prompt,
            points: task.points,
            answer: task.answer,
            explanation: task.explanation || '',
            criteria: task.criteria || [],
          }));
          const gradeAnswers = Object.fromEntries(
            openForAi.map(({ userAnswer }, position) => [`T${position + 1}`, userAnswer]),
          );
          const run = () =>
            learnApi.gradeMockExam({
              tasks: gradeTasks,
              answers: gradeAnswers,
              subjectName: snapshot.subjectName,
              examTitle: snapshot.title,
            });
          const data = onRunAiAction
            ? await onRunAiAction('mock-grade', run)
            : await run();
          if (data?.state) onAiState?.(data.state);
          const results = Array.isArray(data?.result?.results) ? data.result.results : [];
          openForAi.forEach(({ task, index, userAnswer }, position) => {
            const graded =
              results[position] ||
              results.find((entry) => String(entry?.id || '').toUpperCase() === `T${position + 1}`) ||
              null;
            evaluated[index] = taskResultFromAiGrade(task, userAnswer, graded);
          });
        } catch (error) {
          if (error?.data?.state) onAiState?.(error.data.state);
          aiNote = 'KI-Auswertung nicht erreichbar – die offenen Antworten wurden lokal mit der Musterlösung verglichen.';
        }
      } else {
        aiNote = 'Offene Antworten wurden lokal mit der Musterlösung verglichen.';
      }
    }

    tasks.forEach((task, index) => {
      if (!evaluated[index]) {
        evaluated[index] = gradeMockTaskLocally(
          task,
          cleanUserText(answers[task.id] ?? '', { maxLength: 2000 }).text.trim(),
        );
      }
    });

    const completedAt = nowIso();
    const submitNow = Date.now();
    const attempt = buildMockExamAttemptFromTasks({
      session: snapshot,
      tasks: evaluated,
      completedAt,
      nowMs: submitNow,
      submittedBecause: reason,
    });
    mutate((previous) => {
      const currentLearning = normalizeLearning(previous.learning);
      if (currentLearning.mockAttempts.some((entry) => entry.id === attempt.id)) return {};
      return { learning: applyMockAttempt(previous.learning, attempt, { kind: 'mock' }) };
    });
    recordMockInStorage(attempt);
    clearActiveMockSession();
    const nextTopicResults = buildMockTopicResults(attempt, snapshot.topics || []);
    const nextProposal = buildMockExamTopicProposal(learning, snapshot.subjectId, nextTopicResults);
    if (nextProposal.length) {
      savePendingMockProposal({
        result: attempt,
        proposal: nextProposal,
        sourceNote: snapshot.sourceNote || sourceNote,
        savedAt: completedAt,
      });
    } else {
      clearPendingMockProposal();
    }
    setResult(attempt);
    setProposal(nextProposal);
    setProposalDone(false);
    setProposalMessage('');
    setSourceNote(snapshot.sourceNote || sourceNote);
    setFeedback(
      `${reason === 'time' ? 'Zeit abgelaufen – automatisch abgegeben und gespeichert.' : 'Probeprüfung abgegeben und gespeichert.'}${aiNote ? ` ${aiNote}` : ''}`,
    );
    setSession(null);
    setGrading(false);
    submittingRef.current = false;
    setNowMs(Date.now());
    scrollProbeIntoView('[data-probe-result]');
  }
  submitRef.current = submitSession;

  // Auto-submit exactly on the deadline, also after a reload.
  useEffect(() => {
    if (!session || session.phase !== 'running' || grading) return;
    if (!shouldAutoSubmitMock(session, nowMs)) return;
    submitRef.current?.('time');
  }, [session, grading, nowMs]);

  const changeSubject = (nextId) => {
    setSubjectId(nextId);
    setSelectedTopicIds(preselectMockTopics(buildMockExamTopics(learning, nextId)));
    setSetupError('');
  };

  const toggleTopic = (id) => {
    setSelectedTopicIds((previous) =>
      previous.includes(id) ? previous.filter((entry) => entry !== id) : [...previous, id],
    );
    setSetupError('');
  };

  const goTo = (index) => {
    setSession((previous) => {
      if (!previous) return previous;
      const next = setMockCurrentIndex(previous, index);
      saveActiveMockSession(next);
      return next;
    });
  };

  const updateAnswer = (taskId, value) => {
    setSession((previous) => {
      if (!previous) return previous;
      const next = setMockAnswer(previous, taskId, value);
      saveActiveMockSession(next);
      return next;
    });
  };

  const requestSubmit = () => {
    const current = sessionRef.current;
    if (!current || current.phase !== 'running' || submittingRef.current) return;
    const unanswered = Math.max(0, current.tasks.length - mockAnswerCount(current));
    const confirmAndSubmit = () => {
      const latest = sessionRef.current;
      if (latest && latest.phase === 'running' && latest.id === current.id) {
        submitSession('manual');
      }
    };
    const message =
      unanswered === 1
        ? 'Noch 1 Frage ist offen. Trotzdem abgeben?'
        : `Noch ${unanswered} Fragen sind offen. Trotzdem abgeben?`;
    if (unanswered > 0 && requestConfirm) {
      requestConfirm({
        title: 'Probeprüfung abgeben?',
        message,
        confirmLabel: 'Trotzdem abgeben',
        onConfirm: confirmAndSubmit,
      });
    } else if (unanswered > 0) {
      if (window.confirm(message)) confirmAndSubmit();
    } else {
      confirmAndSubmit();
    }
  };

  const requestAbort = () => {
    const current = sessionRef.current;
    if (!current || grading) return;
    const doAbort = () => {
      clearActiveMockSession();
      setSession(null);
      setGrading(false);
      submittingRef.current = false;
      setSourceNote('');
      setSetupError('');
      setFeedback('Probeprüfung abgebrochen. Nichts wurde gespeichert.');
      scrollProbeIntoView('[data-probe-setup]');
    };
    if (requestConfirm) {
      requestConfirm({
        title: 'Probeprüfung abbrechen?',
        message: 'Die Probeprüfung wird beendet. Deine Antworten werden verworfen und nichts wird gespeichert.',
        confirmLabel: 'Abbrechen und beenden',
        onConfirm: doAbort,
      });
    } else {
      doAbort();
    }
  };

  const applyProposal = () => {
    if (!checkedProposal.length) return;
    clearPendingMockProposal();
    const applied = applyMockTopicProposal(learning, proposal, { now: nowIso() });
    if (applied.changed.length) {
      mutate((previous) => {
        const outcome = applyMockTopicProposal(previous.learning, proposal, { now: nowIso() });
        return outcome.changed.length ? { learning: outcome.learning } : {};
      });
    }
    setProposalDone(true);
    if (applied.changed.length) {
      const changes = applied.changed
        .map((entry) => `${entry.title} → ${TOPIC_STATUS_LABELS[entry.to] || entry.to}`)
        .join(', ');
      const skippedText = applied.skipped
        ? ` ${applied.skipped} ${applied.skipped === 1 ? 'Thema war' : 'Themen waren'} schon gleich schwach oder schwächer und blieb unverändert.`
        : '';
      setProposalMessage(`Übernommen: ${changes}.${skippedText}`);
    } else {
      setProposalMessage(
        'Keine Änderung nötig – die Themenstände in deiner Stoffliste sind schon gleich schwach oder schwächer.',
      );
    }
  };

  const declineProposal = () => {
    clearPendingMockProposal();
    setProposalDone(true);
    setProposalMessage('Nicht übernommen. Deine Stoffliste bleibt unverändert.');
  };

  const startNew = () => {
    clearPendingMockProposal();
    setResult(null);
    setProposal([]);
    setProposalDone(false);
    setProposalMessage('');
    setFeedback('');
    setSourceNote('');
    setSetupError('');
    setSelectedTopicIds(preselectMockTopics(buildMockExamTopics(learning, subjectId)));
    scrollProbeIntoView('[data-probe-setup]');
  };

  // -------------------------------------------------------------------------
  // Render: grading
  // -------------------------------------------------------------------------
  if (grading) {
    return (
      <div className="dc-probe" data-probe-grading>
        <section className="glass panel-pad dc-probe-grading-card" aria-labelledby="dc-probe-grading-title">
          <span className="learn-practice-done__icon tone-violet" aria-hidden="true">
            <Sparkles size={26} />
          </span>
          <h2 id="dc-probe-grading-title">Auswertung läuft …</h2>
          <p className="learn-quiet">
            Deine Antworten sind gespeichert. Die Bewertung wird jetzt erstellt; offene Antworten
            werden nötigenfalls lokal mit der Musterlösung verglichen.
          </p>
        </section>
      </div>
    );
  }

  // -------------------------------------------------------------------------
  // Render: running exam
  // -------------------------------------------------------------------------
  if (session && session.phase === 'running') {
    const mcAnswer = currentTask ? session.answers?.[currentTask.id] ?? '' : '';
    const openAnswer = currentTask ? session.answers?.[currentTask.id] ?? '' : '';
    return (
      <div className="dc-probe" data-probe-running>
        <div className="dc-probe__top">
          <div>
            <span className="pill">
              <GraduationCap size={13} aria-hidden="true" />
              Probeprüfung
            </span>
            <h2 className="dc-probe__title">{session.title}</h2>
            <p className="learn-quiet">
              Frage für Frage. Antworten bleiben beim Wechsel erhalten; bei Ablauf wird automatisch
              abgegeben.
            </p>
          </div>
        </div>

        <div className="dc-exam-bar glass dc-probe-bar">
          <div
            className={`dc-exam-timer dc-probe-timer is-${timerTone}`}
            role="timer"
            aria-live="off"
            data-probe-timer
            data-probe-remaining={remaining}
          >
            <Clock size={17} aria-hidden="true" />
            <strong>{formatMockClock(remaining)}</strong>
            <span>verbleibend</span>
          </div>
          <div className="dc-exam-bar__progress">
            <strong>
              Frage {currentIndex + 1} von {session.tasks.length}
            </strong>
            <span className="learn-quiet">
              {answeredCount} von {session.tasks.length} beantwortet · {session.subjectName} ·{' '}
              {session.durationMinutes} Min.
            </span>
          </div>
          <div className="dc-exam-bar__actions">
            <button
              type="button"
              className="btn btn--primary btn--sm"
              onClick={requestSubmit}
              data-probe-submit
            >
              Abgeben
            </button>
          </div>
        </div>

        {warningText ? (
          <div
            className={`dc-probe-warning is-${warningLevel}`}
            role="status"
            data-probe-warning={warningLevel}
          >
            <TriangleAlert size={17} aria-hidden="true" />
            <p>{warningText}</p>
          </div>
        ) : null}

        <p className="dc-exam-running__note learn-quiet">
          <Info size={14} aria-hidden="true" />
          <span>
            {session.sourceNote || sourceNote || 'Fragen kommen aus vorhandenen Inhalten.'} Keine
            Lösungshinweise während der Prüfung.
          </span>
        </p>

        <div className="dc-exam-running__grid dc-probe-grid">
          <aside className="glass panel-pad dc-exam-qnav dc-probe-qnav" aria-label="Fragen">
            <h3 className="learn-mini-title">Fragen</h3>
            <div className="dc-exam-qnav__grid">
              {session.tasks.map((task, index) => {
                const answered = String(session.answers?.[task.id] ?? '').trim() !== '';
                return (
                  <button
                    key={task.id}
                    type="button"
                    className={`dc-exam-qnav__btn${answered ? ' is-answered' : ''}${
                      index === currentIndex ? ' is-current' : ''
                    }`}
                    onClick={() => goTo(index)}
                    aria-label={`Frage ${index + 1}${answered ? ', beantwortet' : ', offen'}`}
                    aria-current={index === currentIndex ? 'true' : undefined}
                    data-probe-nav={index + 1}
                  >
                    {index + 1}
                  </button>
                );
              })}
            </div>
          </aside>

          {currentTask ? (
            <article className="glass panel-pad dc-exam-question dc-probe-question" data-probe-question>
              <div className="dc-exam-question__head">
                <div className="dc-exam-question__heading">
                  <span className="learn-pill">Frage {currentIndex + 1}</span>
                  <span className="learn-pill">{currentTask.topic}</span>
                  <span className="learn-pill">
                    {formatPoints(currentTask.points)} {Number(currentTask.points) === 1 ? 'Punkt' : 'Punkte'}
                  </span>
                </div>
                <span className="learn-pill">
                  {currentTask.type === 'mc' ? 'Eine Antwort wählen' : 'Freitext'}
                </span>
              </div>
              <TaskOrigin
                subject={session.subjectName}
                grade={session.grade}
                topic={currentTask.topic}
                origin={currentTask.origin || 'stored'}
              />
              <p className="dc-exam-question__prompt">{currentTask.prompt}</p>

              {currentTask.type === 'mc' && (currentTask.options || []).length ? (
                <div className="dc-probe-options" role="radiogroup" aria-label="Antwortmöglichkeiten">
                  {currentTask.options.map((option, optionIndex) => {
                    const selected = String(mcAnswer) === String(optionIndex);
                    return (
                      <button
                        key={`${currentTask.id}-option-${optionIndex}`}
                        type="button"
                        role="radio"
                        aria-checked={selected}
                        className={`dc-probe-option${selected ? ' is-selected' : ''}`}
                        onClick={() => updateAnswer(currentTask.id, String(optionIndex))}
                        data-probe-option={optionIndex}
                      >
                        <span className="dc-probe-option__mark" aria-hidden="true">
                          {selected ? <Check size={14} /> : null}
                        </span>
                        <span>{option}</span>
                      </button>
                    );
                  })}
                </div>
              ) : (
                <label className="field dc-probe-answer" htmlFor={`dc-probe-answer-${currentTask.id}`}>
                  <span>Deine Antwort</span>
                  <textarea
                    id={`dc-probe-answer-${currentTask.id}`}
                    value={openAnswer}
                    onChange={(event) => updateAnswer(currentTask.id, event.target.value)}
                    rows={7}
                    maxLength={2000}
                    placeholder="Schreibe deine Antwort in eigenen Worten."
                    data-probe-answer
                  />
                </label>
              )}

              <div className="dc-exam-question__foot">
                <button
                  type="button"
                  className="btn btn--soft"
                  onClick={() => goTo(currentIndex - 1)}
                  disabled={currentIndex <= 0}
                  data-probe-prev
                >
                  <ArrowLeft size={15} aria-hidden="true" />
                  Zurück
                </button>
                {currentIndex < session.tasks.length - 1 ? (
                  <button
                    type="button"
                    className="btn btn--primary"
                    onClick={() => goTo(currentIndex + 1)}
                    data-probe-next
                  >
                    Weiter
                    <ArrowRight size={15} aria-hidden="true" />
                  </button>
                ) : (
                  <button type="button" className="btn btn--primary" onClick={requestSubmit} data-probe-submit-end>
                    Abgeben
                  </button>
                )}
              </div>
            </article>
          ) : null}
        </div>

        <div className="dc-exam-running__footer dc-probe-footer">
          <button type="button" className="btn btn--ghost btn--sm" onClick={requestAbort} data-probe-abort>
            <X size={15} aria-hidden="true" />
            Abbrechen
          </button>
          {unansweredCount > 0 ? (
            <span className="learn-quiet">
              Noch {unansweredCount} {unansweredCount === 1 ? 'Frage offen' : 'Fragen offen'}.
            </span>
          ) : (
            <span className="learn-quiet">Alle Fragen beantwortet.</span>
          )}
        </div>
      </div>
    );
  }

  // -------------------------------------------------------------------------
  // Render: result, proposal and per-question hints
  // -------------------------------------------------------------------------
  if (result && summary) {
    const proposalEmptyText = weakTopics.length
      ? 'Keine Änderung an deiner Stoffliste: Die betroffenen Themen sind schon genauso schwach oder schwächer markiert.'
      : 'Alle Themen saßen sicher – deine Stoffliste bleibt unverändert.';
    return (
      <div className="dc-probe dc-probe-result" data-probe-result>
        <div className="dc-probe__top">
          <div>
            <span className="pill">
              <GraduationCap size={13} aria-hidden="true" />
              Probeprüfung
            </span>
            <h2 className="dc-probe__title">{result.title}</h2>
            <p className="learn-quiet">
              {resultDate(result.completedAt)} · {result.durationMinutes} Min. · Ergebnis im
              Notenverlauf gespeichert.
            </p>
          </div>
          <button type="button" className="btn btn--ghost btn--sm" onClick={startNew} data-probe-new>
            <RotateCcw size={15} aria-hidden="true" />
            Neue Probeprüfung
          </button>
        </div>

        {feedback ? (
          <p className="learn-feedback" role="status" data-probe-feedback>
            {feedback}
          </p>
        ) : null}

        <section className="grade-hero glass dc-probe-hero" data-probe-result-hero>
          <GradeRing percent={summary.percent || 0} grade={summary.grade ?? null} />
          <div className="grade-hero__copy">
            <span className="grade-hero__eyebrow">
              Bewertung wie eine Arbeit · {result.subjectName || 'Fach'}
            </span>
            <h3 className="grade-hero__key">
              {formatPoints(summary.earnedPoints || 0)} von {formatPoints(summary.totalPoints || 0)} Punkten,{' '}
              {summary.grade ? `Note ${summary.grade}` : 'keine Note'}
            </h3>
            <p className="grade-hero__verdict">{summary.verdict}</p>
            <p className="grade-hero__reason">{summary.reason}</p>
            <p className="grade-hero__meta">
              {summary.percent || 0} % (gerundet) · {formatMockClock(result.timeUsedSeconds || 0)} von{' '}
              {result.durationMinutes} Min. genutzt
              {result.submittedBecause === 'time' ? ' · Zeit abgelaufen, automatisch abgegeben' : ''}
            </p>
            {sourceNote || result.sourceNote ? (
              <p className="learn-quiet">{result.sourceNote || sourceNote}</p>
            ) : null}
          </div>
        </section>

        <section className="glass panel-pad dc-probe-topic-section" aria-labelledby="dc-probe-topic-title">
          <h3 id="dc-probe-topic-title" className="learn-mini-title">
            Welches Thema saß – und welches nicht
          </h3>
          <div className="dc-probe-topic-results" data-probe-topic-results>
            <div className="dc-probe-topic-group is-strong">
              <h4>
                <CheckCircle2 size={16} aria-hidden="true" />
                Das saß
              </h4>
              {strongTopics.length ? (
                <ul>
                  {strongTopics.map((topic) => (
                    <li key={topic.title}>
                      <span>{topic.title}</span>
                      <small>
                        {topic.percent} % (gerundet) · sicher
                      </small>
                    </li>
                  ))}
                </ul>
              ) : (
                <p className="learn-quiet">Diesmal war noch kein Thema sicher.</p>
              )}
            </div>
            <div className="dc-probe-topic-group is-weak">
              <h4>
                <RotateCcw size={16} aria-hidden="true" />
                Das saß noch nicht
              </h4>
              {weakTopics.length ? (
                <ul>
                  {weakTopics.map((topic) => (
                    <li key={topic.title}>
                      <span>{topic.title}</span>
                      <small>
                        {topic.percent} % (gerundet) · {TOPIC_STATUS_LABELS[topic.suggestedStatus] || 'unsicher'}
                      </small>
                    </li>
                  ))}
                </ul>
              ) : (
                <p className="learn-quiet">Alle Themen saßen sicher.</p>
              )}
            </div>
          </div>
        </section>

        {!proposalDone && proposal.length ? (
          <section className="glass panel-pad dc-probe-proposal" aria-labelledby="dc-probe-proposal-title" data-probe-proposal>
            <div className="dc-probe-proposal__head">
              <span className="pill">
                <BookOpenCheck size={13} aria-hidden="true" />
                Daraus lernen
              </span>
              <h3 id="dc-probe-proposal-title">Vorschlag für deine Stoffliste</h3>
              <p className="learn-quiet">
                Diese Themen würde ich auf „unsicher“ oder „kann ich nicht“ setzen. Erst nach deiner
                Bestätigung wird etwas geändert. Bestehende Stände werden nur schwächer gesetzt,
                nie stärker oder überschrieben. Prozentwerte sind gerundet.
              </p>
            </div>
            <ul className="dc-probe-proposal__list">
              {proposal.map((item) => (
                <li key={item.id} data-probe-proposal-item={item.id}>
                  <label className="dc-probe-proposal__item">
                    <input
                      type="checkbox"
                      checked={item.checked !== false}
                      onChange={() => setProposal(toggleMockTopicProposal(proposal, item.id))}
                      data-probe-proposal-check
                    />
                    <span className="dc-probe-proposal__text">
                      <strong>{item.title}</strong>
                      <small>
                        bisher: {TOPIC_STATUS_LABELS[item.currentStatus] || 'unsicher'} → Vorschlag:{' '}
                        {TOPIC_STATUS_LABELS[item.nextStatus] || 'unsicher'} ({item.percent} % gerundet)
                      </small>
                    </span>
                  </label>
                </li>
              ))}
            </ul>
            <div className="dc-exam-actions dc-exam-actions--split dc-probe-proposal__actions">
              <button
                type="button"
                className="btn btn--primary"
                onClick={applyProposal}
                disabled={!checkedProposal.length}
                data-probe-proposal-apply
              >
                <Check size={16} aria-hidden="true" />
                Vorschlag übernehmen ({checkedProposal.length})
              </button>
              <button type="button" className="btn btn--ghost" onClick={declineProposal} data-probe-proposal-skip>
                Nicht übernehmen
              </button>
            </div>
          </section>
        ) : (
          <p
            className="learn-quiet dc-probe-proposal-note"
            role="status"
            data-probe-proposal-message
          >
            {proposalDone ? proposalMessage : proposalEmptyText}
          </p>
        )}

        <section className="dc-probe-task-section" aria-labelledby="dc-probe-tasks-title">
          <h3 id="dc-probe-tasks-title" className="learn-section-title">
            Deine Antworten im Einzelnen
          </h3>
          <div className="dc-probe-tasks">
            {result.tasks.map((task, index) => {
              const full =
                !task.empty &&
                Number(task.earnedPoints || 0) >= Number(task.points || 0) - 0.001;
              const hint = missingHintForTask(task);
              return (
                <article
                  key={task.id || index}
                  className={`glass panel-pad dc-probe-task${task.empty ? ' is-empty' : ''}`}
                  data-probe-result-task={index + 1}
                >
                  <div className="dc-exam-result__compact-head">
                    <span className="learn-pill">Aufgabe {index + 1}</span>
                    <span className="learn-pill">{task.topic}</span>
                    <span className="learn-pill">
                      {task.type === 'mc' ? 'Multiple Choice' : 'Freitext'}
                    </span>
                    <TaskOrigin
                      compact
                      subject={result.subjectName}
                      grade={result.grade}
                      topic={task.topic}
                      origin={task.origin || 'stored'}
                    />
                    <strong>
                      {task.empty
                        ? `0 von ${formatPoints(task.points)} Punkten · keine Note`
                        : `${formatPoints(task.earnedPoints)} von ${formatPoints(task.points)} Punkten${
                            task.grade ? ` · Note ${task.grade}` : ''
                          }`}
                    </strong>
                  </div>
                  <p className="dc-probe-task__prompt">{task.prompt}</p>
                  <p className="dc-probe-task__answer">
                    <strong>Deine Antwort:</strong>{' '}
                    {task.userAnswer || 'Keine Antwort abgegeben.'}
                  </p>
                  {full ? (
                    <p className="dc-probe-task__ok">
                      <CheckCircle2 size={16} aria-hidden="true" />
                      Richtig gelöst.
                    </p>
                  ) : (
                    <p className="dc-probe-task__hint" data-probe-missing>
                      <TriangleAlert size={16} aria-hidden="true" />
                      <span>
                        <strong>Was fehlte:</strong>{' '}
                        {hint || 'Vergleiche deine Antwort mit der Musterlösung.'}
                      </span>
                    </p>
                  )}
                  {task.type === 'mc' && (task.options || []).length ? (
                    <p className="dc-probe-task__solution-text">
                      <strong>Richtige Antwort:</strong>{' '}
                      {task.options?.[task.correctIndex] || task.answer}
                    </p>
                  ) : (
                    <details className="dc-probe-task__solution">
                      <summary>Musterlösung ansehen</summary>
                      <p>{task.answer || 'Keine Musterlösung gespeichert.'}</p>
                      {task.explanation ? <p>{task.explanation}</p> : null}
                    </details>
                  )}
                </article>
              );
            })}
          </div>
        </section>

        <div className="dc-exam-actions dc-exam-actions--split dc-probe-result__actions">
          <button type="button" className="btn btn--primary" onClick={startNew}>
            <RotateCcw size={16} aria-hidden="true" />
            Neue Probeprüfung
          </button>
          {onOpenTab ? (
            <button type="button" className="btn btn--soft" onClick={() => onOpenTab('library')}>
              Notenverlauf ansehen
            </button>
          ) : null}
        </div>
      </div>
    );
  }

  // -------------------------------------------------------------------------
  // Render: setup
  // -------------------------------------------------------------------------
  const hasTopics = topics.length > 0;
  const localCount = localPreview.questions.length;
  let aiTitle = 'Ohne KI-Schlüssel';
  let aiText = MOCK_EXAM_NO_KEY_NOTE;
  if (ai?.loading) {
    aiTitle = 'KI-Zugang wird geprüft …';
    aiText =
      'Bis die Prüfung abgeschlossen ist, kommen die Fragen aus vorhandenen Inhalten. Die Uhr läuft auch ohne KI-Schlüssel.';
  } else if (ai?.hasKey) {
    if (quotaValue === 0) {
      aiTitle = 'KI-Aktionen aufgebraucht';
      aiText =
        'Für diesen Monat sind keine KI-Aktionen mehr übrig. Die Fragen kommen aus vorhandenen Inhalten; die Uhr läuft auch ohne KI-Schlüssel.';
    } else if (ai?.offline) {
      aiTitle = 'KI gerade nicht erreichbar';
      aiText =
        'Die Fragen kommen aus vorhandenen Inhalten; die Uhr läuft auch ohne KI-Schlüssel.';
    } else if (ai?.limitReached) {
      aiTitle = 'KI-Limit erreicht';
      aiText =
        'Die Fragen kommen aus vorhandenen Inhalten; die Uhr läuft auch ohne KI-Schlüssel.';
    } else if (quotaValue === 1 && localCount > 0) {
      aiTitle = 'Noch 1 KI-Aktion';
      aiText =
        'Die Fragen kommen aus vorhandenen Inhalten. Die verbleibende Aktion wird für die KI-Prüfung offener Antworten genutzt; ohne sie wird lokal mit der Musterlösung verglichen.';
    } else {
      aiTitle = 'Fragen mit der vorhandenen Quiz- und Prüfungstrainer-Funktion';
      aiText =
        'Mit KI-Schlüssel erstellt die App die Fragen über die vorhandene Quiz-Funktion (1 Aktion) und prüft offene Antworten mit KI (1 Aktion). Reicht das Kontingent nicht oder ist die KI nicht erreichbar, kommen die Fragen aus vorhandenen Inhalten und werden lokal geprüft.';
    }
  }
  let localInfo = '';
  if (!selectedTopics.length) {
    localInfo = 'Wähle Themen aus, dann zeigt die App, wie viele vorhandene Fragen es dazu gibt.';
  } else if (localCount > 0) {
    localInfo = `Vorhanden: ${localCount} ${localCount === 1 ? 'Frage' : 'Fragen'} zu deinen gewählten Themen.`;
    if (localMissing.length) {
      localInfo += ` Für ${localMissing.length} ${localMissing.length === 1 ? 'Thema gibt' : 'Themen gibt'} es noch keine gespeicherten Fragen.`;
    }
  } else {
    localInfo = 'Zu den gewählten Themen gibt es noch keine gespeicherten Fragen.';
  }
  let blockedNote = '';
  if (!canStart && !busy) {
    if (!subjectId) blockedNote = 'Lege zuerst ein Fach mit Themen an.';
    else if (!selectedTopics.length) blockedNote = 'Wähle mindestens ein Thema aus.';
    else if (!hasTopics) blockedNote = 'Lege zuerst Themen für dieses Fach an.';
    else if (!durationValid) blockedNote = `Bitte wähle eine Dauer zwischen ${MOCK_EXAM_MIN_DURATION} und ${MOCK_EXAM_MAX_DURATION} Minuten.`;
    else if (localCount === 0 && !canAiGenerate) {
      blockedNote =
        'Ohne nutzbare KI gibt es zu diesen Themen noch keine Fragen. Nimm weitere Themen oder löse zuerst ein Quiz oder eine Trainingsaufgabe dazu.';
    }
  }

  return (
    <div className="dc-probe" data-probe-setup>
      <section className="glass panel-pad dc-probe-setup-card" aria-labelledby="dc-probe-title">
        <div className="dc-probe__top">
          <div>
            <span className="pill">
              <GraduationCap size={13} aria-hidden="true" />
              Lernen · Probeprüfung
            </span>
            <h2 id="dc-probe-title" className="dc-probe__title">
              Probeprüfung schreiben
            </h2>
            <p className="learn-quiet">
              Fach und Themen wählen, Dauer festlegen, dann startet die Uhr. Bewertung wie eine
              echte Arbeit mit Note, Themencheck und Hinweisen zu falschen Antworten.
            </p>
          </div>
        </div>

        {feedback ? (
          <p className="learn-feedback" role="status">
            {feedback}
          </p>
        ) : null}

        {subjects.length === 0 ? (
          <div className="dc-exam-empty">
            <Info size={17} aria-hidden="true" />
            <div>
              <p>Es gibt noch kein Fach. Lege zuerst ein Fach und Themen an.</p>
              {onOpenTab ? (
                <button type="button" className="btn btn--soft btn--sm" onClick={() => onOpenTab('subjects')}>
                  Zu den Fächern
                </button>
              ) : null}
            </div>
          </div>
        ) : (
          <div className="dc-probe-form">
            <label className="dc-probe-field" htmlFor="dc-probe-subject">
              <span>Fach</span>
              <select
                id="dc-probe-subject"
                value={subjectId}
                onChange={(event) => changeSubject(event.target.value)}
                data-probe-subject
              >
                {subjects.map((subject) => (
                  <option key={subject.id} value={subject.id}>
                    {subject.name}
                  </option>
                ))}
              </select>
            </label>

            <fieldset className="dc-probe-topics">
              <legend>
                Themen
                <small>
                  {selectedTopics.length} von {topics.length} gewählt
                </small>
              </legend>
              <p className="learn-quiet dc-probe-topics__hint">
                Vorausgewählt sind die schwachen Themen („unsicher“ und „kann ich nicht“). Du kannst
                die Auswahl ändern.
              </p>
              {hasTopics ? (
                <div className="dc-probe-topics__list">
                  {topics.map((topic) => {
                    const checked = selectedTopicIds.includes(topic.id);
                    return (
                      <button
                        key={topic.id}
                        type="button"
                        role="checkbox"
                        aria-checked={checked}
                        className={`dc-probe-topic${checked ? ' is-checked' : ''}`}
                        onClick={() => toggleTopic(topic.id)}
                        data-probe-topic={topic.id}
                      >
                        <span className="dc-probe-topic__check" aria-hidden="true">
                          {checked ? <Check size={14} /> : null}
                        </span>
                        <span className="dc-probe-topic__text">
                          <strong>{topic.title}</strong>
                          <small>{topic.statusLabel}</small>
                        </span>
                      </button>
                    );
                  })}
                </div>
              ) : (
                <div className="dc-exam-empty">
                  <Info size={17} aria-hidden="true" />
                  <div>
                    <p>Für dieses Fach gibt es noch keine Themen in der Stoffliste.</p>
                    {onOpenTab ? (
                      <button
                        type="button"
                        className="btn btn--soft btn--sm"
                        onClick={() => onOpenTab('subjects')}
                      >
                        Themen anlegen
                      </button>
                    ) : null}
                  </div>
                </div>
              )}
            </fieldset>

            <div className="dc-probe-duration">
              <label className="dc-probe-field" htmlFor="dc-probe-duration">
                <span>Dauer in Minuten</span>
                <input
                  id="dc-probe-duration"
                  type="number"
                  min={MOCK_EXAM_MIN_DURATION}
                  max={MOCK_EXAM_MAX_DURATION}
                  step={1}
                  inputMode="numeric"
                  value={durationInput}
                  onChange={(event) => {
                    setDurationInput(event.target.value);
                    setSetupError('');
                  }}
                  data-probe-duration
                />
                <small>
                  Standard {MOCK_EXAM_DEFAULT_DURATION} Minuten, änderbar von {MOCK_EXAM_MIN_DURATION} bis{' '}
                  {MOCK_EXAM_MAX_DURATION}.
                </small>
              </label>
              <div className="dc-probe-duration__chips" role="group" aria-label="Dauer schnell wählen">
                {DURATION_CHIPS.map((minutes) => (
                  <button
                    key={minutes}
                    type="button"
                    className={`dc-exam-chip${String(minutes) === String(durationInput) ? ' is-active' : ''}`}
                    onClick={() => {
                      setDurationInput(String(minutes));
                      setSetupError('');
                    }}
                    data-probe-duration-chip={minutes}
                  >
                    {minutes} Min.
                  </button>
                ))}
              </div>
            </div>

            <div className="dc-probe-note" role="note" data-probe-source-note>
              <Info size={17} aria-hidden="true" />
              <div>
                <strong>{aiTitle}</strong>
                <p>{aiText}</p>
                <p>{localInfo}</p>
              </div>
            </div>

            {setupError ? (
              <p className="form-error" role="alert" data-probe-error>
                {setupError}
              </p>
            ) : null}
            {blockedNote && !setupError ? (
              <p className="learn-quiet" data-probe-blocked>
                {blockedNote}
              </p>
            ) : null}

            <div className="dc-exam-actions dc-exam-actions--split dc-probe-actions">
              <p className="learn-quiet dc-probe-privacy">
                Alles bleibt auf diesem Gerät. Die Zeitmessung funktioniert auch ohne KI-Schlüssel.
              </p>
              <button
                type="button"
                className="btn btn--primary"
                onClick={startExam}
                disabled={Boolean(busy) || !canStart}
                data-probe-start
              >
                <Play size={16} aria-hidden="true" />
                {busy === 'generating' ? 'Fragen werden vorbereitet …' : 'Probeprüfung starten'}
              </button>
            </div>
          </div>
        )}
      </section>
    </div>
  );
}
