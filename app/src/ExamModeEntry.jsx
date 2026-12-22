import { useEffect, useState } from 'react';
import { Clock, GraduationCap } from 'lucide-react';
import {
  EXAM_STATUS_EVENT,
  examRemainingSeconds,
  formatExamClock,
  loadActiveExam,
} from './examMode.js';

/**
 * Public entry card in the learning area. It shows a running exam with its
 * remaining time and opens the exam mode on click.
 */
export default function ExamModeEntry({ onOpen }) {
  const [active, setActive] = useState(() => loadActiveExam());
  const [nowMs, setNowMs] = useState(() => Date.now());

  useEffect(() => {
    const refresh = () => {
      setActive(loadActiveExam());
      setNowMs(Date.now());
    };
    window.addEventListener(EXAM_STATUS_EVENT, refresh);
    window.addEventListener('focus', refresh);
    window.addEventListener('storage', refresh);
    const timer = window.setInterval(refresh, 1000);
    return () => {
      window.removeEventListener(EXAM_STATUS_EVENT, refresh);
      window.removeEventListener('focus', refresh);
      window.removeEventListener('storage', refresh);
      window.clearInterval(timer);
    };
  }, []);

  const running = active?.phase === 'running';
  const preview = active?.phase === 'preview';
  const grading = active?.phase === 'grading' || active?.phase === 'grading-error';
  const remaining = running ? examRemainingSeconds(active.endAtMs, nowMs) : 0;
  const buttonLabel = running
    ? 'Prüfung fortsetzen'
    : preview
      ? 'Übersicht öffnen'
      : grading
        ? 'Auswertung öffnen'
        : 'Prüfung schreiben';

  return (
    <section className="glass dc-exam-entry" aria-labelledby="dc-exam-entry-title">
      <div className="dc-exam-entry__copy">
        <span className="pill">
          <Clock size={13} aria-hidden="true" />
          Prüfungsmodus
        </span>
        <h2 id="dc-exam-entry-title">Prüfung schreiben</h2>
        <p>
          Unter Prüfungsbedingungen: keine Lösungshinweise, keine Sofort-Rückmeldung, keine
          KI-Hilfe. Du wählst Fach, Material oder Themenpaket und Zeit. Danach gibt es eine
          Auswertung wie bei einer Arbeit.
        </p>
        {running ? (
          <p className="dc-exam-entry__status" role="status" data-exam-entry-status="running">
            <strong>Läuft: {active.title}</strong>
            <span>
              {remaining > 0
                ? `Noch ${formatExamClock(remaining)} · die Uhr läuft auch beim Verlassen weiter.`
                : 'Zeit abgelaufen. Beim Öffnen wird automatisch abgegeben, was gespeichert ist.'}
            </span>
          </p>
        ) : preview ? (
          <p className="dc-exam-entry__status" role="status" data-exam-entry-status="preview">
            <strong>Aufgaben vorbereitet:</strong>
            <span>Öffne die Übersicht und starte die Uhr, wenn du bereit bist.</span>
          </p>
        ) : grading ? (
          <p className="dc-exam-entry__status" role="status" data-exam-entry-status="grading">
            <strong>
              {active.phase === 'grading' ? 'Auswertung läuft.' : 'Auswertung nicht möglich.'}
            </strong>
            <span>
              {active.phase === 'grading'
                ? 'Deine Antworten sind gespeichert. Öffne die Auswertung, um den Stand zu sehen.'
                : 'Deine Antworten und die reservierte Aktion sind gespeichert. Öffne die Auswertung für einen neuen Versuch.'}
            </span>
          </p>
        ) : null}
      </div>
      <button type="button" className="btn btn--primary dc-exam-entry__button" onClick={onOpen}>
        <GraduationCap size={18} aria-hidden="true" />
        {buttonLabel}
      </button>
    </section>
  );
}
