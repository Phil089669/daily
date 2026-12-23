import { useEffect, useState } from 'react';
import { CheckCircle2, Sparkles } from 'lucide-react';
import Modal from '../../src/components/Modal.jsx';
import { aiApi } from '../../src/lib/aiApi.js';
import { learnApi } from '../../src/lib/learnApi.js';
import {
  aiSummaryFromState,
  EMPTY_AI_SUMMARY,
} from '../../src/lib/learning.js';
import {
  planEntryLabel,
  topicLearningContent,
} from './studyPlan.js';
import {
  PRACTICE_POINTS,
  practiceAssessmentView,
  READINESS_NO_AI,
} from './readiness.js';

const PRACTICE_PROMPT =
  'Erkläre das Thema aus dem Kopf: Kernidee, Regeln oder Ablauf und ein Beispiel.';

/**
 * Focused recall exercise for one topic. It uses only stored material and
 * marks the plan unit done when the round is finished. With a connected AI key
 * the answer gets a short real assessment (points, feedback, and a grade only
 * when enough tasks are present) that counts towards exam readiness. Without
 * a key or reference text the round still works, but no assessment is invented.
 */
export default function StudyPlanPractice({
  entry,
  state,
  quota = null,
  onAssess,
  onRunAiAction,
  onComplete,
  onClose,
}) {
  const [answer, setAnswer] = useState('');
  const [revealed, setRevealed] = useState(false);
  const [ai, setAi] = useState(EMPTY_AI_SUMMARY);
  const [grading, setGrading] = useState(false);
  const [error, setError] = useState('');
  const [assessment, setAssessment] = useState(null);

  useEffect(() => {
    let active = true;
    aiApi
      .getState()
      .then((data) => {
        if (active) setAi(aiSummaryFromState(data));
      })
      .catch(() => {
        if (active) setAi((previous) => ({ ...previous, loading: false, offline: true }));
      });
    return () => {
      active = false;
    };
  }, []);

  if (!entry) return null;

  const content = topicLearningContent(state, entry.subjectId, entry.topic);
  const isFinal = entry.kind === 'final';
  const title = isFinal ? 'Alles wiederholen' : `${entry.kind === 'review' ? 'Wiederholen' : 'Lernen'}: ${entry.topic}`;
  const referenceText = [content.description, content.excerpt]
    .filter((part) => String(part || '').trim())
    .join('\n\n')
    .trim();
  const hasReference = Boolean(referenceText);
  const aiReady = !ai.loading && !ai.offline && ai.hasKey;
  const aiMissing = !ai.loading && !ai.offline && !ai.hasKey;
  const quotaBlocked = Boolean(quota && quota.remaining <= 0);
  const canGrade = aiReady && !quotaBlocked && hasReference;
  const answerReady = Boolean(answer.trim());

  const gradeAnswer = async () => {
    if (grading || assessment || !canGrade) return;
    setGrading(true);
    setError('');
    try {
      const task = {
        id: 'T1',
        topic: entry.topic,
        prompt: PRACTICE_PROMPT,
        points: PRACTICE_POINTS,
        answer: referenceText,
        explanation: content.sourceLabel ? `Vergleich: ${content.sourceLabel}` : '',
      };
      // The request and the result check run inside the AI action wrapper, so
      // the reserved AI action is given back when the service returns no usable
      // grading result.
      const requestGrade = async () => {
        const data = await learnApi.gradeMockExam({
          tasks: [task],
          answers: { T1: answer.trim() },
          subjectName: entry.subjectName || '',
          examTitle: 'Jetzt üben',
        });
        const results = data?.result?.results || [];
        const raw = results.find((item) => item?.id === 'T1') || results[0] || null;
        const rawPoints = raw?.points ?? raw?.earnedPoints;
        if (!raw || rawPoints === null || rawPoints === undefined || rawPoints === '' || !Number.isFinite(Number(rawPoints))) {
          throw new Error('Die Bewertung kam ohne verwertbares Ergebnis zurück. Bitte versuche es noch einmal.');
        }
        return raw;
      };
      const raw = await (onRunAiAction
        ? onRunAiAction('trainer-grade', requestGrade)
        : requestGrade());
      const graded = {
        ...raw,
        prompt: PRACTICE_PROMPT,
        maxPoints: PRACTICE_POINTS,
        points: Math.min(
          PRACTICE_POINTS,
          Math.max(0, Math.round((Number(raw.points ?? raw.earnedPoints) || 0) * 2) / 2),
        ),
      };
      const view = practiceAssessmentView(graded, { taskCount: 1 });
      setAssessment({ graded, view });
      onAssess?.(entry, graded);
    } catch (err) {
      setError(
        err?.message ||
          'Die Antwort konnte nicht bewertet werden. Bitte versuche es noch einmal.',
      );
    } finally {
      setGrading(false);
    }
  };

  const finish = () => onComplete(entry);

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
          ab. Die Aufgabe wird automatisch abgehakt; mit verbundenem KI-Schlüssel bekommst du
          Punkte und eine kurze Rückmeldung, die zur Prüfungsreife zählt.
        </p>

        {aiMissing ? (
          <p className="dc-practice__ai" role="status" data-practice-ai="none">
            <strong>{READINESS_NO_AI}</strong> Die Übung funktioniert ohne KI. Für Punkte und
            Rückmeldung verbinde einen KI-Schlüssel in den Einstellungen.
          </p>
        ) : ai.offline ? (
          <p className="dc-practice__ai" role="status">
            Der KI-Status ist gerade nicht erreichbar. Die Übung funktioniert ohne KI; eine
            Bewertung geht erst wieder mit Verbindung.
          </p>
        ) : ai.loading ? (
          <p className="dc-practice__ai">KI-Zugang wird geprüft …</p>
        ) : quotaBlocked ? (
          <p className="dc-practice__ai" role="status">
            Alle KI-Aktionen für diesen Monat sind aufgebraucht. Die Übung funktioniert ohne KI;
            eine Bewertung ist diesen Monat nicht mehr möglich.
          </p>
        ) : null}

        <div className="field">
          <label htmlFor="dc-study-practice-answer">Deine Antwort aus dem Kopf</label>
          <textarea
            id="dc-study-practice-answer"
            rows={5}
            value={answer}
            onChange={(event) => setAnswer(event.target.value.slice(0, 2000))}
            placeholder="Stichpunkte, Regeln, Beispiel oder Rechenweg"
            data-study-practice-answer
            disabled={grading || Boolean(assessment)}
          />
        </div>

        {!revealed ? (
          <div className="dc-practice__actions">
            <button
              type="button"
              className="btn btn--primary"
              onClick={() => setRevealed(true)}
              disabled={!answerReady}
              data-study-practice-reveal
            >
              Antwort anzeigen
            </button>
            {!answerReady ? (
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
              {!hasReference ? (
                <p>
                  Zu diesem Thema liegt kein Materialtext in der App. Gleiche deine Antwort mit
                  deinen Unterlagen ab. Eine Bewertung wäre ohne Vergleichstext geraten und
                  unterbleibt deshalb.
                </p>
              ) : null}
            </div>
            <p className="dc-practice__own">
              <strong>Deine Antwort:</strong> {answer.trim()}
            </p>

            {assessment ? (
              <div className="dc-practice__result" role="status" data-practice-result>
                <div className="dc-practice__result-head">
                  <Sparkles size={17} aria-hidden="true" />
                  <strong>{assessment.view.pointsLabel}</strong>
                  {assessment.view.grade ? (
                    <span className="pill">{assessment.view.gradeLabel}</span>
                  ) : null}
                </div>
                {assessment.view.feedback ? <p>{assessment.view.feedback}</p> : null}
                {!assessment.view.grade ? (
                  <p className="dc-practice__grade-note">{assessment.view.gradeNote}</p>
                ) : null}
                <p className="dc-practice__counted">Zählt jetzt zur Prüfungsreife.</p>
              </div>
            ) : null}

            {error ? (
              <p className="form-error" role="alert">
                {error}
              </p>
            ) : null}

            <div className="dc-practice__actions">
              {!assessment ? (
                <>
                  <button type="button" className="btn btn--ghost" onClick={onClose}>
                    Später weiter
                  </button>
                  {canGrade ? (
                    <button
                      type="button"
                      className="btn btn--primary"
                      onClick={gradeAnswer}
                      disabled={grading}
                      data-study-practice-assess
                    >
                      {grading ? 'Wird bewertet …' : 'Antwort bewerten'}
                    </button>
                  ) : (
                    <button
                      type="button"
                      className="btn btn--primary"
                      onClick={finish}
                      data-study-practice-complete
                    >
                      <CheckCircle2 size={17} aria-hidden="true" />
                      Runde abschließen
                    </button>
                  )}
                  {canGrade ? (
                    <button
                      type="button"
                      className="btn btn--ghost"
                      onClick={finish}
                      data-study-practice-complete
                    >
                      Ohne Bewertung abschließen
                    </button>
                  ) : null}
                </>
              ) : (
                <button
                  type="button"
                  className="btn btn--primary"
                  onClick={finish}
                  data-study-practice-complete
                >
                  <CheckCircle2 size={17} aria-hidden="true" />
                  Runde abschließen
                </button>
              )}
            </div>
            {canGrade && !assessment && !error ? (
              <p className="learn-quiet dc-practice__hint">
                Die Bewertung braucht eine KI-Aktion. Ohne Bewertung kannst du die Runde trotzdem
                abschließen; sie zählt dann als erledigte Lernplan-Einheit.
              </p>
            ) : null}
          </>
        )}
      </div>
    </Modal>
  );
}
