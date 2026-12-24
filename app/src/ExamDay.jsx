import './css/lazy.css';
import { useEffect, useMemo, useState } from 'react';
import {
  CalendarDays,
  Check,
  Circle,
  GraduationCap,
  PencilLine,
  ShieldCheck,
} from 'lucide-react';
import { formatLongDate } from '../../src/lib/dates.js';
import { normalizeLearning } from '../../src/lib/learning.js';
import { buildReadinessReport, readinessForSubject } from './readiness.js';
import {
  EXAM_DAY_STEPS,
  EXAM_FEELINGS,
  EXAM_GRADES,
  applyExamHistoryEntry,
  dismissExamClosureInState,
  examChecklistFromState,
  examChecklistProgress,
  examCountdownInfo,
  examDayInfo,
  examGradeLabel,
  examResultFor,
  isExamClosureHiddenInState,
  nextDayClosure,
  saveExamResult,
  toggleExamChecklistInState,
} from './examDay.js';

function examTargetKey(exam) {
  return `${exam?.id || ''}|${exam?.examId || ''}|${exam?.subjectId || ''}|${exam?.subjectName || ''}`;
}

function examLabel(exam) {
  return exam?.subjectName || exam?.title || 'Prüfung';
}

function savedReadinessFor(report, result) {
  if (!result) return null;
  let row = result.subjectId ? readinessForSubject(report, result.subjectId) : null;
  if (!row && result.subjectName) {
    row =
      (report.subjects || []).find(
        (item) => item.subjectName.toLowerCase() === result.subjectName.toLowerCase(),
      ) || null;
  }
  return row || null;
}

function readinessSentence(row) {
  return row.status === 'ready'
    ? `Prüfungsreife ${row.subjectName}: ${row.score} % (gerundeter Schätzwert).`
    : `Prüfungsreife ${row.subjectName}: noch zu wenig Daten für eine Schätzung.`;
}

function ResultForm({ state, today, target, onSaved, onCancel }) {
  const existing = examResultFor(
    state,
    today,
    target?.subjectId || '',
    target?.subjectName || '',
  );
  const subjects = useMemo(
    () => normalizeLearning(state?.learning || {}).subjects || [],
    [state?.learning],
  );
  const [grade, setGrade] = useState(() => String(existing?.grade || 2));
  const [date, setDate] = useState(() => today || '');
  const [subject, setSubject] = useState(() => existing?.subjectName || target?.subjectName || '');
  const [feeling, setFeeling] = useState(() => existing?.feeling || '');
  const [error, setError] = useState('');

  const submit = (event) => {
    event.preventDefault();
    setError('');
    const saved = saveExamResult(
      state,
      { grade: Number(grade), date, subject, feeling },
      { today },
    );
    if (!saved.ok) {
      setError(saved.error || 'Das Ergebnis konnte nicht gespeichert werden.');
      return;
    }
    onSaved(saved);
  };

  return (
    <form
      className="dc-examday-form"
      onSubmit={submit}
      noValidate
      aria-labelledby="dc-examday-form-title"
      data-exam-result-form
      data-exam-result-target={target?.subjectName || ''}
    >
      <div className="dc-examday-form__head">
        <div>
          <h3 id="dc-examday-form-title">Ergebnis eintragen</h3>
          <p>
            {target?.subjectName ? `${target.subjectName}: ` : ''}
            Note und Datum genügen. Fach und Gefühl sind freiwillig.
          </p>
        </div>
        <button type="button" className="text-link" onClick={onCancel}>
          Abbrechen
        </button>
      </div>

      <div className="dc-examday-form__row">
        <div className="field">
          <label htmlFor="dc-examday-grade">Note</label>
          <select
            id="dc-examday-grade"
            value={grade}
            onChange={(event) => {
              setGrade(event.target.value);
              setError('');
            }}
          >
            {EXAM_GRADES.map((entry) => (
              <option key={entry.value} value={entry.value}>
                {entry.label}
              </option>
            ))}
          </select>
        </div>
        <div className="field">
          <label htmlFor="dc-examday-date">Datum</label>
          <input
            id="dc-examday-date"
            type="date"
            max={today}
            value={date}
            onChange={(event) => {
              setDate(event.target.value);
              setError('');
            }}
          />
        </div>
      </div>

      <div className="field">
        <label htmlFor="dc-examday-subject">Fach (optional)</label>
        <input
          id="dc-examday-subject"
          type="text"
          list="dc-examday-subjects"
          value={subject}
          maxLength={60}
          autoComplete="off"
          placeholder="z. B. Mathematik"
          onChange={(event) => {
            setSubject(event.target.value);
            setError('');
          }}
        />
        <datalist id="dc-examday-subjects">
          {subjects.map((entry) => (
            <option key={entry.id} value={entry.name} />
          ))}
        </datalist>
      </div>

      <div className="dc-examday-feelings" role="group" aria-label="Gefühl (optional)">
        <span className="dc-examday-feelings__label">Gefühl (optional)</span>
        <div className="dc-examday-feelings__options">
          {EXAM_FEELINGS.map((entry) => {
            const active = feeling === entry.id;
            return (
              <button
                key={entry.id}
                type="button"
                className={`dc-examday-chip${active ? ' is-active' : ''}`}
                aria-pressed={active}
                onClick={() => setFeeling(active ? '' : entry.id)}
                data-exam-feeling={entry.id}
              >
                {entry.label}
              </button>
            );
          })}
        </div>
      </div>

      {error ? (
        <p className="form-error" role="alert">
          {error}
        </p>
      ) : null}

      <div className="dc-examday-form__actions">
        <button type="submit" className="btn btn--primary btn--sm" data-exam-result-save>
          <Check size={15} aria-hidden="true" />
          Ergebnis speichern
        </button>
        <button type="button" className="btn btn--ghost btn--sm" onClick={onCancel}>
          Schließen
        </button>
      </div>
      <p className="dc-examday-form__note">
        Wird im Notenverlauf gespeichert und zählt nicht als geübte Aufgabe.
      </p>
    </form>
  );
}

/**
 * Public start-page block: calm countdown, exam-day view only on the exam day,
 * and the quiet closure on the next day. Works without an AI key.
 */
export default function ExamDay({ state, today, mutate, onStartExam, onOpenPlan, hideCountdown = false }) {
  const countdown = useMemo(() => examCountdownInfo(state, today), [state, today]);
  const examDay = useMemo(() => examDayInfo(state, today), [state, today]);
  const closure = useMemo(() => nextDayClosure(state, today), [state, today]);
  const [resultTargetKey, setResultTargetKey] = useState(null);

  useEffect(() => {
    setResultTargetKey(null);
  }, [today]);

  const checks = examDay ? examChecklistFromState(state, today) : [];
  const examsToday = useMemo(() => {
    if (!examDay) return [];
    if (Array.isArray(examDay.exams) && examDay.exams.length) return examDay.exams;
    return examDay.exam ? [examDay.exam] : [];
  }, [examDay]);
  const multipleExams = examsToday.length > 1;
  const progress = examChecklistProgress(checks);
  const report = useMemo(() => buildReadinessReport(state, today), [state, today]);
  const activeTarget = resultTargetKey
    ? examsToday.find((exam) => examTargetKey(exam) === resultTargetKey) || null
    : null;

  const singleResult = examDay
    ? examResultFor(state, today, examDay.subjectId || '', examDay.subjectName || '')
    : null;
  const singleReadiness = savedReadinessFor(report, singleResult);
  const showSaved = Boolean(singleResult);
  const showClosure = Boolean(closure && !isExamClosureHiddenInState(state, closure.date));

  const toggleCheck = (stepId) => {
    if (!examDay) return;
    mutate((previous) => ({
      meta: { examDay: toggleExamChecklistInState(previous, today, stepId).examDay },
    }));
  };

  const handleSaved = (savedResult) => {
    const entry = savedResult?.entry;
    if (!entry) return;
    mutate((previous) => ({
      learning: applyExamHistoryEntry(previous?.learning, entry),
    }));
    setResultTargetKey(null);
  };

  const hideClosure = () => {
    if (!closure) return;
    mutate((previous) => ({
      meta: { examDay: dismissExamClosureInState(previous, closure.date) },
    }));
  };

  if (!closure && !examDay && (hideCountdown || !countdown.exam)) return null;

  return (
    <div className="dc-examday-stack" data-examday-stack>
      {!hideCountdown && countdown.exam ? (
        <section
          className={`glass dc-examday-count${countdown.status === 'today' ? ' is-today' : ''}`}
          aria-labelledby="dc-examday-count-title"
          data-exam-countdown
          data-exam-countdown-status={countdown.status}
        >
          <div className="dc-examday-count__copy">
            <span className="pill">
              <CalendarDays size={13} aria-hidden="true" />
              {countdown.status === 'today' ? 'Prüfungstag' : 'Nächste Prüfung'}
            </span>
            <h2 id="dc-examday-count-title" data-exam-countdown-text>
              {countdown.text}
            </h2>
            {countdown.status === 'upcoming' ? (
              <p className="dc-examday-count__date">{formatLongDate(countdown.exam.date)}</p>
            ) : (
              <p className="dc-examday-count__date">Nur das Nötigste. Der Rest darf leicht sein.</p>
            )}
          </div>
        </section>
      ) : null}

      {examDay ? (
        <section
          className="glass dc-examday"
          aria-labelledby="dc-examday-title"
          data-exam-day
          data-exam-day-subject={examDay.subjects?.length > 1 ? examDay.subjects.join(', ') : examDay.subjectName}
        >
          <header className="dc-examday__head">
            <div className="dc-examday__copy">
              <span className="pill">
                <ShieldCheck size={13} aria-hidden="true" />
                Prüfungstag
              </span>
              <h2 id="dc-examday-title">
                {multipleExams ? examDay.subjects.join(', ') : examDay.subjectName}
              </h2>
              <p>
                {multipleExams
                  ? `${examDay.subjects.length} Fächer heute. Vier kleine Schritte für einen ruhigen Morgen.`
                  : 'Vier kleine Schritte für einen ruhigen Morgen.'}
              </p>
            </div>
            <span className="learn-pill dc-examday__progress" data-examday-progress>
              {progress.done} von {progress.total} erledigt
            </span>
          </header>

          <ol className="dc-examday__steps">
            {EXAM_DAY_STEPS.map((step, index) => {
              const done = checks.includes(step.id);
              return (
                <li
                  key={step.id}
                  className={`dc-examday__step${done ? ' is-done' : ''}`}
                  data-examday-step={step.id}
                  data-examday-step-done={done ? 'true' : 'false'}
                >
                  <label className="dc-examday__label">
                    <input
                      type="checkbox"
                      checked={done}
                      onChange={() => toggleCheck(step.id)}
                      data-examday-check={step.id}
                    />
                    <span className="dc-examday__box" aria-hidden="true">
                      {done ? <Check size={14} /> : <Circle size={14} />}
                    </span>
                    <span className="dc-examday__step-copy">
                      <span className="dc-examday__step-title">
                        <span className="dc-examday__num">{index + 1}</span>
                        {step.title}
                      </span>
                      <span className="dc-examday__sentence">{step.sentence}</span>
                    </span>
                  </label>
                </li>
              );
            })}
          </ol>

          {multipleExams ? (
            <ul className="dc-examday__subjects" aria-label="Fächer heute">
              {examsToday.map((exam) => {
                const key = examTargetKey(exam);
                const result = examResultFor(
                  state,
                  today,
                  exam.subjectId || '',
                  exam.subjectName || '',
                );
                const readiness = savedReadinessFor(report, result);
                const label = examLabel(exam);
                const targetOpen = activeTarget && examTargetKey(activeTarget) === key;
                return (
                  <li
                    key={key}
                    className="dc-examday__subject"
                    data-examday-subject={exam.subjectId || label}
                  >
                    <div className="dc-examday__subject-head">
                      <strong>{label}</strong>
                      <span className="dc-examday__subject-state">
                        {result
                          ? `Ergebnis: ${examGradeLabel(result.grade) || `Note ${result.grade}`}`
                          : 'Noch kein Ergebnis eingetragen.'}
                      </span>
                    </div>
                    <div className="dc-examday__subject-actions">
                      <button
                        type="button"
                        className="btn btn--primary btn--sm"
                        onClick={() => onStartExam?.(exam)}
                        aria-label={`Prüfungsmodus für ${label} starten`}
                        data-examday-start
                        data-examday-start-subject={exam.subjectId || label}
                      >
                        <GraduationCap size={16} aria-hidden="true" />
                        Prüfungsmodus starten
                      </button>
                      <button
                        type="button"
                        className="btn btn--soft btn--sm"
                        onClick={() => setResultTargetKey(targetOpen ? null : key)}
                        aria-label={`${result ? 'Ergebnis ändern' : 'Ergebnis eintragen'} für ${label}`}
                        aria-expanded={Boolean(targetOpen)}
                        data-examday-result-open
                        data-examday-result-subject={exam.subjectId || label}
                      >
                        <PencilLine size={15} aria-hidden="true" />
                        {result ? 'Ergebnis ändern' : 'Ergebnis eintragen'}
                      </button>
                    </div>
                    {result && !targetOpen ? (
                      <div
                        className="dc-examday-saved"
                        role="status"
                        data-exam-result-saved
                        data-exam-result-saved-subject={exam.subjectId || label}
                      >
                        <strong>Ergebnis gespeichert.</strong>
                        <p>
                          {label} · {examGradeLabel(result.grade) || `Note ${result.grade}`}
                          {result.feeling ? ` · Gefühl: ${result.feeling}` : ''}
                        </p>
                        {readiness ? (
                          <p className="dc-examday-saved__readiness" data-exam-result-readiness>
                            {readinessSentence(readiness)}
                          </p>
                        ) : (
                          <p className="dc-examday-saved__readiness" data-exam-result-readiness>
                            Ohne Fach wird keine Prüfungsreife neu berechnet.
                          </p>
                        )}
                      </div>
                    ) : null}
                    {targetOpen ? (
                      <ResultForm
                        state={state}
                        today={today}
                        target={exam}
                        onSaved={handleSaved}
                        onCancel={() => setResultTargetKey(null)}
                      />
                    ) : null}
                  </li>
                );
              })}
            </ul>
          ) : (
            <>
              <div className="dc-examday__actions">
                <button
                  type="button"
                  className="btn btn--primary"
                  onClick={() => onStartExam?.(examDay.exam)}
                  data-examday-start
                >
                  <GraduationCap size={17} aria-hidden="true" />
                  Prüfungsmodus starten
                </button>
                <button
                  type="button"
                  className="btn btn--soft"
                  onClick={() =>
                    setResultTargetKey(
                      resultTargetKey === examTargetKey(examDay.exam)
                        ? null
                        : examTargetKey(examDay.exam),
                    )
                  }
                  aria-expanded={Boolean(activeTarget)}
                  data-examday-result-open
                >
                  <PencilLine size={16} aria-hidden="true" />
                  {showSaved ? 'Ergebnis ändern' : 'Ergebnis eintragen'}
                </button>
              </div>

              {activeTarget ? (
                <ResultForm
                  state={state}
                  today={today}
                  target={examDay.exam}
                  onSaved={handleSaved}
                  onCancel={() => setResultTargetKey(null)}
                />
              ) : null}

              {showSaved && !activeTarget ? (
                <div className="dc-examday-saved" role="status" data-exam-result-saved>
                  <strong>Ergebnis gespeichert.</strong>
                  <p>
                    {singleResult.subjectName || 'Prüfung'} ·{' '}
                    {examGradeLabel(singleResult.grade) || `Note ${singleResult.grade}`}
                    {singleResult.feeling ? ` · Gefühl: ${singleResult.feeling}` : ''}
                  </p>
                  {singleReadiness ? (
                    <p className="dc-examday-saved__readiness" data-exam-result-readiness>
                      {readinessSentence(singleReadiness)}
                    </p>
                  ) : (
                    <p className="dc-examday-saved__readiness" data-exam-result-readiness>
                      Ohne Fach wird keine Prüfungsreife neu berechnet.
                    </p>
                  )}
                </div>
              ) : null}
            </>
          )}
        </section>
      ) : null}

      {showClosure ? (
        <section
          className="glass dc-examday-closure"
          aria-labelledby="dc-examday-closure-title"
          data-exam-closure
        >
          <h2 id="dc-examday-closure-title" data-exam-closure-title>
            {closure.text}
          </h2>
          {closure.hasResult && closure.subjectName ? (
            <p className="dc-examday-closure__detail">
              {closure.subjectName}
              {closure.grade ? ` · Note ${closure.grade}` : ''}
              {closure.feeling ? ` · Gefühl: ${closure.feeling}` : ''}
            </p>
          ) : null}
          <div className="dc-examday-closure__actions">
            <button
              type="button"
              className="btn btn--soft btn--sm"
              onClick={() => onOpenPlan?.()}
              data-exam-closure-next
            >
              Nächstes Fach
            </button>
            <button
              type="button"
              className="btn btn--ghost btn--sm"
              onClick={hideClosure}
              data-exam-closure-pause
            >
              Erstmal Pause
            </button>
          </div>
        </section>
      ) : null}
    </div>
  );
}
