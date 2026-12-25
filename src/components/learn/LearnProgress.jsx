import { useMemo } from 'react';
import '../../../app/src/css/lazy.css';
import {
  ArrowRight,
  BarChart3,
  Info,
  Minus,
  TrendingDown,
  TrendingUp,
} from 'lucide-react';
import { SubjectBadge } from './SubjectGlyph.jsx';
import { formatDuration } from '../../lib/dates.js';
import {
  PROGRESS_TOO_LITTLE,
  buildProgressReport,
} from '../../../app/src/fortschritt.js';

const TREND_ICONS = {
  besser: TrendingUp,
  gleich: Minus,
  schlechter: TrendingDown,
  none: Minus,
};

function AccuracyLine({ correctPct, correct, attempts }) {
  return (
    <div className="dc-fortschritt-accuracy">
      <div className="dc-fortschritt-bar" aria-hidden="true">
        <span className={`dc-w-${Math.max(0, Math.min(100, Math.round(correctPct)))}`} />
      </div>
      <p className="dc-fortschritt-accuracy__text">
        <strong>{correctPct} %</strong> richtig
        <span>
          {' '}
          · {correct} von {attempts} {attempts === 1 ? 'Aufgabe' : 'Aufgaben'}
        </span>
      </p>
    </div>
  );
}

function TopicRow({ topic, level = 4 }) {
  const Heading = `h${level}`;
  const TrendIcon = TREND_ICONS[topic.trend] || Minus;
  return (
    <li
      className="dc-fortschritt-topic"
      data-fortschritt-topic={topic.title}
      data-fortschritt-readiness={topic.readiness}
      data-fortschritt-trend={topic.trend}
    >
      <div className="dc-fortschritt-topic__head">
        <Heading className="dc-fortschritt-topic__title">{topic.title}</Heading>
        <span className={`dc-fortschritt-ready is-${topic.readiness}`} data-fortschritt-ready>
          Prüfungsreife: <strong>{topic.readinessLabel}</strong>
        </span>
      </div>

      {topic.tooLittle ? (
        <p className="dc-fortschritt-toofew" data-fortschritt-toofew>
          Richtig: {PROGRESS_TOO_LITTLE}.
        </p>
      ) : (
        <AccuracyLine
          correctPct={topic.correctPct}
          correct={topic.correct}
          attempts={topic.attempts}
        />
      )}

      <dl className="dc-fortschritt-facts">
        <div>
          <dt>Versuche</dt>
          <dd data-fortschritt-attempts>{topic.attempts}</dd>
        </div>
        <div>
          <dt>Trend</dt>
          <dd className={`dc-fortschritt-trend is-${topic.trend}`}>
            <TrendIcon size={14} aria-hidden="true" />
            <span data-fortschritt-trend-label>{topic.trendLabel}</span>
          </dd>
        </div>
        <div className="dc-fortschritt-facts__review">
          <dt>Nächste Wiederholung</dt>
          <dd data-fortschritt-review={topic.review.status}>{topic.reviewLabel}</dd>
        </div>
      </dl>

      {topic.trendDetail ? (
        <p className="dc-fortschritt-topic__note">{topic.trendDetail}.</p>
      ) : null}
      {topic.attempts === 0 ? (
        <p className="dc-fortschritt-topic__note">Noch keine Aufgaben zu diesem Thema.</p>
      ) : null}
    </li>
  );
}

function OwnerCard({ owner, unmapped = false }) {
  const headingLevel = unmapped ? 4 : 3;
  const Heading = `h${headingLevel}`;
  const cardHeadingId = `dc-fortschritt-card-${owner.key.replace(/[^a-zA-Z0-9]+/g, '-')}`;
  const missing = Math.max(0, 3 - owner.attempts);
  return (
    <article
      className={`glass panel-pad dc-fortschritt-subject${unmapped ? ' is-unmapped' : ''}`}
      data-fortschritt-subject={unmapped ? undefined : owner.name}
      data-fortschritt-unmapped={unmapped ? owner.name : undefined}
      data-fortschritt-owner={owner.key}
      aria-labelledby={cardHeadingId}
    >
      <div className="dc-fortschritt-subject__head">
        <Heading id={cardHeadingId} className="dc-fortschritt-subject__title">
          <SubjectBadge subject={owner.subject || owner} />
        </Heading>
        <span className="learn-pill">
          {owner.attempts} {owner.attempts === 1 ? 'Versuch' : 'Versuche'}
        </span>
      </div>

      {owner.tooLittle ? (
        <p className="dc-fortschritt-subject__summary" data-fortschritt-subject-summary>
          {owner.attempts === 0
            ? 'Noch keine Aufgaben in diesem Fach. '
            : `Richtig: ${PROGRESS_TOO_LITTLE}. `}
          {owner.attempts === 0 ? `Richtig: ${PROGRESS_TOO_LITTLE}.` : null}
          {owner.attempts > 0 && missing > 0 ? (
            <span>
              Noch {missing} {missing === 1 ? 'Versuch' : 'Versuche'} bis zu einer Aussage.
            </span>
          ) : null}
        </p>
      ) : (
        <AccuracyLine
          correctPct={owner.correctPct}
          correct={owner.correct}
          attempts={owner.attempts}
        />
      )}

      {unmapped && owner.hint ? (
        <p className="dc-fortschritt-unmapped__hint">{owner.hint}</p>
      ) : null}

      {owner.attempts > 0 && owner.sourceLabels?.length ? (
        <p className="dc-fortschritt-subject__meta">
          Aus {owner.sourceLabels.join(', ')}
          {owner.minutes > 0 ? ` · ${formatDuration(owner.minutes)}` : ''}
        </p>
      ) : null}

      {owner.topics.length ? (
        <ul className="dc-fortschritt-topics" aria-label={`Themen in ${owner.name}`}>
          {owner.topics.map((topic) => (
            <TopicRow key={topic.key} topic={topic} level={unmapped ? 5 : 4} />
          ))}
        </ul>
      ) : (
        <p className="dc-fortschritt-subject__empty">
          Noch keine Themen oder Aufgaben. Übe im Übungsbestand, in der Prüfungssimulation oder im
          Lernplan – die Ergebnisse erscheinen dann hier.
        </p>
      )}
    </article>
  );
}

/**
 * Runde 35: „Fortschritt“ ersetzt die alte Statistik im bestehenden Fortschritt-
 * Bereich des Prüfungstrainers. Kein neuer Reiter, keine neue Navigation.
 * Wochenwerte, Themenwerte und Prüfungsreife kommen nur aus echten Ergebnissen;
 * bei zu wenig Versuchen steht die ehrliche Lücke da.
 */
export default function LearnProgress({
  state,
  learning,
  today,
  onOpenTab,
  onNavigate,
  showWeeklyLink = true,
}) {
  const sourceLearning =
    state && state.learning && typeof state.learning === 'object'
      ? state.learning
      : learning && typeof learning === 'object'
        ? learning
        : {};
  const report = useMemo(
    () => buildProgressReport({ learning: sourceLearning, today }),
    [sourceLearning, today],
  );
  const { week, weeks, subjects, unmapped, totals } = report;
  const hasWeeks = weeks.some((entry) => entry.hasData);
  const openSubjects = () => {
    if (typeof onOpenTab === 'function') onOpenTab('subjects');
    else if (typeof onNavigate === 'function') onNavigate('learn', 'subjects');
  };

  return (
    <div className="learn-panel dc-fortschritt" data-fortschritt>
      <div className="learn-section-head dc-fortschritt__head">
        <div>
          <span className="learn-pill">
            <BarChart3 size={13} aria-hidden="true" />
            Ehrlich gezählt
          </span>
          <h2 className="dc-fortschritt__title">Fortschritt</h2>
          <p className="learn-quiet">
            Dein Lernstand aus Übungsbestand, Prüfungs-Simulation, Lernplan und
            Prüfungstrainer. Nur echte Ergebnisse, keine Schätzwerte.
          </p>
        </div>
        {onNavigate && showWeeklyLink ? (
          <button
            type="button"
            className="btn btn--soft btn--sm"
            onClick={() => onNavigate('weekly')}
          >
            Wochenübersicht
            <ArrowRight size={15} aria-hidden="true" />
          </button>
        ) : null}
      </div>

      <section
        className="glass panel-pad dc-fortschritt-week"
        aria-labelledby="dc-fortschritt-week-title"
        data-fortschritt-week
      >
        <div className="dc-fortschritt-week__head">
          <div>
            <h3 id="dc-fortschritt-week-title" className="dc-fortschritt-heading">
              Diese Woche
            </h3>
            <p className="learn-quiet">
              {week.rangeLabel} · Montag bis Sonntag · nur beantwortete Aufgaben
            </p>
          </div>
          {week.hasData ? (
            <span className="learn-pill">
              {week.tasks} {week.tasks === 1 ? 'Aufgabe' : 'Aufgaben'} diese Woche
            </span>
          ) : null}
        </div>

        <dl className="dc-fortschritt-stats">
          <div>
            <dt>Aufgaben</dt>
            <dd data-fortschritt-week-tasks>{week.tasks}</dd>
          </div>
          <div>
            <dt>Richtig</dt>
            <dd data-fortschritt-week-correct>{week.correct}</dd>
          </div>
          <div>
            <dt>Minuten</dt>
            <dd data-fortschritt-week-minutes>{week.minutes}</dd>
          </div>
        </dl>

        {!week.hasData ? (
          <p className="dc-fortschritt-empty-line">
            Diese Woche hast du noch keine Aufgaben geübt. Sobald du übst, stehen hier echte Werte.
          </p>
        ) : null}

        <div className="dc-fortschritt-weeks-wrap">
          <h4 id="dc-fortschritt-weeks-title" className="dc-fortschritt-subtitle">
            Verlauf der letzten Wochen
          </h4>
          {hasWeeks ? (
            <ol
              className="dc-fortschritt-weeks"
              aria-labelledby="dc-fortschritt-weeks-title"
              data-fortschritt-weeks
            >
              {weeks.map((entry) => (
                <li
                  key={entry.key}
                  className={`dc-fortschritt-week-item${entry.isCurrent ? ' is-current' : ''}`}
                  data-fortschritt-week-key={entry.key}
                >
                  <div className="dc-fortschritt-week-item__top">
                    <span>{entry.isCurrent ? 'Diese Woche' : entry.rangeLabel}</span>
                    <strong>
                      {entry.tasks} {entry.tasks === 1 ? 'Aufgabe' : 'Aufgaben'}
                    </strong>
                  </div>
                  <div className="dc-fortschritt-bar dc-fortschritt-bar--week" aria-hidden="true">
                    <span className={`dc-w-${entry.barWidth}`} />
                  </div>
                  <p className="dc-fortschritt-week-item__meta">
                    {entry.hasData
                      ? `${entry.correct} richtig · ${entry.minutes} Min.`
                      : 'keine Aufgaben'}
                  </p>
                </li>
              ))}
            </ol>
          ) : (
            <p className="learn-quiet">
              Noch keine Wochenwerte. Der Verlauf entsteht aus deinen ersten Übungen.
            </p>
          )}
        </div>
      </section>

      <section className="dc-fortschritt-subjects" aria-label="Fächer und Themen">
        <div className="dc-fortschritt-subjects__intro">
          <h3 className="dc-fortschritt-heading">Fächer und Themen</h3>
          <p className="learn-quiet">
            Ergebnisse aus Übungsbestand, Prüfungs-Simulation und Lernplan zählen im passenden
            selbst angelegten Fach. Jede Aufgabe zählt einmal, auch wenn sie über zwei Wege kam.
          </p>
        </div>

        {totals.hasData ? (
          <p className="dc-fortschritt-summary-line">
            Gesamt: {totals.attempts} {totals.attempts === 1 ? 'Aufgabe' : 'Aufgaben'} ·{' '}
            {totals.correct} richtig · {totals.minutes} Min.
          </p>
        ) : null}

        {subjects.length ? (
          <div className="dc-fortschritt-list">
            {subjects.map((subject) => (
              <OwnerCard key={subject.key} owner={subject} />
            ))}
          </div>
        ) : (
          <div className="glass panel-pad dc-fortschritt-empty" data-fortschritt-empty>
            <h3 className="dc-fortschritt-heading">Noch kein eigenes Fach</h3>
            <p className="learn-quiet">
              Lege unter Lernen dein erstes Fach an, zum Beispiel Mathematik. Ergebnisse aus
              Übungsbestand, Prüfungs-Simulation und Lernplan erscheinen dann automatisch hier.
            </p>
            <button type="button" className="btn btn--soft btn--sm" onClick={openSubjects}>
              Zu den Fächern
              <ArrowRight size={15} aria-hidden="true" />
            </button>
          </div>
        )}

        {unmapped.length ? (
          <div className="dc-fortschritt-unmapped" data-fortschritt-unmapped-list>
            <h3 className="dc-fortschritt-heading">Ohne eigenes Fach</h3>
            <p className="learn-quiet">
              Diese Ergebnisse haben noch kein passendes Fach. Sie zählen in der Wochenübersicht
              mit. Lege unter Lernen ein Fach mit passendem Namen an, damit sie in dessen
              Fortschritt erscheinen.
            </p>
            <div className="dc-fortschritt-list">
              {unmapped.map((group) => (
                <OwnerCard key={group.key} owner={group} unmapped />
              ))}
            </div>
          </div>
        ) : null}
      </section>

      <p className="dc-fortschritt__note">
        <Info size={15} aria-hidden="true" />
        <span>
          Nur beantwortete Aufgaben zählen. Eine Aufgabe zählt einmal, auch wenn sie über zwei Wege
          kam. „Richtig“ heißt: volle Punktzahl erreicht. Die Prüfungsreife ist ein Wort aus deinen
          Ergebnissen, keine Vorhersage. Ab 3 Versuchen gibt es eine Aussage; davor steht hier
          ausdrücklich „noch zu wenige Aufgaben für eine Aussage“. Minuten sind gemessene Zeit oder
          die gespeicherte Dauer der Runde. Prozentwerte sind gerundet.
        </span>
      </p>
    </div>
  );
}
