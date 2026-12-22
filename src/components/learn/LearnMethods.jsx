import { ChevronRight, Clock, Lightbulb } from 'lucide-react';
import { LEARNING_METHODS, recommendStudyMethod } from '../../lib/study.js';

export default function LearnMethods({ state, today, onOpenTab }) {
  const recommendation = recommendStudyMethod({ state, today });

  return (
    <div className="learn-panel">
      <section className="glass panel-pad learn-method-rec" aria-labelledby="learn-method-rec-title">
        <div className="learn-method-rec__icon" aria-hidden="true">
          <Lightbulb size={20} />
        </div>
        <div className="learn-method-rec__body">
          <h3 id="learn-method-rec-title" className="learn-section-title">
            Heute dran: {recommendation.title}
          </h3>
          <p>{recommendation.reason}</p>
          <p className="learn-quiet">
            Die Empfehlung richtet sich nach dem, was heute ansteht: fällige Karten, offene
            falsche Fragen, Lernplan-Aufgaben und die nächste Arbeit.
          </p>
        </div>
        {recommendation.actionLabel ? (
          <button
            type="button"
            className="btn btn--primary btn--sm"
            onClick={() => onOpenTab(recommendation.tab)}
          >
            {recommendation.actionLabel}
            <ChevronRight size={15} aria-hidden="true" />
          </button>
        ) : null}
      </section>

      <div className="learn-methods-grid">
        {LEARNING_METHODS.map((method) => {
          const active = recommendation.methodId === method.id;
          return (
            <article
              key={method.id}
              className={`glass learn-method-card${active ? ' is-recommended' : ''}`}
            >
              <div className="learn-method-card__head">
                <div>
                  <h3>{method.title}</h3>
                  <p className="learn-quiet">{method.lead}</p>
                </div>
                <span className="learn-pill">{method.duration}</span>
              </div>
              {active ? (
                <span className="learn-pill tone-teal learn-method-card__badge">
                  Für heute empfohlen
                </span>
              ) : null}
              <ol className="learn-method-card__steps">
                {method.steps.map((step) => (
                  <li key={step}>{step}</li>
                ))}
              </ol>
              <p className="learn-method-card__tip">
                <Clock size={14} aria-hidden="true" />
                <span>{method.tip}</span>
              </p>
            </article>
          );
        })}
      </div>
    </div>
  );
}
