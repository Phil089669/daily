import './css/intro.css';
import { useEffect, useRef, useState } from 'react';
import { ArrowRight, CalendarDays, CalendarPlus, Check, ListTodo, UserRound } from 'lucide-react';
import { MODULE_BY_ID, moduleLabels, normalizeModules, roleById } from './modules.js';
import { ModulePreview, RoleGlyph, moduleIcon } from './moduleUi.jsx';
import { PUBLIC_GRADES } from './publicSetup.js';
import { legalHref } from './legal.js';

const STEPS = [
  {
    key: 'profile',
    index: '01',
    area: 'Klasse & Profil',
    title: 'Sag kurz, wer du bist.',
    sentence: 'Vorname und Klasse reichen für den Start – du kannst beides später ändern.',
    icon: UserRound,
  },
  {
    key: 'calendar',
    index: '02',
    area: 'Kalender importieren',
    title: 'Hol deinen Kalender dazu.',
    sentence:
      'Importiere Termine, Klausuren und Stundenplan als ICS-Datei oder Link – mit Vorschau, nur auf diesem Gerät.',
    icon: CalendarPlus,
  },
  {
    key: 'task',
    index: '03',
    area: 'Erste Aufgabe',
    title: 'Schreib dir deine erste Aufgabe.',
    sentence: 'Eine Aufgabe für heute genügt. Danach zeigt dir Dayclear, was als Nächstes dran ist.',
    icon: ListTodo,
  },
];

/**
 * Calm first-run guide in three steps: profile, calendar import, first task.
 * Skippable at any time; the parent stores the "seen" flag once `onDone`
 * runs, so the guide appears only on the first start.
 */
export default function IntroSlides({
  onDone,
  onSaveProfile,
  onOpenCalendar,
  onAddFirstTask,
  initialName = '',
  initialGrade = '',
  role = 'schueler',
  modules = [],
}) {
  const [index, setIndex] = useState(0);
  const [direction, setDirection] = useState('next');
  const [name, setName] = useState(() => String(initialName || ''));
  const [grade, setGrade] = useState(() =>
    PUBLIC_GRADES.includes(String(initialGrade || '')) ? String(initialGrade) : '',
  );
  const [firstTask, setFirstTask] = useState('');
  const rootRef = useRef(null);
  const primaryRef = useRef(null);
  const touchRef = useRef(null);
  const roleEntry = roleById(role);
  const selected = normalizeModules(modules);
  const labels = moduleLabels(selected);
  const step = STEPS[index];
  const isLast = index === STEPS.length - 1;
  const StepIcon = step.icon;

  useEffect(() => {
    primaryRef.current?.focus({ preventScroll: true });
  }, [index]);

  const persistProfile = () => {
    if (onSaveProfile) onSaveProfile({ name, grade });
  };

  const go = (nextIndex, nextDirection) => {
    if (nextIndex < 0 || nextIndex >= STEPS.length) return;
    setDirection(nextDirection);
    setIndex(nextIndex);
  };

  const handleNext = () => {
    if (index === 0) persistProfile();
    if (isLast) {
      const title = firstTask.trim();
      if (title && onAddFirstTask) {
        onAddFirstTask(title);
        return;
      }
      onDone();
      return;
    }
    go(index + 1, 'next');
  };

  const skipIntro = () => {
    // Whatever was typed on step 1 stays saved when leaving early.
    persistProfile();
    onDone();
  };

  const handleOpenCalendar = () => {
    if (onOpenCalendar) onOpenCalendar();
    else onDone();
  };

  const jumpTo = (nextIndex) => {
    if (nextIndex === index) return;
    if (index === 0) persistProfile();
    go(nextIndex, nextIndex > index ? 'next' : 'prev');
  };

  const handleKeyDown = (event) => {
    const target = event.target;
    const editing =
      target instanceof Element &&
      Boolean(target.closest('input, select, textarea, [contenteditable="true"]'));
    if (editing) return;
    if (event.key === 'ArrowRight') {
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
      data-intro-step={step.key}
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
          <button type="button" className="dc-intro__skip" onClick={skipIntro}>
            Überspringen
          </button>
        </header>

        <div
          key={step.key}
          className={`dc-intro__slide dc-intro__slide--${direction}`}
          aria-live="polite"
        >
          <div className="dc-intro__meta">
            <span className="dc-intro__count">
              {step.index} <span>/ {String(STEPS.length).padStart(2, '0')}</span>
            </span>
            <span className="dc-intro__area">{step.area}</span>
          </div>

          <div className="dc-intro__visual" aria-hidden="true">
            {step.key === 'profile' ? (
              <div className="dc-intro__role-card">
                <span className="dc-intro__role-icon">
                  <RoleGlyph id={roleEntry.id} size={26} />
                </span>
                <span className="dc-intro__role-copy">
                  <small>Dein Profil</small>
                  <strong>{roleEntry.label}</strong>
                  <em>{labels.length ? labels.slice(0, 3).join(' · ') : roleEntry.sentence}</em>
                </span>
                <span className="dc-intro__role-spark">
                  <StepIcon size={17} />
                </span>
              </div>
            ) : null}

            {step.key === 'calendar' ? (
              <div className="dc-intro__today-card">
                <div className="dc-intro__today-head">
                  <span className="dc-intro__glyph">
                    <ModulePreview id="calendar" size="md" />
                  </span>
                  <div>
                    <small>ICS-Datei oder Link</small>
                    <strong>Kalender in Dayclear</strong>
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

            {step.key === 'task' ? (
              <div className="dc-intro__settings-card">
                <span className="dc-intro__glyph">
                  <StepIcon size={26} strokeWidth={1.7} />
                </span>
                <div className="dc-intro__settings-copy">
                  <small>Heute</small>
                  <strong>Erste Aufgabe</strong>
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
            {step.title}
          </h1>
          <p className="dc-intro__sentence">{step.sentence}</p>

          {step.key === 'profile' ? (
            <form
              className="dc-intro__form"
              onSubmit={(event) => {
                event.preventDefault();
                handleNext();
              }}
            >
              <label className="dc-intro__field" htmlFor="dc-intro-name">
                <span>Vorname</span>
                <input
                  id="dc-intro-name"
                  type="text"
                  autoComplete="given-name"
                  maxLength={40}
                  placeholder="z. B. Alex"
                  value={name}
                  onChange={(event) => setName(event.target.value)}
                />
              </label>
              <label className="dc-intro__field" htmlFor="dc-intro-grade">
                <span>Klasse</span>
                <select
                  id="dc-intro-grade"
                  value={grade}
                  onChange={(event) => setGrade(event.target.value)}
                >
                  <option value="">Klasse wählen</option>
                  {PUBLIC_GRADES.map((value) => (
                    <option key={value} value={value}>
                      Klasse {value}
                    </option>
                  ))}
                </select>
              </label>
            </form>
          ) : null}

          {step.key === 'calendar' ? (
            <div className="dc-intro__action-row">
              <button
                type="button"
                className="btn btn--soft dc-intro__action"
                onClick={handleOpenCalendar}
                data-intro-open-calendar
              >
                <CalendarPlus size={17} aria-hidden="true" />
                Kalender öffnen
              </button>
              <p className="dc-intro__action-hint">
                Du kannst den Import auch später unter Kalender starten.
              </p>
            </div>
          ) : null}

          {step.key === 'task' ? (
            <div className="dc-intro__form">
              <label className="dc-intro__field" htmlFor="dc-intro-task">
                <span>Erste Aufgabe für heute</span>
                <input
                  id="dc-intro-task"
                  type="text"
                  maxLength={140}
                  placeholder="z. B. Mathe-Aufgaben wiederholen"
                  value={firstTask}
                  onChange={(event) => setFirstTask(event.target.value)}
                />
              </label>
              <p className="dc-intro__action-hint">
                Leer lassen und „Los geht’s“ wählen, wenn du später eine Aufgabe anlegen möchtest.
              </p>
            </div>
          ) : null}
        </div>

        <footer className="dc-intro__footer">
          <div className="dc-intro__dots" role="group" aria-label="Fortschritt der Einführung">
            {STEPS.map((entry, dotIndex) => (
              <button
                key={entry.key}
                type="button"
                className={`dc-intro__dot${dotIndex === index ? ' is-active' : ''}`}
                aria-label={`Schritt ${dotIndex + 1}: ${entry.area}`}
                aria-current={dotIndex === index ? 'step' : undefined}
                onClick={() => jumpTo(dotIndex)}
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
              {isLast ? (firstTask.trim() ? 'Aufgabe anlegen' : 'Los geht’s') : 'Weiter'}
              {isLast ? <Check size={17} aria-hidden="true" /> : <ArrowRight size={17} aria-hidden="true" />}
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
