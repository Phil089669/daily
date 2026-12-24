import { LineChart } from 'lucide-react';
import { buildTopicWeeklyInsight } from './topicHistory.js';

const CHART_W = 300;
const CHART_H = 84;
const PAD_X = 12;
const PAD_Y = 12;

function chartPoints(points, days) {
  const spanX = CHART_W - PAD_X * 2;
  const spanY = CHART_H - PAD_Y * 2;
  const safeDays = Math.max(1, days - 1);
  return points.map((point) => ({
    ...point,
    x: PAD_X + (point.index / safeDays) * spanX,
    y: PAD_Y + (1 - point.percent / 100) * spanY,
  }));
}

/**
 * Short weekly paragraph about the safe-topic share over time plus the small
 * curve from the app's own daily values. Before two weeks of data exist it
 * says "Noch zu wenig Daten" instead of guessing.
 */
export default function TopicWeeklySummary({ state, today, showLearning = true }) {
  if (showLearning === false) return null;
  const learning = state?.learning || {};
  const insight = buildTopicWeeklyInsight(learning, today);
  const curve = insight.curve || { points: [], segments: [], days: 14, recordedDays: 0 };
  const points = chartPoints(curve.points || [], curve.days || 14);
  const byIndex = new Map(points.map((point) => [point.index, point]));
  const segments = (curve.segments || [])
    .map((segment) => segment.map((point) => byIndex.get(point.index)).filter(Boolean))
    .filter((segment) => segment.length > 0);
  const label = (curve.days || 14) === 14 ? 'letzte 14 Tage' : `letzte ${curve.days} Tage`;

  return (
    <section
      className="glass topic-weekly-progress"
      aria-labelledby="topic-weekly-title"
      data-topic-weekly
    >
      <div className="topic-weekly-progress__head">
        <span className="icon-tile tone-teal" aria-hidden="true">
          <LineChart size={18} />
        </span>
        <div>
          <h3 id="topic-weekly-title">Stoffliste über die Zeit</h3>
          <p>Dein sicherer Anteil, einmal pro Tag festgehalten.</p>
        </div>
      </div>

      <p
        className={`topic-weekly-progress__text${insight.ready ? '' : ' is-not-ready'}`}
        data-topic-weekly-summary
        data-topic-weekly-ready={insight.ready ? 'true' : 'false'}
        role="status"
      >
        {insight.text}
      </p>

      {insight.ready && points.length ? (
        <figure className="topic-weekly-progress__figure" data-topic-curve>
          <figcaption>
            Sicherer Anteil insgesamt, {label}
            {curve.recordedDays && curve.days
              ? ` · ${curve.recordedDays} von ${curve.days} Tagen mit Wert`
              : ''}
          </figcaption>
          <svg
            className="topic-weekly-progress__chart"
            viewBox={`0 0 ${CHART_W} ${CHART_H}`}
            role="img"
            aria-label={`Verlauf des sicheren Anteils insgesamt in den ${label}: ${points
              .map((point) => `${point.percent} Prozent (gerundet)`)
              .join(', ')}. Tage ohne Eintrag bleiben leer.`}
          >
            <line
              x1={PAD_X}
              x2={CHART_W - PAD_X}
              y1={PAD_Y}
              y2={PAD_Y}
              className="topic-weekly-progress__grid"
            />
            <line
              x1={PAD_X}
              x2={CHART_W - PAD_X}
              y1={CHART_H / 2}
              y2={CHART_H / 2}
              className="topic-weekly-progress__grid"
            />
            <line
              x1={PAD_X}
              x2={CHART_W - PAD_X}
              y1={CHART_H - PAD_Y}
              y2={CHART_H - PAD_Y}
              className="topic-weekly-progress__grid"
            />
            {segments.map((segment, index) =>
              segment.length > 1 ? (
                <polyline
                  key={`line-${index}`}
                  points={segment.map((point) => `${point.x.toFixed(1)},${point.y.toFixed(1)}`).join(' ')}
                  className="topic-weekly-progress__line"
                />
              ) : null,
            )}
            {points.map((point) => (
              <circle
                key={point.date}
                cx={point.x.toFixed(1)}
                cy={point.y.toFixed(1)}
                r="3"
                className="topic-weekly-progress__dot"
                data-topic-curve-point={point.date}
                data-topic-curve-percent={point.percent}
              />
            ))}
          </svg>
          <p className="topic-weekly-progress__foot">
            {curve.missingDates?.length
              ? `Fehlende Tage (${curve.missingDates.length}) bleiben leer, statt geschätzt zu werden. Prozentwerte sind gerundet.`
              : 'Alle Tage im Zeitraum haben einen Wert. Prozentwerte sind gerundet.'}
          </p>
        </figure>
      ) : null}
    </section>
  );
}
