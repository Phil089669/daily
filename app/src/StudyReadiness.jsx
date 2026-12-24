import './css/lazy.css';
import { useMemo } from 'react';
import {
  BookOpen,
  BookOpenCheck,
  CalendarDays,
  Gauge,
  Layers,
} from 'lucide-react';
import {
  buildReadinessReport,
  READINESS_METHOD_NOTE,
} from './readiness.js';

/**
 * Calm exam-readiness block for the public start page: one big ring for the
 * overall readiness, one compact row per subject and 2 to 3 topics that give
 * the largest gain right now. Numbers appear only when real graded data is
 * available; otherwise it says honestly that there is too little data.
 */
export default function StudyReadiness({
  state,
  today,
  onOpenPlan,
  onPractice,
  onOpenCards,
  onOpenMock,
  hideRecommendations = false,
}) {
  const report = useMemo(() => buildReadinessReport(state, today), [state, today]);
  const { overall, subjects, recommendations } = report;
  const ready = overall.status === 'ready';
  const score = ready ? Math.max(0, Math.min(100, overall.score)) : 0;

  return (
    <section className="glass dc-readiness" aria-labelledby="dc-readiness-title" data-readiness>
      <header className="dc-readiness__head">
        <div className="dc-readiness__copy">
          <span className="pill">
            <Gauge size={13} aria-hidden="true" />
            Prüfungsreife
          </span>
          <h2 id="dc-readiness-title">Prüfungsreife</h2>
          <p className="dc-readiness__lead">
            Nur aus echten Ergebnissen und erledigten Lernplan-Einheiten. Gerundete Schätzwerte, keine Note ohne genug
            Daten.
          </p>
        </div>
        <button
          type="button"
          className="btn btn--soft btn--sm dc-readiness__plan"
          onClick={() => onOpenPlan?.()}
          data-readiness-plan
        >
          <CalendarDays size={15} aria-hidden="true" />
          Zum Lernplan
        </button>
      </header>

      <div className="dc-readiness__top">
        <div
          className={`dc-readiness-ring${ready ? '' : ' is-empty'}`}
          role="img"
          aria-label={
            ready
              ? `Gesamtprüfungsreife ${overall.score} Prozent (Schätzwert, gerundet)`
              : 'Gesamtprüfungsreife: Zu wenig Daten'
          }
          data-readiness-ring
          data-readiness-score={ready ? String(overall.score) : 'none'}
        >
          <svg viewBox="0 0 120 120" aria-hidden="true">
            <circle className="dc-readiness-ring__track" cx="60" cy="60" r="52" pathLength="100" />
            {ready ? (
              <circle
                className="dc-readiness-ring__value"
                cx="60"
                cy="60"
                r="52"
                pathLength="100"
                strokeDasharray={`${score} 100`}
                transform="rotate(-90 60 60)"
              />
            ) : null}
          </svg>
          <div className="dc-readiness-ring__center">
            {ready ? (
              <>
                <strong>{overall.score} %</strong>
                <span>gesamt</span>
              </>
            ) : (
              <>
                <strong>–</strong>
                <span>Zu wenig Daten</span>
              </>
            )}
          </div>
        </div>

        <div className="dc-readiness__summary">
          <strong>{ready ? 'Gesamtprüfungsreife' : 'Noch keine Schätzung'}</strong>
          <p className="dc-readiness__sentence" data-readiness-overall-sentence>
            {overall.sentence}
          </p>
          {!ready && overall.missingSubjects?.length ? (
            <p className="dc-readiness__missing">
              Es fehlen noch Daten für: {overall.missingSubjects.join(', ')}.
            </p>
          ) : null}
          <p className="dc-readiness__method">{READINESS_METHOD_NOTE}</p>
        </div>
      </div>

      {subjects.length ? (
        <ul className="dc-readiness__subjects" aria-label="Prüfungsreife je Fach">
          {subjects.map((row) => {
            const rowReady = row.status === 'ready';
            const value = rowReady ? Math.max(0, Math.min(100, row.score)) : 0;
            return (
              <li
                key={row.subjectId || row.subjectName}
                className={`dc-readiness__subject${rowReady ? '' : ' is-empty'}`}
                data-readiness-subject={row.subjectName}
                data-readiness-status={row.status}
              >
                <div className="dc-readiness__subject-head">
                  <strong>{row.subjectName}</strong>
                  {rowReady && row.weak ? (
                    <span className="learn-pill">Noch unsicher</span>
                  ) : null}
                </div>
                <div
                  className="dc-readiness__bar"
                  role={rowReady ? 'meter' : undefined}
                  aria-valuemin={rowReady ? 0 : undefined}
                  aria-valuemax={rowReady ? 100 : undefined}
                  aria-valuenow={rowReady ? value : undefined}
                  aria-valuetext={rowReady ? `${value} Prozent (Schätzwert, gerundet)` : undefined}
                  aria-label={rowReady ? `Prüfungsreife ${row.subjectName}` : undefined}
                  aria-hidden={rowReady ? undefined : 'true'}
                  data-readiness-bar
                >
                  <span className={`dc-w-${Math.max(0, Math.min(100, Math.round(Number(value) || 0)))}`} />
                </div>
                <p>{row.sentence}</p>
              </li>
            );
          })}
        </ul>
      ) : null}

      {!hideRecommendations ? (
      <div className="dc-readiness__next" data-readiness-next>
        <div className="dc-readiness__next-head">
          <h3>Vorschlag: Was jetzt am meisten bringt</h3>
          <p>Die Reihenfolge ist ein Vorschlag aus deinen Markierungen und Ergebnissen. Selbst als unsicher markierte Themen zuerst, danach der größte Abstand zur Prüfungsreife.</p>
        </div>
        {recommendations.length ? (
          <ul className="dc-readiness__topics" aria-label="Was jetzt am meisten bringt">
            {recommendations.map((rec) => (
              <li key={rec.key} className="dc-readiness__topic" data-readiness-topic={rec.topic}>
                <div className="dc-readiness__topic-copy">
                  <div className="dc-readiness__topic-meta">
                    <span className="learn-pill">{rec.subjectName}</span>
                    {rec.percent !== null ? (
                      <span className="dc-readiness__topic-gap">{rec.gap} Punkte Abstand</span>
                    ) : null}
                  </div>
                  <strong>{rec.topic}</strong>
                  <p>{rec.reason}</p>
                </div>
                <div className="dc-readiness__topic-actions">
                  <button
                    type="button"
                    className="btn btn--primary btn--sm"
                    onClick={() => onPractice?.(rec)}
                    data-readiness-action="practice"
                  >
                    <BookOpen size={15} aria-hidden="true" />
                    Jetzt üben
                  </button>
                  {onOpenCards ? (
                    <button
                      type="button"
                      className="btn btn--ghost btn--sm"
                      onClick={() => onOpenCards(rec)}
                      data-readiness-action="cards"
                    >
                      <Layers size={15} aria-hidden="true" />
                      Karten
                    </button>
                  ) : null}
                  {onOpenMock ? (
                    <button
                      type="button"
                      className="btn btn--ghost btn--sm"
                      onClick={() => onOpenMock(rec)}
                      data-readiness-action="mock"
                    >
                      <BookOpenCheck size={15} aria-hidden="true" />
                      Probeklausur
                    </button>
                  ) : null}
                </div>
              </li>
            ))}
          </ul>
        ) : (
          <p className="dc-readiness__empty">
            Noch keine Themen für einen Vorschlag. Sobald Themen oder Ergebnisse in der App sind,
            steht hier, was am meisten bringt.
          </p>
        )}
      </div>
      ) : null}
    </section>
  );
}
