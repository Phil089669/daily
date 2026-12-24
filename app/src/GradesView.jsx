import './css/lazy.css';
import { useState } from 'react';
import {
  BarChart3,
  Check,
  Plus,
  Trash2,
} from 'lucide-react';
import CardHead from '../../src/components/CardHead.jsx';
import { formatShortDate } from '../../src/lib/dates.js';
import { formatGermanDate, formatGermanDateInput, parseGermanDate } from './gradeDate.js';
import { cleanAndNotify } from '../../src/lib/cleanInput.js';

// On phones the empty form starts folded so the card and its button stay in view.
function compactGradesLayout() {
  return (
    typeof window !== 'undefined' &&
    typeof window.matchMedia === 'function' &&
    window.matchMedia('(max-width: 760px)').matches
  );
}

export const GRADE_OPTIONS = [
  { label: '1+', value: 0.75 },
  { label: '1', value: 1 },
  { label: '1-', value: 1.25 },
  { label: '1,5', value: 1.5 },
  { label: '2+', value: 1.75 },
  { label: '2', value: 2 },
  { label: '2-', value: 2.25 },
  { label: '2,5', value: 2.5 },
  { label: '3+', value: 2.75 },
  { label: '3', value: 3 },
  { label: '3-', value: 3.25 },
  { label: '3,5', value: 3.5 },
  { label: '4+', value: 3.75 },
  { label: '4', value: 4 },
  { label: '4-', value: 4.25 },
  { label: '4,5', value: 4.5 },
  { label: '5+', value: 4.75 },
  { label: '5', value: 5 },
  { label: '5-', value: 5.25 },
  { label: '5,5', value: 5.5 },
  { label: '6', value: 6 },
];

const GRADE_VALUE = Object.fromEntries(GRADE_OPTIONS.map((entry) => [entry.label, entry.value]));

function gradeValue(label) {
  if (Object.prototype.hasOwnProperty.call(GRADE_VALUE, label)) return GRADE_VALUE[label];
  const parsed = Number(String(label).replace(',', '.'));
  return Number.isFinite(parsed) ? parsed : null;
}

function newGradeId() {
  return `grade-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`;
}

function formatAverage(value) {
  if (!Number.isFinite(value)) return '–';
  return value.toFixed(2).replace('.', ',');
}

export default function GradesView({ state, today, mutate, requestConfirm }) {
  const grades = Array.isArray(state?.grades) ? state.grades : [];
  const sorted = [...grades].sort(
    (a, b) =>
      String(b.date || '').localeCompare(String(a.date || '')) ||
      String(b.createdAt || '').localeCompare(String(a.createdAt || '')),
  );
  const subjectSuggestions = Array.from(
    new Set([
      ...(state?.learning?.subjects || []).map((subject) => subject.name).filter(Boolean),
      ...grades.map((entry) => entry.subject).filter(Boolean),
    ]),
  ).sort((a, b) => a.localeCompare(b, 'de'));

  const [subject, setSubject] = useState('');
  const [grade, setGrade] = useState('2');
  const [weight, setWeight] = useState('1');
  const [dateText, setDateText] = useState(() => formatGermanDate(today));
  const [note, setNote] = useState('');
  const [error, setError] = useState('');
  const [feedback, setFeedback] = useState('');
  const [formOpen, setFormOpen] = useState(() => !compactGradesLayout());

  let weightSum = 0;
  let valueSum = 0;
  for (const entry of grades) {
    const numeric = gradeValue(entry.grade);
    const factor = Math.max(1, Number(entry.weight) || 1);
    if (numeric === null) continue;
    valueSum += numeric * factor;
    weightSum += factor;
  }
  const average = weightSum > 0 ? valueSum / weightSum : NaN;

  const submit = (event) => {
    event.preventDefault();
    const cleanSubject = cleanAndNotify(subject, { singleLine: true, maxLength: 60 }).trim();
    if (!cleanSubject) {
      setError('Bitte gib ein Fach oder eine Gruppe ein.');
      return;
    }
    if (!GRADE_OPTIONS.some((entry) => entry.label === grade)) {
      setError('Bitte wähle eine Note aus.');
      return;
    }
    const dateInput = dateText.trim();
    const parsedDate = parseGermanDate(dateText);
    if (dateInput && !parsedDate) {
      setError('Bitte gib ein gültiges Datum ein (TT.MM.JJJJ), z. B. 24.12.2026.');
      return;
    }
    const now = new Date().toISOString();
    const record = {
      id: newGradeId(),
      subject: cleanSubject,
      grade,
      weight: Math.max(1, Math.min(5, Number(weight) || 1)),
      date: dateInput ? parsedDate : today || '',
      note: cleanAndNotify(note, { maxLength: 200 }).trim(),
      createdAt: now,
      updatedAt: now,
    };
    mutate((previous) => ({
      grades: [record, ...(Array.isArray(previous.grades) ? previous.grades : [])].slice(0, 500),
    }));
    setSubject('');
    setNote('');
    setError('');
    setFeedback('Note gespeichert.');
    // Mobile keeps the form folded so the button stays in view; desktop can add another grade right away.
    if (compactGradesLayout()) setFormOpen(false);
  };

  const remove = (entry) => {
    const ask = () => {
      mutate((previous) => ({
        grades: (Array.isArray(previous.grades) ? previous.grades : []).filter(
          (item) => item.id !== entry.id,
        ),
      }));
      setFeedback('Note gelöscht.');
    };
    const label = `${entry.subject}: ${entry.grade}`;
    if (requestConfirm) {
      requestConfirm({
        title: 'Note löschen?',
        message: `„${label}“ wird gelöscht und der Schnitt neu berechnet.`,
        confirmLabel: 'Note löschen',
        onConfirm: ask,
      });
    } else {
      ask();
    }
  };

  return (
    <div className="view grades-view">
      <section className="settings-hero glass" aria-labelledby="grades-title">
        <div className="settings-hero__copy">
          <span className="pill pill--accent">
            <BarChart3 size={13} aria-hidden="true" />
            Noten
          </span>
          <h2 id="grades-title">Noten eintragen, Schnitt im Blick.</h2>
          <p>
            Trage Noten mit Gewichtung ein. Dayclear rechnet den gewichteten Schnitt und zeigt
            dir, wo du stehst – ohne Zeugnisstress und ohne Daten an uns.
          </p>
        </div>
        <span className="icon-tile tone-violet settings-hero__icon" aria-hidden="true">
          <BarChart3 size={22} />
        </span>
      </section>

      {feedback ? (
        <p className="settings-permission-note" role="status">
          {feedback}
        </p>
      ) : null}

      <section className="grades-summary" aria-label="Notenübersicht">
        <article className="grades-stat glass">
          <span className="grades-stat__label">Gewichteter Schnitt (gerundet)</span>
          <strong>{formatAverage(average)}</strong>
          <small>{grades.length > 0 ? `${grades.length} ${grades.length === 1 ? 'Note' : 'Noten'} eingetragen` : 'Noch keine Noten'}</small>
        </article>
        <article className="grades-stat glass">
          <span className="grades-stat__label">Fächer / Gruppen</span>
          <strong>{new Set(grades.map((entry) => entry.subject)).size}</strong>
          <small>{weightSum > 0 ? `Gewichtung gesamt: ${weightSum}` : 'Noch nichts eingetragen'}</small>
        </article>
      </section>

      <section className="card glass grades-card" aria-labelledby="grades-add-title">
        <CardHead
          icon={Plus}
          tone="blue"
          titleId="grades-add-title"
          title="Note eintragen"
          subtitle="Fach oder Gruppe frei wählen; die Gewichtung zählt beim Schnitt mit."
          action={
            <button
              type="button"
              className={`btn btn--sm ${formOpen ? 'btn--ghost' : 'btn--primary'}`}
              onClick={() => {
                setFormOpen((value) => !value);
                setError('');
              }}
              aria-expanded={formOpen}
              aria-controls="grades-form"
              data-grades-form-toggle
            >
              {formOpen ? 'Schließen' : 'Note eintragen'}
            </button>
          }
        />
        {formOpen ? (
          <form id="grades-form" className="grades-form" onSubmit={submit} noValidate>
            <div className="form-row">
              <div className="field">
                <label htmlFor="grade-subject-input">Fach oder Gruppe</label>
                <input
                  id="grade-subject-input"
                  type="text"
                  list="grade-subject-options"
                  value={subject}
                  onChange={(event) => {
                    setSubject(event.target.value);
                    setError('');
                  }}
                  placeholder="z. B. Mathematik"
                  maxLength={60}
                  autoComplete="off"
                  required
                />
                <datalist id="grade-subject-options">
                  {subjectSuggestions.map((name) => (
                    <option key={name} value={name} />
                  ))}
                </datalist>
              </div>
              <div className="field">
                <label htmlFor="grade-value-select">Note</label>
                <select
                  id="grade-value-select"
                  value={grade}
                  onChange={(event) => setGrade(event.target.value)}
                >
                  {GRADE_OPTIONS.map((entry) => (
                    <option key={entry.label} value={entry.label}>
                      {entry.label}
                    </option>
                  ))}
                </select>
              </div>
              <div className="field">
                <label htmlFor="grade-weight-select">Gewichtung</label>
                <select
                  id="grade-weight-select"
                  value={weight}
                  onChange={(event) => setWeight(event.target.value)}
                >
                  <option value="1">1× (z. B. mündlich)</option>
                  <option value="2">2× (z. B. Klausur)</option>
                  <option value="3">3× (z. B. Abschlussprüfung)</option>
                </select>
              </div>
            </div>
            <div className="form-row">
              <div className="field">
                <label htmlFor="grade-date-input">Datum (optional)</label>
                <input
                  id="grade-date-input"
                  type="text"
                  inputMode="numeric"
                  autoComplete="off"
                  placeholder="TT.MM.JJJJ"
                  maxLength={10}
                  value={dateText}
                  onChange={(event) => {
                    setDateText(formatGermanDateInput(event.target.value));
                    setError('');
                  }}
                />
              </div>
              <div className="field grades-form__note">
                <label htmlFor="grade-note-input">Notiz (optional)</label>
                <input
                  id="grade-note-input"
                  type="text"
                  value={note}
                  onChange={(event) => setNote(event.target.value)}
                  placeholder="z. B. Vokabeltest, Referat"
                  maxLength={200}
                  autoComplete="off"
                />
              </div>
            </div>
            {error ? (
              <p className="form-error" role="alert">
                {error}
              </p>
            ) : null}
            <div className="grades-form__actions">
              <button type="submit" className="btn btn--primary btn--sm">
                <Check size={15} aria-hidden="true" />
                Note speichern
              </button>
              <button
                type="button"
                className="btn btn--ghost btn--sm"
                onClick={() => {
                  setFormOpen(false);
                  setError('');
                }}
              >
                Abbrechen
              </button>
            </div>
          </form>
        ) : null}
      </section>

      <section className="card glass grades-list-card" aria-labelledby="grades-list-title">
        <CardHead
          icon={BarChart3}
          tone="teal"
          titleId="grades-list-title"
          title="Deine Noten"
          subtitle={sorted.length ? `${sorted.length} ${sorted.length === 1 ? 'Eintrag' : 'Einträge'}` : 'Noch keine Noten'}
        />
        {sorted.length === 0 ? (
          <p className="grades-empty">
            Noch keine Noten eingetragen. Lege oben deine erste Note an – der Schnitt wird
            automatisch berechnet.
          </p>
        ) : (
          <ul className="grades-list">
            {sorted.map((entry) => (
              <li key={entry.id} className="grades-row glass">
                <span className="grades-row__grade tone-violet">{entry.grade}</span>
                <div className="grades-row__body">
                  <strong title={entry.subject}>{entry.subject}</strong>
                  <p>
                    {entry.weight > 1 ? `${entry.weight}× gewichtet` : '1× gewichtet'}
                    {entry.date ? ` · ${formatShortDate(entry.date)}` : ''}
                    {entry.note ? ` · ${entry.note}` : ''}
                  </p>
                </div>
                <button
                  type="button"
                  className="icon-btn icon-btn--quiet"
                  aria-label={`Note „${entry.subject}: ${entry.grade}“ löschen`}
                  title="Note löschen"
                  onClick={() => remove(entry)}
                >
                  <Trash2 size={16} />
                </button>
              </li>
            ))}
          </ul>
        )}
        <p className="grades-hint">
          Der Schnitt ist ein gewichteter Mittelwert deiner Einträge (z. B. 1+ = 0,75, 1 = 1,0,
          6 = 6,0), auf zwei Nachkommastellen gerundet. Er ist eine Orientierung, kein offizielles Zeugnis.
        </p>
      </section>
    </div>
  );
}
