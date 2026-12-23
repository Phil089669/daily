import { useState } from 'react';
import { CheckCircle2 } from 'lucide-react';
import Modal from '../../src/components/Modal.jsx';
import {
  planEntryLabel,
  topicLearningContent,
} from './studyPlan.js';

/**
 * Small focused recall exercise for one planned topic. It uses only the
 * material or topic description already stored in the app and marks the unit
 * done automatically when the round is finished.
 */
export default function StudyPlanPractice({
  entry,
  state,
  onComplete,
  onClose,
}) {
  const [answer, setAnswer] = useState('');
  const [revealed, setRevealed] = useState(false);
  if (!entry) return null;
  const content = topicLearningContent(state, entry.subjectId, entry.topic);
  const isFinal = entry.kind === 'final';
  const title = isFinal ? 'Alles wiederholen' : `${entry.kind === 'review' ? 'Wiederholen' : 'Lernen'}: ${entry.topic}`;

  return (
    <Modal
      title={title}
      subtitle={`${entry.subjectName} · ${entry.minutes} Min. · ${planEntryLabel(entry)}`}
      onClose={onClose}
      size="md"
    >
      <div className="dc-practice" data-study-practice>
        <p className="learn-quiet">
          Nimm dir etwa {entry.minutes} Minuten. Schreib zuerst aus dem Kopf auf, was du zu diesem
          Thema weißt, ohne im Material nachzusehen. Danach vergleichst du und schließt die Runde
          ab. Die Aufgabe wird dann automatisch abgehakt.
        </p>
        <div className="field">
          <label htmlFor="dc-study-practice-answer">Deine Antwort aus dem Kopf</label>
          <textarea
            id="dc-study-practice-answer"
            rows={5}
            value={answer}
            onChange={(event) => setAnswer(event.target.value.slice(0, 2000))}
            placeholder="Stichpunkte, Regeln, Beispiel oder Rechenweg"
            data-study-practice-answer
          />
        </div>
        {!revealed ? (
          <div className="dc-practice__actions">
            <button
              type="button"
              className="btn btn--primary"
              onClick={() => setRevealed(true)}
              disabled={!answer.trim()}
              data-study-practice-reveal
            >
              Antwort anzeigen
            </button>
            {!answer.trim() ? (
              <span className="learn-quiet">Schreib mindestens einen Stichpunkt auf.</span>
            ) : null}
          </div>
        ) : (
          <>
            <div className="dc-practice__reference">
              <span className="pill">
                Vergleich{content.sourceLabel ? ` · ${content.sourceLabel}` : ''}
              </span>
              {content.description ? <p>{content.description}</p> : null}
              {content.excerpt ? <p>{content.excerpt}</p> : null}
              {!content.description && !content.excerpt ? (
                <p>
                  Zu diesem Thema liegt kein Materialtext in der App. Gleiche deine Antwort mit
                  deinen Unterlagen ab.
                </p>
              ) : null}
            </div>
            <p className="dc-practice__own">
              <strong>Deine Antwort:</strong> {answer.trim()}
            </p>
            <div className="dc-practice__actions">
              <button type="button" className="btn btn--ghost" onClick={onClose}>
                Später weiter
              </button>
              <button
                type="button"
                className="btn btn--primary"
                onClick={() => onComplete(entry)}
                data-study-practice-complete
              >
                <CheckCircle2 size={17} aria-hidden="true" />
                Runde abschließen
              </button>
            </div>
          </>
        )}
      </div>
    </Modal>
  );
}
