import { useState } from 'react';
import { Check, GraduationCap, Pencil, Plus, Trash2 } from 'lucide-react';
import EmptyState from '../EmptyState.jsx';
import Modal from '../Modal.jsx';
import { SubjectGlyph } from './SubjectGlyph.jsx';
import { formatWeekdayDate } from '../../lib/dates.js';
import { pickText } from '../../lib/runtime.js';
import { IS_PUBLIC_APP } from '../../lib/appVariant.js';
import { cleanAndNotify } from '../../lib/cleanInput.js';
import {
  examCountdown,
  examDisplayTitle,
  getAllExams,
  learnId,
  normalizeLearning,
  nowIso,
  sortExamsByDate,
  SUBJECT_COLORS,
  SUBJECT_ICONS,
} from '../../lib/learning.js';

function SubjectModal({ subject, subjects, onSave, onClose }) {
  const [name, setName] = useState(subject?.name || '');
  const [color, setColor] = useState(subject?.color || 'blue');
  const [icon, setIcon] = useState(subject?.icon || 'book');
  const [error, setError] = useState('');

  const handleSubmit = (event) => {
    event.preventDefault();
    const clean = IS_PUBLIC_APP
      ? cleanAndNotify(name, { singleLine: true, maxLength: 40 })
      : name.trim();
    if (!clean) {
      setError('Bitte gib einen Namen für das Fach ein.');
      return;
    }
    const duplicate = subjects.some(
      (entry) => entry.id !== subject?.id && entry.name.toLowerCase() === clean.toLowerCase(),
    );
    if (duplicate) {
      setError('Ein Fach mit diesem Namen gibt es schon.');
      return;
    }
    onSave({ id: subject?.id || null, name: clean, color, icon });
  };

  return (
    <Modal
      title={subject ? 'Fach bearbeiten' : 'Neues Fach'}
      subtitle="Name, Farbe und Symbol helfen dir beim Sortieren."
      onClose={onClose}
    >
      <form className="form-stack" onSubmit={handleSubmit}>
        <div className="field">
          <label htmlFor="learn-subject-name">Name</label>
          <input
            id="learn-subject-name"
            type="text"
            value={name}
            onChange={(event) => {
              setName(event.target.value);
              setError('');
            }}
            placeholder="z. B. Mathematik"
            maxLength={40}
            required
            autoComplete="off"
            data-autofocus
          />
        </div>

        <div className={`learn-subject-preview tone-${color}`}>
          <span className="icon-tile" aria-hidden="true">
            <SubjectGlyph icon={icon} size={19} />
          </span>
          <div>
            <strong>{name.trim() || 'Vorschau'}</strong>
            <small>So erscheint das Fach in Listen und Filtern.</small>
          </div>
        </div>

        <fieldset className="learn-picker">
          <legend>Farbe</legend>
          <div className="learn-swatches">
            {SUBJECT_COLORS.map((entry) => (
              <button
                key={entry.id}
                type="button"
                className={`learn-swatch tone-${entry.id}${color === entry.id ? ' is-active' : ''}`}
                aria-label={`Farbe ${entry.label}`}
                aria-pressed={color === entry.id}
                title={entry.label}
                onClick={() => setColor(entry.id)}
              >
                {color === entry.id ? <Check size={15} strokeWidth={3} aria-hidden="true" /> : null}
              </button>
            ))}
          </div>
        </fieldset>

        <fieldset className="learn-picker">
          <legend>Symbol</legend>
          <div className="learn-icon-grid">
            {SUBJECT_ICONS.map((entry) => (
              <button
                key={entry.id}
                type="button"
                className={`learn-icon-choice${icon === entry.id ? ' is-active' : ''}`}
                aria-label={`Symbol ${entry.label}`}
                aria-pressed={icon === entry.id}
                title={entry.label}
                onClick={() => setIcon(entry.id)}
              >
                <SubjectGlyph icon={entry.id} size={18} />
              </button>
            ))}
          </div>
        </fieldset>

        {error ? (
          <p className="form-error" role="alert">
            {error}
          </p>
        ) : null}

        <div className="modal__actions">
          <button type="button" className="btn btn--ghost" onClick={onClose}>
            Abbrechen
          </button>
          <button type="submit" className="btn btn--primary">
            {subject ? 'Speichern' : 'Fach anlegen'}
          </button>
        </div>
      </form>
    </Modal>
  );
}

export default function LearnSubjects({ state, learning, mutate, today, requestConfirm }) {
  const [editing, setEditing] = useState(null);

  const exams = getAllExams(state);
  const openBySubject = (subjectId) =>
    sortExamsByDate(exams.filter((exam) => exam.subjectId === subjectId && exam.date >= today));

  const saveSubject = (input) => {
    const now = nowIso();
    mutate((previous) => {
      const current = normalizeLearning(previous.learning);
      if (input.id) {
        return {
          learning: {
            ...current,
            subjects: current.subjects.map((subject) =>
              subject.id === input.id
                ? { ...subject, name: input.name, color: input.color, icon: input.icon, updatedAt: now }
                : subject,
            ),
          },
        };
      }
      const record = {
        id: learnId('subject'),
        name: input.name,
        color: input.color,
        icon: input.icon,
        createdAt: now,
        updatedAt: now,
      };
      return { learning: { ...current, subjects: [...current.subjects, record] } };
    });
    setEditing(null);
  };

  const deleteSubject = (subjectId) => {
    const now = nowIso();
    mutate((previous) => {
      const current = normalizeLearning(previous.learning);
      const examSubjects = {};
      for (const [key, value] of Object.entries(current.examSubjects)) {
        // Keep an explicit assignment as "Ohne Fach" so the exam stays unassigned.
        examSubjects[key] = value === subjectId ? '' : value;
      }
      return {
        learning: {
          ...current,
          subjects: current.subjects.filter((subject) => subject.id !== subjectId),
          exams: current.exams.map((exam) =>
            exam.subjectId === subjectId ? { ...exam, subjectId: '', updatedAt: now } : exam,
          ),
          materials: current.materials.map((material) =>
            material.subjectId === subjectId ? { ...material, subjectId: '', updatedAt: now } : material,
          ),
          notes: current.notes.map((note) =>
            note.subjectId === subjectId ? { ...note, subjectId: '', updatedAt: now } : note,
          ),
          cards: current.cards.map((card) =>
            card.subjectId === subjectId ? { ...card, subjectId: '', updatedAt: now } : card,
          ),
          trainerTopics: current.trainerTopics.filter((topic) => topic.subjectId !== subjectId),
          trainerAttempts: current.trainerAttempts.filter(
            (attempt) => attempt.subjectId !== subjectId,
          ),
          trainerReviews: current.trainerReviews.filter(
            (review) => review.subjectId !== subjectId,
          ),
          examSubjects,
        },
      };
    });
  };

  const requestDelete = (subject) => {
    requestConfirm({
      title: 'Fach löschen?',
      message: `„${subject.name}“ wird gelöscht. Arbeiten, Materialien, Lernzettel und Karteikarten bleiben erhalten und sind danach keinem Fach mehr zugeordnet.`,
      confirmLabel: 'Fach löschen',
      onConfirm: () => deleteSubject(subject.id),
    });
  };

  return (
    <div className="learn-panel">
      <div className="view-toolbar">
        <p className="view-toolbar__lead">
          {learning.subjects.length
            ? `${learning.subjects.length} ${learning.subjects.length === 1 ? 'Fach' : 'Fächer'} · ${exams.length} ${exams.length === 1 ? 'Arbeit' : 'Arbeiten'}`
            : 'Noch keine Fächer angelegt.'}
        </p>
        <button type="button" className="btn btn--primary" onClick={() => setEditing({ subject: null })}>
          <Plus size={18} aria-hidden="true" />
          Neues Fach
        </button>
      </div>

      {learning.subjects.length === 0 ? (
        <div className="glass panel-pad">
          <EmptyState
            icon={GraduationCap}
            tone="blue"
            title="Noch kein Fach"
            text={pickText(
              'Lege eins an, dann kann die KI Lernzettel und Karten daraus bauen. Für die KI trägst du in den Einstellungen deinen Schlüssel ein; eigene Zettel und Karten gehen auch ohne.',
              'Lege eins an, dann kann die KI Lernzettel und Karten daraus bauen. Am PC ist die KI dabei; eigene Zettel und Karten gehen auch ohne.',
            )}
          >
            <button
              type="button"
              className="btn btn--soft btn--sm"
              onClick={() => setEditing({ subject: null })}
            >
              <Plus size={16} aria-hidden="true" />
              Erstes Fach anlegen
            </button>
          </EmptyState>
        </div>
      ) : (
        <>
        <h2 className="dc-sr-only">Fächer im Überblick</h2>
        <div className="learn-subjects-grid">
          {learning.subjects.map((subject) => {
            const next = openBySubject(subject.id)[0] || null;
            const countdown = next ? examCountdown(next.date, today) : null;
            const materialCount = learning.materials.filter((item) => item.subjectId === subject.id).length;
            const noteCount = learning.notes.filter((item) => item.subjectId === subject.id).length;
            const cardCount = learning.cards.filter((item) => item.subjectId === subject.id).length;
            const examCount = exams.filter((item) => item.subjectId === subject.id).length;
            return (
              <article key={subject.id} className={`learn-subject glass tone-${subject.color}`}>
                <div className="learn-subject__top">
                  <span className="icon-tile" aria-hidden="true">
                    <SubjectGlyph icon={subject.icon} size={19} />
                  </span>
                  <div className="learn-subject__actions">
                    <button
                      type="button"
                      className="icon-btn icon-btn--soft"
                      onClick={() => setEditing({ subject })}
                      aria-label={`Fach „${subject.name}“ bearbeiten`}
                      title="Fach bearbeiten"
                    >
                      <Pencil size={16} />
                    </button>
                    <button
                      type="button"
                      className="icon-btn icon-btn--quiet"
                      onClick={() => requestDelete(subject)}
                      aria-label={`Fach „${subject.name}“ löschen`}
                      title="Fach löschen"
                    >
                      <Trash2 size={16} />
                    </button>
                  </div>
                </div>

                <div className="learn-subject__body">
                  <h3>{subject.name}</h3>
                  <dl className="learn-subject__stats">
                    <div>
                      <dt>Arbeiten</dt>
                      <dd>{examCount}</dd>
                    </div>
                    <div>
                      <dt>Materialien</dt>
                      <dd>{materialCount}</dd>
                    </div>
                    <div>
                      <dt>Lernzettel</dt>
                      <dd>{noteCount}</dd>
                    </div>
                    <div>
                      <dt>Karten</dt>
                      <dd>{cardCount}</dd>
                    </div>
                  </dl>
                </div>

                {next ? (
                  <p className={`learn-subject__next${countdown.urgent ? ' is-urgent' : ''}`}>
                    Nächste Arbeit: <strong>{examDisplayTitle(next)}</strong> · {formatWeekdayDate(next.date)} ({countdown.long})
                  </p>
                ) : (
                  <p className="learn-subject__next is-quiet">Keine kommende Arbeit eingetragen.</p>
                )}
              </article>
            );
          })}
        </div>
        </>
      )}

      {editing ? (
        <SubjectModal
          key={editing.subject?.id || 'new'}
          subject={editing.subject}
          subjects={learning.subjects}
          onSave={saveSubject}
          onClose={() => setEditing(null)}
        />
      ) : null}
    </div>
  );
}
