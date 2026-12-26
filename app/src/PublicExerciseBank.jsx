import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowRight,
  BookOpenCheck,
  CheckCircle2,
  Clock3,
  ListChecks,
  Play,
  RotateCcw,
  XCircle,
} from 'lucide-react';
import Modal from '../../src/components/Modal.jsx';
import { updateTrainerReviews } from '../../src/lib/trainer.js';
import { recordTrainerInStorage } from './mistakeBook.js';
import { readExerciseLink } from './publicUebenLink.js';
import {
  EXERCISE_CLASSES,
  EXERCISE_CLASS_RANGE_TEXT,
  EXERCISE_DIFFICULTIES,
  EXERCISE_SUBJECTS,
  EXERCISE_SUBJECTS_TEXT,
  MAX_ROUND_ITEMS,
  buildExerciseBank,
  defaultExerciseClass,
  buildExerciseRound,
  createExerciseRunId,
  difficultyLabel,
  dueExercises,
  exerciseStats,
  exerciseSubjectTone,
  exerciseTopics,
  filterExercises,
  formatExerciseDate,
  gradeExerciseRound,
  nextExerciseReviewDate,
  normalizeKey,
} from './uebungen.js';
import mathematik from '../../src/data/uebungen/mathematik.json';
import deutsch from '../../src/data/uebungen/deutsch.json';
import englisch from '../../src/data/uebungen/englisch.json';
import physik from '../../src/data/uebungen/physik.json';
import biologie from '../../src/data/uebungen/biologie.json';
import geschichte from '../../src/data/uebungen/geschichte.json';

const BANK = buildExerciseBank([mathematik, deutsch, englisch, physik, biologie, geschichte]);
const BANK_STATS = exerciseStats(BANK);
const TOPIC_COUNT = new Set(BANK.map((item) => `${item.subjectId}|${normalizeKey(item.thema)}`)).size;

function letterFor(index) {
  return String.fromCharCode(65 + index);
}

function plural(count, one, many) {
  return count === 1 ? one : many;
}

/**
 * R30: the built-in exercise bank inside the Prüfungstrainer. It needs no
 * subject, no account and no AI. Results go into the existing trainer
 * history and review scheduling; wrong answers go into the mistake book.
 */
export default function PublicExerciseBank({
  state,
  learning,
  mutate,
  today = '',
  onNavigate,
  requestConfirm,
}) {
  const [deepLink] = useState(() => readExerciseLink());
  const [klasse, setKlasse] = useState(() => String(defaultExerciseClass(state)));
  const [fach, setFach] = useState('');
  const [thema, setThema] = useState('');
  const [schwierigkeit, setSchwierigkeit] = useState('');
  const [session, setSession] = useState(null);
  const [index, setIndex] = useState(0);
  const [answers, setAnswers] = useState({});
  const [result, setResult] = useState(null);
  const questionRef = useRef(null);
  const feedbackRef = useRef(null);
  const resultRef = useRef(null);
  const bankRef = useRef(null);

  useLayoutEffect(() => {
    if (!deepLink) return;
    setKlasse(deepLink.klasse);
    setFach(deepLink.fach);
  }, [deepLink]);

  useEffect(() => {
    if (!deepLink) return undefined;
    const frame = window.requestAnimationFrame(() => {
      bankRef.current?.scrollIntoView({ block: 'start' });
    });
    return () => window.cancelAnimationFrame(frame);
  }, [deepLink]);

  const reviews = Array.isArray(learning?.trainerReviews) ? learning.trainerReviews : [];
  const todayKey = /^\d{4}-\d{2}-\d{2}$/.test(today || '') ? today : new Date().toISOString().slice(0, 10);
  const topics = useMemo(() => exerciseTopics(BANK, fach, klasse), [fach, klasse]);
  const filtered = useMemo(
    () => filterExercises(BANK, { fach, thema, schwierigkeit, klasse }),
    [fach, klasse, thema, schwierigkeit],
  );
  const dueItems = useMemo(
    () => filterExercises(dueExercises(BANK, reviews, todayKey), { fach, thema, schwierigkeit, klasse }),
    [reviews, todayKey, fach, klasse, thema, schwierigkeit],
  );
  const activeFilter = Boolean(klasse || fach || thema || schwierigkeit);

  const resetFilters = () => {
    setKlasse('');
    setFach('');
    setThema('');
    setSchwierigkeit('');
  };

  const keepValidThema = (nextFach, nextKlasse) => {
    const nextTopics = exerciseTopics(BANK, nextFach, nextKlasse);
    if (thema && !nextTopics.some((entry) => normalizeKey(entry) === normalizeKey(thema))) {
      setThema('');
    }
  };

  const changeFach = (value) => {
    setFach(value);
    keepValidThema(value, klasse);
  };

  const changeKlasse = (value) => {
    setKlasse(value);
    keepValidThema(fach, value);
  };

  const startRound = (items, mode = 'filter') => {
    if (!items.length) return;
    const subtitle =
      mode === 'due'
        ? `Fällige Wiederholung · ${items.length} ${plural(items.length, 'Aufgabe', 'Aufgaben')}`
        : [
            klasse ? `Klasse ${klasse}` : 'Alle Klassen',
            fach || 'Alle Fächer',
            thema || 'Alle Themen',
            schwierigkeit ? difficultyLabel(schwierigkeit) : 'Alle Schwierigkeiten',
          ].join(' · ');
    setSession({ items, mode, subtitle });
    setIndex(0);
    setAnswers({});
    setResult(null);
  };

  const closeSession = () => {
    setSession(null);
    setIndex(0);
    setAnswers({});
    setResult(null);
  };

  const requestClose = () => {
    if (!session) return;
    if (!result && Object.keys(answers).length > 0 && requestConfirm) {
      requestConfirm({
        title: 'Runde abbrechen?',
        message: 'Deine Antworten werden nicht gespeichert.',
        confirmLabel: 'Abbrechen und schließen',
        onConfirm: closeSession,
      });
      return;
    }
    closeSession();
  };

  const currentItem = session ? session.items[index] : null;
  const currentSelected = currentItem ? answers[currentItem.id] : undefined;
  const answered = Number.isInteger(currentSelected);

  useEffect(() => {
    if (!session) return undefined;
    const frame = window.requestAnimationFrame(() => {
      if (result) resultRef.current?.focus({ preventScroll: true });
      else if (answered) feedbackRef.current?.focus({ preventScroll: true });
      else questionRef.current?.focus({ preventScroll: true });
    });
    return () => window.cancelAnimationFrame(frame);
  }, [session, index, result, answered]);

  const selectOption = (optionIndex) => {
    if (!currentItem || answered) return;
    setAnswers((previous) => ({ ...previous, [currentItem.id]: optionIndex }));
  };

  const finishRound = () => {
    if (!session) return;
    const now = new Date();
    const runId = createExerciseRunId('bank', now.getTime());
    const outcome = gradeExerciseRound({
      items: session.items,
      answers,
      runId,
      now: now.toISOString(),
      today: todayKey,
    });
    const reviewDay = /^\d{4}-\d{2}-\d{2}$/.test(today || '') ? today : outcome.dayKey;
    const previewReviews = updateTrainerReviews(reviews, outcome.reviewEntries, {
      today: reviewDay,
      at: outcome.completedAt,
    });
    const nextReviewDate = nextExerciseReviewDate(previewReviews, outcome.reviewEntries);
    const canSave = typeof mutate === 'function';
    if (canSave) {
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
              today: reviewDay,
              at: outcome.completedAt,
            }),
          },
        };
      });
      try {
        for (const attempt of outcome.attempts) {
          recordTrainerInStorage(attempt, { subjectName: attempt.subjectName });
        }
      } catch {
        // Storage can be blocked; the round result still shows on screen.
      }
    }
    setResult({ ...outcome, nextReviewDate, saved: canSave });
  };

  const goNext = () => {
    if (!session) return;
    if (index < session.items.length - 1) {
      setIndex((value) => value + 1);
      return;
    }
    finishRound();
  };

  const sessionOpen = Boolean(session);
  const modalTitle = result ? 'Runde abgeschlossen' : 'Übungsrunde';
  const modalSubtitle = result
    ? `${result.correct} von ${result.total} richtig`
    : session?.subtitle || '';

  return (
    <section className="glass panel-pad dc-bank" aria-labelledby="trainer-bank-title" data-exercise-bank ref={bankRef}>
      <div className="dc-bank__head">
        <div>
          <p className="dc-bank__eyebrow">
            <BookOpenCheck size={16} aria-hidden="true" />
            Übungsbestand · {EXERCISE_CLASS_RANGE_TEXT}
          </p>
          <h2 id="trainer-bank-title" className="learn-section-title">
            Sofort üben – ohne Konto und KI
          </h2>
          <p className="learn-quiet">
            {BANK_STATS.total} Aufgaben in {EXERCISE_SUBJECTS_TEXT}. Jede Lösung ist geprüft.
            Wähle Klasse, Fach, Thema und Schwierigkeit oder starte direkt eine gemischte Runde.
            Richtig und falsch wird gespeichert, falsche Antworten landen im Fehlerheft.
          </p>
        </div>
        <div className="dc-bank__stats" aria-label="Bestand">
          <span className="dc-bank-stat">
            <b>{BANK_STATS.total}</b>
            <span>Aufgaben</span>
          </span>
          <span className="dc-bank-stat">
            <b>{BANK_STATS.bySubject.length}</b>
            <span>Fächer</span>
          </span>
          <span className="dc-bank-stat">
            <b>{TOPIC_COUNT}</b>
            <span>Themen</span>
          </span>
        </div>
      </div>

      {dueItems.length > 0 ? (
        <div className="dc-bank-due" role="status" data-bank-due>
          <div className="dc-bank-due__text">
            <Clock3 size={18} aria-hidden="true" />
            <div>
              <p>
                <strong>
                  {dueItems.length} {plural(dueItems.length, 'Aufgabe ist', 'Aufgaben sind')} zur
                  Wiederholung fällig.
                </strong>
              </p>
              <p className="dc-bank-due__topics">
                {[...new Set(dueItems.map((item) => item.thema))].slice(0, 4).join(', ')}
              </p>
            </div>
          </div>
          <button
            type="button"
            className="btn btn--primary btn--sm"
            onClick={() =>
              startRound(
                buildExerciseRound(BANK, {
                  dueOnly: true,
                  reviews,
                  today: todayKey,
                  limit: MAX_ROUND_ITEMS,
                  klasse,
                  fach,
                  thema,
                  schwierigkeit,
                }),
                'due',
              )
            }
            data-bank-due-start
          >
            <RotateCcw size={15} aria-hidden="true" />
            Fällig üben
            {dueItems.length > MAX_ROUND_ITEMS
              ? ` (${MAX_ROUND_ITEMS} von ${dueItems.length})`
              : ` (${dueItems.length})`}
          </button>
        </div>
      ) : null}

      <div className="dc-bank__filters" role="group" aria-label="Aufgaben filtern">
        <label className="dc-bank-filter" htmlFor="dc-bank-filter-klasse">
          <span>Klasse</span>
          <select
            id="dc-bank-filter-klasse"
            value={klasse}
            onChange={(event) => changeKlasse(event.target.value)}
            data-bank-filter="klasse"
          >
            <option value="">Alle Klassen</option>
            {EXERCISE_CLASSES.map((entry) => (
              <option key={entry} value={String(entry)}>
                Klasse {entry}
              </option>
            ))}
          </select>
        </label>
        <label className="dc-bank-filter" htmlFor="dc-bank-filter-fach">
          <span>Fach</span>
          <select
            id="dc-bank-filter-fach"
            value={fach}
            onChange={(event) => changeFach(event.target.value)}
            data-bank-filter="fach"
          >
            <option value="">Alle Fächer</option>
            {EXERCISE_SUBJECTS.map((subject) => (
              <option key={subject.key} value={subject.fach}>
                {subject.fach}
              </option>
            ))}
          </select>
        </label>
        <label className="dc-bank-filter" htmlFor="dc-bank-filter-thema">
          <span>Thema</span>
          <select
            id="dc-bank-filter-thema"
            value={thema}
            onChange={(event) => setThema(event.target.value)}
            data-bank-filter="thema"
          >
            <option value="">Alle Themen</option>
            {topics.map((topic) => (
              <option key={topic} value={topic}>
                {topic}
              </option>
            ))}
          </select>
        </label>
        <label className="dc-bank-filter" htmlFor="dc-bank-filter-schwierigkeit">
          <span>Schwierigkeit</span>
          <select
            id="dc-bank-filter-schwierigkeit"
            value={schwierigkeit}
            onChange={(event) => setSchwierigkeit(event.target.value)}
            data-bank-filter="schwierigkeit"
          >
            <option value="">Alle Schwierigkeiten</option>
            {EXERCISE_DIFFICULTIES.map((level) => (
              <option key={level.id} value={level.id}>
                {level.label}
              </option>
            ))}
          </select>
        </label>
      </div>

      <div className="dc-bank__action">
        <p className="dc-bank-count" role="status" data-bank-count>
          <strong>{filtered.length}</strong> {plural(filtered.length, 'Aufgabe', 'Aufgaben')} im
          Filter
          {filtered.length > MAX_ROUND_ITEMS ? ' · eine Runde hat bis zu 10 Aufgaben' : ''}
        </p>
        <div className="dc-bank__buttons">
          {activeFilter ? (
            <button
              type="button"
              className="btn btn--ghost btn--sm"
              onClick={resetFilters}
              data-bank-reset
            >
              <RotateCcw size={15} aria-hidden="true" />
              Filter zurücksetzen
            </button>
          ) : null}
          <button
            type="button"
            className="btn btn--primary"
            disabled={filtered.length === 0}
            onClick={() =>
              startRound(
                buildExerciseRound(BANK, {
                  klasse,
                  fach,
                  thema,
                  schwierigkeit,
                  limit: MAX_ROUND_ITEMS,
                }),
                'filter',
              )
            }
            data-bank-start
          >
            <Play size={16} aria-hidden="true" />
            {filtered.length > MAX_ROUND_ITEMS
              ? `Runde starten (${MAX_ROUND_ITEMS} von ${filtered.length})`
              : `Runde starten (${filtered.length})`}
          </button>
        </div>
      </div>

      {filtered.length === 0 ? (
        <p className="learn-quiet">
          Zu diesem Filter gibt es keine Aufgaben. Wähle eine andere Klasse oder ein anderes Fach
          oder setze den Filter zurück.
        </p>
      ) : (
        <details className="dc-bank-preview" data-bank-preview>
          <summary>
            <span className="dc-bank-preview__label">
              <ListChecks size={16} aria-hidden="true" />
              Aufgaben ansehen ({filtered.length})
            </span>
            <span className="dc-bank-preview__hint">Fragen ohne Lösungen</span>
            <span className="dc-bank-preview__chevron" aria-hidden="true">
              ›
            </span>
          </summary>
          <ul className="dc-bank-preview__list" tabIndex={0} aria-label="Aufgaben in der Vorschau">
            {filtered.map((item) => (
              <li key={item.id} data-bank-preview-item={item.id}>
                <div className="dc-bank-preview__meta">
                  <span className={`dc-bank-tag tone-${exerciseSubjectTone(item.fachKey)}`}>
                    {item.fach}
                  </span>
                  <span>{item.thema}</span>
                  <span>{difficultyLabel(item.schwierigkeit)}</span>
                  <span>Klasse {item.klasse}</span>
                </div>
                <p>{item.frage}</p>
              </li>
            ))}
          </ul>
        </details>
      )}

      {sessionOpen ? (
        <Modal
          title={modalTitle}
          subtitle={modalSubtitle}
          onClose={requestClose}
          onEscape={closeSession}
        >
          {result ? (
            <div
              className="dc-bank-result"
              data-bank-result
              tabIndex={-1}
              ref={resultRef}
              role="region"
              aria-label="Ergebnis der Übungsrunde"
            >
              <p className="dc-sr-only" role="status" aria-live="polite">
                Runde abgeschlossen: {result.correct} von {result.total} richtig.
              </p>
              <div className="dc-bank-result__score">
                <div className="dc-bank-result__ring" aria-hidden="true">
                  <strong>
                    {result.correct}/{result.total}
                  </strong>
                  <span>richtig</span>
                </div>
                <div>
                  <p className="dc-bank-result__lead">
                    {result.wrong === 0
                      ? 'Alles richtig. Die Themen sind für heute sicher.'
                      : result.correct === 0
                        ? 'Noch nichts richtig. Lies die Erklärungen in Ruhe und versuche es morgen nochmal.'
                        : `${result.correct} von ${result.total} richtig. Schau dir die falschen Aufgaben unten an.`}
                  </p>
                  <p className="dc-bank-result__save" role="status" data-bank-save-note>
                    {result.saved
                      ? `Ergebnis gespeichert.${
                          result.nextReviewDate
                            ? ` Nächste Wiederholung: ${formatExerciseDate(result.nextReviewDate)}.`
                            : ' Die Wiederholung ist eingeplant.'
                        }${
                          result.wrong > 0
                            ? ' Falsche Antworten stehen im Fehlerheft.'
                            : ''
                        }`
                      : 'Ergebnis nicht gespeichert (Speicher nicht verfügbar).'}
                  </p>
                </div>
              </div>
              <ul className="dc-bank-result__list">
                {result.results.map((item) => (
                  <li
                    key={item.id}
                    className={item.correct ? 'is-correct' : 'is-wrong'}
                    data-bank-result-row={item.id}
                  >
                    <div className="dc-bank-result__row-head">
                      {item.correct ? (
                        <CheckCircle2 size={18} aria-hidden="true" />
                      ) : (
                        <XCircle size={18} aria-hidden="true" />
                      )}
                      <div>
                        <p className="dc-bank-result__meta">
                          {item.fach} · {item.thema} · {difficultyLabel(item.schwierigkeit)}
                        </p>
                        <p className="dc-bank-result__question">{item.frage}</p>
                      </div>
                    </div>
                    {!item.correct ? (
                      <>
                        <p className="dc-bank-result__answer">
                          <b>Deine Antwort:</b>{' '}
                          {item.selectedIndex >= 0
                            ? `${letterFor(item.selectedIndex)}) ${item.selectedAnswer}`
                            : 'Keine Antwort'}
                        </p>
                        <p className="dc-bank-result__answer">
                          <b>Richtig:</b> {letterFor(item.richtig)}) {item.correctAnswer}
                        </p>
                        <p className="dc-bank-result__why">{item.erklaerung}</p>
                      </>
                    ) : null}
                  </li>
                ))}
              </ul>
              <div className="dc-bank-session__actions">
                {result.wrong > 0 && onNavigate ? (
                  <button
                    type="button"
                    className="btn btn--soft"
                    onClick={() => {
                      closeSession();
                      onNavigate('mistakes');
                    }}
                    data-bank-to-mistakes
                  >
                    Zum Fehlerheft
                  </button>
                ) : null}
                <button
                  type="button"
                  className="btn btn--primary"
                  onClick={closeSession}
                  data-bank-finish
                >
                  Fertig
                </button>
              </div>
            </div>
          ) : currentItem ? (
            <div className="dc-bank-session" data-bank-session>
              <div className="dc-bank-session__progress">
                <span>
                  Frage {index + 1} von {session.items.length}
                </span>
                <progress
                  className="dc-bank-progress"
                  max={session.items.length}
                  value={index + (answered ? 1 : 0)}
                  aria-label={`Frage ${index + 1} von ${session.items.length}`}
                />
              </div>
              <div className="dc-bank-session__meta">
                <span className={`dc-bank-tag tone-${exerciseSubjectTone(currentItem.fachKey)}`}>
                  {currentItem.fach}
                </span>
                <span>{currentItem.thema}</span>
                <span>{difficultyLabel(currentItem.schwierigkeit)}</span>
                <span>Klasse {currentItem.klasse}</span>
              </div>
              <p
                className="dc-bank-session__question"
                data-bank-question
                tabIndex={-1}
                ref={questionRef}
                data-autofocus
              >
                {currentItem.frage}
              </p>
              <div className="dc-bank-options" role="group" aria-label="Antwortmöglichkeiten">
                {currentItem.antworten.map((answer, optionIndex) => {
                  const isPicked = currentSelected === optionIndex;
                  const isCorrectOption = answered && optionIndex === currentItem.richtig;
                  const isWrongPick = answered && isPicked && optionIndex !== currentItem.richtig;
                  const stateClass = isCorrectOption
                    ? ' is-correct'
                    : isWrongPick
                      ? ' is-wrong'
                      : answered
                        ? ' is-muted'
                        : '';
                  return (
                    <button
                      key={optionIndex}
                      type="button"
                      className={`dc-bank-option${stateClass}`}
                      disabled={answered}
                      aria-pressed={isPicked}
                      onClick={() => selectOption(optionIndex)}
                      data-bank-option={optionIndex}
                    >
                      <span className="dc-bank-option__letter" aria-hidden="true">
                        {letterFor(optionIndex)}
                      </span>
                      <span className="dc-bank-option__text">{answer}</span>
                      {isCorrectOption ? (
                        <CheckCircle2 size={18} aria-hidden="true" />
                      ) : isWrongPick ? (
                        <XCircle size={18} aria-hidden="true" />
                      ) : null}
                    </button>
                  );
                })}
              </div>
              {answered ? (
                <div
                  className={`dc-bank-feedback ${
                    currentSelected === currentItem.richtig ? 'is-correct' : 'is-wrong'
                  }`}
                  role="status"
                  aria-live="polite"
                  data-bank-feedback
                  tabIndex={-1}
                  ref={feedbackRef}
                >
                  <div className="dc-bank-feedback__head">
                    {currentSelected === currentItem.richtig ? (
                      <CheckCircle2 size={19} aria-hidden="true" />
                    ) : (
                      <XCircle size={19} aria-hidden="true" />
                    )}
                    <strong>
                      {currentSelected === currentItem.richtig
                        ? 'Richtig!'
                        : 'Noch nicht richtig.'}
                    </strong>
                  </div>
                  {currentSelected !== currentItem.richtig ? (
                    <p className="dc-bank-feedback__right">
                      <b>Richtige Antwort:</b> {letterFor(currentItem.richtig)}){' '}
                      {currentItem.antworten[currentItem.richtig]}
                    </p>
                  ) : null}
                  <p className="dc-bank-feedback__why">{currentItem.erklaerung}</p>
                </div>
              ) : (
                <p className="learn-quiet dc-bank-hint">
                  Wähle eine Antwort. Danach siehst du sofort die Lösung und die Erklärung.
                </p>
              )}
              <div className="dc-bank-session__actions">
                {answered ? (
                  <button
                    type="button"
                    className="btn btn--primary"
                    onClick={goNext}
                    data-bank-next
                  >
                    {index === session.items.length - 1 ? 'Ergebnis ansehen' : 'Nächste Frage'}
                    <ArrowRight size={16} aria-hidden="true" />
                  </button>
                ) : null}
              </div>
            </div>
          ) : null}
        </Modal>
      ) : null}
    </section>
  );
}
