import { useEffect, useRef, useState } from 'react';
import { ArrowRight, CalendarDays, Settings, Sparkles } from 'lucide-react';
import { MODULE_BY_ID, moduleLabels, normalizeModules, roleById } from './modules.js';
import { ModulePreview, RoleGlyph, moduleIcon } from './moduleUi.jsx';
import { legalHref } from './legal.js';

function buildSlides(roleEntry, selected) {
  const labels = moduleLabels(selected);
  const count = labels.length;
  const first = MODULE_BY_ID[selected[1]]?.label || MODULE_BY_ID[selected[0]]?.label || 'Heute';
  const last = MODULE_BY_ID[selected[selected.length - 1]]?.label || first;

  return [
    {
      key: 'role',
      index: '01',
      area: 'Deine Rolle',
      title: `Dayclear für ${roleEntry.label}.`,
      sentence: `${roleEntry.sentence} – du kannst jederzeit alles ändern.`,
    },
    {
      key: 'modules',
      index: '02',
      area: 'Deine Module',
      title: 'Deine Leiste, deine Auswahl.',
      sentence:
        count <= 1
          ? 'In deiner unteren Leiste steht dein gewählter Bereich.'
          : count === 2
            ? `In deiner unteren Leiste stehen deine beiden gewählten Bereiche: ${first} und ${last}.`
            : `In deiner unteren Leiste stehen deine ${count} gewählten Bereiche – von ${first} bis ${last}.`,
    },
    {
      key: 'today',
      index: '03',
      area: 'Heute',
      title: 'Alles Wichtige auf einen Blick.',
      sentence: 'Heute zeigt dir, was in deinen gewählten Bereichen gerade ansteht – ohne Umwege.',
    },
    {
      key: 'settings',
      index: '04',
      area: 'Einstellungen',
      title: 'Deine App, deine Daten.',
      sentence:
        'Unter „Meine Bereiche“ in den Einstellungen änderst du Module und Reihenfolge; deine Daten bleiben auf diesem Gerät.',
    },
  ];
}

/**
 * Calm first-run tour. Four short pages with one sentence each, driven by the
 * chosen role and modules. Skippable at any time; the parent stores the
 * "seen" flag once `onDone` runs, so the tour appears only once.
 */
export default function IntroSlides({ onDone, role = 'schueler', modules = [] }) {
  const [index, setIndex] = useState(0);
  const [direction, setDirection] = useState('next');
  const rootRef = useRef(null);
  const primaryRef = useRef(null);
  const touchRef = useRef(null);
  const roleEntry = roleById(role);
  const selected = normalizeModules(modules);
  const slides = buildSlides(roleEntry, selected);
  const slide = slides[index];
  const isLast = index === slides.length - 1;

  useEffect(() => {
    primaryRef.current?.focus({ preventScroll: true });
  }, [index]);

  const go = (nextIndex, nextDirection) => {
    if (nextIndex < 0 || nextIndex >= slides.length) return;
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
    } else if (event.key === 'Tab') {
      const root = rootRef.current;
      if (!root) return;
      const focusable = [...root.querySelectorAll('button, [href], input, select, textarea, [tabindex]:not([tabindex="-1"])')].filter(
        (element) => !element.disabled && element.getClientRects().length > 0,
      );
      if (!focusable.length) return;
      const first = focusable[0];
      const last = focusable[focusable.length - 1];
      const active = document.activeElement;
      if (event.shiftKey) {
        if (active === first || !root.contains(active)) {
          event.preventDefault();
          last.focus();
        }
      } else if (active === last) {
        event.preventDefault();
        first.focus();
      }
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
              {slide.index} <span>/ {String(slides.length).padStart(2, '0')}</span>
            </span>
            <span className="dc-intro__area">{slide.area}</span>
          </div>

          <div className="dc-intro__visual" aria-hidden="true">
            {slide.key === 'role' ? (
              <div className="dc-intro__role-card">
                <span className="dc-intro__role-icon">
                  <RoleGlyph id={roleEntry.id} size={26} />
                </span>
                <span className="dc-intro__role-copy">
                  <small>Deine Rolle</small>
                  <strong>{roleEntry.label}</strong>
                  <em>{roleEntry.sentence}</em>
                </span>
                <span className="dc-intro__role-spark">
                  <Sparkles size={17} />
                </span>
              </div>
            ) : null}

            {slide.key === 'modules' ? (
              <div className="dc-intro__modules">
                {selected.map((id) => {
                  const entry = MODULE_BY_ID[id];
                  const Icon = moduleIcon(id);
                  return (
                    <span key={id} className="dc-intro__module-chip">
                      <Icon size={14} strokeWidth={1.9} />
                      {entry?.label || id}
                    </span>
                  );
                })}
              </div>
            ) : null}

            {slide.key === 'today' ? (
              <div className="dc-intro__today-card">
                <div className="dc-intro__today-head">
                  <span className="dc-intro__glyph">
                    <ModulePreview id="today" size="md" />
                  </span>
                  <div>
                    <small>Heute</small>
                    <strong>
                      {roleEntry.label === 'Schüler' ? 'Dein Schultag' : 'Dein Tag'}
                    </strong>
                  </div>
                </div>
                <div className="dc-intro__today-row">
                  {selected.slice(0, 5).map((id) => {
                    const Icon = moduleIcon(id);
                    return (
                      <span key={id} className="dc-intro__today-pill">
                        <Icon size={13} strokeWidth={1.9} />
                      </span>
                    );
                  })}
                  {selected.length > 5 ? (
                    <span className="dc-intro__today-more">+{selected.length - 5}</span>
                  ) : null}
                </div>
              </div>
            ) : null}

            {slide.key === 'settings' ? (
              <div className="dc-intro__settings-card">
                <span className="dc-intro__glyph">
                  <Settings size={26} strokeWidth={1.7} />
                </span>
                <div className="dc-intro__settings-copy">
                  <small>Meine Bereiche</small>
                  <strong>{roleEntry.label}</strong>
                  <span className="dc-intro__settings-bars">
                    <i />
                    <i />
                    <i />
                  </span>
                </div>
              </div>
            ) : null}
          </div>

          <h1 id="dc-intro-title" className="dc-intro__title">
            {slide.title}
          </h1>
          <p className="dc-intro__sentence">{slide.sentence}</p>
        </div>

        <footer className="dc-intro__footer">
          <div className="dc-intro__dots" role="group" aria-label="Fortschritt der Einführung">
            {slides.map((entry, dotIndex) => (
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
          <nav className="dc-intro__legal" aria-label="Rechtliches">
            <a href={legalHref('')}>Rechtliches</a>
          </nav>
        </footer>
      </div>
    </div>
  );
}
