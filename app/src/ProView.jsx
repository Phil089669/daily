import './css/lazy.css';
import { useState } from 'react';
import { ArrowLeft, Check, ChevronDown, Info, Sparkles } from 'lucide-react';
import {
  AI_PLANS,
  AI_PLAN_BY_ID,
  formatActionsCount,
  formatPlanActionLine,
  formatPlanPriceLine,
} from '../../src/lib/aiPlans.js';
import CheckoutLegalNotice from './CheckoutLegalNotice.jsx';
import CheckoutPreview, { SubscriptionArea } from './PaymentPreview.jsx';
import PaymentWaitlistCard from './PaymentWaitlistCard.jsx';
import { legalHref } from './legal.js';
import { PAYMENT_CONNECTED, PAYMENT_FREE_NOTE } from './payment.js';

/**
 * Dayclear Pro: honest plan overview. Payment is not connected yet, so the
 * buy buttons stay inactive and say so. The checkout preview is only reachable
 * in the explicit development preview; no fake ratings, no fake payment.
 */
export default function ProView({ quota, onNavigate, hasLearning = false, paymentPreview = false }) {
  const currentPlanId = quota?.planId || 'free';
  const currentPlan = AI_PLAN_BY_ID[currentPlanId] || AI_PLAN_BY_ID.free;
  const canOpenCheckout = PAYMENT_CONNECTED === true || paymentPreview === true;
  const [checkoutPlanId, setCheckoutPlanId] = useState(null);

  if (checkoutPlanId && canOpenCheckout) {
    return (
      <CheckoutPreview
        planId={checkoutPlanId}
        currentPlanId={currentPlanId}
        onBack={() => setCheckoutPlanId(null)}
      />
    );
  }

  return (
    <div className="view pro-view">
      <section className="pro-hero glass" aria-labelledby="pro-title">
        <span className="pill pill--accent">
          <Sparkles size={13} aria-hidden="true" />
          Dayclear Pro
        </span>
        <h2 id="pro-title">Dayclear Pro</h2>
        <p className="pro-hero__lead">
          Dayclear ist gerade kostenlos nutzbar. Fünf Pläne mit klaren Preisen zeigen, was später
          geplant ist; bezahlen, abonnieren oder wechseln kann man noch nichts. Bei Frei bis Alles
          zählt die Zahl der KI-Aktionen pro Monat. Unlimited hat keine Monatsgrenze in der App; KI-Anfragen
          laufen über deinen eigenen Schlüssel oder eine faire Tagesgrenze. Alle Funktionen ohne
          KI sind in jedem Plan frei.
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
                {quota.unlimited
                  ? `${formatActionsCount(quota.used)} KI-Aufrufe genutzt · keine Monatsgrenze`
                  : `${formatActionsCount(quota.used)} verbraucht · ${formatActionsCount(quota.remaining)} übrig`}
              </strong>
              <small>Zeitraum bis {quota.validUntilLabel}</small>
            </div>
          ) : null}
        </div>

        <div className="pro-payment-note" role="note">
          <Info size={18} aria-hidden="true" />
          <div>
            <strong>Dayclear ist gerade kostenlos nutzbar. Die Bezahlung ist noch nicht möglich.</strong>
            <p>
              {PAYMENT_FREE_NOTE} Du kannst hier nichts kaufen, abonnieren oder wechseln. Die Pläne
              zeigen nur die geplanten Preise und KI-Aktionen. Dayclear hat keine Konten und keinen
              Server; der Plan gilt auf diesem Gerät und wird nicht serverseitig geprüft.
              {paymentPreview ? ' Du siehst gerade die interne Vorschau; es wird keine Zahlung ausgelöst.' : ''}
            </p>
          </div>
        </div>

        {canOpenCheckout ? <CheckoutLegalNotice className="pro-checkout-legal" /> : null}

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
          <h3 id="pro-plans-title">Die fünf Pläne</h3>
          <p>
            Der Unterschied liegt bei der Zahl der KI-Aktionen pro Monat. Unlimited hat keine
            Monatsgrenze in der App; KI-Aufrufe laufen über deinen eigenen Schlüssel und eine
            faire Tagesgrenze.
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
                <details className="dc-plan-details" name="dc-pro" data-plan-details={plan.id}>
                  <summary>
                    <span className="pro-plan__head">
                      <h4>{plan.name}</h4>
                      {isCurrent ? <span className="pill pill--accent">Aktueller Plan</span> : null}
                    </span>
                    <span className="pro-plan__price">{formatPlanPriceLine(plan)}</span>
                    <span className="pro-plan__actions">{formatPlanActionLine(plan)}</span>
                    <span className="dc-plan-details__hint">
                      'Leistungen ansehen'
                      <ChevronDown size={16} aria-hidden="true" />
                    </span>
                  </summary>
                  <div className="pro-plan__body">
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
                      <span className="pro-plan__state pro-plan__state--current">
                        Dein aktueller Plan auf diesem Gerät
                      </span>
                    ) : canOpenCheckout && paid ? (
                      <button
                        type="button"
                        className="btn btn--soft pro-plan__buy"
                        data-open-checkout={plan.id}
                        onClick={() => setCheckoutPlanId(plan.id)}
                      >
                        Bestätigungs-Vorschau öffnen (nur Test)
                      </button>
                    ) : (
                      <span className="pro-plan__state">
                        {paid ? 'Noch nicht buchbar – Bezahlung in Vorbereitung' : 'Planwechsel noch nicht möglich'}
                      </span>
                    )}
                  </div>
                </details>
              </article>
            );
          })}
        </div>
      </section>

      <PaymentWaitlistCard />

      {canOpenCheckout ? <SubscriptionArea currentPlanId={currentPlanId} /> : null}

      <details className="dc-fold dc-pro-explain glass" name="dc-pro" data-pro-explain>
        <summary>
          <h3 id="pro-explain-title">Was eine KI-Aktion ist</h3>
          <ChevronDown size={18} aria-hidden="true" />
        </summary>
        <div className="dc-pro-explain__body">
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
          <li>
            <strong>Prüfung auf diesem Gerät:</strong> Plan, Monatszähler und Tagesgrenze liegen
            im Browser. Es gibt noch keine serverseitige Prüfung; mit Zugriff auf das Gerät lassen
            sich diese Grenzen ändern. Die Bezahlung ist noch nicht angeschlossen.
          </li>
          <li>
            <strong>Unlimited ehrlich erklärt:</strong> Keine Monatsgrenze in der App für
            Aktionen. KI-Anfragen laufen über deinen eigenen Schlüssel (du zahlst direkt beim
            Anbieter) und höchstens 8 Aufrufe pro Tag. Dayclear bezahlt keine KI und verspricht
            keine unbegrenzten Gratis-Aufrufe.
          </li>
        </ul>
        </div>
      </details>
    </div>
  );
}
