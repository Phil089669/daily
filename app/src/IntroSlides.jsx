import { useEffect, useRef, useState } from 'react';
import {
  ArrowRight,
  CalendarDays,
  GraduationCap,
  House,
  ListChecks,
  Settings,
} from 'lucide-react';

const SLIDES = [
  {
    key: 'today',
    index: '01',
    area: 'Heute',
    title: 'Alles Wichtige auf einen Blick.',
    sentence:
      'Heute zeigt dir Termine, offene Aufgaben und deinen Fortschritt für den Tag – ohne Umwege.',
    icon: House,
  },
  {
    key: 'learn',
    index: '02',
    area: 'Lernen',
    title: 'Mit Prüfungstrainer lernen.',
    sentence:
      'Lege Fächer, Arbeiten und Karten an und trainiere mit Quiz, Probeklausur und Lernplan genau das, was ansteht.',
    icon: GraduationCap,
  },
  {
    key: 'tasks',
    index: '03',
    area: 'Aufgaben',
    title: 'Aufgaben klar abarbeiten.',
    sentence:
      'Erfasse Aufgaben mit Fach und Fälligkeit, hake sie ab und behalte Projekte an einem Ort im Blick.',
    icon: ListChecks,
  },
  {
    key: 'settings',
    index: '04',
    area: 'Einstellungen',
    title: 'Deine App, deine Daten.',
    sentence:
      'In den Einstellungen pflegst du Profil, Erinnerungen und Sicherung; zwischen den Bereichen wechselst du per Tippen oder Wischen.',
    icon: Settings,
  },
];

/**
 * Calm first-run tour. Four short pages, one sentence each, skippable at any
 * time. The parent stores the "seen" flag once `onDone` runs.
 */
export default function IntroSlides({ onDone }) {
  const [index, setIndex] = useState(0);
  const [direction, setDirection] = useState('next');
  const rootRef = useRef(null);
  const primaryRef = useRef(null);
  const touchRef = useRef(null);
  const slide = SLIDES[index];
  const Icon = slide.icon;
  const isLast = index === SLIDES.length - 1;

  useEffect(() => {
    primaryRef.current?.focus({ preventScroll: true });
  }, [index]);

  const go = (nextIndex, nextDirection) => {
    if (nextIndex < 0 || nextIndex >= SLIDES.length) return;
    setDirection(nextDirection);
    setIndex(nextIndex);
  };

  const handleNext = () => {
    if (isLast) {
      onDone();
      return;
    }
    go(index + 1, 'next');
  };

  const handleKeyDown = (event) => {
    if (event.key === 'Escape') {
      event.preventDefault();
      onDone();
    } else if (event.key === 'ArrowRight') {
      event.preventDefault();
      handleNext();
    } else if (event.key === 'ArrowLeft') {
      event.preventDefault();
      go(index - 1, 'prev');
    }
  };

  const handleTouchStart = (event) => {
    if (event.touches.length !== 1) {
      touchRef.current = null;
      return;
    }
    const touch = event.touches[0];
    touchRef.current = { x: touch.clientX, y: touch.clientY };
  };

  const handleTouchEnd = (event) => {
    const start = touchRef.current;
    touchRef.current = null;
    if (!start || event.changedTouches.length !== 1) return;
    const touch = event.changedTouches[0];
    const dx = touch.clientX - start.x;
    const dy = touch.clientY - start.y;
    if (Math.abs(dx) < 48 || Math.abs(dx) < Math.abs(dy) * 1.4) return;
    if (dx < 0) handleNext();
    else go(index - 1, 'prev');
  };

  return (
    <div
      className="dc-intro"
      ref={rootRef}
      role="dialog"
      aria-modal="true"
      aria-labelledby="dc-intro-title"
      onKeyDown={handleKeyDown}
      onTouchStart={handleTouchStart}
      onTouchEnd={handleTouchEnd}
    >
      <div className="dc-intro__shell">
        <header className="dc-intro__top">
          <span className="dc-wordmark" aria-label="Dayclear">
            <span className="dc-wordmark__mark" aria-hidden="true" />
            Dayclear
          </span>
          <button type="button" className="dc-intro__skip" onClick={onDone}>
            Überspringen
          </button>
        </header>

        <div
          key={slide.key}
          className={`dc-intro__slide dc-intro__slide--${direction}`}
          aria-live="polite"
        >
          <div className="dc-intro__meta">
            <span className="dc-intro__count">
              {slide.index} <span>/ {String(SLIDES.length).padStart(2, '0')}</span>
            </span>
            <span className="dc-intro__area">{slide.area}</span>
          </div>
          <div className="dc-intro__visual" aria-hidden="true">
            <span className="dc-intro__glyph">
              <Icon size={30} strokeWidth={1.6} />
            </span>
            <span className="dc-intro__rule" />
            {slide.key === 'learn' ? (
              <span className="dc-intro__bars">
                <i />
                <i />
                <i />
                <i />
              </span>
            ) : null}
          </div>
          <h1 id="dc-intro-title" className="dc-intro__title">
            {slide.title}
          </h1>
          <p className="dc-intro__sentence">{slide.sentence}</p>
        </div>

        <footer className="dc-intro__footer">
          <div className="dc-intro__dots" role="group" aria-label="Fortschritt der Einführung">
            {SLIDES.map((entry, dotIndex) => (
              <button
                key={entry.key}
                type="button"
                className={`dc-intro__dot${dotIndex === index ? ' is-active' : ''}`}
                aria-label={`Seite ${dotIndex + 1}: ${entry.area}`}
                aria-current={dotIndex === index ? 'step' : undefined}
                onClick={() => go(dotIndex, dotIndex >= index ? 'next' : 'prev')}
              />
            ))}
          </div>
          <div className="dc-intro__actions">
            {index > 0 ? (
              <button
                type="button"
                className="btn btn--ghost dc-intro__back"
                onClick={() => go(index - 1, 'prev')}
              >
                Zurück
              </button>
            ) : null}
            <button
              type="button"
              ref={primaryRef}
              className="btn btn--primary dc-intro__next"
              onClick={handleNext}
            >
              {isLast ? 'Los geht’s' : 'Weiter'}
              {isLast ? null : <ArrowRight size={17} aria-hidden="true" />}
            </button>
          </div>
          <p className="dc-intro__hint">
            <CalendarDays size={13} aria-hidden="true" />
            Tippen oder seitlich wischen
          </p>
        </footer>
      </div>
    </div>
  );
}
