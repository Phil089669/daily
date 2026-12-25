import './css/lazy.css';
import { useState } from 'react';
import {
  ArrowLeft,
  ArrowRight,
  BookOpen,
  CalendarDays,
  CheckCircle2,
  Clock,
  GraduationCap,
  Info,
  Pencil,
} from 'lucide-react';
import { addDays, dayDiff } from '../../src/lib/dates.js';
import { normalizeLearning } from '../../src/lib/learning.js';
import { normalizePlanTopics } from '../../src/lib/study.js';
import {
  STUDY_PLAN_NO_TIMETABLE_NOTE,
  STUDY_PLAN_TIMETABLE_NOTE,
  buildStudyPlanEntries,
  collectTopicOptions,
  hasStudyTimetable,
  formatPlanDate,
  planEntryLabel,
  proposeTopicSelection,
  rankTopicOptions,
  saveStudyPlanDraft,
  setStudyPlanSkipDate,
  studyPlanCalendar,
  studyPlanReviewShortfallMessage,
  studyPlanShortfallMessage,
  todayStudyTasks,
  weakTopicsForPlan,
} from './studyPlan.js';
import {
  buildReadinessReport,
  readinessForSubject,
} from './readiness.js';
import ExamPathView from './ExamPathView.jsx';

export const EXAM_PATH_OPEN_FLAG = 'dayclear.openExamPath.v1';

const STEP_LABELS = ['Fächer & Prüfungsdatum', 'Themen', 'Plan prüfen'];
const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;

function nextExamDateForSubject(learning, subjectId, today) {
  const upcoming = (learning.exams || [])
    .filter((exam) => exam.subjectId === subjectId && exam.date > today)
    .sort((a, b) => a.date.localeCompare(b.date));
  return upcoming[0]?.date || '';
}

function buildWizardRows(state, today) {
  const learning = normalizeLearning(state?.learning);
  const plans = learning.plans || [];
  const planBySubject = new Map();
  for (const plan of plans) {
    if (plan.subjectId && !planBySubject.has(plan.subjectId)) {
      planBySubject.set(plan.subjectId, plan);
    }
  }
  return (learning.subjects || []).map((subject) => {
    const plan = planBySubject.get(subject.id) || null;
    const upcoming = nextExamDateForSubject(learning, subject.id, today);
    if (plan) {
      return {
        subjectId: subject.id,
        selected: true,
        examDate: plan.examDate,
        topics: [...(plan.topics || [])],
      };
    }
    return {
      subjectId: subject.id,
      selected: Boolean(upcoming),
      examDate: upcoming,
      topics: null,
    };
  });
}

function selectedTopicsFor(row, options) {
  if (Array.isArray(row.topics)) return row.topics;
  return options.map((option) => option.name);
}

function weakNamesFor(options) {
  return (options || []).filter((option) => option.weak).map((option) => option.name);
}

export default function StudyPlanView({
  state,
  mutate,
  today,
  onNavigate,
  onPractice,
  onOpenExam,
  requestConfirm,
}) {
  const learning = normalizeLearning(state?.learning);
  const subjects = learning.subjects || [];
  const plans = [...(learning.plans || [])].sort((a, b) => a.examDate.localeCompare(b.examDate));
  const [mode, setMode] = useState(() => (plans.length ? 'overview' : 'setup'));
  const [pathOpen, setPathOpen] = useState(() => {
    try {
      if (window.sessionStorage.getItem(EXAM_PATH_OPEN_FLAG) === '1') {
        window.sessionStorage.removeItem(EXAM_PATH_OPEN_FLAG);
        return true;
      }
    } catch {
      // Storage can be blocked; the normal plan still opens.
    }
    return false;
  });
  const [step, setStep] = useState(1);
  const [rows, setRows] = useState(() => buildWizardRows(state, today));
  const [error, setError] = useState('');
  const [savedNotice, setSavedNotice] = useState('');

  const subjectById = new Map(subjects.map((subject) => [subject.id, subject]));
  const timetableReady = hasStudyTimetable(state);
  const planBySubject = new Map();
  for (const plan of plans) {
    if (plan.subjectId && !planBySubject.has(plan.subjectId)) planBySubject.set(plan.subjectId, plan);
  }
  const existingSkipDatesFor = (subjectId) => {
    const plan = planBySubject.get(subjectId);
    return (plan?.skipDates || []).filter((date) => date >= today);
  };

  const beginWizard = () => {
    setRows(buildWizardRows(state, today));
    setStep(1);
    setMode('setup');
    setError('');
    setSavedNotice('');
    window.scrollTo({ top: 0, behavior: 'auto' });
  };

  const updateRow = (subjectId, patch) => {
    setRows((previous) =>
      previous.map((row) => (row.subjectId === subjectId ? { ...row, ...patch } : row)),
    );
  };

  const toggleSubject = (subjectId, checked) => {
    setRows((previous) =>
      previous.map((row) => {
        if (row.subjectId !== subjectId) return row;
        if (checked && !row.examDate) {
          const fallback = nextExamDateForSubject(learning, subjectId, today);
          return { ...row, selected: true, examDate: fallback || row.examDate };
        }
        return { ...row, selected: checked };
      }),
    );
  };

  const activeRows = rows.filter(
    (row) => row.selected && DATE_RE.test(row.examDate || '') && row.examDate > today,
  );

  const optionsForRow = (row) => collectTopicOptions(state, row.subjectId);

  const toggleTopic = (subjectId, optionName, checked) => {
    const options = collectTopicOptions(state, subjectId);
    setRows((previous) =>
      previous.map((row) => {
        if (row.subjectId !== subjectId) return row;
        const current = selectedTopicsFor(row, options);
        const next = new Set(current);
        if (checked) next.add(optionName);
        else next.delete(optionName);
        const ordered = options.map((option) => option.name).filter((name) => next.has(name));
        const extras = current.filter(
          (name) => next.has(name) && !options.some((option) => option.name === name),
        );
        return { ...row, topics: [...ordered, ...extras] };
      }),
    );
  };

  const selectAllTopics = (subjectId, select) => {
    const options = collectTopicOptions(state, subjectId);
    updateRow(subjectId, { topics: select ? options.map((option) => option.name) : [] });
  };

  const goToTopicsStep = () => {
    setError('');
    if (!activeRows.length) {
      setError('Wähle mindestens ein Fach und trage ein Prüfungsdatum nach heute ein.');
      return;
    }
    const invalid = rows.find(
      (row) =>
        row.selected &&
        (!DATE_RE.test(row.examDate || '') || row.examDate <= today),
    );
    if (invalid) {
      setError(
        `Bitte trage für „${subjectById.get(invalid.subjectId)?.name || 'Fach'}“ ein gültiges Prüfungsdatum nach heute ein.`,
      );
      return;
    }
    setStep(2);
    window.scrollTo({ top: 0, behavior: 'auto' });
  };

  const goToPreviewStep = () => {
    setError('');
    for (const row of activeRows) {
      const options = optionsForRow(row);
      const selected = normalizePlanTopics(selectedTopicsFor(row, options));
      if (!selected.length) {
        setError(
          `Wähle für „${subjectById.get(row.subjectId)?.name || 'Fach'}“ mindestens ein Thema aus.`,
        );
        return;
      }
      if (row.topics === null) updateRow(row.subjectId, { topics: options.map((option) => option.name) });
    }
    setStep(3);
    window.scrollTo({ top: 0, behavior: 'auto' });
  };

  const savePlan = () => {
    setError('');
    const draft = activeRows
      .map((row) => {
        const options = optionsForRow(row);
        const topics = normalizePlanTopics(
          row.topics === null ? options.map((option) => option.name) : row.topics,
        );
        return { subjectId: row.subjectId, examDate: row.examDate, topics };
      })
      .filter((row) => row.topics.length);
    if (!draft.length) {
      setError('Bitte wähle mindestens ein Fach mit Datum und einem Thema aus.');
      return;
    }
    mutate((previous) => saveStudyPlanDraft({ state: previous, draft, today }));
    setMode('overview');
    setStep(1);
    setSavedNotice('Lernplan gespeichert.');
    window.scrollTo({ top: 0, behavior: 'auto' });
  };

  const skipTodayForPlan = (planId, skip) => {
    const apply = () =>
      mutate((previous) =>
        setStudyPlanSkipDate({ state: previous, planId, date: today, skip, today }),
      );
    if (!skip) {
      apply();
      return;
    }
    if (typeof requestConfirm === 'function') {
      requestConfirm({
        title: 'Heute ausfallen lassen?',
        message:
          'Die offenen Aufgaben für heute rücken nach hinten. Nichts wird doppelt geplant.',
        confirmLabel: 'Tag ausfallen lassen',
        onConfirm: apply,
      });
    } else if (typeof window !== 'undefined' && typeof window.confirm === 'function') {
      if (window.confirm('Heute ausfallen lassen? Die offenen Aufgaben rücken nach hinten.')) {
        apply();
      }
    } else {
      apply();
    }
  };

  const todaySummary = todayStudyTasks(state, today);
  const readinessReport = buildReadinessReport(state, today);

  if (pathOpen) {
    return (
      <ExamPathView
        state={state}
        today={today}
        onNavigate={onNavigate}
        onPractice={onPractice}
        onOpenExam={onOpenExam}
        onBack={() => setPathOpen(false)}
      />
    );
  }

  return (
    <div className="view dc-plan-view" data-study-plan-view>
      <div className="dc-plan__top">
        <div>
          <span className="pill">
            <CalendarDays size={13} aria-hidden="true" />
            Lernplan
          </span>
          <h1 className="dc-plan__title">Lernplan bis zur Prüfung</h1>
          <p className="learn-quiet">
            Rückwärts vom Prüfungsdatum geplant, nur mit Themen aus deinen Fächern, Materialien,
            Themenpaketen und bisherigen Ergebnissen. Ruhig und ehrlich, auch wenn nicht alles
            hineinpasst.
          </p>
        </div>
        <div className="dc-plan__top-actions">
          <button
            type="button"
            className="btn btn--ghost btn--sm"
            onClick={() => onNavigate?.('today')}
          >
            <ArrowLeft size={15} aria-hidden="true" />
            Startseite
          </button>
          <button
            type="button"
            className="btn btn--soft btn--sm"
            onClick={() => {
              window.scrollTo({ top: 0, behavior: 'auto' });
              setPathOpen(true);
            }}
            data-open-exam-path
          >
            <CalendarDays size={15} aria-hidden="true" />
            Lernweg je Klausur
          </button>
          {mode === 'overview' && plans.length ? (
            <button type="button" className="btn btn--soft btn--sm" onClick={beginWizard}>
              <Pencil size={15} aria-hidden="true" />
              Plan ändern
            </button>
          ) : null}
        </div>
      </div>

      <p
        className={`dc-plan-timetable-note${timetableReady ? '' : ' is-muted'}`}
        data-plan-timetable-note
        data-plan-timetable={timetableReady ? 'yes' : 'no'}
      >
        {timetableReady ? STUDY_PLAN_TIMETABLE_NOTE : STUDY_PLAN_NO_TIMETABLE_NOTE}
      </p>

      {savedNotice ? (
        <p className="learn-feedback" role="status">
          {savedNotice}
        </p>
      ) : null}

      {subjects.length === 0 ? (
        <section className="glass panel-pad dc-plan-empty">
          <h2>Noch kein Fach</h2>
          <p className="learn-quiet">
            Der Lernplan braucht mindestens ein Fach. Lege im Lernbereich ein Fach an; Themen
            kommen danach aus Themenpaketen, Materialien oder deinen bisherigen Ergebnissen.
          </p>
          <button
            type="button"
            className="btn btn--primary btn--sm"
            onClick={() => onNavigate?.('learn', 'subjects')}
          >
            Zu den Fächern
          </button>
        </section>
      ) : mode === 'setup' ? (
        <>
          <ol className="dc-plan-steps" aria-label="Einrichtung in 3 Schritten">
            {STEP_LABELS.map((label, index) => {
              const number = index + 1;
              return (
                <li
                  key={label}
                  className={`dc-plan-step${step === number ? ' is-active' : ''}${
                    step > number ? ' is-done' : ''
                  }`}
                  aria-current={step === number ? 'step' : undefined}
                >
                  <span className="dc-plan-step__num">
                    {step > number ? <CheckCircle2 size={14} aria-hidden="true" /> : number}
                  </span>
                  <span>{label}</span>
                </li>
              );
            })}
          </ol>

          {error ? (
            <p className="form-error" role="alert">
              {error}
            </p>
          ) : null}

          {step === 1 ? (
            <section className="glass panel-pad dc-plan-stepcard" aria-labelledby="dc-plan-step1-title">
              <h2 id="dc-plan-step1-title">1. Fächer und Prüfungsdatum</h2>
              <p className="learn-quiet">
                Wähle ein oder mehrere Fächer und trage je Fach das Prüfungsdatum ein. Die App
                rechnet rückwärts und lässt den Tag vor der Prüfung als Ruhetag frei.
              </p>
              <div className="dc-plan-subjects">
                {rows.map((row) => {
                  const subject = subjectById.get(row.subjectId);
                  if (!subject) return null;
                  return (
                    <div
                      key={row.subjectId}
                      className={`dc-plan-subject${row.selected ? ' is-selected' : ''}`}
                    >
                      <label className="dc-plan-subject__check">
                        <input
                          type="checkbox"
                          checked={row.selected}
                          onChange={(event) => toggleSubject(row.subjectId, event.target.checked)}
                          data-plan-subject={subject.name}
                        />
                        <span>
                          <strong>{subject.name}</strong>
                          <small>
                            {row.examDate
                              ? `Prüfung am ${formatPlanDate(row.examDate)}`
                              : 'Noch kein Prüfungsdatum eingetragen'}
                          </small>
                        </span>
                      </label>
                      <div className="field dc-plan-subject__date">
                        <label htmlFor={`dc-plan-date-${subject.id}`}>Prüfungsdatum</label>
                        <input
                          id={`dc-plan-date-${subject.id}`}
                          type="date"
                          min={addDays(today, 1)}
                          value={row.examDate}
                          onChange={(event) =>
                            updateRow(row.subjectId, { examDate: event.target.value })
                          }
                          disabled={!row.selected}
                          data-plan-date={subject.name}
                        />
                      </div>
                    </div>
                  );
                })}
              </div>
              <div className="dc-plan-actions">
                <button
                  type="button"
                  className="btn btn--ghost"
                  onClick={() => (plans.length ? setMode('overview') : onNavigate?.('today'))}
                >
                  Abbrechen
                </button>
                <button
                  type="button"
                  className="btn btn--primary"
                  onClick={goToTopicsStep}
                  data-plan-next
                >
                  Weiter zu den Themen
                  <ArrowRight size={16} aria-hidden="true" />
                </button>
              </div>
            </section>
          ) : null}

          {step === 2 ? (
            <section className="glass panel-pad dc-plan-stepcard" aria-labelledby="dc-plan-step2-title">
              <h2 id="dc-plan-step2-title">2. Themen prüfen</h2>
              <p className="learn-quiet">
                Diese Themen liegen schon in der App: aus Themenpaketen, Materialien, Lernzetteln
                und bisherigen Ergebnissen. Nichts wird dazuerfunden.
              </p>
              <div className="dc-plan-topics">
                {activeRows.map((row) => {
                  const subject = subjectById.get(row.subjectId);
                  const options = optionsForRow(row);
                  const ranked = rankTopicOptions(options);
                  const selected = selectedTopicsFor(row, options);
                  const selectedSet = new Set(selected);
                  const weakNames = weakNamesFor(options);
                  const preview = buildStudyPlanEntries({
                    planId: planBySubject.get(row.subjectId)?.id || 'preview',
                    subjectId: row.subjectId,
                    examId: planBySubject.get(row.subjectId)?.examId || '',
                    examDate: row.examDate,
                    today,
                    topics: selected,
                    skipDates: existingSkipDatesFor(row.subjectId),
                    weakTopics: weakNames,
                    state,
                  });
                  const message = studyPlanShortfallMessage(preview);
                  const proposal = proposeTopicSelection(options, preview.fitCount);
                  return (
                    <article key={row.subjectId} className="dc-plan-subjectcard">
                      <header className="dc-plan-subjectcard__head">
                        <div>
                          <h3>{subject?.name || 'Fach'}</h3>
                          <p className="learn-quiet">
                            Prüfung am {formatPlanDate(row.examDate)} · {selected.length} von{' '}
                            {options.length} Themen ausgewählt
                          </p>
                        </div>
                        <div className="dc-plan-subjectcard__select">
                          <button
                            type="button"
                            className="text-link"
                            onClick={() => selectAllTopics(row.subjectId, true)}
                          >
                            Alle
                          </button>
                          <button
                            type="button"
                            className="text-link"
                            onClick={() => selectAllTopics(row.subjectId, false)}
                          >
                            Keine
                          </button>
                        </div>
                      </header>

                      {message ? (
                        <div className="dc-plan-note dc-plan-note--warn" role="status">
                          <strong>{message}</strong>
                          {proposal.length ? (
                            <>
                              <p>
                                Vorschlag aus deinen bisherigen Ergebnissen (Prozente gerundet), schwache Themen
                                zuerst:
                              </p>
                              <ul className="dc-plan-proposal">
                                {proposal.map((option) => (
                                  <li key={option.name}>
                                    <span>{option.name}</span>
                                    <small>{option.reason}</small>
                                  </li>
                                ))}
                              </ul>
                              <button
                                type="button"
                                className="btn btn--soft btn--sm"
                                onClick={() =>
                                  updateRow(row.subjectId, {
                                    topics: proposal.map((option) => option.name),
                                  })
                                }
                                data-plan-take-proposal
                              >
                                Die {proposal.length} wichtigsten übernehmen
                              </button>
                            </>
                          ) : null}
                        </div>
                      ) : (
                        <p className="dc-plan-okline">
                          {selected.length === 0
                            ? 'Wähle mindestens ein Thema aus.'
                            : preview.learningDays.length > 0
                              ? `${preview.learningDays.length} Lerntage vor der Prüfung, davon ${preview.weekendLearningDays} am Wochenende. Alle ausgewählten Themen haben Platz.${
                                  weakNames.length
                                    ? ' Schwache Themen bekommen eine Extra-Wiederholung.'
                                    : ''
                                }`
                              : 'Vor der Prüfung bleibt kein Lerntag für neue Themen.'}
                        </p>
                      )}

                      <div className="dc-plan-topic-list" role="group" aria-label={`Themen ${subject?.name || ''}`}>
                        {ranked.map((option) => (
                          <label
                            key={option.name}
                            className={`dc-plan-topic${selectedSet.has(option.name) ? ' is-selected' : ''}`}
                          >
                            <input
                              type="checkbox"
                              checked={selectedSet.has(option.name)}
                              onChange={(event) =>
                                toggleTopic(row.subjectId, option.name, event.target.checked)
                              }
                            />
                            <span className="dc-plan-topic__copy">
                              <strong>{option.name}</strong>
                              <small>
                                {option.sourceLabel}
                                {option.weak ? ` · ${option.reason}` : ''}
                              </small>
                            </span>
                            {option.weak ? (
                              <span className="learn-pill dc-plan-badge-weak">
                                schwach{option.percent !== null ? ` · ${option.percent} % (gerundet)` : ''}
                              </span>
                            ) : null}
                          </label>
                        ))}
                      </div>
                    </article>
                  );
                })}
              </div>
              <div className="dc-plan-actions">
                <button type="button" className="btn btn--ghost" onClick={() => setStep(1)}>
                  <ArrowLeft size={16} aria-hidden="true" />
                  Zurück
                </button>
                <button
                  type="button"
                  className="btn btn--primary"
                  onClick={goToPreviewStep}
                  data-plan-next
                >
                  Weiter zum Plan
                  <ArrowRight size={16} aria-hidden="true" />
                </button>
              </div>
            </section>
          ) : null}

          {step === 3 ? (
            <section className="glass panel-pad dc-plan-stepcard" aria-labelledby="dc-plan-step3-title">
              <h2 id="dc-plan-step3-title">3. Plan prüfen</h2>
              <p className="learn-quiet">
                So sieht die Einteilung aus. Du kannst jederzeit zurückgehen und etwas ändern;
                gespeichert wird erst mit „Plan speichern“.
              </p>
              <div className="dc-plan-previews">
                {activeRows.map((row) => {
                  const subject = subjectById.get(row.subjectId);
                  const options = optionsForRow(row);
                  const selected = normalizePlanTopics(selectedTopicsFor(row, options));
                  const weakNames = weakNamesFor(options);
                  const result = buildStudyPlanEntries({
                    planId: planBySubject.get(row.subjectId)?.id || 'preview',
                    subjectId: row.subjectId,
                    examId: planBySubject.get(row.subjectId)?.examId || '',
                    examDate: row.examDate,
                    today,
                    topics: selected,
                    skipDates: existingSkipDatesFor(row.subjectId),
                    weakTopics: weakNames,
                    state,
                  });
                  const message = studyPlanShortfallMessage(result);
                  const reviewMessage = studyPlanReviewShortfallMessage(result);
                  const calendar = studyPlanCalendar(
                    {
                      subjectId: row.subjectId,
                      examId: planBySubject.get(row.subjectId)?.examId || '',
                      examDate: row.examDate,
                      skipDates: existingSkipDatesFor(row.subjectId),
                      pauseDates: result.pauseDates,
                      entries: result.entries,
                    },
                    today,
                    { state, subjectName: subject?.name || '' },
                  );
                  const visibleDays = calendar.filter(
                    (day) => day.entries.length || day.rest || day.skipped,
                  );
                  return (
                    <article key={row.subjectId} className="dc-plan-subjectcard">
                      <header className="dc-plan-subjectcard__head">
                        <div>
                          <h3>{subject?.name || 'Fach'}</h3>
                          <p className="learn-quiet">
                            Prüfung am {formatPlanDate(row.examDate)} · {selected.length}{' '}
                            {selected.length === 1 ? 'Thema' : 'Themen'} ·{' '}
                            {result.learningDays.length} Lerntage
                            {result.restDate
                              ? ` · Ruhetag am ${formatPlanDate(result.restDate)}`
                              : ''}
                          </p>
                        </div>
                      </header>
                      {message ? (
                        <div className="dc-plan-note dc-plan-note--warn" role="status">
                          <strong>{message}</strong>
                        </div>
                      ) : null}
                      {reviewMessage ? (
                        <p className="dc-plan-review-note">{reviewMessage}</p>
                      ) : null}
                      {result.weakTopics.length ? (
                        <p className="learn-quiet">
                          Mehr Zeit für schwache Themen: {result.weakTopics.join(', ')} bekommt
                          eine Extra-Wiederholung.
                        </p>
                      ) : null}
                      <ol className="dc-plan-preview-days">
                        {visibleDays.map((day) => (
                          <li key={day.date} className="dc-plan-preview-day">
                            <div className="dc-plan-day__head">
                              <strong>{formatPlanDate(day.date)}</strong>
                              <span className="dc-plan-day__badges">
                                {day.weekend && !day.rest ? (
                                  <span className="learn-pill">Wochenende · mehr Zeit</span>
                                ) : null}
                                {day.rest ? (
                                  <span className="learn-pill">Ruhetag · Wiederholung</span>
                                ) : null}
                                {day.skipped ? <span className="learn-pill">Ausgefallen</span> : null}
                              </span>
                            </div>
                            {day.reason ? (
                              <p className="dc-plan-day__reason" data-plan-day-reason>
                                {day.reason}
                              </p>
                            ) : null}
                            {day.rest ? (
                              <p className="dc-plan-day__note">
                                Wiederholung ohne neue Themen.
                              </p>
                            ) : null}
                            {day.skipped ? (
                              <p className="dc-plan-day__note">
                                Tag ausgefallen. Der Rest rutscht nach hinten, nichts wird doppelt
                                geplant.
                              </p>
                            ) : null}
                            {day.entries.length ? (
                              <ul className="dc-plan-day__entries">
                                {day.entries.map((entry) => (
                                  <li key={entry.id}>
                                    <span className="learn-pill">{planEntryLabel(entry)}</span>
                                    <span>{entry.kind === 'final' ? 'Alle Themen' : entry.topic}</span>
                                    <span className="dc-plan-day__minutes">{entry.minutes} Min.</span>
                                  </li>
                                ))}
                              </ul>
                            ) : null}
                          </li>
                        ))}
                      </ol>
                    </article>
                  );
                })}
              </div>
              <div className="dc-plan-actions">
                <button type="button" className="btn btn--ghost" onClick={() => setStep(2)}>
                  <ArrowLeft size={16} aria-hidden="true" />
                  Zurück
                </button>
                <button
                  type="button"
                  className="btn btn--primary"
                  onClick={savePlan}
                  data-plan-save
                >
                  Plan speichern
                </button>
              </div>
            </section>
          ) : null}
        </>
      ) : (
        <>
          {plans.length === 0 ? (
            <section className="glass panel-pad dc-plan-empty">
              <h2>Noch kein Lernplan</h2>
              <p className="learn-quiet">
                In drei Schritten planst du deine Prüfung rückwärts: Fach und Datum wählen,
                vorhandene Themen prüfen, Plan speichern. Du kannst den Plan später jederzeit
                ändern.
              </p>
              <button type="button" className="btn btn--primary" onClick={beginWizard}>
                Lernplan einrichten
              </button>
            </section>
          ) : (
            <div className="dc-plan-overview">
              {plans.map((plan) => {
                const subject = subjectById.get(plan.subjectId);
                const planTasks = (state.tasks || []).filter((task) => task.planId === plan.id);
                const taskByEntry = new Map(planTasks.map((task) => [task.planEntryId, task]));
                const doneEntries = (plan.entries || []).filter(
                  (entry) => taskByEntry.get(entry.id)?.done === true,
                );
                const weak = weakTopicsForPlan(state, plan);
                const weakNames = weak.map((item) => item.topic);
                const planReadiness = readinessForSubject(readinessReport, plan.subjectId);
                const active = plan.examDate >= today;
                const result = active
                  ? buildStudyPlanEntries({
                      planId: plan.id,
                      subjectId: plan.subjectId,
                      examId: plan.examId || '',
                      examDate: plan.examDate,
                      today,
                      topics: plan.topics,
                      skipDates: plan.skipDates,
                      weakTopics: weakNames,
                      completedEntries: doneEntries,
                      state,
                    })
                  : null;
                const message = result ? studyPlanShortfallMessage(result) : '';
                const reviewMessage = result ? studyPlanReviewShortfallMessage(result) : '';
                const todayEntries = todaySummary.allTasks.filter(
                  (task) => task.planId === plan.id,
                );
                const todaySkipped = (plan.skipDates || []).includes(today);
                const daysLeft = dayDiff(plan.examDate, today);
                const calendar = active
                  ? studyPlanCalendar(plan, today, { state, subjectName: subject?.name || '' })
                  : [];
                const visibleDays = calendar.filter(
                  (day) =>
                    day.entries.length ||
                    day.rest ||
                    day.skipped ||
                    day.date === today,
                );
                return (
                  <article key={plan.id} className="glass panel-pad dc-plan-card">
                    <header className="dc-plan-card__head">
                      <div>
                        <span className="pill">
                          {active
                            ? daysLeft === 0
                              ? 'Prüfung heute'
                              : daysLeft === 1
                                ? 'Morgen'
                                : `Noch ${daysLeft} Tage`
                            : 'Vorbei'}
                        </span>
                        <h2>{subject?.name || 'Fach'}</h2>
                        <p className="learn-quiet">
                          Prüfung am {formatPlanDate(plan.examDate)} · {plan.topics?.length || 0}{' '}
                          {(plan.topics?.length || 0) === 1 ? 'Thema' : 'Themen'}
                        </p>
                      </div>
                      <button type="button" className="btn btn--soft btn--sm" onClick={beginWizard}>
                        <Pencil size={15} aria-hidden="true" />
                        Plan ändern
                      </button>
                    </header>

                    {message ? (
                      <div className="dc-plan-note dc-plan-note--warn" role="status">
                        <Info size={17} aria-hidden="true" />
                        <div>
                          <strong>{message}</strong>
                          <p>
                            Im Plan stehen die schwächsten Themen zuerst. Mit „Plan ändern“ kannst
                            du die Auswahl anpassen oder mehr Tage wählen.
                          </p>
                        </div>
                      </div>
                    ) : null}
                    {reviewMessage ? (
                      <p className="dc-plan-review-note">
                        <Info size={15} aria-hidden="true" />
                        {reviewMessage}
                      </p>
                    ) : null}

                    {planReadiness ? (
                      <div
                        className={`dc-plan-readiness${
                          planReadiness.status === 'ready' ? '' : ' is-empty'
                        }`}
                        data-plan-readiness
                        data-plan-readiness-status={planReadiness.status}
                      >
                        <div className="dc-plan-readiness__head">
                          <span className="learn-pill">Prüfungsreife</span>
                          {planReadiness.status === 'ready' ? (
                            <div
                              className="dc-plan-readiness__bar"
                              role="meter"
                              aria-valuemin={0}
                              aria-valuemax={100}
                              aria-valuenow={planReadiness.score}
                              aria-label={`Prüfungsreife ${subject?.name || 'Fach'}`}
                            >
                              <span
                                className={`dc-w-${Math.max(0, Math.min(100, Math.round(Number(planReadiness.score) || 0)))}`}
                              />
                            </div>
                          ) : null}
                        </div>
                        <p>{planReadiness.sentence}</p>
                        {planReadiness.status === 'ready' ? (
                          <small>
                            Schätzwert aus deinen Ergebnissen, Prozent gerundet. Erledigte Wiederholungen erhöhen die Prüfungsreife sichtbar.
                          </small>
                        ) : null}
                      </div>
                    ) : null}

                    {weak.length ? (
                      <details className="dc-fold dc-plan-weak" name="dc-plan-panels" data-plan-panel="weak">
                        <summary>
                          <span className="dc-fold__title">
                            <strong>Mehr Zeit für schwache Themen</strong>
                          </span>
                          <span className="dc-fold__meta">
                            {weak.length} {weak.length === 1 ? 'Thema' : 'Themen'}
                          </span>
                          <span className="dc-fold__chevron" aria-hidden="true">›</span>
                        </summary>
                        <div className="dc-plan-weak__body">
                          <ul>
                            {weak.map((item) => (
                              <li key={item.topic}>
                                <span>{item.topic}</span>
                                <small>{item.reason}</small>
                              </li>
                            ))}
                          </ul>
                        </div>
                      </details>
                    ) : null}

                    {active ? (
                      todaySkipped ? (
                        <div className="dc-plan-today-note" role="status">
                          <p>
                            <strong>Heute ist ein freier Tag.</strong> Die offenen Aufgaben rutschen
                            nach hinten. Nichts wird doppelt geplant.
                          </p>
                          <button
                            type="button"
                            className="btn btn--soft btn--sm"
                            onClick={() => skipTodayForPlan(plan.id, false)}
                          >
                            Heute wieder aufnehmen
                          </button>
                        </div>
                      ) : todayEntries.length ? (
                        <div className="dc-plan-today">
                          <div className="dc-plan-today__head">
                            <h3>Heute</h3>
                            <button
                              type="button"
                              className="btn btn--ghost btn--sm"
                              onClick={() => skipTodayForPlan(plan.id, true)}
                              data-plan-skip-today
                            >
                              Heute ausfallen lassen
                            </button>
                          </div>
                          <ul className="dc-study-today__list">
                            {todayEntries.map((task) => (
                              <li
                                key={`${task.planId}|${task.entryId}`}
                                className={`dc-study-today__item${task.done ? ' is-done' : ''}`}
                              >
                                <div className="dc-study-today__info">
                                  <div className="dc-study-today__meta">
                                    <span className="learn-pill">{planEntryLabel(task)}</span>
                                    <span className="dc-study-today__minutes">
                                      <Clock size={13} aria-hidden="true" />
                                      {task.minutes} Min.
                                    </span>
                                  </div>
                                  <strong className="dc-study-today__topic">
                                    {task.kind === 'final' ? 'Alles wiederholen' : task.topic}
                                  </strong>
                                </div>
                                {task.done ? (
                                  <span className="dc-study-today__done" role="status">
                                    <CheckCircle2 size={17} aria-hidden="true" />
                                    Erledigt
                                  </span>
                                ) : (
                                  <button
                                    type="button"
                                    data-modal-return-focus="plan-practice"
                                    className="btn btn--primary btn--sm dc-study-today__action"
                                    onClick={() =>
                                      task.kind === 'final'
                                        ? onOpenExam?.(task)
                                        : onPractice?.(task)
                                    }
                                  >
                                    {task.kind === 'final' ? (
                                      <GraduationCap size={16} aria-hidden="true" />
                                    ) : (
                                      <BookOpen size={16} aria-hidden="true" />
                                    )}
                                    {task.kind === 'final' ? 'Prüfung starten' : 'Jetzt üben'}
                                  </button>
                                )}
                              </li>
                            ))}
                          </ul>
                        </div>
                      ) : (
                        <p className="learn-quiet dc-plan-today-quiet">
                          {plan.pauseDates?.includes(today)
                            ? 'Heute ist Ruhetag vor der Prüfung: Wiederholung ohne neue Themen.'
                            : 'Für heute stehen keine Aufgaben an.'}
                        </p>
                      )
                    ) : null}

                    {active ? (
                      <details className="dc-fold dc-plan-days-details" name="dc-plan-panels" data-plan-panel="days">
                        <summary>
                          <span className="dc-fold__title">
                            <strong>Die Tage bis zur Prüfung</strong>
                          </span>
                          <span className="dc-fold__meta">{visibleDays.length} Tage</span>
                          <span className="dc-fold__chevron" aria-hidden="true">›</span>
                        </summary>
                      <div className="dc-plan-days">
                        <h3 className="learn-mini-title">Die Tage bis zur Prüfung</h3>
                        {visibleDays.length ? (
                          <ol className="dc-plan-days__list">
                            {visibleDays.map((day) => (
                              <li
                                key={day.date}
                                className={`dc-plan-day${day.rest ? ' is-rest' : ''}${
                                  day.skipped ? ' is-skipped' : ''
                                }`}
                              >
                                <div className="dc-plan-day__head">
                                  <strong>{formatPlanDate(day.date)}</strong>
                                  <span className="dc-plan-day__badges">
                                    {day.date === today ? (
                                      <span className="learn-pill">Heute</span>
                                    ) : null}
                                    {day.weekend && !day.rest ? (
                                      <span className="learn-pill">Wochenende · mehr Zeit</span>
                                    ) : null}
                                    {day.rest ? <span className="learn-pill">Ruhetag</span> : null}
                                    {day.skipped ? (
                                      <span className="learn-pill">Ausgefallen</span>
                                    ) : null}
                                  </span>
                                </div>
                                {day.reason ? (
                                  <p className="dc-plan-day__reason" data-plan-day-reason>
                                    {day.reason}
                                  </p>
                                ) : null}
                                {day.rest ? (
                                  <p className="dc-plan-day__note">
                                    Wiederholung ohne neue Themen.
                                  </p>
                                ) : null}
                                {day.skipped ? (
                                  <p className="dc-plan-day__note">
                                    Tag ausgefallen. Der Rest rutscht nach hinten.
                                  </p>
                                ) : null}
                                {day.entries.length ? (
                                  <ul className="dc-plan-day__entries">
                                    {day.entries.map((entry) => {
                                      const done = taskByEntry.get(entry.id)?.done === true;
                                      return (
                                        <li key={entry.id} className={done ? 'is-done' : ''}>
                                          <span className="learn-pill">
                                            {planEntryLabel(entry)}
                                          </span>
                                          <span>
                                            {entry.kind === 'final' ? 'Alle Themen' : entry.topic}
                                          </span>
                                          <span className="dc-plan-day__minutes">
                                            {entry.minutes} Min.
                                          </span>
                                          {done ? (
                                            <CheckCircle2
                                              size={15}
                                              aria-label="Erledigt"
                                              className="dc-plan-day__done"
                                            />
                                          ) : null}
                                        </li>
                                      );
                                    })}
                                  </ul>
                                ) : null}
                              </li>
                            ))}
                          </ol>
                        ) : (
                          <p className="learn-quiet">
                            Bis zur Prüfung ist kein Lerntag mehr eingeplant.
                          </p>
                        )}
                        <div className="dc-plan-exam-day">
                          <strong>Prüfung: {subject?.name || 'Fach'}</strong>
                          <span>{formatPlanDate(plan.examDate)}</span>
                        </div>
                      </div>
                      </details>
                    ) : (
                      <p className="learn-quiet">
                        Diese Prüfung ist vorbei. Mit „Plan ändern“ kannst du ein neues Datum
                        eintragen.
                      </p>
                    )}
                  </article>
                );
              })}
            </div>
          )}
          <p className="dc-plan-privacy">
            Dein Lernplan bleibt in diesem Browser und ist in der Sicherungsdatei enthalten.
          </p>
        </>
      )}
    </div>
  );
}
