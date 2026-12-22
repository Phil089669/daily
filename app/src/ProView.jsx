import { ArrowLeft, Check, Info, Sparkles } from 'lucide-react';
import {
  AI_PLANS,
  AI_PLAN_BY_ID,
  formatActionsCount,
  formatPlanActionLine,
  formatPlanPriceLine,
} from '../../src/lib/aiPlans.js';
import CheckoutLegalNotice from './CheckoutLegalNotice.jsx';
import { legalHref } from './legal.js';

/**
 * Dayclear Pro: honest plan overview. Payment is not connected yet, so the
 * buy buttons stay inactive and say so. No fake ratings, no fake checkout.
 */
export default function ProView({ quota, onNavigate, hasLearning = false }) {
  const currentPlanId = quota?.planId || 'free';
  const currentPlan = AI_PLAN_BY_ID[currentPlanId] || AI_PLAN_BY_ID.free;

  return (
    <div className="view pro-view">
      <section className="pro-hero glass" aria-labelledby="pro-title">
        <span className="pill pill--accent">
          <Sparkles size={13} aria-hidden="true" />
          Dayclear Pro
        </span>
        <h2 id="pro-title">Dayclear Pro</h2>
        <p className="pro-hero__lead">
          Vier Pläne mit klaren Preisen und einer einfachen Grenze: der Zahl der KI-Aktionen pro
          Monat. Alle Funktionen ohne KI sind in jedem Plan frei. Es gibt keine erfundenen
          Bewertungen und keine versteckten Unterschiede.
        </p>

        <div className="pro-current" role="status">
          <div>
            <span>Dein aktueller Plan auf diesem Gerät</span>
            <strong>{currentPlan.name}</strong>
          </div>
          {quota ? (
            <div>
              <span>Diesen Monat</span>
              <strong>
                {formatActionsCount(quota.used)} verbraucht · {formatActionsCount(quota.remaining)}{' '}
                übrig
              </strong>
              <small>Zeitraum bis {quota.validUntilLabel}</small>
            </div>
          ) : null}
        </div>

        <div className="pro-payment-note" role="note">
          <Info size={18} aria-hidden="true" />
          <div>
            <strong>Die Bezahlung ist noch in Vorbereitung.</strong>
            <p>
              Du kannst hier noch nichts kaufen und keinen Plan wechseln. Dayclear hat keine
              Konten und keinen Server; der Plan gilt auf diesem Gerät. Sobald die Bezahlung
              angeschlossen ist, lässt sich der Plan hier wechseln. Bis dahin bleibt es beim
              aktuellen Plan.
            </p>
          </div>
        </div>

        <CheckoutLegalNotice className="pro-checkout-legal" />

        <div className="pro-hero__actions">
          <button type="button" className="btn btn--soft btn--sm" onClick={() => onNavigate?.('settings')}>
            <ArrowLeft size={15} aria-hidden="true" />
            Zu den Einstellungen
          </button>
          {hasLearning ? (
            <button type="button" className="btn btn--ghost btn--sm" onClick={() => onNavigate?.('learn')}>
              Zum Lernen
            </button>
          ) : null}
          <a className="btn btn--ghost btn--sm" href={legalHref('')}>
            Rechtliches
          </a>
        </div>
      </section>

      <section aria-labelledby="pro-plans-title">
        <div className="pro-section-head">
          <h3 id="pro-plans-title">Die vier Pläne</h3>
          <p>
            Der Unterschied zwischen den Plänen ist die Zahl der KI-Aktionen pro Monat. Alles
            andere bleibt gleich.
          </p>
        </div>

        <div className="pro-plans">
          {AI_PLANS.map((plan) => {
            const isCurrent = plan.id === currentPlanId;
            const paid = plan.priceMonthlyCents > 0;
            return (
              <article
                key={plan.id}
                className={`pro-plan glass${isCurrent ? ' is-current' : ''}`}
                data-plan={plan.id}
              >
                <header className="pro-plan__head">
                  <h4>{plan.name}</h4>
                  {isCurrent ? <span className="pill pill--accent">Aktueller Plan</span> : null}
                </header>

                <p className="pro-plan__price">{formatPlanPriceLine(plan)}</p>
                <p className="pro-plan__actions">{formatPlanActionLine(plan)}</p>
                <p className="pro-plan__summary">{plan.summary}</p>

                <ul className="pro-plan__list">
                  {plan.includes.map((feature) => (
                    <li key={feature}>
                      <Check size={15} aria-hidden="true" />
                      <span>{feature}</span>
                    </li>
                  ))}
                </ul>

                {isCurrent ? (
                  <button type="button" className="btn btn--soft pro-plan__buy" disabled>
                    Aktueller Plan
                  </button>
                ) : (
                  <button
                    type="button"
                    className="btn btn--soft pro-plan__buy"
                    disabled
                    aria-disabled="true"
                  >
                    {paid ? 'Kaufen – Bezahlung in Vorbereitung' : 'Plan wechseln – in Vorbereitung'}
                  </button>
                )}
              </article>
            );
          })}
        </div>
      </section>

      <section className="pro-explain glass" aria-labelledby="pro-explain-title">
        <h3 id="pro-explain-title">Was eine KI-Aktion ist</h3>
        <ul>
          <li>
            <strong>Eine Aktion</strong> ist ein KI-Aufruf: Lernzettel, Karteikarten, Quiz,
            Probeklausur oder Prüfungstrainer erzeugen, Materialtext aus einem Foto auslesen,
            eine Antwort bewerten lassen oder Aufgaben und Projekte aus Text erstellen.
          </li>
          <li>
            <strong>Kostet keine Aktion:</strong> Ansehen, Wiederholen, Wiederverwenden und
            Teilen – auch nicht das Öffnen alter Materialien in „Meine Materialien“.
            Wiederholungen laufen ohne KI, zum Beispiel mit Musterantworten und gespeicherten
            Auswertungen.
          </li>
          <li>
            <strong>Zählt nicht als Aktion:</strong> Verbindungstest und Modellliste in den
            Einstellungen sowie das Anlegen und Bearbeiten eigener Inhalte von Hand.
          </li>
          <li>
            <strong>Monatszähler pro Gerät:</strong> Das Kontingent wird auf diesem Gerät gezählt
            und am Monatsanfang automatisch neu gesetzt. Deine gespeicherten Materialien bleiben
            dabei erhalten und nutzbar.
          </li>
          <li>
            <strong>Eigener KI-Schlüssel:</strong> Für KI-Aktionen brauchst du weiterhin deinen
            KI-Schlüssel in den Einstellungen. Die Pläne begrenzen die Zahl der Aktionen, nicht
            die Kosten deines Anbieters.
          </li>
        </ul>
      </section>
    </div>
  );
}
