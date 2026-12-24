import './css/lazy.css';
import { useEffect, useState } from 'react';
import {
  ArrowRight,
  CircleCheckBig,
  ListTodo,
  NotebookPen,
} from 'lucide-react';
import CardHead from '../../src/components/CardHead.jsx';
import { formatLongDate, formatShortDate, relativeDayLabel } from '../../src/lib/dates.js';
import { cleanAndNotify } from '../../src/lib/cleanInput.js';
import { PRIORITY_LABELS } from '../../src/lib/format.js';
import { focusDueState, pickTomorrowFocus } from './tomorrowFocus.js';
import {
  buildTomorrowPreview,
  closureHasContent,
  normalizeDayClosures,
} from '../../src/lib/weekly.js';

const CLOSURE_RING_CIRCUMFERENCE = 2 * Math.PI * 46;

export default function ClosureView({
  state,
  today,
  onSaveDayClosure,
  onNavigate,
  showLearning = true,
  showWeeklyLink = true,
}) {
  const dayClosures = normalizeDayClosures(state?.dayClosures);
  const todayClosure = dayClosures[today] || null;
  const todayTasks = (Array.isArray(state?.tasks) ? state.tasks : []).filter(
    (task) => task && task.dueDate === today,
  );
  const doneOnDay = todayTasks.filter((task) => task.done === true).length;
  const dayPct = todayTasks.length ? Math.round((doneOnDay / todayTasks.length) * 100) : 0;
  const [draft, setDraft] = useState({ achieved: '', hard: '', tomorrow: '' });
  const [editing, setEditing] = useState(!todayClosure);
  const [note, setNote] = useState('');
  const [saved, setSaved] = useState(false);

  useEffect(() => {
    if (todayClosure) {
      setDraft({
        achieved: todayClosure.achieved || '',
        hard: todayClosure.hard || '',
        tomorrow: todayClosure.tomorrow || '',
      });
      setEditing(false);
    } else {
      setDraft({ achieved: '', hard: '', tomorrow: '' });
      setEditing(true);
    }
  }, [todayClosure?.updatedAt, today]);

  const rawPreview = todayClosure ? buildTomorrowPreview(state, today) : null;
  const preview =
    rawPreview && !showLearning
      ? {
          ...rawPreview,
          learningDetails: [],
          examLabel: '',
          nextExamTitle: '',
          hasTomorrow: rawPreview.openTaskCount > 0 || rawPreview.eventCount > 0,
        }
      : rawPreview;

  const updateDraft = (field) => (event) => {
    setDraft((previous) => ({ ...previous, [field]: event.target.value }));
    setNote('');
    setSaved(false);
  };

  const focusTask = pickTomorrowFocus(state?.tasks, today);
  const focusTitle = focusTask ? String(focusTask.title || '').trim().slice(0, 500) : '';
  const focusDue = focusTask ? focusDueState(focusTask, today) : '';
  const focusDueText =
    focusDue === 'overdue'
      ? 'überfällig'
      : focusDue === 'today'
        ? 'heute fällig'
        : focusDue === 'tomorrow'
          ? 'morgen fällig'
          : focusTask?.dueDate
            ? `fällig am ${formatShortDate(focusTask.dueDate)}`
            : '';
  const focusMeta = focusTask
    ? [
        focusTask.subject,
        focusDueText,
        `Priorität ${PRIORITY_LABELS[focusTask.priority] || 'Normal'}`,
      ]
        .filter(Boolean)
        .join(' · ')
    : '';
  const applyFocus = () => {
    if (!focusTitle) return;
    setDraft((previous) => ({ ...previous, tomorrow: focusTitle }));
    setNote('');
    setSaved(false);
  };

  const submit = (event) => {
    event.preventDefault();
    const cleanedDraft = {
      achieved: cleanAndNotify(draft.achieved, { maxLength: 500 }).trim(),
      hard: cleanAndNotify(draft.hard, { maxLength: 500 }).trim(),
      tomorrow: cleanAndNotify(draft.tomorrow, { maxLength: 500 }).trim(),
    };
    if (!closureHasContent(cleanedDraft)) {
      setNote('Schreib zu mindestens einer Frage etwas.');
      return;
    }
    onSaveDayClosure?.(today, cleanedDraft);
    setEditing(false);
    setNote('');
    setSaved(true);
  };

  const startEdit = () => {
    if (todayClosure) {
      setDraft({
        achieved: todayClosure.achieved || '',
        hard: todayClosure.hard || '',
        tomorrow: todayClosure.tomorrow || '',
      });
    }
    setEditing(true);
    setNote('');
    setSaved(false);
  };

  const cancelEdit = () => {
    if (todayClosure) {
      setDraft({
        achieved: todayClosure.achieved || '',
        hard: todayClosure.hard || '',
        tomorrow: todayClosure.tomorrow || '',
      });
    }
    setEditing(false);
    setNote('');
  };

  return (
    <div className="view closure-view">
      <section className="settings-hero glass" aria-labelledby="closure-page-title">
        <div className="settings-hero__copy">
          <span className="pill pill--accent">
            <NotebookPen size={13} aria-hidden="true" />
            Tagesabschluss
          </span>
          <h2 id="closure-page-title">Den Tag in zwei Minuten abschließen.</h2>
          <p>
            Drei ruhige Fragen: Was lief gut, was war schwer, was nimmst du dir vor? Freiwillig,
            ohne Pflicht – und alles bleibt in diesem Browser.
          </p>
        </div>
        <div
          className="closure-ring"
          role="img"
          aria-label={`Tagesfortschritt: ${dayPct} Prozent (gerundet), ${doneOnDay} von ${todayTasks.length} Aufgaben erledigt`}
          data-closure-ring
        >
          <svg viewBox="0 0 120 120" aria-hidden="true">
            <circle
              cx="60"
              cy="60"
              r="46"
              fill="none"
              stroke="var(--grade-ring-track, rgba(255, 255, 255, 0.09))"
              strokeWidth="8"
            />
            <circle
              className={dayPct === 0 ? 'closure-ring__fill is-empty' : 'closure-ring__fill'}
              cx="60"
              cy="60"
              r="46"
              fill="none"
              stroke="var(--grade-ring-2, #cbd1db)"
              strokeWidth="8"
              strokeLinecap="round"
              strokeDasharray={CLOSURE_RING_CIRCUMFERENCE}
              strokeDashoffset={CLOSURE_RING_CIRCUMFERENCE * (1 - dayPct / 100)}
              transform="rotate(-90 60 60)"
            />
          </svg>
          <div className="closure-ring__center">
            <strong>{dayPct} %</strong>
            <span>Tagesziel · gerundet</span>
          </div>
          <p>
            {todayTasks.length === 0
              ? 'Noch keine Aufgaben für heute'
              : `${doneOnDay} von ${todayTasks.length} Aufgaben erledigt`}
          </p>
        </div>
      </section>

      {saved ? (
        <p className="settings-permission-note" role="status">
          Tagesabschluss für {formatLongDate(today)} gespeichert.
        </p>
      ) : null}

      <section className="card glass day-closure" aria-labelledby="closure-page-card-title">
        <CardHead
          icon={NotebookPen}
          tone="violet"
          titleId="closure-page-card-title"
          title={formatLongDate(today)}
          subtitle={relativeDayLabel(today, today) || 'Heute'}
          action={
            <span className={`pill${todayClosure ? ' pill--accent' : ' pill--muted'}`}>
              {todayClosure ? 'Erledigt' : 'Offen'}
            </span>
          }
        />

        {editing ? (
          <form className="day-closure__form" onSubmit={submit} noValidate>
            <p className="day-closure__intro">
              Keine Pflicht – schreib nur, was dir hilft.
            </p>
            {focusTask ? (
              <div className="day-closure__suggestion" data-tomorrow-suggestion>
                <span className="day-closure__suggestion-icon" aria-hidden="true">
                  <ListTodo size={16} />
                </span>
                <span className="day-closure__suggestion-copy">
                  <span className="day-closure__suggestion-label">Für morgen zuerst</span>
                  <strong title={focusTask.title}>{focusTask.title}</strong>
                  <small>{focusMeta}</small>
                </span>
                <button
                  type="button"
                  className="btn btn--ghost btn--sm day-closure__suggestion-apply"
                  onClick={applyFocus}
                  disabled={Boolean(focusTitle) && draft.tomorrow.trim() === focusTitle}
                  data-tomorrow-suggestion-apply
                >
                  Als Vorsatz übernehmen
                </button>
              </div>
            ) : (
              <p className="day-closure__suggestion-empty" data-tomorrow-suggestion-empty>
                Keine offene Aufgabe bis morgen.
              </p>
            )}
            <div className="day-closure__field">
              <label htmlFor="closure-page-achieved">Was hast du heute geschafft?</label>
              <textarea
                id="closure-page-achieved"
                rows={2}
                maxLength={500}
                value={draft.achieved}
                onChange={updateDraft('achieved')}
                placeholder={
                  showLearning
                    ? 'z. B. Mathe-Blatt fertig, 20 Karten geübt'
                    : 'z. B. Drei Aufgaben erledigt, Termin vorbereitet'
                }
              />
            </div>
            <div className="day-closure__field">
              <label htmlFor="closure-page-hard">Was war schwer?</label>
              <textarea
                id="closure-page-hard"
                rows={2}
                maxLength={500}
                value={draft.hard}
                onChange={updateDraft('hard')}
                placeholder={
                  showLearning
                    ? 'z. B. Ableitungen waren noch unsicher'
                    : 'z. B. Der Nachmittag war zu voll'
                }
              />
            </div>
            <div className="day-closure__field">
              <label htmlFor="closure-page-tomorrow">Was nimmst du dir für morgen vor?</label>
              <textarea
                id="closure-page-tomorrow"
                rows={2}
                maxLength={500}
                value={draft.tomorrow}
                onChange={updateDraft('tomorrow')}
                placeholder={
                  showLearning
                    ? 'z. B. 15 Minuten Vokabeln'
                    : 'z. B. Zwei Aufgaben vor dem Mittagessen'
                }
              />
            </div>
            {note ? (
              <p className="day-closure__note" role="status">
                {note}
              </p>
            ) : null}
            <div className="day-closure__actions">
              <button type="submit" className="btn btn--primary btn--sm">
                <CircleCheckBig size={15} aria-hidden="true" />
                Tag abschließen
              </button>
              {todayClosure ? (
                <button
                  type="button"
                  className="btn btn--ghost btn--sm"
                  onClick={cancelEdit}
                >
                  Abbrechen
                </button>
              ) : null}
            </div>
          </form>
        ) : todayClosure ? (
          <div className="day-closure__done">
            <p className="day-closure__lead">
              <strong>Tag abgeschlossen.</strong> Das hast du festgehalten:
            </p>
            <dl className="closure-summary">
              <div>
                <dt>Geschafft</dt>
                <dd>{todayClosure.achieved || '–'}</dd>
              </div>
              <div>
                <dt>Schwer</dt>
                <dd>{todayClosure.hard || '–'}</dd>
              </div>
              <div>
                <dt>Für morgen</dt>
                <dd>{todayClosure.tomorrow || '–'}</dd>
              </div>
            </dl>

            {preview ? (
              <>
                <p className="day-closure__lead">
                  <strong>Für morgen steht das an:</strong>
                </p>
                {preview.hasTomorrow ? (
                  <ul className="day-closure__tomorrow">
                    {preview.openTaskCount > 0 ? (
                      <li>
                        <strong>Offen bis morgen:</strong>{' '}
                        {preview.openTasks.join(', ')}
                        {preview.openTaskCount > 3
                          ? ` und ${preview.openTaskCount - 3} weitere`
                          : ''}
                      </li>
                    ) : null}
                    {preview.eventCount > 0 ? (
                      <li>
                        <strong>
                          {preview.eventCount === 1 ? 'Termin' : 'Termine'}:
                        </strong>{' '}
                        {preview.events
                          .map((item) => (item.start ? `${item.start} ${item.title}` : item.title))
                          .join(' · ')}
                        {preview.eventCount > 3
                          ? ` und ${preview.eventCount - 3} weitere`
                          : ''}
                      </li>
                    ) : null}
                    {showLearning && preview.learningDetails.length > 0 ? (
                      <li>
                        <strong>Lernen:</strong> {preview.learningDetails.join(' · ')}
                      </li>
                    ) : null}
                  </ul>
                ) : (
                  <p className="day-closure__quiet">
                    Für morgen ist nichts eingetragen. Ein freier Tag.
                  </p>
                )}
                {showLearning && preview.examLabel ? (
                  <p className="day-closure__exam">Nächste Prüfung: {preview.examLabel}</p>
                ) : null}
              </>
            ) : null}

            <div className="day-closure__actions">
              <button type="button" className="btn btn--soft btn--sm" onClick={startEdit}>
                Eintrag ändern
              </button>
              {showWeeklyLink ? (
                <button
                  type="button"
                  className="btn btn--ghost btn--sm"
                  onClick={() => onNavigate?.('weekly')}
                >
                  Wochenübersicht
                  <ArrowRight size={15} aria-hidden="true" />
                </button>
              ) : null}
            </div>
          </div>
        ) : null}
      </section>
    </div>
  );
}
