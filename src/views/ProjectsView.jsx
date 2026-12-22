import { useState } from 'react';
import {
  ArrowUpRight,
  Check,
  ExternalLink,
  FolderKanban,
  Pencil,
  Plus,
  Trash2,
} from 'lucide-react';
import EmptyState from '../components/EmptyState.jsx';
import Modal from '../components/Modal.jsx';
import { shortDueLabel } from '../lib/dates.js';
import { IS_PUBLIC_APP } from '../lib/appVariant.js';
import { cleanAndNotify } from '../lib/cleanInput.js';
import {
  hostFromUrl,
  normalizeUrl,
  PRIORITY_ORDER,
  PROJECT_STATUS,
  toneFor,
} from '../lib/format.js';

function ProjectCard({
  project,
  tasks,
  today,
  onEdit,
  onRequestDelete,
  onToggleTask,
  onAddProjectTask,
  onOpenTasks,
}) {
  const [quickTitle, setQuickTitle] = useState('');
  const tone = toneFor(project.title);

  const linked = tasks.filter((task) => task.projectId === project.id);
  const sortedLinked = [...linked].sort((a, b) => {
    if (a.done !== b.done) return a.done ? 1 : -1;
    if (a.done) return (b.completedAt || '').localeCompare(a.completedAt || '');
    return (
      a.dueDate.localeCompare(b.dueDate) ||
      PRIORITY_ORDER[a.priority] - PRIORITY_ORDER[b.priority]
    );
  });
  const done = linked.filter((task) => task.done).length;
  const open = linked.length - done;
  const pct = linked.length ? Math.round((done / linked.length) * 100) : 0;
  const preview = sortedLinked.slice(0, 3);
  const host = project.link ? hostFromUrl(project.link) : '';

  const handleQuickAdd = (event) => {
    event.preventDefault();
    const cleanTitle = quickTitle.trim();
    if (!cleanTitle) return;
    onAddProjectTask(project.id, cleanTitle);
    setQuickTitle('');
  };

  return (
    <article className={`project-card glass tone-${tone}`}>
      <div className="project-card__top">
        <span className="icon-tile" aria-hidden="true">
          <FolderKanban size={19} />
        </span>
        <div className="project-card__actions">
          <span className="status-pill" data-status={project.status}>
            {project.status}
          </span>
          <button
            type="button"
            className="icon-btn icon-btn--soft project-card__icon"
            onClick={() => onEdit(project)}
            aria-label={`Projekt „${project.title}“ bearbeiten`}
            title="Projekt bearbeiten"
          >
            <Pencil size={16} />
          </button>
          <button
            type="button"
            className="icon-btn icon-btn--quiet project-card__icon"
            onClick={() => onRequestDelete(project)}
            aria-label={`Projekt „${project.title}“ löschen`}
            title="Projekt löschen"
          >
            <Trash2 size={16} />
          </button>
        </div>
      </div>

      <div className="project-card__body">
        <h3>{project.title}</h3>
        {project.note ? <p className="project-card__note">{project.note}</p> : null}
      </div>

      {project.link ? (
        <a
          className="project-link"
          href={project.link}
          target="_blank"
          rel="noopener noreferrer"
          aria-label={`Projekt-Link zu „${project.title}“ in neuem Tab öffnen (${host})`}
        >
          <span className="project-link__icon" aria-hidden="true">
            <ExternalLink size={16} />
          </span>
          <span className="project-link__text">
            <strong>Projekt-Link öffnen</strong>
            <small>{host}</small>
          </span>
          <ArrowUpRight size={16} className="project-link__arrow" aria-hidden="true" />
        </a>
      ) : null}

      <div className="project-progress">
        <div className="project-progress__text">
          <span>Fortschritt</span>
          <strong>{linked.length ? `${done} von ${linked.length} erledigt` : 'Noch keine Aufgaben'}</strong>
        </div>
        <div className="bar" aria-hidden="true">
          <span style={{ width: `${pct}%` }} />
        </div>
      </div>

      <div className="project-tasks">
        <div className="project-tasks__head">
          <span>Verknüpfte Aufgaben</span>
          {linked.length > 0 ? <span>{open} offen</span> : null}
        </div>

        {preview.length > 0 ? (
          <ul className="mini-tasks">
            {preview.map((task) => {
              const due = shortDueLabel(task.dueDate, today, task.done);
              return (
                <li key={task.id} className={`mini-task${task.done ? ' is-done' : ''}`}>
                  <button
                    type="button"
                    className="check check--sm"
                    role="checkbox"
                    aria-checked={task.done}
                    aria-label={
                      task.done
                        ? `„${task.title}“ wieder öffnen`
                        : `„${task.title}“ als erledigt markieren`
                    }
                    onClick={() => onToggleTask(task.id)}
                  >
                    <span className="check__box" aria-hidden="true">
                      <Check size={12} strokeWidth={3.2} />
                    </span>
                  </button>
                  <span className="mini-task__title">{task.title}</span>
                  <span
                    className={`mini-task__due${due.overdue ? ' is-overdue' : ''}${
                      due.soon ? ' is-soon' : ''
                    }`}
                  >
                    {due.text}
                  </span>
                </li>
              );
            })}
          </ul>
        ) : (
          <p className="project-tasks__empty">
            Noch keine Aufgaben verknüpft. Leg unten die erste an.
          </p>
        )}

        {linked.length > preview.length ? (
          <button type="button" className="text-link" onClick={onOpenTasks}>
            + {linked.length - preview.length} weitere in „Aufgaben“ ansehen
          </button>
        ) : null}

        <form className="project-quick-add" onSubmit={handleQuickAdd}>
          <input
            type="text"
            value={quickTitle}
            onChange={(event) => setQuickTitle(event.target.value)}
            placeholder="Aufgabe hinzufügen…"
            aria-label={`Neue Aufgabe für ${project.title}`}
            maxLength={120}
            autoComplete="off"
          />
          <button
            type="submit"
            className="icon-btn icon-btn--soft"
            disabled={!quickTitle.trim()}
            aria-label="Aufgabe zum Projekt hinzufügen"
            title="Aufgabe hinzufügen"
          >
            <Plus size={18} />
          </button>
        </form>
      </div>
    </article>
  );
}

function ProjectModal({ project, onSave, onClose, showSchoolTerms = true }) {
  const [title, setTitle] = useState(project?.title || '');
  const [note, setNote] = useState(project?.note || '');
  const [link, setLink] = useState(project?.link || '');
  const [status, setStatus] = useState(project?.status || 'Idee');
  const [error, setError] = useState('');

  const handleSubmit = (event) => {
    event.preventDefault();
    const cleanTitle = IS_PUBLIC_APP
      ? cleanAndNotify(title, { singleLine: true, maxLength: 70 })
      : title.trim();
    if (!cleanTitle) {
      setError('Bitte gib einen Titel für das Projekt ein.');
      return;
    }

    const parsedLink = normalizeUrl(link);
    if (parsedLink.error) {
      setError(parsedLink.error);
      return;
    }

    onSave({
      id: project?.id || null,
      title: cleanTitle,
      note: IS_PUBLIC_APP ? cleanAndNotify(note).trim() : note.trim(),
      link: parsedLink.url,
      status,
    });
  };

  return (
    <Modal
      title={project ? 'Projekt bearbeiten' : 'Neues Projekt'}
      subtitle="Titel, Notiz, Link und Status – alles an einem Ort."
      onClose={onClose}
    >
      <form className="form-stack" onSubmit={handleSubmit}>
        <div className="field">
          <label htmlFor="project-title">Titel</label>
          <input
            id="project-title"
            type="text"
            value={title}
            onChange={(event) => {
              setTitle(event.target.value);
              setError('');
            }}
            placeholder={showSchoolTerms ? 'z. B. Schulsachen' : 'z. B. Umzug planen'}
            maxLength={70}
            required
            autoComplete="off"
            data-autofocus
          />
        </div>

        <div className="field">
          <label htmlFor="project-note">Notiz</label>
          <textarea
            id="project-note"
            value={note}
            onChange={(event) => setNote(event.target.value)}
            placeholder="Worum geht es? Was ist der nächste Schritt?"
            maxLength={280}
          />
        </div>

        <div className="field">
          <label htmlFor="project-link">Link (optional)</label>
          <input
            id="project-link"
            type="text"
            inputMode="url"
            value={link}
            onChange={(event) => {
              setLink(event.target.value);
              setError('');
            }}
            placeholder="https://claude.ai/projekt…"
            maxLength={300}
            autoComplete="off"
            spellCheck={false}
          />
          <p className="field__hint">
            Normaler Web-Link, z. B. zu einem Claude-, ChatGPT- oder Codex-Projekt.
          </p>
        </div>

        <fieldset className="status-field">
          <legend>Status</legend>
          <div className="status-options">
            {PROJECT_STATUS.map((option) => (
              <label
                key={option}
                className={`status-option${status === option ? ' is-active' : ''}`}
                data-status={option}
              >
                <input
                  type="radio"
                  name="project-status"
                  value={option}
                  checked={status === option}
                  onChange={() => setStatus(option)}
                />
                <span>{option}</span>
              </label>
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
            {project ? 'Speichern' : 'Projekt erstellen'}
          </button>
        </div>
      </form>
    </Modal>
  );
}

export default function ProjectsView({
  state,
  today,
  showSchoolTerms = true,
  onSaveProject,
  onRequestDeleteProject,
  onToggleTask,
  onAddProjectTask,
  onNavigate,
}) {
  const [modal, setModal] = useState(null);

  const projectIds = new Set(state.projects.map((project) => project.id));
  const linkedTasks = state.tasks.filter(
    (task) => task.projectId && projectIds.has(task.projectId),
  );
  const openLinked = linkedTasks.filter((task) => !task.done).length;
  const activeCount = state.projects.filter((project) => project.status !== 'Fertig').length;

  const lead = state.projects.length
    ? `${activeCount} aktive ${activeCount === 1 ? 'Projekt' : 'Projekte'} · ${openLinked} verknüpfte ${
        openLinked === 1 ? 'Aufgabe' : 'Aufgaben'
      } offen`
    : 'Noch keine Projekte angelegt.';

  return (
    <div className="view">
      <div className="view-toolbar">
        <p className="view-toolbar__lead">{lead}</p>
        <button type="button" className="btn btn--primary" onClick={() => setModal({ project: null })}>
          <Plus size={18} aria-hidden="true" />
          Neues Projekt
        </button>
      </div>

      {state.projects.length === 0 ? (
        <div className="glass panel-pad">
          <EmptyState
            icon={FolderKanban}
            tone="violet"
            title="Noch keine Projekte"
            text={
              showSchoolTerms
                ? 'Sammle hier Schulsachen, Programmierprojekte und Ideen. Titel, Notiz, Link, Status und verknüpfte Aufgaben halten alles zusammen.'
                : 'Sammle hier Projekte, Vorhaben und Ideen. Titel, Notiz, Link, Status und verknüpfte Aufgaben halten alles zusammen.'
            }
          >
            <button
              type="button"
              className="btn btn--soft btn--sm"
              onClick={() => setModal({ project: null })}
            >
              <Plus size={16} aria-hidden="true" />
              Erstes Projekt anlegen
            </button>
          </EmptyState>
        </div>
      ) : (
        <div className="projects-grid">
          {state.projects.map((project) => (
            <ProjectCard
              key={project.id}
              project={project}
              tasks={state.tasks}
              today={today}
              onEdit={(item) => setModal({ project: item })}
              onRequestDelete={onRequestDeleteProject}
              onToggleTask={onToggleTask}
              onAddProjectTask={onAddProjectTask}
              onOpenTasks={() => onNavigate('tasks')}
            />
          ))}
        </div>
      )}

      {modal ? (
        <ProjectModal
          key={modal.project?.id || 'new'}
          project={modal.project}
          showSchoolTerms={showSchoolTerms}
          onSave={(input) => {
            onSaveProject(input);
            setModal(null);
          }}
          onClose={() => setModal(null)}
        />
      ) : null}
    </div>
  );
}
