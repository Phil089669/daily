import { useState } from 'react';
import { CheckCircle2, Eye } from 'lucide-react';
import Modal from '../Modal.jsx';
import {
  intervalHint,
  RATINGS,
  scheduleCard,
} from '../../lib/learning.js';

/**
 * Practice session over a fixed queue of due cards. Reviews are saved at once
 * via onRate; "Nochmal" puts the card back at the end of this session.
 */
export default function PracticeSession({ cards = [], today, onRate, onClose }) {
  const [cardMap, setCardMap] = useState(() =>
    Object.fromEntries(cards.map((card) => [card.id, card])),
  );
  const [order, setOrder] = useState(() => cards.map((card) => card.id));
  const [revealed, setRevealed] = useState(false);
  const [rated, setRated] = useState(0);
  const [counts, setCounts] = useState({ again: 0, hard: 0, good: 0, easy: 0 });

  const current = order.length ? cardMap[order[0]] : null;
  const finished = order.length === 0;
  const progress = rated + order.length > 0 ? Math.round((rated / (rated + order.length)) * 100) : 100;

  const rate = (rating) => {
    if (!current || !revealed) return;
    const updated = scheduleCard(current, rating, today);
    setCardMap((previous) => ({ ...previous, [current.id]: updated }));
    onRate(updated, rating);
    setCounts((previous) => ({ ...previous, [rating]: previous[rating] + 1 }));
    setRated((value) => value + 1);
    setRevealed(false);
    setOrder((previous) => (rating === 'again' ? [...previous.slice(1), previous[0]] : previous.slice(1)));
  };

  return (
    <Modal
      title="Karteikarten üben"
      subtitle={
        finished
          ? 'Runde abgeschlossen'
          : `Noch ${order.length} ${order.length === 1 ? 'Karte' : 'Karten'} · ${rated} bewertet`
      }
      onClose={onClose}
      size="lg"
    >
      {finished ? (
        <div className="learn-practice-done">
          <span className="learn-practice-done__icon tone-teal" aria-hidden="true">
            <CheckCircle2 size={26} />
          </span>
          <h3>Runde fertig</h3>
          <p>
            Du hast {rated} {rated === 1 ? 'Karte' : 'Karten'} bewertet. Die nächsten Wiederholungen
            richten sich nach deiner Bewertung.
          </p>
          <div className="learn-practice-done__stats">
            {RATINGS.map((rating) => (
              <div key={rating.id} className="learn-practice-done__stat">
                <strong>{counts[rating.id]}</strong>
                <span>{rating.label}</span>
              </div>
            ))}
          </div>
          <button type="button" className="btn btn--primary" onClick={onClose}>
            Schließen
          </button>
        </div>
      ) : (
        <>
          <div className="learn-practice-progress" aria-hidden="true">
            <span style={{ width: `${progress}%` }} />
          </div>

          <article className="learn-practice-card">
            <div className="learn-practice-card__meta">
              <span className="learn-pill">Box {current.box}</span>
            </div>
            <p className="learn-practice-front">{current.front}</p>

            {revealed ? (
              <>
                <p className="learn-practice-back">{current.back}</p>
                <div className="learn-rating-grid" role="group" aria-label="Wie gut wusstest du die Antwort?">
                  {RATINGS.map((rating) => (
                    <button
                      key={rating.id}
                      type="button"
                      className="learn-rating-btn"
                      data-rating={rating.id}
                      onClick={() => rate(rating.id)}
                    >
                      <strong>{rating.label}</strong>
                      <small>{intervalHint(current, rating.id)}</small>
                    </button>
                  ))}
                </div>
              </>
            ) : (
              <div className="learn-practice-reveal">
                <p className="learn-quiet">Überlege zuerst die Antwort und vergleiche dann.</p>
                <button
                  type="button"
                  className="btn btn--primary"
                  onClick={() => setRevealed(true)}
                  data-autofocus
                >
                  <Eye size={17} aria-hidden="true" />
                  Antwort zeigen
                </button>
              </div>
            )}
          </article>

          <p className="learn-practice-note">
            „Nochmal“ legt die Karte zurück in diese Runde. „Schwer“ wiederholt sie im gleichen
            Abstand, „Gut“ und „Leicht“ verschieben sie weiter nach hinten.
          </p>
        </>
      )}
    </Modal>
  );
}
