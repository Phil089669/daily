import {
  ArrowLeft,
  ArrowRight,
  CalendarClock,
  Clock,
  Flame,
  ListTodo,
  NotebookPen,
} from 'lucide-react';
import {
  formatShortDate,
  formatWeekdayDate,
  fromDateKey,
  relativeDayLabel,
} from '../lib/dates.js';
import { formatStudyTime } from '../lib/study.js';
import { buildWeeklyOverview } from '../lib/weekly.js';
import { IS_PUBLIC_APP } from '../lib/appVariant.js';

const longWeekday = new Intl.DateTimeFormat('de-DE', { weekday: 'long' });
const capitalize = (text) => text.charAt(0).toUpperCase() + text.slice(1);
const shortWeekdays = ['So', 'Mo', 'Di', 'Mi', 'Do', 'Fr', 'Sa'];

function dayName(date, today) {
  return (
    relativeDayLabel(date, today) ||
    capitalize(longWeekday.format(fromDateKey(date)))
  );
}

function dayShort(date) {
  return shortWeekdays[fromDateKey(date).getDay()] || '';
}

function learningParts(day) {
  const parts = [];
  if (day.reviews > 0) {
    parts.push(`${day.reviews} ${day.reviews === 1 ? 'Karte' : 'Karten'} bewertet`);
  }
  if (day.quizzes > 0) parts.push(`${day.quizzes} ${day.quizzes === 1 ? 'Quiz' : 'Quizze'}`);
  if (day.mockAttempts > 0) {
    parts.push(
      `${day.mockAttempts} ${day.mockAttempts === 1 ? 'Probeklausur' : 'Probeklausuren'}`,
    );
  }
  if (day.trainerAttempts > 0) {
    parts.push(
      `${day.trainerAttempts} ${day.trainerAttempts === 1 ? 'Trainingsaufgabe' : 'Trainingsaufgaben'}`,
    );
  }
  return parts;
}

function streakLine(streak) {
  if (streak.current > 0) return 'Aktuell in Folge.';
  if (streak.broken) return `Deine Serie von ${streak.endedDays} Tagen ist gerissen.`;
  if (streak.lastActiveDate) return 'Gerade keine laufende Serie.';
  return 'Beginnt mit deiner ersten erledigten Sache.';
}

export default function WeeklyView({
  state,
  today,
  onNavigate,
  emptyAction = null,
  showLearning = true,
  showClosure = true,
}) {
  const overview = buildWeeklyOverview(state, today);
  const { days, totals, maxFocusSeconds, streak, hasAnyEntry } = overview;
  const totalFocusSeconds =
    totals.focusSeconds > 0 && totals.focusSeconds < 60
      ? totals.focusSeconds
      : totals.focusDisplaySeconds;

  return (
    <div className="view weekly-view">
      <section className="settings-hero glass weekly-hero" aria-labelledby="weekly-title">
        <div className="settings-hero__copy">
          <span className="pill pill--accent">
            <CalendarClock size={13} aria-hidden="true" />
            Wochenübersicht
          </span>
          <h2 id="weekly-title">Die letzten sieben Tage.</h2>
          <p>
            {showLearning
              ? 'Was du erledigt hast, wie viel du gelernt hast und wie dein Tagesabschluss lief – ehrlich gezählt. Tage ohne Eintrag bleiben leer.'
              : `Was du erledigt hast, wie viel Fokuszeit lief${showClosure ? ' und wie dein Tagesabschluss lief' : ''} – ehrlich gezählt. Tage ohne Eintrag bleiben leer.`}
          </p>
        </div>
        <span className="icon-tile tone-teal settings-hero__icon" aria-hidden="true">
          <CalendarClock size={22} />
        </span>
      </section>

      {!hasAnyEntry ? (
        IS_PUBLIC_APP && emptyAction && onNavigate ? (
          <div className="weekly-empty weekly-empty--action glass" role="status">
            <p>
              {showLearning
                ? 'In den letzten sieben Tagen ist nichts eingetragen. Sobald du eine Aufgabe erledigst, lernst oder einen Tag abschließt, erscheinen die Tage hier.'
                : `In den letzten sieben Tagen ist nichts eingetragen. Sobald du eine Aufgabe erledigst${showClosure ? ' oder einen Tag abschließt' : ''}, erscheinen die Tage hier.`}
            </p>
            <button
              type="button"
              className="btn btn--soft btn--sm"
              onClick={() => onNavigate(emptyAction.view)}
            >
              {emptyAction.label}
            </button>
          </div>
        ) : (
          <p className="weekly-empty glass" role="status">
            {showLearning
              ? 'In den letzten sieben Tagen ist nichts eingetragen. Sobald du eine Aufgabe erledigst, lernst oder einen Tag abschließt, erscheinen die Tage hier.'
              : `In den letzten sieben Tagen ist nichts eingetragen. Sobald du eine Aufgabe erledigst${showClosure ? ' oder einen Tag abschließt' : ''}, erscheinen die Tage hier.`}
          </p>
        )
      ) : null}

      <div className={`weekly-summary${showClosure ? '' : ' weekly-summary--three'}`}>
        <article className="weekly-stat glass">
          <span className="weekly-stat__icon tone-teal" aria-hidden="true">
            <ListTodo size={16} />
          </span>
          <span className="weekly-stat__label">Aufgaben erledigt</span>
          <strong>{totals.tasksDone}</strong>
          <small>In den letzten sieben Tagen.</small>
        </article>
        <article className="weekly-stat glass">
          <span className="weekly-stat__icon tone-blue" aria-hidden="true">
            <Clock size={16} />
          </span>
          <span className="weekly-stat__label">{showLearning ? 'Gelernt' : 'Fokuszeit'}</span>
          <strong>{formatStudyTime(totalFocusSeconds)}</strong>
          <small>
            {showLearning
              ? 'Nur beendete Lern-Sitzungen mit Fokuszeit.'
              : 'Nur beendete Fokus-Sitzungen mit Fokuszeit.'}
          </small>
        </article>
        {showClosure ? (
        <article className="weekly-stat glass">
          <span className="weekly-stat__icon tone-violet" aria-hidden="true">
            <NotebookPen size={16} />
          </span>
          <span className="weekly-stat__label">Tagesabschlüsse</span>
          <strong>
            {totals.closures} von {days.length}
          </strong>
          <small>Freiwillig ausgefüllt.</small>
        </article>
        ) : null}
        <article className="weekly-stat glass">
          <span className="weekly-stat__icon tone-amber" aria-hidden="true">
            <Flame size={16} />
          </span>
          <span className="weekly-stat__label">Serie</span>
          <strong>
            {streak.current} {streak.current === 1 ? 'Tag' : 'Tage'}
          </strong>
          <small>{streakLine(streak)}</small>
        </article>
      </div>

      {IS_PUBLIC_APP ? (
        <section className="glass weekly-bars" aria-labelledby="weekly-bars-title" data-weekly-bars>
          <div className="weekly-days__head">
            <h3 id="weekly-bars-title">Die Woche auf einen Blick</h3>
            <p>
              Erfasste {showLearning ? 'Lernzeit' : 'Fokuszeit'} je Tag im Vergleich zum besten Tag
              dieser Woche. Keine Schätzwerte.
            </p>
          </div>
          <div
            className="weekly-bars__chart"
            role="img"
            aria-label={`Wochenübersicht: ${formatStudyTime(totalFocusSeconds)} ${showLearning ? 'gelernt' : 'Fokuszeit'} in sieben Tagen`}
          >
            {days.map((day) => {
              const pct =
                maxFocusSeconds > 0 && day.focusSeconds > 0
                  ? Math.min(100, Math.max(0, Math.round((day.focusSeconds / maxFocusSeconds) * 100)))
                  : 0;
              return (
                <div
                  key={`bars-${day.date}`}
                  className={`weekly-bars__col${day.isToday ? ' is-today' : ''}${
                    day.focusSeconds > 0 ? '' : ' is-empty'
                  }`}
                >
                  <span className="weekly-bars__value">
                    {day.focusSeconds > 0 ? formatStudyTime(day.focusSeconds) : '–'}
                  </span>
                  <div className="weekly-bars__track">
                    <span style={{ height: `${day.focusSeconds > 0 ? Math.max(6, pct) : 0}%` }} />
                  </div>
                  <strong title={dayName(day.date, today)}>{dayShort(day.date)}</strong>
                  <span>{formatShortDate(day.date)}</span>
                </div>
              );
            })}
          </div>
        </section>
      ) : null}

      <section className="weekly-days glass" aria-labelledby="weekly-days-title">
        <div className="weekly-days__head">
          <h3 id="weekly-days-title">Tag für Tag</h3>
          <p>
            {showLearning
              ? 'Der Balken zeigt die erfasste Lernzeit im Vergleich zum besten Tag dieser Woche. Es werden keine Werte geschätzt oder aufgefüllt.'
              : 'Der Balken zeigt die erfasste Fokuszeit im Vergleich zum besten Tag dieser Woche. Es werden keine Werte geschätzt oder aufgefüllt.'}
          </p>
        </div>

        <ol className="weekly-list">
          {days.map((day) => {
            const learning = showLearning ? learningParts(day) : [];
            const widthPct =
              maxFocusSeconds > 0 && day.focusSeconds > 0
                ? Math.min(100, Math.max(0, (day.focusSeconds / maxFocusSeconds) * 100))
                : 0;
            const noWork = day.tasksDone === 0 && learning.length === 0;
            return (
              <li
                key={day.date}
                className={`weekly-day${day.isToday ? ' is-today' : ''}${
                  day.hasEntry ? '' : ' is-empty'
                }`}
              >
                <div className="weekly-day__head">
                  <strong>{dayName(day.date, today)}</strong>
                  <span>{formatShortDate(day.date)}</span>
                </div>

                <div className={`weekly-day__stats${showClosure ? '' : ' weekly-day__stats--two'}`}>
                  <div className="weekly-day__stat">
                    <span className="weekly-day__label">
                      <ListTodo size={13} aria-hidden="true" />
                      Erledigt
                    </span>
                    {day.tasksDone > 0 ? (
                      <>
                        <p className="weekly-day__value">
                          {day.tasksDone} {day.tasksDone === 1 ? 'Aufgabe' : 'Aufgaben'}
                        </p>
                        <ul className="weekly-day__tasks">
                          {day.taskTitles.slice(0, 3).map((title, index) => (
                            <li key={`${day.date}-task-${index}`}>{title}</li>
                          ))}
                        </ul>
                        {day.tasksDone > 3 ? (
                          <p className="weekly-day__quiet">
                            und {day.tasksDone - 3} weitere
                          </p>
                        ) : null}
                      </>
                    ) : null}
                    {learning.length > 0 ? (
                      <p className={day.tasksDone > 0 ? 'weekly-day__quiet' : 'weekly-day__value'}>
                        {learning.join(' · ')}
                      </p>
                    ) : null}
                    {noWork ? <p className="weekly-day__quiet">Nichts erledigt.</p> : null}
                  </div>

                  <div className="weekly-day__stat">
                    <span className="weekly-day__label">
                      <Clock size={13} aria-hidden="true" />
                      {showLearning ? 'Gelernt' : 'Fokuszeit'}
                    </span>
                    <div
                      className="weekly-bar"
                      role="img"
                      aria-label={`${formatStudyTime(day.focusSeconds)} ${showLearning ? 'gelernt' : 'Fokuszeit'} am ${formatWeekdayDate(day.date)}`}
                    >
                      <span className="weekly-bar__fill" style={{ width: `${widthPct}%` }} />
                    </div>
                    <p className="weekly-day__value">{formatStudyTime(day.focusSeconds)}</p>
                  </div>

                  {showClosure ? (
                  <div className="weekly-day__stat">
                    <span className="weekly-day__label">
                      <NotebookPen size={13} aria-hidden="true" />
                      Tagesabschluss
                    </span>
                    {day.closure ? (
                      <details className="weekly-closure">
                        <summary>Abgeschlossen</summary>
                        <dl>
                          <div>
                            <dt>Geschafft</dt>
                            <dd>{day.closure.achieved || '–'}</dd>
                          </div>
                          <div>
                            <dt>Schwer</dt>
                            <dd>{day.closure.hard || '–'}</dd>
                          </div>
                          <div>
                            <dt>Für morgen</dt>
                            <dd>{day.closure.tomorrow || '–'}</dd>
                          </div>
                        </dl>
                      </details>
                    ) : (
                      <p className="weekly-day__quiet">Nicht ausgefüllt.</p>
                    )}
                  </div>
                  ) : null}
                </div>
              </li>
            );
          })}
        </ol>
      </section>

      {onNavigate ? (
        <div className="weekly-actions">
          <button type="button" className="btn btn--soft btn--sm" onClick={() => onNavigate('today')}>
            <ArrowLeft size={15} aria-hidden="true" />
            Zu Heute
          </button>
          <button
            type="button"
            className="btn btn--ghost btn--sm"
            onClick={() => onNavigate('settings')}
          >
            Einstellungen
            <ArrowRight size={15} aria-hidden="true" />
          </button>
        </div>
      ) : null}
    </div>
  );
}
