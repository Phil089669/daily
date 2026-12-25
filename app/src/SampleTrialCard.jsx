import { useId, useState } from 'react';
import { buildSampleTrial, SAMPLE_TRIAL_LABEL, SAMPLE_TRIAL_NOTE } from './sampleTrial.js';
import { AI_CALL_LIMITS_TEXT } from '../../src/lib/aiPlans.js';

/**
 * Gratis-Testlauf: zeigt eine fest mitgelieferte Beispiel-Generation.
 * Kein Schlüssel, kein KI-Aufruf, kein Kontingentverbrauch.
 */
export default function SampleTrialCard({ compact = false, onOpenKey }) {
  const [open, setOpen] = useState(false);
  const titleId = useId();
  const trial = buildSampleTrial();

  return (
    <section
      className={`dc-sample${compact ? ' dc-sample--compact' : ''}`}
      data-sample-trial
      aria-labelledby={titleId}
    >
      <div className="dc-sample__head">
        <span className="dc-sample__tag">Gratis-Testlauf</span>
        <h2 id={titleId}>Beispiel ansehen – ohne Schlüssel</h2>
      </div>
      <p className="dc-sample__lead">
        {SAMPLE_TRIAL_LABEL}. Keine echte KI, kein Schlüssel, kostet 0 Aktionen.
      </p>
      <button
        type="button"
        className="btn btn--soft btn--sm dc-sample__toggle"
        data-sample-trial-toggle
        aria-expanded={open}
        onClick={() => setOpen((value) => !value)}
      >
        {open ? 'Beispiel ausblenden' : 'Beispiel-Generation öffnen'}
      </button>

      {open ? (
        <div
          className="dc-sample__result"
          data-sample-trial-result
          role="region"
          aria-label="Beispiel-Generation"
        >
          <div className="dc-sample__badges">
            <span>Beispiel</span>
            <span>kein Schlüssel</span>
            <span>0 Aktionen</span>
          </div>
          <p className="dc-sample__source">
            <strong>Mitgeliefertes Beispielmaterial:</strong> {trial.material.title} ({trial.material.subject})
          </p>
          <p className="dc-sample__material">{trial.material.text}</p>
          <h3>{trial.title}</h3>
          <ul className="dc-sample__cards">
            {trial.cards.map((card) => (
              <li key={card.front}>
                <strong>{card.front}</strong>
                <span>{card.back}</span>
              </li>
            ))}
          </ul>
          <p className="dc-sample__summary">{trial.summary}</p>
          <p className="dc-sample__meta">{SAMPLE_TRIAL_NOTE}</p>

          <div className="dc-sample__next" data-sample-next>
            <strong>So geht es mit deinem eigenen Schlüssel weiter</strong>
            <ol>
              <li>Google-Gemini-Schlüssel in Google AI Studio erstellen.</li>
              <li>In Dayclear: Einstellungen → KI → Schlüssel eintragen.</li>
              <li>Eigenes Material auswählen und eine Aktion starten.</li>
            </ol>
            <p>
              KI-Aufrufe laufen dann direkt über deinen Schlüssel; höchstens {AI_CALL_LIMITS_TEXT}.
              Die Nutzung rechnet dein Anbieter mit dir ab. Dayclear speichert den Schlüssel nur
              verschlüsselt auf diesem Gerät.
            </p>
            {onOpenKey ? (
              <button type="button" className="btn btn--primary btn--sm" onClick={onOpenKey}>
                Schlüssel eintragen
              </button>
            ) : null}
          </div>
        </div>
      ) : null}
    </section>
  );
}
