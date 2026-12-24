import './css/lazy.css';
import { Timer } from 'lucide-react';
import StudyTimer from '../../src/components/learn/StudyTimer.jsx';
import '../../src/learn.css';
import { normalizeLearning } from '../../src/lib/learning.js';

export default function FocusView({ state, mutate }) {
  const learning = normalizeLearning(state?.learning);
  return (
    <div className="view focus-view">
      <section className="settings-hero glass" aria-labelledby="focus-title">
        <div className="settings-hero__copy">
          <span className="pill pill--accent">
            <Timer size={13} aria-hidden="true" />
            Fokus-Timer
          </span>
          <h2 id="focus-title">Ruhig bei einer Sache bleiben.</h2>
          <p>
            Starte eine Fokus-Sitzung, arbeite ohne Ablenkung und beende sie, wenn du fertig
            bist. Beendete Sitzungen zählen als Fokuszeit in deiner Wochenübersicht.
          </p>
        </div>
        <span className="icon-tile tone-teal settings-hero__icon" aria-hidden="true">
          <Timer size={22} />
        </span>
      </section>

      <StudyTimer
        state={state}
        learning={learning}
        mutate={mutate}
        hidden={false}
        focusMode
      />
    </div>
  );
}
