import './css/lazy.css';
import { useState } from 'react';
import {
  Check,
  NotebookPen,
  Pencil,
  Plus,
  Trash2,
  X,
} from 'lucide-react';
import CardHead from '../../src/components/CardHead.jsx';
import { formatLongDate } from '../../src/lib/dates.js';
import { cleanAndNotify } from '../../src/lib/cleanInput.js';

const stampFormatter = new Intl.DateTimeFormat('de-DE', {
  day: '2-digit',
  month: '2-digit',
  year: 'numeric',
  hour: '2-digit',
  minute: '2-digit',
});

function formatStamp(iso) {
  if (!iso) return '';
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return '';
  return stampFormatter.format(date);
}

function newNoteId() {
  return `note-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`;
}

export default function NotesView({ state, today, mutate, requestConfirm }) {
  const notes = Array.isArray(state?.notes) ? state.notes : [];
  const sorted = [...notes].sort((a, b) =>
    String(b.updatedAt || b.createdAt || '').localeCompare(
      String(a.updatedAt || a.createdAt || ''),
    ),
  );
  const [formOpen, setFormOpen] = useState(false);
  const [editingId, setEditingId] = useState(null);
  const [title, setTitle] = useState('');
  const [text, setText] = useState('');
  const [error, setError] = useState('');
  const [feedback, setFeedback] = useState('');

  const openNew = () => {
    setEditingId(null);
    setTitle('');
    setText('');
    setError('');
    setFeedback('');
    setFormOpen(true);
  };

  const openNewFromEmpty = () => {
    openNew();
    window.setTimeout(() => {
      const input = document.getElementById('note-title-input');
      if (!input) return;
      input.focus();
      input.scrollIntoView({ block: 'center' });
    }, 60);
  };

  const openEdit = (note) => {
    setEditingId(note.id);
    setTitle(note.title || '');
    setText(note.text || '');
    setError('');
    setFeedback('');
    setFormOpen(true);
  };

  const closeForm = () => {
    setFormOpen(false);
    setEditingId(null);
    setTitle('');
    setText('');
    setError('');
  };

  const submit = (event) => {
    event.preventDefault();
    const cleanTitle = cleanAndNotify(title, { singleLine: true, maxLength: 120 }).trim();
    const cleanText = cleanAndNotify(text, { maxLength: 5000 }).trim();
    if (!cleanTitle && !cleanText) {
      setError('Bitte schreibe eine Notiz oder gib einen Titel ein.');
      return;
    }
    const now = new Date().toISOString();
    if (editingId) {
      mutate((previous) => ({
        notes: (Array.isArray(previous.notes) ? previous.notes : []).map((note) =>
          note.id === editingId
            ? {
                ...note,
                title: cleanTitle.slice(0, 120),
                text: cleanText.slice(0, 5000),
                updatedAt: now,
              }
            : note,
        ),
      }));
      setFeedback('Notiz aktualisiert.');
    } else {
      const note = {
        id: newNoteId(),
        title: cleanTitle.slice(0, 120),
        text: cleanText.slice(0, 5000),
        createdAt: now,
        updatedAt: now,
      };
      mutate((previous) => ({
        notes: [note, ...(Array.isArray(previous.notes) ? previous.notes : [])].slice(0, 500),
      }));
      setFeedback('Notiz gespeichert.');
    }
    closeForm();
  };

  const remove = (note) => {
    const ask = () => {
      mutate((previous) => ({
        notes: (Array.isArray(previous.notes) ? previous.notes : []).filter(
          (entry) => entry.id !== note.id,
        ),
      }));
      setFeedback('Notiz gelöscht.');
      if (editingId === note.id) closeForm();
    };
    const label = note.title || 'diese Notiz';
    if (requestConfirm) {
      requestConfirm({
        title: 'Notiz löschen?',
        message: `„${label}“ wird gelöscht.`,
        confirmLabel: 'Notiz löschen',
        onConfirm: ask,
      });
    } else {
      ask();
    }
  };

  return (
    <div className="view notes-view">
      <section className="settings-hero glass" aria-labelledby="notes-title">
        <div className="settings-hero__copy">
          <span className="pill pill--accent">
            <NotebookPen size={13} aria-hidden="true" />
            Notizen
          </span>
          <h2 id="notes-title">Gedanken und Merkzettel.</h2>
          <p>
            Halte fest, was du nicht vergessen willst – Ideen, Telefonnotizen oder Listen.
            Notizen bleiben in diesem Browser und lassen sich jederzeit ändern.
          </p>
        </div>
        <span className="icon-tile tone-teal settings-hero__icon" aria-hidden="true">
          <NotebookPen size={22} />
        </span>
      </section>

      {feedback ? (
        <p className="settings-permission-note" role="status">
          {feedback}
        </p>
      ) : null}

      <section className="card glass notes-card" aria-labelledby="notes-add-title">
        <CardHead
          icon={NotebookPen}
          tone="teal"
          titleId="notes-add-title"
          title={editingId ? 'Notiz bearbeiten' : 'Neue Notiz'}
          subtitle={`${sorted.length} ${sorted.length === 1 ? 'Notiz' : 'Notizen'} gespeichert · ${formatLongDate(today)}`}
          action={
            formOpen ? (
              <button
                type="button"
                className="btn btn--ghost btn--sm"
                onClick={closeForm}
              >
                <X size={15} aria-hidden="true" />
                Schließen
              </button>
            ) : (
              <button type="button" className="btn btn--primary btn--sm" onClick={openNew}>
                <Plus size={15} aria-hidden="true" />
                Neue Notiz
              </button>
            )
          }
        />

        {formOpen ? (
          <form className="notes-form" onSubmit={submit} noValidate>
            <div className="field">
              <label htmlFor="note-title-input">Titel (optional)</label>
              <input
                id="note-title-input"
                type="text"
                value={title}
                onChange={(event) => {
                  setTitle(event.target.value);
                  setError('');
                }}
                placeholder="z. B. Einkaufsliste oder Idee"
                maxLength={120}
                autoComplete="off"
              />
            </div>
            <div className="field">
              <label htmlFor="note-text-input">Notiz</label>
              <textarea
                id="note-text-input"
                rows={5}
                value={text}
                onChange={(event) => {
                  setText(event.target.value);
                  setError('');
                }}
                placeholder="Schreib hier deine Gedanken, Aufgaben oder Merkzettel …"
                maxLength={5000}
              />
              <p className="field__hint">
                {text.length} von 5.000 Zeichen. {text.length >= 4800 ? 'Fast voll.' : ''}
              </p>
            </div>
            {error ? (
              <p className="form-error" role="alert">
                {error}
              </p>
            ) : null}
            <div className="notes-form__actions">
              <button type="submit" className="btn btn--primary btn--sm">
                <Check size={15} aria-hidden="true" />
                {editingId ? 'Änderungen speichern' : 'Notiz speichern'}
              </button>
              <button type="button" className="btn btn--ghost btn--sm" onClick={closeForm}>
                Abbrechen
              </button>
            </div>
          </form>
        ) : null}
      </section>

      {sorted.length === 0 ? (
        <section className="card glass notes-empty">
          <span className="icon-tile tone-teal" aria-hidden="true">
            <NotebookPen size={20} />
          </span>
          <div>
            <strong>Noch keine Notizen</strong>
            <p>
              Lege deine erste Notiz an – sie erscheint sofort hier und bleibt in deiner
              Sicherung enthalten.
            </p>
            {!formOpen ? (
              <button type="button" className="btn btn--soft btn--sm" onClick={openNewFromEmpty}>
                <Plus size={15} aria-hidden="true" />
                Erste Notiz schreiben
              </button>
            ) : null}
          </div>
        </section>
      ) : (
        <div className="notes-grid">
          {sorted.map((note) => (
            <article key={note.id} className="card glass note-item">
              <header className="note-item__head">
                <strong>{note.title || 'Ohne Titel'}</strong>
                <span>{formatStamp(note.updatedAt || note.createdAt)}</span>
              </header>
              {note.text ? <p className="note-item__text">{note.text}</p> : null}
              <div className="note-item__actions">
                <button
                  type="button"
                  className="btn btn--soft btn--sm"
                  onClick={() => openEdit(note)}
                >
                  <Pencil size={14} aria-hidden="true" />
                  Bearbeiten
                </button>
                <button
                  type="button"
                  className="icon-btn icon-btn--quiet"
                  aria-label={`Notiz „${note.title || 'Ohne Titel'}“ löschen`}
                  title="Notiz löschen"
                  onClick={() => remove(note)}
                >
                  <Trash2 size={16} />
                </button>
              </div>
            </article>
          ))}
        </div>
      )}
    </div>
  );
}
