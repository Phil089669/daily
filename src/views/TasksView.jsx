import { useEffect, useRef, useState } from 'react';
import { CircleCheckBig, Filter, ListChecks, Plus } from 'lucide-react';
import EmptyState from '../components/EmptyState.jsx';
import TaskRow from '../components/TaskRow.jsx';
import { IS_PUBLIC_APP } from '../lib/appVariant.js';
import { cleanAndNotify } from '../lib/cleanInput.js';
import {
  PRIORITY_LABELS,
  PRIORITY_OPTIONS,
  PRIORITY_ORDER,
  REPEAT_LABELS,
  REPEAT_OPTIONS,
} from '../lib/format.js';

const STATUS_TABS = [
  { id: 'open', label: 'Offen' },
  { id: 'done', label: 'Erledigt' },
  { id: 'all', label: 'Alle' },
];

function contextKeyOf(task) {
  if (task.projectId) return `project:${task.projectId}`;
  if (task.subject) return `subject:${task.subject.toLowerCase()}`;
  return 'none';
}

function sortTasks(tasks) {
  return [...tasks].sort((a, b) => {
    if (a.done !== b.done) return a.done ? 1 : -1;
    if (a.done) return (b.completedAt || '').localeCompare(a.completedAt || '');
    return (
      a.dueDate.localeCompare(b.dueDate) ||
      PRIORITY_ORDER[a.priority] - PRIORITY_ORDER[b.priority] ||
      a.title.localeCompare(b.title, 'de')
    );
  });
}

export default function TasksView({
  state,
  selectedDate,
  today,
  onAddTask,
  onToggleTask,
  onDeleteTask,
  showSubjects = true,
}) {
  const [status, setStatus] = useState('open');
  const [contextFilter, setContextFilter] = useState('all');
  const [title, setTitle] = useState('');
  const [context, setContext] = useState('');
  const [dueDate, setDueDate] = useState(selectedDate);
  const [priority, setPriority] = useState('normal');
  const [repeat, setRepeat] = useState('none');
  const titleRef = useRef(null);

  useEffect(() => {
    setDueDate(selectedDate);
  }, [selectedDate]);

  const projectById = new Map(state.projects.map((project) => [project.id, project]));

  const contextOptions = new Map();
  for (const task of state.tasks) {
    const key = contextKeyOf(task);
    if (!contextOptions.has(key)) {
      contextOptions.set(
        key,
        task.projectId && projectById.has(task.projectId)
          ? projectById.get(task.projectId).title
          : task.subject || (showSubjects ? 'Ohne Fach/Projekt' : 'Ohne Projekt'),
      );
    }
  }
  const contextList = [...contextOptions.entries()]
    .map(([value, label]) => ({ value, label }))
    .sort((a, b) => a.label.localeCompare(b.label, 'de'));

  // Fall back to "all" if the selected subject/project no longer exists.
  const activeContext = contextOptions.has(contextFilter) ? contextFilter : 'all';
  const baseTasks =
    activeContext === 'all'
      ? state.tasks
      : state.tasks.filter((task) => contextKeyOf(task) === activeContext);

  const counts = {
    open: baseTasks.filter((task) => !task.done).length,
    done: baseTasks.filter((task) => task.done).length,
    all: baseTasks.length,
  };

  const statusTasks = baseTasks.filter((task) => {
    if (status === 'open') return !task.done;
    if (status === 'done') return task.done;
    return true;
  });
  const visibleTasks = sortTasks(statusTasks);

  const contextSuggestions = new Set();
  if (showSubjects) {
    for (const day of Object.values(state.timetable)) {
      for (const lesson of day || []) contextSuggestions.add(lesson.subject);
    }
  }
  for (const project of state.projects) contextSuggestions.add(project.title);
  const suggestions = [...contextSuggestions].sort((a, b) => a.localeCompare(b, 'de'));

  const handleSubmit = (event) => {
    event.preventDefault();
    const cleanTitle = IS_PUBLIC_APP
      ? cleanAndNotify(title, { singleLine: true, maxLength: 120 })
      : title.trim();
    if (!cleanTitle) return;

    onAddTask({
      title: cleanTitle,
      subject: IS_PUBLIC_APP
        ? cleanAndNotify(context, { singleLine: true, maxLength: 60 })
        : context.trim(),
      projectId: null,
      dueDate: dueDate || selectedDate,
      priority,
      repeat,
    });

    setTitle('');
    setContext('');
    setPriority('normal');
    setRepeat('none');
    setDueDate(selectedDate);
    window.requestAnimationFrame(() => titleRef.current?.focus());
  };

  const emptyTitle =
    status === 'done'
      ? 'Noch nichts erledigt'
      : status === 'open'
        ? 'Alles erledigt'
        : 'Keine Aufgaben gefunden';
  const emptyText =
    status === 'done'
      ? 'Sobald du eine Aufgabe abhakst, erscheint sie hier.'
      : 'In diesem Filter gibt es gerade keine Aufgaben.';
  const showReset = activeContext !== 'all' || status !== 'all';

  return (
    <div className="view">
      <form className="task-form glass" onSubmit={handleSubmit} aria-label="Neue Aufgabe">
        <div className="task-form__grid">
          <div className="field field--title">
            <label htmlFor="task-title">Neue Aufgabe</label>
            <input
              id="task-title"
              ref={titleRef}
              type="text"
              value={title}
              onChange={(event) => setTitle(event.target.value)}
              placeholder="Was ist zu tun?"
              maxLength={120}
              required
              autoComplete="off"
              enterKeyHint="done"
            />
          </div>

          <div className="field field--context">
            <label htmlFor="task-context">{showSubjects ? 'Fach / Projekt' : 'Projekt (optional)'}</label>
            <input
              id="task-context"
              type="text"
              list="task-context-options"
              value={context}
              onChange={(event) => setContext(event.target.value)}
              placeholder={showSubjects ? 'z. B. Mathematik' : 'z. B. Umzug'}
              maxLength={60}
              autoComplete="off"
            />
            <datalist id="task-context-options">
              {suggestions.map((name) => (
                <option key={name} value={name} />
              ))}
            </datalist>
          </div>

          <div className="field field--due">
            <label htmlFor="task-due">Fällig am</label>
            <input
              id="task-due"
              type="date"
              value={dueDate}
              onChange={(event) => setDueDate(event.target.value)}
              required
            />
          </div>

          <div className="field field--priority">
            <label htmlFor="task-priority">Priorität</label>
            <select
              id="task-priority"
              value={priority}
              onChange={(event) => setPriority(event.target.value)}
            >
              {PRIORITY_OPTIONS.map((option) => (
                <option key={option} value={option}>
                  {PRIORITY_LABELS[option]}
                </option>
              ))}
            </select>
          </div>

          <div className="field field--repeat">
            <label htmlFor="task-repeat">Wiederholen</label>
            <select
              id="task-repeat"
              value={repeat}
              onChange={(event) => setRepeat(event.target.value)}
            >
              {REPEAT_OPTIONS.map((option) => (
                <option key={option} value={option}>
                  {REPEAT_LABELS[option]}
                </option>
              ))}
            </select>
            <p className="field__hint">
              Beim Abhaken wird automatisch der nächste Termin angelegt.
            </p>
          </div>

          <button type="submit" className="btn btn--primary task-form__submit">
            <Plus size={18} aria-hidden="true" />
            Hinzufügen
          </button>
        </div>
      </form>

      <div className="task-toolbar glass">
        <div className="segmented" role="group" aria-label="Nach Status filtern">
          {STATUS_TABS.map((tab) => (
            <button
              key={tab.id}
              type="button"
              className={`segmented__btn${status === tab.id ? ' is-active' : ''}`}
              aria-pressed={status === tab.id}
              onClick={() => setStatus(tab.id)}
            >
              {tab.label}
              <span className="segmented__count">{counts[tab.id]}</span>
            </button>
          ))}
        </div>

        <div className="filter-select">
          <Filter size={16} aria-hidden="true" />
          <select
            aria-label={showSubjects ? 'Nach Fach oder Projekt filtern' : 'Nach Projekt filtern'}
            value={activeContext}
            onChange={(event) => setContextFilter(event.target.value)}
          >
            <option value="all">
              {showSubjects ? 'Alle Fächer & Projekte' : 'Alle Projekte'}
            </option>
            {contextList.map((option) => (
              <option key={option.value} value={option.value}>
                {option.label}
              </option>
            ))}
          </select>
        </div>
      </div>

      {visibleTasks.length > 0 ? (
        <ul className="task-list task-list--card glass" aria-label="Aufgaben">
          {visibleTasks.map((task) => (
            <TaskRow
              key={task.id}
              task={task}
              today={today}
              project={task.projectId ? projectById.get(task.projectId) : null}
              onToggle={onToggleTask}
              onDelete={onDeleteTask}
            />
          ))}
        </ul>
      ) : state.tasks.length === 0 ? (
        <div className="glass panel-pad">
          <EmptyState
            icon={ListChecks}
            tone="violet"
            title="Noch keine Aufgaben"
            text={
              showSubjects
                ? 'Trag oben deine erste Aufgabe ein. Fach oder Projekt, Fälligkeit und Priorität kannst du dazuwählen.'
                : 'Trag oben deine erste Aufgabe ein. Projekt, Fälligkeit und Priorität kannst du dazuwählen.'
            }
          >
            {IS_PUBLIC_APP ? (
              <button
                type="button"
                className="btn btn--soft btn--sm"
                onClick={() => {
                  const input = titleRef.current;
                  if (!input) return;
                  input.focus();
                  input.scrollIntoView({ block: 'center' });
                }}
              >
                <Plus size={16} aria-hidden="true" />
                Erste Aufgabe eintragen
              </button>
            ) : null}
          </EmptyState>
        </div>
      ) : (
        <div className="glass panel-pad">
          <EmptyState
            icon={CircleCheckBig}
            tone="teal"
            title={emptyTitle}
            text={emptyText}
          >
            {showReset ? (
              <button
                type="button"
                className="btn btn--soft btn--sm"
                onClick={() => {
                  setStatus('all');
                  setContextFilter('all');
                }}
              >
                Alle Aufgaben anzeigen
              </button>
            ) : null}
          </EmptyState>
        </div>
      )}
    </div>
  );
}
