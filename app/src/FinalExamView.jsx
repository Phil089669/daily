import './css/lazy.css';
import { useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import {
  ArrowRight,
  BookOpen,
  CalendarDays,
  CheckCircle2,
  CircleDot,
  GraduationCap,
  Layers,
  Pencil,
  Target,
  TriangleAlert,
} from 'lucide-react';
import { formatLongDate, formatShortDate, formatWeekdayDate } from '../../src/lib/dates.js';
import { normalizeLearning } from '../../src/lib/learning.js';
import {
  buildFinalExamOverview,
  buildFinalExamRecord,
  finalExamOverflowNotice,
  finalExamTodayHint,
  nextFinalExamAction,
  updateFinalExamRecord,
  validateFinalExamDate,
} from './finalExam.js';
import {
  allTopics,
  normalizeTopicStatus,
  setTopicStatusInLearning,
  TOPIC_STATUS_LABELS,
} from './topicList.js';
import { newId } from './app/ids.js';
import PrintButton from './PrintButton.jsx';
import ExamSimulation from './ExamSimulation.jsx';

const UNDO_MS = 6500;

function countdownText(daysLeft) {
  if (daysLeft === 0) return 'Heute';
  if (daysLeft === 1) return 'Morgen';
  return `in ${daysLeft} Tagen`;
}

function ExamForm({
  learning,
  exam,
  today,
  onSave,
  onCancel,
  initialSubjectId = '',
  initialDate = '',
}) {
  const [subjectId, setSubjectId] = useState(exam ? exam.subjectId || '' : initialSubjectId);
  const [date, setDate] = useState(exam ? exam.date || '' : initialDate);
  const [error, setError] = useState('');
  const subjects = learning.subjects || [];

  const submit = (event) => {
    event.preventDefault();
    const message = validateFinalExamDate(date, today);
    if (message) {
      setError(message);
      return;
    }
    setError('');
    onSave({ subjectId, date });
  };

  return (
    <form className="dc-finalexam-form" onSubmit={submit} noValidate data-finalexam-form>
      <div className="dc-finalexam-form__head">
        <span className="icon-tile icon-tile--sm tone-violet" aria-hidden="true">
          <CalendarDays size={16} />
        </span>
        <div>
          <strong>{exam ? 'Prüfungsdatum ändern' : 'Abschlussprüfung eintragen'}</strong>
          <p>Trage Datum und Fach ein. Dayclear rechnet nur mit deinen Themen und Karten.</p>
        </div>
      </div>
      <div className="form-row">
        <div className="field">
          <label htmlFor="finalexam-subject">Fach</label>
          <select
            id="finalexam-subject"
            value={subjectId}
            onChange={(event) => {
              setSubjectId(event.target.value);
              setError('');
            }}
            data-finalexam-subject
          >
            <option value="">Alle Fächer</option>
            {subjects.map((subject) => (
              <option key={subject.id} value={subject.id}>
                {subject.name}
              </option>
            ))}
          </select>
        </div>
        <div className="field">
          <label htmlFor="finalexam-date">Prüfungsdatum</label>
          <input
            id="finalexam-date"
            type="date"
            min={today}
            value={date}
            onChange={(event) => {
              setDate(event.target.value);
              setError('');
            }}
            data-finalexam-date-input
          />
        </div>
      </div>
      {error ? (
        <p className="form-error" role="alert" data-finalexam-error>
          {error}
        </p>
      ) : null}
      <div className="dc-finalexam-form__actions">
        <button type="submit" className="btn btn--primary btn--sm" data-finalexam-save>
          {exam ? 'Datum speichern' : 'Abschlussprüfung eintragen'}
        </button>
        {onCancel ? (
          <button type="button" className="btn btn--ghost btn--sm" onClick={onCancel}>
            Abbrechen
          </button>
        ) : null}
      </div>
      {!subjects.length ? (
        <p className="dc-finalexam-form__note">
          Noch keine Fächer angelegt. Du kannst trotzdem „Alle Fächer“ wählen und später Themen
          und Karten im Lernbereich ergänzen.
        </p>
      ) : null}
    </form>
  );
}

/**
 * "Prüfungsmodus Abschlussprüfung": one calm place with exam date, countdown,
 * daily plan from existing topics/cards, a "Heute lernen" action and an honest
 * progress over the self-assessed topics. Only real stored data is used.
 */
export default function FinalExamView({
  state,
  today,
  mutate,
  navigate,
  selectedModules = [],
  onPracticeTopic,
  onPracticeCards,
}) {
  const overview = buildFinalExamOverview(state, today);
  const { learning, exam, pastExam, progress } = overview;
  const [editing, setEditing] = useState(false);
  const [savedNote, setSavedNote] = useState('');
  const [undoTopic, setUndoTopic] = useState(null);
  const action = nextFinalExamAction(overview);

  useEffect(() => {
    if (!undoTopic) return undefined;
    const timer = window.setTimeout(() => setUndoTopic(null), UNDO_MS);
    return () => window.clearTimeout(timer);
  }, [undoTopic]);

  const canOpenLearn = selectedModules.includes('learn');
  const canOpenCards = selectedModules.includes('cards');

  const saveExam = ({ subjectId, date }) => {
    const now = new Date().toISOString();
    const subjectName =
      (learning.subjects || []).find((subject) => subject.id === subjectId)?.name || '';
    if (exam) {
      const updated = updateFinalExamRecord(exam, { subjectId, subjectName, date, now });
      if (!updated) return;
      mutate((previous) => {
        const current = normalizeLearning(previous.learning);
        return {
          learning: {
            ...current,
            exams: current.exams.map((entry) => (entry.id === updated.id ? updated : entry)),
          },
        };
      });
      setSavedNote('Prüfungsdatum gespeichert.');
    } else {
      const record = buildFinalExamRecord({
        id: newId('exam'),
        subjectId,
        subjectName,
        date,
        now,
      });
      if (!record) return;
      mutate((previous) => {
        const current = normalizeLearning(previous.learning);
        return {
          learning: { ...current, exams: [...current.exams, record] },
        };
      });
      setSavedNote('Abschlussprüfung eingetragen.');
    }
    setEditing(false);
  };

  const startToday = () => {
    if (action.kind === 'topic') {
      if (onPracticeTopic) {
        onPracticeTopic({
          subjectId: action.subjectId,
          subjectName: action.subjectName,
          topic: action.topic.title,
        });
      } else if (canOpenLearn) {
        navigate('learn', 'subjects');
      }
      return;
    }
    if (action.kind === 'cards') {
      if (onPracticeCards) {
        onPracticeCards(action.cards, action.subjectName);
      } else if (canOpenCards) {
        navigate('cards');
      }
    }
  };

  const changeTopicStatus = (topic, nextStatus) => {
    const id = String(topic?.id || '');
    if (!id) return;
    const currentLearning = normalizeLearning(state.learning);
    const currentTopic = allTopics(currentLearning).find((entry) => entry.id === id);
    const previousStatus = normalizeTopicStatus(currentTopic?.status ?? topic.status);
    if (previousStatus === nextStatus) return;
    const now = new Date().toISOString();
    const check = setTopicStatusInLearning(currentLearning, id, nextStatus, { now });
    if (check.error) {
      setSavedNote(check.error);
      return;
    }
    mutate((previous) => {
      const current = normalizeLearning(previous.learning);
      const result = setTopicStatusInLearning(current, id, nextStatus, { now });
      if (result.error) return {};
      return { learning: result.learning };
    });
    setSavedNote(
      nextStatus === 'safe'
        ? `„${topic.title}“ als sicher abgehakt.`
        : `„${topic.title}“ auf „unsicher“ gesetzt.`,
    );
    setUndoTopic({
      topic: { id, title: topic.title },
      previousStatus,
      nextStatus,
    });
  };

  const undoTopicChange = () => {
    if (!undoTopic) return;
    const { topic, previousStatus } = undoTopic;
    const now = new Date().toISOString();
    const currentLearning = normalizeLearning(state.learning);
    const check = setTopicStatusInLearning(currentLearning, topic.id, previousStatus, { now });
    if (check.error) return;
    mutate((previous) => {
      const current = normalizeLearning(previous.learning);
      const result = setTopicStatusInLearning(current, topic.id, previousStatus, { now });
      if (result.error) return {};
      return { learning: result.learning };
    });
    setSavedNote(
      `„${topic.title}“ wieder auf „${TOPIC_STATUS_LABELS[normalizeTopicStatus(previousStatus)]}“ gesetzt.`,
    );
    setUndoTopic(null);
  };

  if (!exam) {
    return (
      <div className="view finalexam-view" data-finalexam-view>
        <section className="dc-finalexam-hero glass" aria-labelledby="finalexam-title">
          <span className="pill pill--accent">
            <Target size={13} aria-hidden="true" />
            Prüfungsmodus
          </span>
          <h2 id="finalexam-title">Abschlussprüfung</h2>
          <p className="dc-finalexam-lead">
            Ein klarer Ort für deine Abschlussprüfung: Datum, Tage bis dahin, Tagesplan und
            Fortschritt – nur aus deinen vorhandenen Themen und Karten; Prozente gerundet.
          </p>
          {pastExam ? (
            <p className="dc-finalexam-past" data-finalexam-past>
              Letzte Abschlussprüfung: {pastExam.title} am {formatShortDate(pastExam.date)}. Trage
              unten das nächste Datum ein.
            </p>
          ) : null}
          {savedNote ? (
            <p className="dc-finalexam-saved" role="status">
              <CheckCircle2 size={15} aria-hidden="true" />
              {savedNote}
            </p>
          ) : null}
        </section>
        <section className="card glass dc-finalexam-setup" aria-label="Prüfungsdatum eintragen">
          {editing ? (
            <ExamForm
              learning={learning}
              exam={null}
              today={today}
              onSave={saveExam}
              onCancel={() => setEditing(false)}
            />
          ) : (
            <>
              <div className="dc-finalexam-setup__copy">
                <span className="icon-tile tone-violet" aria-hidden="true">
                  <GraduationCap size={20} />
                </span>
                <div>
                  <strong>Noch kein Prüfungsdatum eingetragen.</strong>
                  <p>
                    Lege das Datum deiner Abschlussprüfung fest. Den Tagesplan baut Dayclear dann
                    aus deinen offenen Themen und fälligen Karten.
                  </p>
                </div>
              </div>
              <button
                type="button"
                className="btn btn--primary"
                onClick={() => setEditing(true)}
                data-finalexam-open-form
              >
                Prüfungsdatum eintragen
                <ArrowRight size={16} aria-hidden="true" />
              </button>
            </>
          )}
        </section>
        <ExamSimulation
          state={state}
          mutate={mutate}
          navigate={navigate}
          onPracticeTopic={onPracticeTopic}
          selectedModules={selectedModules}
        />
      </div>
    );
  }

  const openCount = (overview.openTopics || []).length;
  const overflowNotice = finalExamOverflowNotice(overview);
  const showUnscheduled = overview.daysLeft > 0 && overview.unscheduledTopics.length > 0;

  return (
    <div className="view finalexam-view" data-finalexam-view data-finalexam-date={exam.date}>
      <section className="dc-finalexam-hero glass" aria-labelledby="finalexam-title">
        <div className="dc-finalexam-hero__main">
          <span className="pill pill--accent">
            <Target size={13} aria-hidden="true" />
            Prüfungsmodus
          </span>
          <h2 id="finalexam-title">Abschlussprüfung</h2>
          <p className="dc-finalexam-subject" data-finalexam-subject-label>
            {overview.subjectName || 'Alle Fächer'}
            {exam.title &&
            exam.title !== 'Abschlussprüfung' &&
            exam.title !== `Abschlussprüfung ${overview.subjectName || ''}`.trim() ? (
              <>
                <span aria-hidden="true"> · </span>
                {exam.title}
              </>
            ) : null}
          </p>
          <p className="dc-finalexam-date">
            <CalendarDays size={16} aria-hidden="true" />
            <span>{formatLongDate(exam.date)}</span>
          </p>
          <div className="dc-finalexam-count" data-finalexam-countdown>
            {overview.daysLeft === 0 ? (
              <strong>Heute ist die Prüfung.</strong>
            ) : (
              <>
                <strong className="dc-finalexam-count__number">{overview.daysLeft}</strong>
                <span className="dc-finalexam-count__unit">
                  {overview.daysLeft === 1 ? 'Tag bis zur Prüfung' : 'Tage bis zur Prüfung'}
                </span>
              </>
            )}
          </div>
          <p className="dc-finalexam-when">{countdownText(overview.daysLeft)}</p>
        </div>
        <div className="dc-finalexam-hero__side">
          <div className="dc-finalexam-actions">
            <button
              type="button"
              className="btn btn--primary"
              onClick={startToday}
              disabled={action.kind === 'none'}
              data-finalexam-learn
            >
              <BookOpen size={17} aria-hidden="true" />
              Heute lernen
            </button>
            <button
              type="button"
              className="btn btn--soft"
              onClick={() => setEditing((value) => !value)}
              data-finalexam-edit
            >
              <Pencil size={15} aria-hidden="true" />
              {editing ? 'Schließen' : 'Prüfungsdatum ändern'}
            </button>
            <PrintButton
              kind="exam"
              state={state}
              today={today}
              label="Prüfungsplan drucken"
            />
          </div>
          <p className="dc-finalexam-today-hint" data-finalexam-today-hint>
            {finalExamTodayHint(overview, action)}
          </p>
          {savedNote ? (
            <p className="dc-finalexam-saved" role="status">
              <CheckCircle2 size={15} aria-hidden="true" />
              {savedNote}
            </p>
          ) : null}
        </div>
      </section>

      {editing ? (
        <section className="card glass dc-finalexam-edit">
          <ExamForm
            learning={learning}
            exam={exam}
            today={today}
            onSave={saveExam}
            onCancel={() => setEditing(false)}
          />
        </section>
      ) : null}

      <ExamSimulation
        state={state}
        mutate={mutate}
        navigate={navigate}
        onPracticeTopic={onPracticeTopic}
        selectedModules={selectedModules}
      />

      <div className="dc-finalexam-layout">
        <section className="card glass dc-finalexam-progress" aria-labelledby="finalexam-progress-title" data-finalexam-progress>
          <header className="dc-finalexam-cardhead">
            <span className="icon-tile icon-tile--sm tone-teal" aria-hidden="true">
              <CheckCircle2 size={16} />
            </span>
            <div>
              <h3 id="finalexam-progress-title">Fortschritt</h3>
              <p>Deine Einschätzung aus der Stoffliste; Prozent gerundet.</p>
            </div>
          </header>
          {progress.total > 0 ? (
            <>
              <div className="dc-finalexam-progress__numbers">
                <div>
                  <strong data-finalexam-safe>{progress.safe}</strong>
                  <span>{progress.safe === 1 ? 'Thema sicher' : 'Themen sicher'}</span>
                </div>
                <div>
                  <strong data-finalexam-open>{progress.open}</strong>
                  <span>{progress.open === 1 ? 'Thema offen' : 'Themen offen'}</span>
                </div>
              </div>
              <div
                className="dc-finalexam-progress__bar"
                role="img"
                aria-label={`${progress.safe} von ${progress.total} Themen sicher`}
              >
                <span className={`dc-w-${Math.max(0, Math.min(100, Math.round(Number(progress.percent) || 0)))}`} />
              </div>
              <p className="dc-finalexam-progress__line">
                {progress.safe} von {progress.total} Themen sicher · {progress.percent} % (gerundet)
              </p>
              <p className="dc-finalexam-progress__detail">
                {progress.unsure} unsicher · {progress.cannot} kann ich nicht
              </p>
            </>
          ) : (
            <p className="dc-finalexam-empty-line" data-finalexam-no-topics>
              Noch keine Themen für {overview.subjectName || 'deine Fächer'} angelegt. Trage sie im
              Lernbereich ein – dann rechnet Dayclear den Fortschritt aus.
            </p>
          )}
          <div className="dc-finalexam-cards-line">
            <Layers size={15} aria-hidden="true" />
            <span>
              {overview.cardsTotal > 0
                ? `${overview.cardsDueToday} heute fällig · ${overview.cardsTotal} ${overview.cardsTotal === 1 ? 'Karte' : 'Karten'}`
                : 'Noch keine Karten vorhanden'}
            </span>
          </div>
          {overview.openTopics?.length ? (
            <div className="dc-finalexam-topics" data-finalexam-open-topics>
              <div className="dc-finalexam-topics__head">
                <strong>Offene Themen ({overview.openTopics.length})</strong>
                <small>Zum Abhaken</small>
              </div>
              <ul className="dc-finalexam-checklist">
                {overview.openTopics.map((topic) => (
                  <li key={topic.id}>
                    <label className="dc-finalexam-check" htmlFor={`finalexam-open-${topic.id}`}>
                      <input
                        id={`finalexam-open-${topic.id}`}
                        type="checkbox"
                        checked={false}
                        onChange={() => changeTopicStatus(topic, 'safe')}
                        data-finalexam-topic={topic.id}
                      />
                      <span className="dc-finalexam-check__text">
                        <span>{topic.title}</span>
                        <small>{TOPIC_STATUS_LABELS[topic.status]}</small>
                      </span>
                    </label>
                  </li>
                ))}
              </ul>
              <p className="dc-finalexam-topics__hint">
                Abhaken heißt: Du kannst das Thema sicher. Es zählt dann zu „sicher“ und
                verschwindet aus der offenen Liste. Mit „Rückgängig“ nimmst du es zurück; unter
                „Sichere Themen“ kannst du es wieder auf „unsicher“ setzen.
              </p>
            </div>
          ) : null}
          {overview.safeTopics?.length ? (
            <div className="dc-finalexam-topics dc-finalexam-safe" data-finalexam-safe-list>
              <div className="dc-finalexam-topics__head">
                <strong>Sichere Themen ({overview.safeTopics.length})</strong>
                <small>Zum Zurücksetzen auf „unsicher“</small>
              </div>
              <ul className="dc-finalexam-safe-list">
                {overview.safeTopics.map((topic) => (
                  <li key={topic.id}>
                    <span className="dc-finalexam-safe__title">
                      <span>{topic.title}</span>
                      <small>{TOPIC_STATUS_LABELS.safe}</small>
                    </span>
                    <button
                      type="button"
                      className="btn btn--ghost btn--sm dc-finalexam-unsure-btn"
                      onClick={() => changeTopicStatus(topic, 'unsure')}
                      data-finalexam-mark-unsure={topic.id}
                      aria-label={`${topic.title} wieder auf unsicher setzen`}
                    >
                      Auf unsicher setzen
                    </button>
                  </li>
                ))}
              </ul>
              <p className="dc-finalexam-topics__hint">
                Diese Themen zählen zu „sicher“. Mit „Auf unsicher setzen“ kommen sie zurück in
                die offene Liste und in den Tagesplan.
              </p>
            </div>
          ) : null}
        </section>

        <section className="card glass dc-finalexam-plan" aria-labelledby="finalexam-plan-title" data-finalexam-plan>
          <header className="dc-finalexam-cardhead">
            <span className="icon-tile icon-tile--sm tone-blue" aria-hidden="true">
              <CalendarDays size={16} />
            </span>
            <div>
              <h3 id="finalexam-plan-title">Dein Tagesplan bis zur Prüfung</h3>
              <p>Aus deinen offenen Themen und den aktuell fälligen Karten.</p>
            </div>
          </header>

          {progress.total === 0 && overview.cardsTotal === 0 ? (
            <div className="dc-finalexam-empty" data-finalexam-empty>
              <CircleDot size={20} aria-hidden="true" />
              <div>
                <strong>Noch keine Themen oder Karten.</strong>
                <p>
                  Lege zuerst Fächer und Themen an oder erstelle Karteikarten. Danach füllt sich
                  dein Tagesplan automatisch – ohne erfundene Inhalte.
                </p>
                <div className="dc-finalexam-empty__actions">
                  {canOpenLearn ? (
                    <button
                      type="button"
                      className="btn btn--soft btn--sm"
                      onClick={() => navigate('learn', 'subjects')}
                    >
                      Zu den Fächern
                    </button>
                  ) : null}
                  {canOpenCards ? (
                    <button
                      type="button"
                      className="btn btn--soft btn--sm"
                      onClick={() => navigate('cards')}
                    >
                      Zu den Karten
                    </button>
                  ) : null}
                </div>
              </div>
            </div>
          ) : (
            <>
              {overview.daysLeft === 0 && openCount > 0 ? (
                <p className="dc-finalexam-plan__note" data-finalexam-exam-today-note>
                  Die Prüfung ist heute. Offene Themen ({openCount}) werden nicht mehr eingeplant;
                  nutze den Tag nur für fällige Karten oder eine kurze Wiederholung.
                </p>
              ) : null}
              {overflowNotice ? (
                <p className="dc-finalexam-plan__warning" role="status" data-finalexam-overflow>
                  <TriangleAlert size={16} aria-hidden="true" />
                  <span>{overflowNotice}</span>
                </p>
              ) : null}
              <ol className="dc-finalexam-days">
                {overview.days.map((day) => {
                  const isToday = day.isToday;
                  const isEmptyDay = !day.isExamDay && day.topics.length === 0 && day.cardsDue === 0;
                  return (
                    <li
                      key={day.date}
                      className={`dc-finalexam-day${isToday ? ' is-today' : ''}${day.isExamDay ? ' is-exam' : ''}${isEmptyDay ? ' is-puffer' : ''}`}
                      data-finalexam-day={day.date}
                      data-finalexam-day-today={isToday ? 'true' : undefined}
                      data-finalexam-day-exam={day.isExamDay ? 'true' : undefined}
                    >
                      <div className="dc-finalexam-day__date">
                        <strong>{isToday ? 'Heute' : day.isExamDay && day.date === today ? 'Heute' : formatWeekdayDate(day.date)}</strong>
                        <small>{formatShortDate(day.date)}</small>
                      </div>
                      <div className="dc-finalexam-day__body">
                        {day.isExamDay ? (
                          <>
                            <span className="dc-finalexam-badge is-exam">Prüfungstag</span>
                            <p className="dc-finalexam-day__exam">
                              {isToday ? 'Heute ist die Prüfung.' : 'Prüfung – keine neuen Themen.'}
                            </p>
                          </>
                        ) : (
                          <>
                            {isToday ? <span className="dc-finalexam-badge">Heute</span> : null}
                            {day.topics.length > 0 ? (
                              <ul className="dc-finalexam-day__topics">
                                {day.topics.map((topic) => (
                                  <li key={topic.id}>
                                    <label
                                      className="dc-finalexam-plan-check"
                                      htmlFor={`finalexam-day-${day.date}-${topic.id}`}
                                    >
                                      <input
                                        id={`finalexam-day-${day.date}-${topic.id}`}
                                        type="checkbox"
                                        checked={false}
                                        onChange={() => changeTopicStatus(topic, 'safe')}
                                        data-finalexam-plan-topic={topic.id}
                                        aria-label={`${topic.title} als sicher abhaken`}
                                      />
                                      <span className="dc-finalexam-topic-chip">
                                        {topic.title}
                                        <small>{TOPIC_STATUS_LABELS[topic.status]}</small>
                                      </span>
                                    </label>
                                  </li>
                                ))}
                              </ul>
                            ) : null}
                            {day.cardsDue > 0 ? (
                              <p className="dc-finalexam-day__cards">
                                <Layers size={14} aria-hidden="true" />
                                {day.cardsDue} {day.cardsDue === 1 ? 'fällige Karte' : 'fällige Karten'} wiederholen
                              </p>
                            ) : null}
                            {isEmptyDay ? (
                              <p className="dc-finalexam-day__puffer">
                                Wiederholung: sichere Themen auffrischen oder fällige Karten üben.
                              </p>
                            ) : null}
                          </>
                        )}
                        {day.isExamDay && day.cardsDue > 0 ? (
                          <p className="dc-finalexam-day__cards">
                            <Layers size={14} aria-hidden="true" />
                            {day.cardsDue} {day.cardsDue === 1 ? 'fällige Karte' : 'fällige Karten'} vor der Prüfung
                          </p>
                        ) : null}
                      </div>
                    </li>
                  );
                })}
              </ol>
              {showUnscheduled ? (
                <div className="dc-finalexam-extra" data-finalexam-unscheduled>
                  <strong>
                    Nicht im Tagesplan ({overview.unscheduledTopics.length})
                  </strong>
                  <p>
                    Für diese offenen Themen ist kein eigener Tag mehr frei. Hake sie ab, wenn du
                    sie sicher kannst.
                  </p>
                  <ul className="dc-finalexam-checklist">
                    {overview.unscheduledTopics.map((topic) => (
                      <li key={topic.id}>
                        <label className="dc-finalexam-check" htmlFor={`finalexam-extra-${topic.id}`}>
                          <input
                            id={`finalexam-extra-${topic.id}`}
                            type="checkbox"
                            checked={false}
                            onChange={() => changeTopicStatus(topic, 'safe')}
                            data-finalexam-extra-topic={topic.id}
                          />
                          <span className="dc-finalexam-check__text">
                            <span>{topic.title}</span>
                            <small>{TOPIC_STATUS_LABELS[topic.status]}</small>
                          </span>
                        </label>
                      </li>
                    ))}
                  </ul>
                </div>
              ) : null}
            </>
          )}
        </section>
      </div>

      {undoTopic && typeof document !== 'undefined'
        ? createPortal(
            <div
              className="dc-undo-toast glass"
              role="status"
              aria-live="polite"
              data-undo-toast="finalexam"
            >
              <span className="dc-undo-toast__icon" aria-hidden="true">
                <CheckCircle2 size={15} />
              </span>
              <p className="dc-undo-toast__text">
                „{undoTopic.topic.title}“{' '}
                {undoTopic.nextStatus === 'safe'
                  ? 'als sicher abgehakt.'
                  : 'auf „unsicher“ gesetzt.'}
              </p>
              <button
                type="button"
                className="btn btn--soft btn--sm"
                onClick={undoTopicChange}
                data-undo-action
              >
                Rückgängig
              </button>
              <button
                type="button"
                className="icon-btn icon-btn--quiet"
                onClick={() => setUndoTopic(null)}
                aria-label="Hinweis schließen"
                title="Schließen"
              >
                ×
              </button>
            </div>,
            document.body,
          )
        : null}
    </div>
  );
}
