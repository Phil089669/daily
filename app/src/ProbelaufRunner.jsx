import { useEffect, useRef } from 'react';
import {
  ArrowLeft,
  ArrowRight,
  Clock3,
  Pause,
  Play,
  RotateCcw,
  Send,
} from 'lucide-react';
import ProbelaufResult from './ProbelaufResult.jsx';
import { formatProbelaufClock } from './probelauf.js';

const LETTERS = ['A', 'B', 'C', 'D'];

function isTaskAnswered(task, value) {
  if (!task) return false;
  if (task.type === 'mc') {
    const index = Number(value);
    return Number.isInteger(index) && index >= 0 && index < task.antworten.length;
  }
  return typeof value === 'string' && Boolean(value.trim());
}

function materialBox(title, text) {
  if (!text) return null;
  return (
    <div className="dc-pl-run__material" tabIndex={0} aria-label={title || 'Material'}>
      <p className="dc-pl-run__materialtitle">{title || 'Material'}</p>
      {String(text)
        .split(/\n+/)
        .filter(Boolean)
        .map((paragraph, index) => (
          <p key={index}>{paragraph}</p>
        ))}
    </div>
  );
}

/**
 * Runde 40: Vollbild-Prüfungsmodus eines Probelaufs. Keine Lösungshinweise,
 * Timer sichtbar, Pause möglich, Antworten änderbar, Abgabe am Ende.
 */
export default function ProbelaufRunner({
  exam,
  session,
  tasks,
  currentIndex,
  currentTask,
  currentAnswer,
  remaining,
  result,
  confirm,
  onSelectAnswer,
  onGoTo,
  onPrev,
  onNext,
  onTogglePause,
  onRequestSubmit,
  onConfirmSubmit,
  onCancelConfirm,
  onRequestAbort,
  onConfirmAbort,
  onCloseResult,
  onPrint,
  onToMistakes,
  resultRef,
  questionRef,
}) {
  const paused = Boolean(session?.paused);
  const answeredCount = tasks.filter((task) => isTaskAnswered(task, session?.answers?.[task.id])).length;
  const unanswered = tasks.length - answeredCount;
  const overlayRef = useRef(null);

  useEffect(() => {
    const onKeyDown = (event) => {
      if (event.defaultPrevented || event.altKey || event.ctrlKey || event.metaKey) return;
      if (event.key === 'Escape' && confirm) {
        event.preventDefault();
        onCancelConfirm();
        return;
      }
      if (event.key === 'Tab') {
        const root = overlayRef.current;
        if (!root) return;
        const focusables = Array.from(
          root.querySelectorAll(
            'button:not([disabled]), [href], input:not([disabled]), textarea:not([disabled]), select:not([disabled]), [tabindex]:not([tabindex="-1"])',
          ),
        ).filter((el) => el.getClientRects().length > 0 && getComputedStyle(el).visibility !== 'hidden');
        if (!focusables.length) {
          event.preventDefault();
          return;
        }
        const first = focusables[0];
        const last = focusables[focusables.length - 1];
        const active = document.activeElement;
        if (event.shiftKey) {
          if (!root.contains(active) || active === first) {
            event.preventDefault();
            last.focus();
          }
        } else if (!root.contains(active) || active === last) {
          event.preventDefault();
          first.focus();
        }
        return;
      }
      if (!currentTask || result || paused || confirm) return;
      const target = event.target;
      if (
        target &&
        typeof target.closest === 'function' &&
        target.closest('input, textarea, select, [contenteditable="true"]')
      ) {
        return;
      }
      if (event.key === 'ArrowLeft' && currentIndex > 0) {
        event.preventDefault();
        onPrev();
      } else if (event.key === 'ArrowRight' && currentIndex < tasks.length - 1) {
        event.preventDefault();
        onNext();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [currentTask, result, paused, confirm, currentIndex, tasks.length, onPrev, onNext, onCancelConfirm]);

  const timerLabel = paused ? 'Pause' : 'verbleibend';
  const confirmIsSubmit = confirm === 'submit';

  return (
    <div
      className="dc-pl-overlay"
      role="dialog"
      aria-modal="true"
      aria-label={`Probelauf ${exam.fach}, Klasse 10`}
      data-probelauf-run
      ref={overlayRef}
    >
      <div className="dc-pl-run">
        <header className="dc-pl-run__bar">
          <div className="dc-pl-run__brand">
            <span className="dc-pl-run__eyebrow">Probelauf · Abschlussprüfung Klasse 10</span>
            <strong>{exam.fach}</strong>
          </div>
          {!result ? (
            <div
              className={`dc-pl-run__timer ${remaining <= 300 ? 'is-warn' : ''}`}
              data-probelauf-timer
              role="timer"
              aria-live={remaining <= 60 && !paused ? 'assertive' : 'off'}
              aria-label={`${timerLabel}: ${formatProbelaufClock(remaining)}`}
            >
              <Clock3 size={18} aria-hidden="true" />
              <strong>{formatProbelaufClock(remaining)}</strong>
              <small>{timerLabel}</small>
            </div>
          ) : null}
          {!result ? (
            <div className="dc-pl-run__actions">
              <button
                type="button"
                className="btn btn--soft btn--sm"
                onClick={onTogglePause}
                data-probelauf-pause={paused ? 'resume' : 'pause'}
              >
                {paused ? (
                  <Play size={15} aria-hidden="true" />
                ) : (
                  <Pause size={15} aria-hidden="true" />
                )}
                {paused ? 'Weiter' : 'Pause'}
              </button>
              <button
                type="button"
                className="btn btn--primary btn--sm"
                onClick={onRequestSubmit}
                data-probelauf-submit
              >
                <Send size={15} aria-hidden="true" />
                Abgeben
              </button>
            </div>
          ) : null}
        </header>

        {result ? (
          <div className="dc-pl-run__scroll">
            <ProbelaufResult
              exam={exam}
              result={result}
              session={session}
              focusRef={resultRef}
              onClose={onCloseResult}
              onPrint={onPrint}
              onToMistakes={onToMistakes}
            />
          </div>
        ) : paused ? (
          <div className="dc-pl-run__pause" data-probelauf-paused>
            <span className="dc-pl-run__pauseicon" aria-hidden="true">
              <Pause size={22} />
            </span>
            <h2>Pause</h2>
            <p>
              Die Zeit steht. Deine Antworten und deine Stelle bleiben gespeichert – auch wenn du
              die Seite neu lädst.
            </p>
            <p className="dc-pl-run__pausezeit">
              Verbleibende Zeit: <strong>{formatProbelaufClock(remaining)}</strong>
            </p>
            <div className="dc-pl-run__pauseactions">
              <button
                type="button"
                className="btn btn--primary"
                onClick={onTogglePause}
                data-probelauf-resume
              >
                <Play size={16} aria-hidden="true" />
                Weiter bearbeiten
              </button>
              <button type="button" className="btn btn--soft" onClick={onRequestSubmit}>
                Abgeben
              </button>
              <button
                type="button"
                className="btn btn--ghost"
                onClick={onRequestAbort}
                data-probelauf-abort
              >
                <RotateCcw size={15} aria-hidden="true" />
                Probelauf abbrechen
              </button>
            </div>
          </div>
        ) : currentTask ? (
          <div className="dc-pl-run__scroll">
            <div className="dc-pl-run__body">
              <div className="dc-pl-run__progressrow">
                <p className="dc-pl-run__section">{currentTask.sectionTitle}</p>
                <p className="dc-pl-run__counter">
                  Aufgabe {currentTask.number} von {tasks.length} · {currentTask.points}{' '}
                  {currentTask.points === 1 ? 'Punkt' : 'Punkte'}
                </p>
              </div>
              <progress
                className="dc-pl-run__progress"
                max={tasks.length}
                value={currentIndex + 1}
                aria-label={`Aufgabe ${currentIndex + 1} von ${tasks.length}`}
              />

              {materialBox(currentTask.sectionMaterialTitle || 'Material', currentTask.sectionMaterial)}
              {currentTask.material
                ? materialBox(currentTask.materialTitle || 'Material', currentTask.material)
                : null}

              <h2 className="dc-pl-run__question" tabIndex={-1} ref={questionRef} data-probelauf-prompt>
                {currentTask.frage}
              </h2>

              {currentTask.type === 'mc' ? (
                <fieldset className="dc-pl-run__options" data-probelauf-options>
                  <legend>Antwort auswählen – deine Auswahl kannst du bis zur Abgabe ändern.</legend>
                  {currentTask.antworten.map((option, index) => {
                    const selected = currentAnswer === index;
                    return (
                      <label
                        key={option}
                        className={`dc-pl-run__option ${selected ? 'is-selected' : ''}`}
                        data-probelauf-option={index}
                        data-selected={String(selected)}
                      >
                        <input
                          type="radio"
                          name={`probelauf-${session.id}-${currentTask.id}`}
                          value={String(index)}
                          checked={selected}
                          onChange={() => onSelectAnswer(currentTask.id, index)}
                        />
                        <span className="dc-pl-run__letter" aria-hidden="true">
                          {LETTERS[index]}
                        </span>
                        <span className="dc-pl-run__optiontext">{option}</span>
                      </label>
                    );
                  })}
                </fieldset>
              ) : (
                <div className="dc-pl-run__short">
                  <label htmlFor="dc-pl-answer">Deine Antwort</label>
                  <textarea
                    id="dc-pl-answer"
                    rows={3}
                    maxLength={2000}
                    value={typeof currentAnswer === 'string' ? currentAnswer : ''}
                    onChange={(event) => onSelectAnswer(currentTask.id, event.target.value)}
                    placeholder="Kurzantwort eintragen"
                    data-probelauf-short
                    data-task={currentTask.id}
                  />
                  <p className="dc-pl-run__hint">
                    Kurzantwort: Zahl, Wort oder kurzer Satz. Du kannst deine Eingabe bis zur Abgabe
                    ändern.
                  </p>
                </div>
              )}

              <p className="dc-pl-run__keep">
                Antworten werden automatisch gespeichert. Lösungen und Erklärungen siehst du erst
                nach dem Abgeben.
              </p>

              <nav className="dc-pl-run__nav" aria-label="Aufgaben wechseln">
                <button
                  type="button"
                  className="btn btn--soft"
                  onClick={onPrev}
                  disabled={currentIndex === 0}
                  data-probelauf-prev
                >
                  <ArrowLeft size={16} aria-hidden="true" />
                  Zurück
                </button>
                <div className="dc-pl-run__palette" aria-label="Aufgabenübersicht">
                  {tasks.map((task, index) => {
                    const answered = isTaskAnswered(task, session.answers?.[task.id]);
                    const current = index === currentIndex;
                    return (
                      <button
                        key={task.id}
                        type="button"
                        className={`dc-pl-run__jump ${answered ? 'is-answered' : ''} ${current ? 'is-current' : ''}`}
                        onClick={() => onGoTo(index)}
                        aria-label={`Aufgabe ${index + 1}: ${answered ? 'beantwortet' : 'offen'}${current ? ', aktuell' : ''}`}
                        aria-current={current ? 'step' : undefined}
                        data-probelauf-jump={index + 1}
                        data-answered={String(answered)}
                      >
                        {index + 1}
                      </button>
                    );
                  })}
                </div>
                {currentIndex < tasks.length - 1 ? (
                  <button
                    type="button"
                    className="btn btn--primary"
                    onClick={onNext}
                    data-probelauf-next
                  >
                    Weiter
                    <ArrowRight size={16} aria-hidden="true" />
                  </button>
                ) : (
                  <button
                    type="button"
                    className="btn btn--primary"
                    onClick={onRequestSubmit}
                    data-probelauf-next-submit
                  >
                    <Send size={15} aria-hidden="true" />
                    Abgeben
                  </button>
                )}
              </nav>
            </div>
          </div>
        ) : null}

        {confirm ? (
          <div
            className="dc-pl-confirm"
            role="alertdialog"
            aria-modal="true"
            aria-labelledby="dc-pl-confirm-title"
            data-probelauf-confirm={confirm}
          >
            <div className="dc-pl-confirm__box">
              <h2 id="dc-pl-confirm-title">
                {confirmIsSubmit ? 'Probelauf abgeben?' : 'Probelauf abbrechen?'}
              </h2>
              <p>
                {confirmIsSubmit
                  ? `${
                      unanswered > 0
                        ? `${unanswered} ${unanswered === 1 ? 'Aufgabe ist' : 'Aufgaben sind'} noch unbeantwortet. `
                        : 'Alle Aufgaben sind beantwortet. '
                    }Nach dem Abgeben siehst du Punkte, Note, Zeit und Lösungen. Deine Antworten kannst du dann nicht mehr ändern.`
                  : 'Der laufende Probelauf wird gelöscht. Deine Antworten werden nicht gespeichert.'}
              </p>
              <div className="dc-pl-confirm__actions">
                <button
                  type="button"
                  className={`btn ${confirmIsSubmit ? 'btn--primary' : 'btn--danger'}`}
                  onClick={confirmIsSubmit ? onConfirmSubmit : onConfirmAbort}
                  data-probelauf-confirm-submit={confirmIsSubmit ? 'true' : undefined}
                  data-probelauf-confirm-abort={confirmIsSubmit ? undefined : 'true'}
                  autoFocus
                >
                  {confirmIsSubmit ? 'Abgeben' : 'Probelauf abbrechen'}
                </button>
                <button
                  type="button"
                  className="btn btn--ghost"
                  onClick={onCancelConfirm}
                  data-probelauf-confirm-cancel
                >
                  Weiter bearbeiten
                </button>
              </div>
            </div>
          </div>
        ) : null}
      </div>
    </div>
  );
}
