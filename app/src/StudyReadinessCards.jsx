import './css/lazy.css';
import PracticeSession from '../../src/components/learn/PracticeSession.jsx';
import '../../src/learn.css';

/**
 * Focused card round for one readiness recommendation. It reuses the normal
 * card practice modal and card scheduling; without matching cards the
 * readiness block falls back to the regular cards view.
 */
export default function StudyReadinessCards({ cards = [], today, onRate, onClose }) {
  if (!cards.length) return null;
  return (
    <PracticeSession
      cards={cards}
      today={today}
      onRate={onRate}
      onClose={onClose}
    />
  );
}
