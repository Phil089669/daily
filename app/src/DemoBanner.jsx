import { Sparkles } from 'lucide-react';

/** Clear bar at the top of the demo: labels sample data and leads out. */
export default function DemoBanner({ onExit, exiting = false }) {
  return (
    <div className="dc-demo-bar" role="status" data-demo-banner>
      <span className="dc-demo-bar__icon" aria-hidden="true">
        <Sparkles size={17} />
      </span>
      <div className="dc-demo-bar__text">
        <strong>Demo mit Beispieldaten</strong>
        <span>Nur zum Ausprobieren. Deine eigenen Daten bleiben unberührt.</span>
      </div>
      <button
        type="button"
        className="btn btn--primary btn--sm dc-demo-bar__exit"
        onClick={onExit}
        disabled={exiting}
        data-demo-exit
      >
        {exiting ? 'Demo wird beendet …' : 'Eigene Daten starten'}
      </button>
    </div>
  );
}
