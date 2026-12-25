import { ArrowRight, Sparkles } from 'lucide-react';
import {
  formatActionsCount,
  formatPlanActionLine,
  quotaExhaustedMessage,
  quotaLowMessage,
} from '../lib/aiPlans.js';

/**
 * Small line shown next to every button that starts a KI action.
 * Example: "kostet 1 von 27 Aktionen".
 */
export function AiCost({ quota, cost = 1, free = false, className = '' }) {
  if (free) {
    return (
      <span className={`ai-cost ai-cost--free${className ? ` ${className}` : ''}`}>
        kostet keine Aktion
      </span>
    );
  }
  if (!quota) return null;
  let text;
  if (quota.unlimited) {
    text = `kostet ${formatActionsCount(cost)} ${cost === 1 ? 'KI-Aktion' : 'KI-Aktionen'} · keine Monatsgrenze`;
  } else if (quota.remaining <= 0) {
    text = 'keine Aktion mehr übrig';
  } else {
    const noun = quota.remaining === 1 ? 'Aktion' : 'Aktionen';
    text = `kostet ${formatActionsCount(cost)} von ${formatActionsCount(quota.remaining)} ${noun}`;
  }
  return (
    <span
      className={`ai-cost${quota.remaining <= 0 ? ' is-empty' : ''}${className ? ` ${className}` : ''}`}
    >
      {text}
    </span>
  );
}

/**
 * Calm plan card for settings and the learning area. Shows plan, used,
 * remaining and the period end, and gives a friendly way to the plan page
 * when 5 or 0 actions are left.
 */
export function PlanStatusCard({ quota, onOpenPro, compact = false }) {
  if (!quota) return null;
  const lowText = quotaLowMessage(quota);
  const notice = quota.exhausted ? quotaExhaustedMessage(quota) : lowText;
  return (
    <section
      className={`plan-status${compact ? ' plan-status--compact' : ''}${
        quota.exhausted ? ' is-exhausted' : lowText ? ' is-low' : ''
      }`}
      aria-label="Dein KI-Plan"
      data-plan={quota.planId}
    >
      <div className="plan-status__head">
        <span className="plan-status__plan">
          <Sparkles size={14} aria-hidden="true" />
          <strong>{quota.plan.name}</strong>
        </span>
        <span className="plan-status__period">bis {quota.validUntilLabel}</span>
      </div>

      <div className="plan-status__main">
        <div className="plan-status__numbers">
          {quota.unlimited ? (
            <>
              <strong>Keine Monatsgrenze in der App</strong>
              <span>
                {formatActionsCount(quota.used)} KI-Aktionen genutzt · {quota.monthLabel}
              </span>
            </>
          ) : (
            <>
              <strong>
                {formatActionsCount(quota.remaining)} von {formatActionsCount(quota.limit)}{' '}
                {quota.limit === 1 ? 'Aktion' : 'Aktionen'} übrig
              </strong>
              <span>
                {formatActionsCount(quota.used)} KI-Aktionen verbraucht · {quota.monthLabel}
              </span>
            </>
          )}
        </div>
        {quota.unlimited ? null : (
          <div
            className="plan-status__bar"
            role="progressbar"
            aria-label="KI-Aktionen in diesem Monat verbraucht"
            aria-valuemin="0"
            aria-valuemax={quota.limit}
            aria-valuenow={Math.min(quota.used, quota.limit)}
          >
            <span style={{ width: `${quota.percentUsed}%` }} />
          </div>
        )}
      </div>

      {notice ? (
        <div className="plan-status__notice" role="status">
          <p>{notice}</p>
          {onOpenPro ? (
            <button type="button" className="btn btn--soft btn--sm" onClick={onOpenPro}>
              Dayclear Pro ansehen
              <ArrowRight size={15} aria-hidden="true" />
            </button>
          ) : null}
        </div>
      ) : null}

      <div className="plan-status__foot">
        <span>{formatPlanActionLine(quota.plan)}</span>
        {onOpenPro && !notice ? (
          <button type="button" className="text-link plan-status__link" onClick={onOpenPro}>
            Pläne ansehen
            <ArrowRight size={14} aria-hidden="true" />
          </button>
        ) : null}
      </div>
      <p className="plan-status__free">
        Ansehen, Wiederholen, Wiederverwenden und Teilen kosten keine Aktion.
      </p>
    </section>
  );
}
