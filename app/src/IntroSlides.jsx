import './css/intro.css';
import './css/introRound23.css';
import { useEffect, useRef, useState } from 'react';
import { ArrowRight, Check, ListTodo } from 'lucide-react';
import { legalHref } from './legal.js';
import SampleTrialCard from './SampleTrialCard.jsx';

/**
 * Runde 23: Kurzer, überspringbarer Einstieg in einem Schritt.
 * Keine Diagnose, kein Profilzwang, kein Kalenderimport vor dem ersten Nutzen:
 * eine optionale erste Aufgabe oder direkt ein Beispiel ansehen.
 */
export default function IntroSlides({ onDone, onAddFirstTask }) {
  const [firstTask, setFirstTask] = useState('');
  const primaryRef = useRef(null);
  const introRef = useRef(null);

  useEffect(() => {
    primaryRef.current?.focus({ preventScroll: true });
  }, []);

  const moveFocus = (event) => {
    if (event.key !== 'Tab') return;
    const root = introRef.current;
    if (!root) return;
    const list = [
      ...root.querySelectorAll(
        'a[href], button:not([disabled]), input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])',
      ),
    ].filter((element) => element.getClientRects().length > 0 && element.getAttribute('aria-hidden') !== 'true');
    if (!list.length) {
      event.preventDefault();
      return;
    }
    const first = list[0];
    const last = list[list.length - 1];
    const active = document.activeElement;
    if (!root.contains(active)) {
      event.preventDefault();
      (event.shiftKey ? last : first).focus();
    } else if (event.shiftKey && active === first) {
      event.preventDefault();
      last.focus();
    } else if (!event.shiftKey && active === last) {
      event.preventDefault();
      first.focus();
    }
  };

  const handleSubmit = () => {
    const title = firstTask.trim();
    if (title && onAddFirstTask) {
      onAddFirstTask(title);
      return;
    }
    onDone();
  };

  const skipIntro = () => {
    onDone();
  };

  return (
    <div
      ref={introRef}
      className="dc-intro"
      role="dialog"
      aria-modal="true"
      aria-labelledby="dc-intro-title"
      data-intro-step="start"
      onKeyDown={(event) => {
        if (event.defaultPrevented) return;
        if (event.key === 'Escape') {
          event.preventDefault();
          skipIntro();
          return;
        }
        moveFocus(event);
      }}
    >
      <div className="dc-intro__shell">
        <header className="dc-intro__top">
          <span className="dc-wordmark" aria-label="Dayclear">
            <span className="dc-wordmark__mark" aria-hidden="true" />
            Dayclear
          </span>
          <button type="button" className="dc-intro__skip" onClick={skipIntro}>
            Überspringen
          </button>
        </header>

        <main className="dc-intro__slide">
          <p className="dc-intro__kicker">Kurz starten</p>
          <h1 id="dc-intro-title" className="dc-intro__title">
            Starte direkt.
          </h1>
          <p className="dc-intro__sentence">
            Schreib eine Aufgabe für heute oder schau dir ein Beispiel an. Alles andere kannst du
            später in Ruhe einstellen.
          </p>

          <form
            className="dc-intro__form"
            onSubmit={(event) => {
              event.preventDefault();
              handleSubmit();
            }}
          >
            <label className="dc-intro__field" htmlFor="dc-intro-task">
              <span>
                <ListTodo size={15} aria-hidden="true" />
                Erste Aufgabe für heute (optional)
              </span>
              <input
                id="dc-intro-task"
                type="text"
                maxLength={140}
                placeholder="z. B. Mathe-Aufgaben wiederholen"
                value={firstTask}
                onChange={(event) => setFirstTask(event.target.value)}
              />
            </label>
            <button
              type="submit"
              ref={primaryRef}
              className="btn btn--primary dc-intro__next"
              data-intro-primary
            >
              {firstTask.trim() ? 'Aufgabe anlegen' : 'Los geht’s'}
              {firstTask.trim() ? (
                <Check size={17} aria-hidden="true" />
              ) : (
                <ArrowRight size={17} aria-hidden="true" />
              )}
            </button>
          </form>

          <div className="dc-intro__sample">
            <SampleTrialCard compact />
          </div>
        </main>

        <footer className="dc-intro__footer">
          <p className="dc-intro__hint">
            Kein Konto, keine Einrichtung nötig. Du kannst den Start jederzeit überspringen.
          </p>
          <nav className="dc-intro__legal" aria-label="Rechtliches">
            <a href={legalHref('')}>Rechtliches</a>
          </nav>
        </footer>
      </div>
    </div>
  );
}
