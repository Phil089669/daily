import { useEffect, useId, useRef, useState } from 'react';
import {
  ArrowDownRight,
  ArrowUpRight,
  Check,
  Minus,
  TriangleAlert,
} from 'lucide-react';
import {
  compareGradeResults,
  ensureTaskRubric,
  evaluateTaskGrade,
  formatPointNumber,
  gradeHistorySeries,
  gradeWord,
} from '../../lib/grades.js';

const RING_CIRCUMFERENCE = 2 * Math.PI * 46;
const SMALL_RING_CIRCUMFERENCE = 2 * Math.PI * 18;
const HISTORY_W = 300;
const HISTORY_H = 96;

function usePrefersReducedMotion() {
  const [reduced, setReduced] = useState(false);
  useEffect(() => {
    if (typeof window === 'undefined' || !window.matchMedia) return undefined;
    const query = window.matchMedia('(prefers-reduced-motion: reduce)');
    const update = () => setReduced(Boolean(query.matches));
    update();
    if (query.addEventListener) query.addEventListener('change', update);
    else if (query.addListener) query.addListener(update);
    return () => {
      if (query.removeEventListener) query.removeEventListener('change', update);
      else if (query.removeListener) query.removeListener(update);
    };
  }, []);
  return reduced;
}

/** Smoothly counts from the previous value to the target value via rAF. */
function useAnimatedPercent(target, animate = true) {
  const safeTarget = Math.min(100, Math.max(0, Number(target) || 0));
  const reduced = usePrefersReducedMotion();
  const [display, setDisplay] = useState(() => (animate && !reduced ? 0 : safeTarget));
  const currentRef = useRef(animate && !reduced ? 0 : safeTarget);
  const [running, setRunning] = useState(false);

  useEffect(() => {
    if (!animate || reduced) {
      currentRef.current = safeTarget;
      setDisplay(safeTarget);
      setRunning(false);
      return undefined;
    }
    const from = currentRef.current;
    if (Math.abs(from - safeTarget) < 0.01) {
      currentRef.current = safeTarget;
      setDisplay(safeTarget);
      setRunning(false);
      return undefined;
    }
    let raf = 0;
    const duration = 1150;
    const started = performance.now();
    setRunning(true);
    const tick = (now) => {
      const t = Math.min(1, Math.max(0, (now - started) / duration));
      const eased = 1 - Math.pow(1 - t, 3);
      const value = from + (safeTarget - from) * eased;
      currentRef.current = value;
      setDisplay(value);
      if (t < 1) {
        raf = requestAnimationFrame(tick);
      } else {
        currentRef.current = safeTarget;
        setDisplay(safeTarget);
        setRunning(false);
      }
    };
    raf = requestAnimationFrame(tick);
    return () => {
      cancelAnimationFrame(raf);
      setRunning(false);
    };
  }, [safeTarget, animate, reduced]);

  return { display, running };
}

/**
 * Large grade ring: SVG ring with soft rAF animation, the grade in the centre
 * and the percent value counting up at the same time.
 */
export function GradeRing({ percent = 0, grade = null, label = '', animate = true }) {
  const { display, running } = useAnimatedPercent(percent, animate);
  const gradientId = `gring-${useId().replace(/[^a-zA-Z0-9_-]/g, '')}`;
  const safePercent = Math.min(100, Math.max(0, Number(percent) || 0));
  const offset = RING_CIRCUMFERENCE * (1 - display / 100);
  const displayPercent = Math.round(display);
  const safeGrade = Number.isInteger(Number(grade)) && Number(grade) >= 1 && Number(grade) <= 6 ? Number(grade) : null;
  const aria = safeGrade
    ? `Bewertung: ${formatPointNumber(percent)} Prozent, Note ${safeGrade}${gradeWord(safeGrade) ? ` (${gradeWord(safeGrade)})` : ''}`
    : `Bewertung: ${formatPointNumber(percent)} Prozent, keine Note`;

  return (
    <div
      className={`grade-ring${safeGrade ? '' : ' grade-ring--empty'}`}
      role="img"
      aria-label={aria}
      data-grade-ring
      data-grade-value={safeGrade || ''}
      data-grade-percent={Math.round(safePercent)}
      data-grade-animating={running ? 'true' : 'false'}
    >
      <svg viewBox="0 0 120 120" aria-hidden="true">
        <defs>
          <linearGradient id={gradientId} x1="0%" y1="0%" x2="100%" y2="100%">
            <stop offset="0%" stopColor="var(--grade-ring-1, #f2f3f5)" />
            <stop offset="55%" stopColor="var(--grade-ring-2, #cbd1db)" />
            <stop offset="100%" stopColor="var(--grade-ring-3, #8fbfae)" />
          </linearGradient>
        </defs>
        <circle
          cx="60"
          cy="60"
          r="46"
          fill="none"
          stroke="var(--grade-ring-track, rgba(255, 255, 255, 0.09))"
          strokeWidth="8"
        />
        <circle
          cx="60"
          cy="60"
          r="46"
          fill="none"
          stroke={`url(#${gradientId})`}
          strokeWidth="8"
          strokeLinecap="round"
          strokeDasharray={RING_CIRCUMFERENCE}
          strokeDashoffset={offset}
          transform="rotate(-90 60 60)"
          style={{
            opacity: display <= 0 ? 0 : 1,
            filter: 'drop-shadow(0 0 8px rgba(203, 209, 219, 0.22))',
          }}
        />
      </svg>
      <div className="grade-ring__center">
        <strong className="grade-ring__grade">{safeGrade ? `Note ${safeGrade}` : 'Keine Note'}</strong>
        <span className="grade-ring__percent">{displayPercent} %</span>
        {label ? <span className="grade-ring__label">{label}</span> : null}
      </div>
    </div>
  );
}

/** Small ring with arrow for the change since the last attempt. */
export function GradeDelta({ comparison = null, compact = false }) {
  if (!comparison) {
    return (
      <div className={`grade-delta is-neutral${compact ? ' grade-delta--compact' : ''}`}>
        <div className="grade-delta__ring" aria-hidden="true">
          <svg viewBox="0 0 44 44">
            <circle cx="22" cy="22" r="18" fill="none" stroke="var(--grade-ring-track, rgba(255,255,255,0.09))" strokeWidth="5" />
          </svg>
          <Minus size={15} aria-hidden="true" />
        </div>
        <div className="grade-delta__copy">
          <strong>Erstes Ergebnis</strong>
          <span>Noch kein Vergleich.</span>
        </div>
      </div>
    );
  }
  const direction = comparison.direction || 'same';
  const delta = Number(comparison.deltaPercent) || 0;
  const magnitude = Math.min(1, Math.abs(delta) / 25);
  const offset = SMALL_RING_CIRCUMFERENCE * (1 - magnitude);
  const Icon = direction === 'up' ? ArrowUpRight : direction === 'down' ? ArrowDownRight : Minus;
  return (
    <div
      className={`grade-delta is-${direction}${compact ? ' grade-delta--compact' : ''}`}
      role="status"
      data-grade-delta={direction}
    >
      <div className="grade-delta__ring" aria-hidden="true">
        <svg viewBox="0 0 44 44">
          <circle cx="22" cy="22" r="18" fill="none" stroke="var(--grade-ring-track, rgba(255,255,255,0.09))" strokeWidth="5" />
          <circle
            cx="22"
            cy="22"
            r="18"
            fill="none"
            strokeWidth="5"
            strokeLinecap="round"
            strokeDasharray={SMALL_RING_CIRCUMFERENCE}
            strokeDashoffset={direction === 'same' ? SMALL_RING_CIRCUMFERENCE : offset}
            transform="rotate(-90 22 22)"
          />
        </svg>
        <Icon size={16} aria-hidden="true" />
      </div>
      <div className="grade-delta__copy">
        <strong>{comparison.label}</strong>
        {comparison.detail ? <span>{comparison.detail}</span> : null}
      </div>
    </div>
  );
}

/** One horizontal bar per rubric criterion with points and expectation. */
export function CriteriaBars({ criteria = [], title = 'Erwartungshorizont' }) {
  const list = Array.isArray(criteria) ? criteria : [];
  if (!list.length) return null;
  return (
    <section className="grade-criteria" aria-label={title}>
      <h4 className="grade-mini-title">{title}</h4>
      <div className="grade-criteria__list">
        {list.map((entry) => {
          const max = Number(entry.maxPoints) || 0;
          const earned = Math.min(max, Math.max(0, Number(entry.earnedPoints) || 0));
          const pct = max > 0 ? Math.round((earned / max) * 100) : 0;
          return (
            <div key={entry.criterion} className="grade-criterion">
              <div className="grade-criterion__head">
                <strong>{entry.criterion}</strong>
                <span>
                  {formatPointNumber(earned)} von {formatPointNumber(max)} P.
                </span>
              </div>
              {entry.expectation ? (
                <p className="grade-criterion__expectation">{entry.expectation}</p>
              ) : null}
              <div
                className="grade-bar"
                role="progressbar"
                aria-valuemin="0"
                aria-valuemax="100"
                aria-valuenow={pct}
                aria-label={`${entry.criterion}: ${formatPointNumber(earned)} von ${formatPointNumber(max)} Punkten`}
              >
                <span style={{ width: `${pct}%` }} />
              </div>
              {entry.note ? <p className="grade-criterion__note">{entry.note}</p> : null}
            </div>
          );
        })}
      </div>
    </section>
  );
}

function criterionChips(grade) {
  const criteria = grade?.criteria || [];
  const strengths = [];
  const weaknesses = [];
  for (const entry of criteria) {
    const max = Number(entry.maxPoints) || 0;
    if (max <= 0) continue;
    const ratio = (Number(entry.earnedPoints) || 0) / max;
    const label = `${entry.criterion} ${formatPointNumber(entry.earnedPoints)}/${formatPointNumber(max)}`;
    if (ratio >= 0.8) strengths.push(label);
    else if (ratio < 0.75) weaknesses.push(label);
  }
  return { strengths, weaknesses };
}

export function GradeChips({ grade }) {
  const { strengths, weaknesses } = criterionChips(grade);
  const showStrengths = grade?.empty ? [] : strengths;
  if (!showStrengths.length && !weaknesses.length) return null;
  return (
    <div className="grade-chips" aria-label="Stärken und Schwächen">
      {showStrengths.length ? (
        <div className="grade-chips__group">
          <span className="grade-chips__label">Stärken</span>
          {showStrengths.map((chip) => (
            <span key={`strong-${chip}`} className="grade-chip is-strong">
              <Check size={12} aria-hidden="true" />
              {chip}
            </span>
          ))}
        </div>
      ) : null}
      {weaknesses.length ? (
        <div className="grade-chips__group">
          <span className="grade-chips__label">Schwächen</span>
          {weaknesses.map((chip) => (
            <span key={`weak-${chip}`} className="grade-chip is-weak">
              <TriangleAlert size={12} aria-hidden="true" />
              {chip}
            </span>
          ))}
        </div>
      ) : null}
    </div>
  );
}

/** Full per-task feedback card for trainer, mock exam and detail views. */
export function TaskGradeCard({ task, number = 0, previous = null, replay = false }) {
  const safeTask = task || {};
  const grade = evaluateTaskGrade({
    task: safeTask,
    earnedPoints: safeTask.earnedPoints,
    criteria: safeTask.criteria,
    verdict: safeTask.verdict,
    reason: safeTask.reason,
    strengths: safeTask.strengths,
    improvements: safeTask.improvements,
    example: safeTask.example,
    feedback: safeTask.feedback,
    missing: safeTask.missing,
    repeat: safeTask.repeat,
    empty: safeTask.empty,
  });
  const comparison = previous ? compareGradeResults(grade, previous, {}) : null;
  const keyText = `${formatPointNumber(grade.earnedPoints)} von ${formatPointNumber(grade.maxPoints)}, ${
    grade.grade ? `Note ${grade.grade}` : 'keine Note'
  }`;
  const hasMissing = Boolean(grade.missing);
  return (
    <article
      className={`grade-task-card${grade.empty ? ' is-empty' : ''}`}
      data-grade-task
      data-grade-task-empty={grade.empty ? 'true' : 'false'}
    >
      <div className="grade-task-card__head">
        <div className="grade-task-card__heading">
          {number > 0 ? <span className="grade-task-card__number">Aufgabe {number}</span> : null}
          <span className="learn-pill">{safeTask.topic || 'Allgemein'}</span>
          {replay ? <span className="learn-pill tone-sky">Gespeicherte Auswertung</span> : null}
        </div>
        <span className="grade-task-card__key">{keyText}</span>
      </div>

      {safeTask.prompt ? <p className="grade-task-card__prompt">{safeTask.prompt}</p> : null}

      <div className="grade-task-card__answer">
        <strong>Deine Antwort:</strong>{' '}
        {safeTask.userAnswer ? safeTask.userAnswer : 'Keine Antwort abgegeben.'}
      </div>

      {comparison ? (
        <div className="grade-task-card__delta">
          <GradeDelta comparison={comparison} compact />
        </div>
      ) : null}

      {grade.empty ? (
        <div className="grade-task-card__calm" role="note">
          <strong>Keine Antwort abgegeben.</strong>
          <p>
            0 von {formatPointNumber(grade.maxPoints)} Punkten. Dafür gibt es keine Note. Mit einer
            Antwort kannst du die Aufgabe neu bewerten lassen.
          </p>
        </div>
      ) : (
        <div className="grade-task-card__verdict">
          <p className="grade-task-card__verdict-line">{grade.verdict}</p>
          <p className="grade-task-card__reason">{grade.reason}</p>
        </div>
      )}

      <CriteriaBars criteria={grade.criteria} />

      {!grade.empty ? <GradeChips grade={grade} /> : null}

      <div className="grade-notes">
        {!grade.empty && grade.strengths.length ? (
          <section className="grade-note">
            <h5>Was schon stimmt</h5>
            <ul>
              {grade.strengths.map((entry, index) => (
                <li key={`strength-${index}`}>{entry}</li>
              ))}
            </ul>
          </section>
        ) : null}
        <section className="grade-note">
          <h5>{grade.empty ? 'Hinweis' : 'Was fehlt'}</h5>
          <p>
            {grade.empty
              ? 'Die Aufgabe wurde nicht bearbeitet. Schreib beim nächsten Mal zuerst die gefragten Begriffe auf.'
              : hasMissing
                ? grade.missing
                : 'Nichts Fachliches fehlt.'}
          </p>
        </section>
        <section className="grade-note">
          <h5>So geht es besser</h5>
          <ul>
            {grade.improvements.map((entry, index) => (
              <li key={`improve-${index}`}>{entry}</li>
            ))}
          </ul>
          {grade.example ? (
            <p className="grade-example">
              <strong>Beispiel:</strong> {grade.example}
            </p>
          ) : null}
        </section>
      </div>

      {grade.repeat && !grade.empty ? (
        <p className="grade-task-card__repeat">
          <strong>Wiederholen:</strong> {grade.repeat}
        </p>
      ) : null}

      <div className="grade-task-card__solution">
        <strong>Musterlösung:</strong> {safeTask.answer || 'Keine Musterlösung gespeichert.'}
      </div>
      {safeTask.explanation ? (
        <p className="grade-task-card__hint">{safeTask.explanation}</p>
      ) : null}
    </article>
  );
}

/** Compact line chart of the last grades/percent values. */
export function GradeHistoryChart({ history = [], limit = 8 }) {
  const series = gradeHistorySeries(history, limit);
  if (!series.length) {
    return (
      <p className="grade-history-empty">
        Noch keine Bewertung gespeichert. Sobald du eine Aufgabe oder ein Quiz bewertest, entsteht
        hier dein Notenverlauf.
      </p>
    );
  }
  const count = series.length;
  const xFor = (index) => (count === 1 ? HISTORY_W / 2 : 18 + (index * (HISTORY_W - 36)) / (count - 1));
  const yFor = (percent) => HISTORY_H - 14 - (Math.min(100, Math.max(0, Number(percent) || 0)) / 100) * (HISTORY_H - 28);
  const points = series.map((entry, index) => ({
    x: xFor(index),
    y: yFor(entry.percent),
    ...entry,
  }));
  const line = points.map((point) => `${point.x.toFixed(1)},${point.y.toFixed(1)}`).join(' ');
  const area = `${points[0].x.toFixed(1)},${HISTORY_H - 8} ${line} ${points[points.length - 1].x.toFixed(1)},${HISTORY_H - 8}`;
  const latest = series[series.length - 1];
  const firstDate = series[0].completedAt
    ? new Intl.DateTimeFormat('de-DE', { day: '2-digit', month: '2-digit' }).format(new Date(series[0].completedAt))
    : '';
  const lastDate = latest.completedAt
    ? new Intl.DateTimeFormat('de-DE', { day: '2-digit', month: '2-digit' }).format(new Date(latest.completedAt))
    : '';
  const aria = `Notenverlauf: ${count} ${count === 1 ? 'Ergebnis' : 'Ergebnisse'}, zuletzt ${formatPointNumber(latest.percent)} Prozent${
    latest.grade ? `, Note ${latest.grade}` : ', ohne Note'
  }.`;

  return (
    <div className="grade-history-chart" data-grade-history-chart role="img" aria-label={aria}>
      <svg viewBox={`0 0 ${HISTORY_W} ${HISTORY_H}`} aria-hidden="true">
        <line x1="12" y1={yFor(100)} x2={HISTORY_W - 12} y2={yFor(100)} className="grade-history-chart__grid" />
        <line x1="12" y1={yFor(50)} x2={HISTORY_W - 12} y2={yFor(50)} className="grade-history-chart__grid" />
        {count > 1 ? (
          <>
            <polyline points={area} className="grade-history-chart__area" />
            <polyline points={line} className="grade-history-chart__line" />
          </>
        ) : null}
        {points.map((point) => (
          <circle
            key={point.id}
            cx={point.x}
            cy={point.y}
            r={4}
            className={`grade-history-chart__dot${point.empty ? ' is-empty' : ''}`}
          >
            <title>{`${point.title}: ${formatPointNumber(point.percent)} %${point.grade ? ` · Note ${point.grade}` : ''}`}</title>
          </circle>
        ))}
      </svg>
      <div className="grade-history-chart__foot">
        <span>{firstDate}</span>
        <strong>
          Zuletzt {formatPointNumber(latest.percent)} %{latest.grade ? ` · Note ${latest.grade}` : ' · keine Note'}
        </strong>
        <span>{lastDate}</span>
      </div>
    </div>
  );
}

export function GradeLegend() {
  return (
    <p className="grade-legend">
      Notenschlüssel: 1 ab 92 % · 2 ab 81 % · 3 ab 67 % · 4 ab 50 % · 5 ab 30 % · 6 darunter.
    </p>
  );
}

export { ensureTaskRubric, evaluateTaskGrade };
