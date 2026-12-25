import './css/lazy.css';
import './css/mistakeBook.css';
import { useEffect, useMemo, useRef, useState } from 'react';
import {
  BookX,
  CheckCircle2,
  ChevronDown,
  Download,
  Play,
  Plus,
  RotateCcw,
  Search,
  Target,
  Trash2,
  TriangleAlert,
  X,
} from 'lucide-react';
import Modal from '../../src/components/Modal.jsx';
import { toDateKey } from '../../src/lib/dates.js';
import { gradeMockTaskLocally } from './mockExam.js';
import { normalizeProbelaufAnswer } from './probelauf.js';
import {
  MISTAKE_BOOK_FILE_PREFIX,
  MISTAKE_MASTERY_STREAK,
  MISTAKE_REVIEW_INTERVALS,
  MISTAKE_ROUND_SIZE,
  addManualMistakeEntry,
  applyMistakePracticeResult,
  buildProbelaufRound,
  buildTodayRound,
  deleteMistakeEntry,
  filterMistakeEntries,
  formatMistakeDate,
  isMistakePracticeCorrect,
  loadMistakeBook,
  mistakeBookStats,
  mistakeBookSubjects,
  mistakeBookToText,
  mistakeBookTopics,
  mistakeProgressLabel,
  mistakeReviewLabel,
  mistakeScheduleStats,
  mistakeSourceLabel,
  mistakeTopicStats,
  saveMistakeBook,
  syncMistakeBookWithLearning,
} from './mistakeBook.js';

function cleanPrompt(value) {
  return String(value || '').replace(/\s+/g, ' ').trim();
}

export default function MistakeBookView({ state, today }) {
  const todayKey = today || toDateKey(new Date());
  const learning = state?.learning;
  const [book, setBook] = useState(() => loadMistakeBook());
  const [query, setQuery] = useState('');
  const [subjectFilter, setSubjectFilter] = useState('');
  const [topicFilter, setTopicFilter] = useState('');
  const [addOpen, setAddOpen] = useState(false);
  const [form, setForm] = useState({
    subjectName: '',
    topic: '',
    prompt: '',
    answer: '',
    date: todayKey,
  });
  const [formMessage, setFormMessage] = useState('');
  const [deleteId, setDeleteId] = useState('');
  const [liveMessage, setLiveMessage] = useState('');
  const [roundOpen, setRoundOpen] = useState(false);
  const [roundTasks, setRoundTasks] = useState([]);
  const [roundIndex, setRoundIndex] = useState(0);
  const [roundAnswer, setRoundAnswer] = useState('');
  const [roundFeedback, setRoundFeedback] = useState(null);
  const [roundResults, setRoundResults] = useState([]);
  const [roundFinished, setRoundFinished] = useState(false);
  const promptRef = useRef(null);
  const listTitleRef = useRef(null);
  const addToggleRef = useRef(null);
  const deleteToggleRef = useRef(null);
  const deleteConfirmRef = useRef(null);
  const nextRef = useRef(null);
  const practiceAnswerRef = useRef(null);
  const summaryRef = useRef(null);

  // Existing trainer/probexams from before R20 are collected once. Deleted
  // entries stay deleted because processed attempts are remembered.
  useEffect(() => {
    const stored = loadMistakeBook();
    const synced = syncMistakeBookWithLearning(stored, learning);
    if (JSON.stringify(synced) !== JSON.stringify(stored)) saveMistakeBook(synced);
    setBook(synced);
    // "Jetzt üben" aus dem Tagesblick startet die fällige Runde direkt.
    try {
      if (window.sessionStorage.getItem('dayclear.mistakeStart.v1') === '1') {
        window.sessionStorage.removeItem('dayclear.mistakeStart.v1');
        const tasks = buildTodayRound(synced.entries, {
          limit: MISTAKE_ROUND_SIZE,
          today: todayKey,
        });
        if (tasks.length) {
          setRoundTasks(tasks);
          setRoundIndex(0);
          setRoundAnswer('');
          setRoundFeedback(null);
          setRoundResults([]);
          setRoundFinished(false);
          setRoundOpen(true);
        }
      }
    } catch {
      // Storage can be blocked; the normal mistake book still works.
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [learning]);

  const commitBook = (updater) => {
    setBook((previous) => {
      const next = typeof updater === 'function' ? updater(previous) : updater;
      saveMistakeBook(next);
      return next;
    });
  };

  const stats = mistakeBookStats(book.entries);
  const schedule = useMemo(() => mistakeScheduleStats(book.entries, todayKey), [book.entries, todayKey]);
  const todayRound = useMemo(
    () => buildTodayRound(book.entries, { limit: MISTAKE_ROUND_SIZE, today: todayKey }),
    [book.entries, todayKey],
  );
  const probelaufRound = useMemo(() => buildProbelaufRound(book.entries), [book.entries]);
  const weakTopics = useMemo(() => mistakeTopicStats(book.entries).slice(0, 3), [book.entries]);
  const subjects = mistakeBookSubjects(book.entries);
  const subjectSuggestions = useMemo(() => {
    const names = new Set(subjects);
    for (const subject of learning?.subjects || []) {
      if (subject?.name) names.add(subject.name);
    }
    return [...names].sort((a, b) => a.localeCompare(b, 'de'));
  }, [subjects, learning]);
  const effectiveSubject = subjects.includes(subjectFilter) ? subjectFilter : '';
  const topics = mistakeBookTopics(book.entries, effectiveSubject);
  const effectiveTopic = topics.includes(topicFilter) ? topicFilter : '';
  const filtered = useMemo(
    () =>
      filterMistakeEntries(book.entries, {
        query,
        subject: effectiveSubject,
        topic: effectiveTopic,
      }),
    [book.entries, query, effectiveSubject, effectiveTopic],
  );
  const hasFilters = Boolean(query.trim() || effectiveSubject || effectiveTopic);

  useEffect(() => {
    if (!roundOpen) return undefined;
    const frame = window.requestAnimationFrame(() => {
      if (roundFeedback && nextRef.current?.isConnected) {
        nextRef.current.focus({ preventScroll: true });
      } else if (!roundFeedback && practiceAnswerRef.current?.isConnected) {
        practiceAnswerRef.current.focus({ preventScroll: true });
      }
    });
    return () => window.cancelAnimationFrame(frame);
  }, [roundOpen, roundIndex, roundFeedback, roundTasks]);

  useEffect(() => {
    if (!roundOpen || !roundFinished) return undefined;
    const frame = window.requestAnimationFrame(() => {
      if (summaryRef.current?.isConnected) summaryRef.current.focus({ preventScroll: true });
    });
    return () => window.cancelAnimationFrame(frame);
  }, [roundOpen, roundFinished]);

  useEffect(() => {
    if (!deleteId) return undefined;
    const frame = window.requestAnimationFrame(() => {
      if (deleteConfirmRef.current?.isConnected) {
        deleteConfirmRef.current.focus({ preventScroll: true });
      }
    });
    return () => window.cancelAnimationFrame(frame);
  }, [deleteId]);

  const openAddForm = () => {
    setForm((previous) => ({ ...previous, date: previous.date || todayKey }));
    setFormMessage('');
    setAddOpen(true);
    window.requestAnimationFrame(() => {
      if (promptRef.current?.isConnected) promptRef.current.focus();
    });
  };

  const closeAddForm = () => {
    setAddOpen(false);
    setFormMessage('');
    window.requestAnimationFrame(() => {
      if (addToggleRef.current?.isConnected) addToggleRef.current.focus();
    });
  };

  const submitManualEntry = (event) => {
    event.preventDefault();
    const result = addManualMistakeEntry(book, {
      subjectName: form.subjectName,
      topic: form.topic,
      prompt: form.prompt,
      answer: form.answer,
      date: form.date,
      now: new Date().toISOString(),
    });
    if (!result.entry) {
      setFormMessage('Bitte Fach und Aufgabe ausfüllen.');
      return;
    }
    commitBook(result.book);
    setFormMessage(
      result.updated
        ? 'Diese Aufgabe steht schon im Fehlerheft. Datum und Angaben wurden aktualisiert.'
        : 'Eintrag angelegt.',
    );
    setLiveMessage(result.updated ? 'Eintrag aktualisiert.' : 'Eintrag angelegt.');
    setForm((previous) => ({ ...previous, prompt: '', answer: '' }));
    window.requestAnimationFrame(() => {
      if (promptRef.current?.isConnected) promptRef.current.focus();
    });
  };

  const resetFilters = () => {
    setQuery('');
    setSubjectFilter('');
    setTopicFilter('');
  };

  const changeSubjectFilter = (value) => {
    setSubjectFilter(value);
    setTopicFilter('');
  };

  const toggleDelete = (id) => {
    if (deleteId === id) {
      setDeleteId('');
      window.requestAnimationFrame(() => {
        if (deleteToggleRef.current?.isConnected) {
          deleteToggleRef.current.focus({ preventScroll: true });
        }
      });
      return;
    }
    setDeleteId(id);
  };

  const cancelDelete = () => {
    setDeleteId('');
    window.requestAnimationFrame(() => {
      if (deleteToggleRef.current?.isConnected) {
        deleteToggleRef.current.focus({ preventScroll: true });
      }
    });
  };

  const confirmDelete = (entry) => {
    commitBook((previous) => deleteMistakeEntry(previous, entry.id));
    setDeleteId('');
    const message = `Eintrag gelöscht: ${cleanPrompt(entry.prompt).slice(0, 80)}`;
    setLiveMessage(message);
    window.requestAnimationFrame(() => {
      if (listTitleRef.current?.isConnected) listTitleRef.current.focus({ preventScroll: true });
    });
  };

  const exportList = () => {
    const text = mistakeBookToText(book, { today: todayKey });
    try {
      const blob = new Blob([text], { type: 'text/plain;charset=utf-8' });
      const url = URL.createObjectURL(blob);
      const link = document.createElement('a');
      link.href = url;
      link.download = `${MISTAKE_BOOK_FILE_PREFIX}-${todayKey}.txt`;
      document.body.appendChild(link);
      link.click();
      link.remove();
      window.setTimeout(() => URL.revokeObjectURL(url), 1500);
      setLiveMessage('Liste als Textdatei exportiert.');
    } catch {
      setLiveMessage('Der Text-Export war in diesem Browser nicht möglich.');
    }
  };

  const startRound = (tasksArg) => {
    const tasks = Array.isArray(tasksArg)
      ? tasksArg
      : buildTodayRound(book.entries, { limit: MISTAKE_ROUND_SIZE, today: todayKey });
    if (!tasks.length) return;
    setRoundTasks(tasks);
    setRoundIndex(0);
    setRoundAnswer('');
    setRoundFeedback(null);
    setRoundResults([]);
    setRoundFinished(false);
    setRoundOpen(true);
  };

  const closeRound = () => {
    setRoundOpen(false);
    setRoundFeedback(null);
    setRoundAnswer('');
  };

  const currentTask = roundTasks[roundIndex] || null;
  const canAutoGrade = Boolean(
    currentTask && (currentTask.type === 'mc' || String(currentTask.answer || '').trim()),
  );

  const commitPracticeResult = (correct, extra = {}) => {
    if (!currentTask || (roundFeedback && !roundFeedback.selfPending)) return;
    const entry = book.entries.find((item) => item.id === currentTask.id);
    const removeOnCorrect = currentTask.source === 'probelauf';
    const removedFromBook = Boolean(correct && removeOnCorrect && entry);
    const previousStreak = Math.max(0, Math.min(MISTAKE_MASTERY_STREAK, entry?.correctStreak || 0));
    const nextStreak = correct ? Math.min(MISTAKE_MASTERY_STREAK, previousStreak + 1) : 0;
    const previousStage = Math.max(0, Number(entry?.reviewStage) || 0);
    const nextStage = Math.min(MISTAKE_REVIEW_INTERVALS.length, previousStage + 1);
    const intervalDays = correct
      ? MISTAKE_REVIEW_INTERVALS[Math.min(nextStage, MISTAKE_REVIEW_INTERVALS.length - 1)]
      : MISTAKE_REVIEW_INTERVALS[0];
    commitBook((previous) =>
      applyMistakePracticeResult(previous, currentTask.id, correct, {
        at: new Date().toISOString(),
        removeOnCorrect,
      }),
    );
    setRoundResults((previous) => [
      ...previous,
      { id: currentTask.id, prompt: currentTask.prompt, correct, removed: removedFromBook },
    ]);
    setRoundFeedback({
      correct,
      removedFromBook,
      streak: nextStreak,
      settled: correct && nextStreak >= MISTAKE_MASTERY_STREAK,
      intervalDays,
      reviewMastered: correct && nextStage >= MISTAKE_REVIEW_INTERVALS.length,
      feedback: extra.feedback || '',
      missing: extra.missing || '',
      modelAnswer: currentTask.answer || '',
      selfPending: false,
    });
  };

  const checkAnswer = (event) => {
    event?.preventDefault?.();
    if (!currentTask || roundFeedback) return;
    if (!String(roundAnswer || '').trim()) return;
    if (!canAutoGrade) {
      setRoundFeedback({ selfPending: true, correct: false });
      return;
    }
    let correct = false;
    let feedback = '';
    let missing = '';
    if (currentTask.source === 'probelauf' && currentTask.type !== 'mc') {
      const normalized = normalizeProbelaufAnswer(roundAnswer);
      const accepted = [currentTask.answer, ...(currentTask.accepted || [])]
        .map(normalizeProbelaufAnswer)
        .filter(Boolean);
      correct = Boolean(normalized) && accepted.includes(normalized);
      feedback = correct ? 'Richtig.' : `Noch nicht richtig. Richtig ist „${currentTask.answer}“.`;
    } else {
      const graded = gradeMockTaskLocally(currentTask, roundAnswer);
      correct = isMistakePracticeCorrect(graded);
      feedback = graded?.feedback || '';
      missing = graded?.missing || '';
    }
    commitPracticeResult(correct, { feedback, missing });
  };

  const advanceRound = () => {
    if (roundIndex + 1 >= roundTasks.length) {
      setRoundFinished(true);
      return;
    }
    setRoundIndex((index) => index + 1);
    setRoundAnswer('');
    setRoundFeedback(null);
  };

  const roundCorrect = roundResults.filter((item) => item.correct).length;
  const removedInRound = roundResults.filter((item) => item.removed).length;
  const openAfterRound = mistakeBookStats(book.entries).open;
  const roundFeedbackText = String(roundFeedback?.feedback || '').trim();
  const roundFeedbackTitle = roundFeedback?.correct ? 'Richtig.' : 'Noch nicht richtig.';
  const showRoundFeedbackText =
    Boolean(roundFeedbackText) &&
    !/^(richtig|noch nicht richtig)\.?$/i.test(roundFeedbackText.replace(/\s+/g, ' '));
  const titleId = 'mistakes-title';

  return (
    <div className="view mistakes-view" data-mistake-book>
      <section className="dc-mb-hero glass" aria-labelledby={titleId}>
        <div className="dc-mb-hero__main">
          <span className="pill pill--accent">
            <Target size={13} aria-hidden="true" />
            Fehlerheft
          </span>
          <h1 id={titleId}>Fehlerheft</h1>
          <p className="dc-mb-hero__lead">
            Alles, was im Prüfungstrainer, in einer Probeklausur, im Prüfungsmodus oder in einem
            Probelauf falsch beantwortet wurde, landet hier – mit Fach, Klasse, Thema, Aufgabe und
            Datum. Aufgaben aus einem Probelauf verschwinden nach einer richtigen Lösung wieder aus
            dem Heft. Falsche Aufgaben
            kommen nach 1, 3, 7 und 14 Tagen automatisch wieder. Zweimal hintereinander richtig
            heißt gesessen; was sicher sitzt, kommt nur noch als seltene Auffrischung.
          </p>
          <dl className="dc-mb-stats">
            <div className="dc-mb-stat">
              <dt>Einträge</dt>
              <dd data-mistake-stat="total">{stats.total}</dd>
            </div>
            <div className="dc-mb-stat">
              <dt>Offen</dt>
              <dd data-mistake-stat="open">{stats.open}</dd>
            </div>
            <div className="dc-mb-stat">
              <dt>Gesessen</dt>
              <dd data-mistake-stat="settled">{stats.settled}</dd>
            </div>
          </dl>
          <p className="dc-mb-schedule" data-mistake-schedule>
            <strong data-mistake-stat="due">{schedule.dueToday}</strong> heute fällig
            {schedule.nextReviewOn
              ? ` · nächste Wiederholung am ${formatMistakeDate(schedule.nextReviewOn)}`
              : ''}
            {' · '}Abstände 1 / 3 / 7 / 14 Tage
          </p>
        </div>
        <div className="dc-mb-hero__actions">
          <button type="button" className="btn btn--soft" onClick={exportList} data-mistake-export>
            <Download size={16} aria-hidden="true" />
            Liste als Text exportieren
          </button>
          <button
            type="button"
            className="btn btn--primary"
            onClick={addOpen ? closeAddForm : openAddForm}
            aria-expanded={addOpen}
            aria-controls="mistake-add-panel"
            ref={addToggleRef}
            data-mistake-add-toggle
          >
            {addOpen ? <X size={16} aria-hidden="true" /> : <Plus size={16} aria-hidden="true" />}
            {addOpen ? 'Formular schließen' : 'Eintrag von Hand anlegen'}
          </button>
        </div>
        <p className="dc-mb-live" role="status" aria-live="polite" data-mistake-live>
          {liveMessage}
        </p>
      </section>

      {addOpen ? (
        <section className="dc-mb-add glass" id="mistake-add-panel" aria-labelledby="mistake-add-title">
          <div className="dc-mb-sectionhead">
            <div>
              <h2 id="mistake-add-title">Eintrag von Hand anlegen</h2>
              <p>Fach, Thema, Aufgabe und Datum eintragen. Die Musterlösung ist freiwillig.</p>
            </div>
          </div>
          <form className="dc-mb-form" onSubmit={submitManualEntry} noValidate data-mistake-add-form>
            <div className="dc-mb-form__grid">
              <div className="field">
                <label htmlFor="mistake-add-subject">Fach</label>
                <input
                  id="mistake-add-subject"
                  type="text"
                  list="mistake-subject-suggestions"
                  maxLength={80}
                  required
                  value={form.subjectName}
                  onChange={(event) => setForm((previous) => ({ ...previous, subjectName: event.target.value }))}
                  placeholder="z. B. Mathematik"
                  data-mistake-add-subject
                />
                <datalist id="mistake-subject-suggestions">
                  {subjectSuggestions.map((name) => (
                    <option key={name} value={name} />
                  ))}
                </datalist>
              </div>
              <div className="field">
                <label htmlFor="mistake-add-topic">Thema</label>
                <input
                  id="mistake-add-topic"
                  type="text"
                  list="mistake-topic-suggestions"
                  maxLength={80}
                  value={form.topic}
                  onChange={(event) => setForm((previous) => ({ ...previous, topic: event.target.value }))}
                  placeholder="z. B. Ableitungsregeln"
                  data-mistake-add-topic
                />
                <datalist id="mistake-topic-suggestions">
                  {mistakeBookTopics(book.entries).map((name) => (
                    <option key={name} value={name} />
                  ))}
                </datalist>
              </div>
              <div className="field">
                <label htmlFor="mistake-add-date">Datum</label>
                <input
                  id="mistake-add-date"
                  type="date"
                  required
                  max={todayKey}
                  value={form.date}
                  onChange={(event) => setForm((previous) => ({ ...previous, date: event.target.value }))}
                  data-mistake-add-date
                />
              </div>
            </div>
            <div className="field">
              <label htmlFor="mistake-add-prompt">Aufgabe</label>
              <textarea
                id="mistake-add-prompt"
                rows={3}
                maxLength={1600}
                required
                value={form.prompt}
                onChange={(event) => setForm((previous) => ({ ...previous, prompt: event.target.value }))}
                placeholder="Was war die Aufgabe?"
                ref={promptRef}
                data-mistake-add-prompt
              />
            </div>
            <div className="field">
              <label htmlFor="mistake-add-answer">Musterlösung (freiwillig)</label>
              <textarea
                id="mistake-add-answer"
                rows={2}
                maxLength={2500}
                value={form.answer}
                onChange={(event) => setForm((previous) => ({ ...previous, answer: event.target.value }))}
                placeholder="Richtige Lösung oder Stichworte"
                data-mistake-add-answer
              />
            </div>
            <div className="dc-mb-form__actions">
              <button type="submit" className="btn btn--primary" data-mistake-add-save>
                Eintrag speichern
              </button>
              <button type="button" className="btn btn--ghost" onClick={closeAddForm}>
                Abbrechen
              </button>
            </div>
            <p
              className={`dc-mb-form__message${formMessage ? ' is-visible' : ''}`}
              role="status"
              aria-live="polite"
              data-mistake-add-message
            >
              {formMessage}
            </p>
          </form>
        </section>
      ) : null}

      <section className="dc-mb-today glass" aria-labelledby="mistakes-today-title" data-mistake-today>
        <div className="dc-mb-sectionhead">
          <div>
            <h2 id="mistakes-today-title">Heute dran</h2>
            <p>
              Kurze Übungsrunde aus dem Fehlerheft: fällige Wiederholungen zuerst (Abstand 1, 3, 7
              oder 14 Tage), danach offene Aufgaben. Schwache Themen zuerst.
            </p>
          </div>
          {todayRound.length ? (
            <button
              type="button"
              className="btn btn--primary"
              onClick={() => startRound()}
              data-mistake-start
            >
              <Play size={16} aria-hidden="true" />
              Übungsrunde starten ({todayRound.length})
            </button>
          ) : null}
        </div>

        {probelaufRound.length ? (
          <div className="dc-mb-probelauf" data-mistake-probelauf-round>
            <div>
              <strong>
                {probelaufRound.length}{' '}
                {probelaufRound.length === 1 ? 'offene Probelauf-Aufgabe' : 'offene Probelauf-Aufgaben'}
              </strong>
              <p>
                Nur Aufgaben aus deinen Probeläufen – mit Fach, Klasse 10 und Thema. Diese
                Übungsrunde enthält ausschließlich sie.
              </p>
            </div>
            <button
              type="button"
              className="btn btn--soft"
              onClick={() => startRound(probelaufRound)}
              data-mistake-probelauf-start
            >
              <Play size={16} aria-hidden="true" />
              Nur Probelauf-Fehler üben ({probelaufRound.length})
            </button>
          </div>
        ) : null}

        {stats.total === 0 ? (
          <p className="dc-mb-today__empty" data-mistake-today-empty>
            Noch nichts dran. Sobald eine Aufgabe im Prüfungstrainer oder in einer Simulation falsch
                          beantwortet wird, erscheint sie hier – auch aus einem Probelauf.
            </p>
        ) : todayRound.length === 0 ? (
          <p className="dc-mb-today__empty" data-mistake-today-empty>
            Heute ist nichts fällig.
            {schedule.nextReviewOn
              ? ` Die nächste Wiederholung kommt am ${formatMistakeDate(schedule.nextReviewOn)}.`
              : ' Alle Einträge sitzen sicher.'}{' '}
            Du findest sie weiter unten in der Liste.
          </p>
        ) : (
          <>
            <ol className="dc-mb-today__list" data-mistake-today-list>
              {todayRound.map((entry, index) => (
                <li key={entry.id} className="dc-mb-today__item" data-mistake-today-entry={entry.id}>
                  <span className="dc-mb-today__num" aria-hidden="true">
                    {index + 1}
                  </span>
                  <div className="dc-mb-today__copy">
                    <p className="dc-mb-today__prompt">{entry.prompt}</p>
                    <p className="dc-mb-today__meta">
                      {entry.subjectName}
                      {entry.klasse ? ` · Klasse ${entry.klasse}` : ''} · {entry.topic} · zuletzt falsch am{' '}
                      {formatMistakeDate(entry.lastWrongAt)} · {mistakeReviewLabel(entry, todayKey)}
                    </p>
                  </div>
                </li>
              ))}
            </ol>
            {weakTopics.length ? (
              <div className="dc-mb-weak" data-mistake-weak-topics>
                <span className="dc-mb-weak__label">Schwache Themen</span>
                <ul className="dc-mb-weak__list">
                  {weakTopics.map((item) => (
                    <li key={item.title}>
                      <strong>{item.title}</strong> · {item.openCount}{' '}
                      {item.openCount === 1 ? 'offene Aufgabe' : 'offene Aufgaben'}
                    </li>
                  ))}
                </ul>
              </div>
            ) : null}
            {stats.open > todayRound.length ? (
              <p className="dc-mb-today__more" data-mistake-today-more>
                {todayRound.length} von {stats.open} offenen Aufgaben für diese kurze Runde
                ausgewählt.
              </p>
            ) : null}
          </>
        )}
      </section>

      <section className="dc-mb-list glass" aria-labelledby="mistakes-list-title">
        <div className="dc-mb-sectionhead">
          <div>
            <h2 id="mistakes-list-title" tabIndex={-1} ref={listTitleRef}>
              Alle Einträge{' '}
              <span className="dc-mb-list__count" data-mistake-count>
                ({filtered.length} von {stats.total})
              </span>
            </h2>
            <p>
              Durchsuchbar und nach Fach und Thema filterbar. Gesessene Aufgaben bleiben in der
              Liste; Aufgaben aus einem Probelauf verschwinden nach einer richtigen Lösung ganz aus
              dem Fehlerheft.
            </p>
          </div>
        </div>

        <div className="dc-mb-filters" role="search">
          <div className="field dc-mb-filters__search">
            <label htmlFor="mistake-search">Suche</label>
            <span className="dc-mb-searchwrap">
              <Search size={16} aria-hidden="true" />
              <input
                id="mistake-search"
                type="search"
                value={query}
                onChange={(event) => setQuery(event.target.value)}
                placeholder="Aufgabe, Thema oder Fach suchen"
                data-mistake-search
              />
            </span>
          </div>
          <div className="field">
            <label htmlFor="mistake-filter-subject">Fach</label>
            <select
              id="mistake-filter-subject"
              value={effectiveSubject}
              onChange={(event) => changeSubjectFilter(event.target.value)}
              data-mistake-filter-subject
            >
              <option value="">Alle Fächer</option>
              {subjects.map((name) => (
                <option key={name} value={name}>
                  {name}
                </option>
              ))}
            </select>
          </div>
          <div className="field">
            <label htmlFor="mistake-filter-topic">Thema</label>
            <select
              id="mistake-filter-topic"
              value={effectiveTopic}
              onChange={(event) => setTopicFilter(event.target.value)}
              data-mistake-filter-topic
            >
              <option value="">Alle Themen</option>
              {topics.map((name) => (
                <option key={name} value={name}>
                  {name}
                </option>
              ))}
            </select>
          </div>
          {hasFilters ? (
            <button
              type="button"
              className="btn btn--ghost dc-mb-filters__reset"
              onClick={resetFilters}
              data-mistake-filter-reset
            >
              <RotateCcw size={15} aria-hidden="true" />
              Filter zurücksetzen
            </button>
          ) : null}
        </div>

        {stats.total === 0 ? (
          <div className="dc-mb-empty" data-mistake-empty>
            <span className="icon-tile tone-violet" aria-hidden="true">
              <BookX size={20} />
            </span>
            <h3>Dein Fehlerheft ist leer</h3>
            <p>
              Falsch beantwortete Aufgaben aus dem Prüfungstrainer und der Prüfungssimulation
              landen automatisch hier – mit Fach, Thema, Aufgabe und Datum. Du kannst auch von Hand
              einen Eintrag anlegen.
            </p>
          </div>
        ) : filtered.length === 0 ? (
          <div className="dc-mb-empty" data-mistake-no-hits>
            <span className="icon-tile tone-violet" aria-hidden="true">
              <Search size={20} />
            </span>
            <h3>Keine Treffer</h3>
            <p>Für deine Suche und Filter gibt es keinen Eintrag im Fehlerheft.</p>
            <button type="button" className="btn btn--soft" onClick={resetFilters}>
              Filter zurücksetzen
            </button>
          </div>
        ) : (
          <ul className="dc-mb-entries" data-mistake-list>
            {filtered.map((entry) => {
              const dateLabel = formatMistakeDate(entry.lastWrongAt);
              const isConfirming = deleteId === entry.id;
              const confirmPanelId = `mistake-delete-confirm-${entry.id}`;
              const confirmTextId = `${confirmPanelId}-text`;
              return (
                <li
                  key={entry.id}
                  className={`dc-mb-entry ${entry.settled ? 'is-settled' : 'is-open'}`}
                  data-mistake-entry
                  data-entry-id={entry.id}
                  data-settled={String(entry.settled)}
                >
                  <div className="dc-mb-entry__top">
                    <div className="dc-mb-entry__badges">
                      <span className="dc-mb-badge dc-mb-badge--subject">{entry.subjectName}</span>
                      {entry.klasse ? (
                        <span className="dc-mb-badge" data-mistake-klasse={entry.klasse}>
                          Klasse {entry.klasse}
                        </span>
                      ) : null}
                      <span className="dc-mb-badge">{entry.topic}</span>
                      <span
                        className={`dc-mb-status ${entry.settled ? 'is-settled' : 'is-open'}`}
                        data-mistake-status={entry.settled ? 'settled' : 'open'}
                      >
                        {entry.settled ? (
                          <CheckCircle2 size={14} aria-hidden="true" />
                        ) : (
                          <TriangleAlert size={14} aria-hidden="true" />
                        )}
                        {entry.settled ? 'Gesessen' : 'Offen'}
                      </span>
                    </div>
                    <button
                      type="button"
                      className="btn btn--ghost dc-mb-delete"
                      onClick={() => toggleDelete(entry.id)}
                      ref={isConfirming ? deleteToggleRef : null}
                      aria-label={`Eintrag löschen: ${cleanPrompt(entry.prompt).slice(0, 70)}`}
                      aria-expanded={isConfirming}
                      aria-controls={isConfirming ? confirmPanelId : undefined}
                      data-mistake-delete
                    >
                      <Trash2 size={15} aria-hidden="true" />
                      Löschen
                    </button>
                  </div>
                  <p className="dc-mb-entry__prompt">{entry.prompt}</p>
                  <p className="dc-mb-entry__meta">
                    <span>
                      Zuletzt falsch am <strong>{dateLabel}</strong>
                    </span>
                    <span>{entry.wrongCount}× falsch beantwortet</span>
                    <span>
                      {entry.settled
                        ? `Gesessen seit ${formatMistakeDate(entry.settledAt) || dateLabel}`
                        : mistakeProgressLabel(entry)}
                    </span>
                    <span data-mistake-review={entry.id}>{mistakeReviewLabel(entry, todayKey)}</span>
                    <span>Quelle: {mistakeSourceLabel(entry.source)}</span>
                  </p>
                  {entry.answer ? (
                    <details className="dc-mb-entry__solution">
                      <summary>
                        <ChevronDown size={15} aria-hidden="true" />
                        Musterlösung anzeigen
                      </summary>
                      <p>{entry.answer}</p>
                      {entry.explanation ? (
                        <p className="dc-mb-entry__explain">{entry.explanation}</p>
                      ) : null}
                    </details>
                  ) : (
                    <p className="dc-mb-entry__nosolution">Keine Musterlösung gespeichert.</p>
                  )}
                  {isConfirming ? (
                    <div
                      id={confirmPanelId}
                      className="dc-mb-confirm"
                      role="group"
                      aria-labelledby={confirmTextId}
                    >
                      <span id={confirmTextId}>Diesen Eintrag wirklich löschen?</span>
                      <button
                        type="button"
                        className="btn btn--danger btn--sm"
                        onClick={() => confirmDelete(entry)}
                        ref={deleteConfirmRef}
                        data-mistake-delete-confirm
                      >
                        Ja, löschen
                      </button>
                      <button
                        type="button"
                        className="btn btn--ghost btn--sm"
                        onClick={cancelDelete}
                        data-mistake-delete-cancel
                      >
                        Abbrechen
                      </button>
                    </div>
                  ) : null}
                </li>
              );
            })}
          </ul>
        )}
      </section>

      {roundOpen ? (
        <Modal
          title="Heute dran · Übungsrunde"
          subtitle={
            currentTask && !roundFinished
              ? `Aufgabe ${roundIndex + 1} von ${roundTasks.length} · ${currentTask.subjectName} · ${currentTask.topic}`
              : 'Deine kurze Runde aus dem Fehlerheft'
          }
          onClose={closeRound}
          returnFocusSelector="[data-mistake-add-toggle]"
          size="md"
        >
          <div className="dc-mb-practice" data-mistake-practice>
            {roundFinished ? (
              <div
                className="dc-mb-practice__summary"
                data-mistake-practice-summary
                tabIndex={-1}
                ref={summaryRef}
              >
                <p className="dc-sr-only" role="status" aria-live="polite">
                  Übungsrunde beendet: {roundCorrect} von {roundResults.length} Aufgaben richtig
                  beantwortet.
                </p>
                <span className="icon-tile tone-violet" aria-hidden="true">
                  <CheckCircle2 size={20} />
                </span>
                <h3>Übungsrunde beendet</h3>
                <p className="dc-mb-practice__score">
                  {roundCorrect} von {roundResults.length} Aufgaben richtig beantwortet.
                </p>
                <ul className="dc-mb-practice__results">
                  {roundResults.map((item, index) => (
                    <li key={item.id} className={item.correct ? 'is-correct' : 'is-wrong'}>
                      <span>{index + 1}.</span>
                      <span className="dc-mb-practice__resultprompt">{item.prompt}</span>
                      <strong>{item.correct ? 'Richtig' : 'Noch nicht'}</strong>
                    </li>
                  ))}
                </ul>
                <p className="dc-mb-practice__note">
                  {openAfterRound === 0
                    ? removedInRound > 0 && removedInRound === roundResults.length
                      ? 'Alle Aufgaben sind gelöst und aus dem Fehlerheft verschwunden.'
                      : 'Alle Einträge im Fehlerheft sind jetzt gesessen.'
                    : `Noch ${openAfterRound} ${openAfterRound === 1 ? 'Eintrag ist' : 'Einträge sind'} offen.`}{' '}
                  {removedInRound > 0
                    ? 'Gelöste Probelauf-Aufgaben wurden aus dem Heft entfernt.'
                    : 'Gesessene Aufgaben bleiben in der Liste.'}
                </p>
                <div className="dc-mb-practice__actions">
                  <button type="button" className="btn btn--primary" onClick={closeRound} data-mistake-practice-close>
                    Schließen
                  </button>
                </div>
              </div>
            ) : currentTask ? (
              <>
                <p className="dc-mb-practice__progress">
                  Aufgabe {roundIndex + 1} von {roundTasks.length} · {mistakeProgressLabel(
                    book.entries.find((entry) => entry.id === currentTask.id) || currentTask,
                  )}
                </p>
                <h3 className="dc-mb-practice__prompt">{currentTask.prompt}</h3>
                {!roundFeedback ? (
                  <form className="dc-mb-practice__form" onSubmit={checkAnswer}>
                    {currentTask.type === 'mc' && currentTask.options?.length ? (
                      <fieldset className="dc-mb-practice__mc">
                        <legend>Antwort auswählen</legend>
                        {currentTask.options.map((option, index) => (
                          <label key={option} className="dc-mb-practice__option">
                            <input
                              type="radio"
                              name={`mistake-answer-${currentTask.id}`}
                              value={String(index)}
                              checked={roundAnswer === String(index)}
                              onChange={(event) => setRoundAnswer(event.target.value)}
                              ref={index === 0 ? practiceAnswerRef : undefined}
                            />
                            <span>{option}</span>
                          </label>
                        ))}
                      </fieldset>
                    ) : (
                      <div className="field">
                        <label htmlFor="mistake-practice-answer">Deine Antwort</label>
                        <textarea
                          id="mistake-practice-answer"
                          rows={5}
                          value={roundAnswer}
                          onChange={(event) => setRoundAnswer(event.target.value)}
                          placeholder="Schreibe deine Antwort auf."
                          ref={practiceAnswerRef}
                          data-mistake-practice-answer
                        />
                      </div>
                    )}
                    {!canAutoGrade ? (
                      <p className="dc-mb-practice__hint">
                        Für diesen von Hand angelegten Eintrag ist keine Musterlösung gespeichert.
                        Du schätzt deine Antwort danach selbst ein.
                      </p>
                    ) : null}
                    <div className="dc-mb-practice__actions">
                      <button
                        type="submit"
                        className="btn btn--primary"
                        disabled={!String(roundAnswer || '').trim()}
                        data-mistake-practice-check
                      >
                        {canAutoGrade ? 'Antwort prüfen' : 'Weiter zur Selbsteinschätzung'}
                      </button>
                    </div>
                  </form>
                ) : roundFeedback.selfPending ? (
                  <div className="dc-mb-feedback is-self" role="status" data-mistake-self-assess>
                    <strong>Selbsteinschätzung</strong>
                    <p>
                      Keine Musterlösung gespeichert. Vergleiche deine Antwort mit deinen Notizen
                      und schätze ehrlich ein: War sie richtig?
                    </p>
                    <div className="dc-mb-practice__actions">
                      <button
                        type="button"
                        className="btn btn--primary"
                        onClick={() => commitPracticeResult(true, { feedback: 'Selbst als richtig eingeschätzt.' })}
                        data-mistake-self-correct
                        ref={nextRef}
                      >
                        Richtig
                      </button>
                      <button
                        type="button"
                        className="btn btn--soft"
                        onClick={() => commitPracticeResult(false, { feedback: 'Selbst als noch nicht richtig eingeschätzt.' })}
                        data-mistake-self-wrong
                      >
                        Noch nicht
                      </button>
                    </div>
                  </div>
                ) : (
                  <div
                    className={`dc-mb-feedback ${roundFeedback.correct ? 'is-correct' : 'is-wrong'}`}
                    role="status"
                    data-mistake-practice-feedback
                    data-correct={String(roundFeedback.correct)}
                  >
                    <strong>{roundFeedbackTitle}</strong>
                    {showRoundFeedbackText ? <p>{roundFeedbackText}</p> : null}
                    {roundFeedback.missing ? <p>{roundFeedback.missing}</p> : null}
                    {roundFeedback.modelAnswer ? (
                      <p className="dc-mb-feedback__solution">
                        <b>Musterlösung:</b> {roundFeedback.modelAnswer}
                      </p>
                    ) : null}
                    <p className="dc-mb-feedback__streak" data-mistake-feedback-spacing>
                      {roundFeedback.removedFromBook
                        ? 'Gelöst: Die Aufgabe verschwindet aus dem Fehlerheft. Die offene Anzahl sinkt sofort.'
                        : roundFeedback.correct
                        ? roundFeedback.reviewMastered
                          ? 'Sicher gesessen: Die Aufgabe kommt nicht mehr als Pflicht-Wiederholung zurück. Du kannst sie jederzeit in der Liste üben.'
                          : roundFeedback.settled
                            ? `Gesessen: zweimal hintereinander richtig. Nächste Auffrischung in ${roundFeedback.intervalDays} Tagen – danach seltener.`
                            : `Richtig. Nächste Wiederholung in ${roundFeedback.intervalDays} Tagen (Abstand ${roundFeedback.intervalDays} Tage).`
                        : 'Noch nicht richtig. Morgen kommt die Aufgabe wieder (Abstand 1 Tag). Der Zähler beginnt wieder bei 0.'}
                    </p>
                    <div className="dc-mb-practice__actions">
                      <button
                        type="button"
                        className="btn btn--primary"
                        onClick={advanceRound}
                        ref={nextRef}
                        data-mistake-practice-next
                      >
                        {roundIndex + 1 >= roundTasks.length ? 'Ergebnis ansehen' : 'Nächste Aufgabe'}
                      </button>
                    </div>
                  </div>
                )}
              </>
            ) : null}
          </div>
        </Modal>
      ) : null}
    </div>
  );
}
