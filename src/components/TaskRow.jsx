import {
  BookOpen,
  CalendarDays,
  Check,
  CloudCog,
  Flag,
  FolderKanban,
  Repeat,
  Trash2,
} from 'lucide-react';
import { describeDue } from '../lib/dates.js';
import { PRIORITY_LABELS, repeatLabel, toneFor } from '../lib/format.js';

export default function TaskRow({ task, today, project, onToggle, onDelete }) {
  const due = describeDue(task.dueDate, today, task.done);
  const contextLabel = project ? project.title : task.subject;
  const tone = toneFor(contextLabel || 'Allgemein');
  const repeat = repeatLabel(task.repeat);

  return (
    <li className={`task-row${task.done ? ' is-done' : ''}`}>
      <button
        type="button"
        className="check"
        role="checkbox"
        aria-checked={task.done}
        aria-label={task.done ? `„${task.title}“ wieder öffnen` : `„${task.title}“ als erledigt markieren`}
        onClick={() => onToggle(task.id)}
      >
        <span className="check__box" aria-hidden="true">
          <Check size={14} strokeWidth={3.2} />
        </span>
      </button>

      <div className="task-row__main">
        <p className="task-row__title">{task.title}</p>
        <div className="task-row__meta">
          {contextLabel ? (
            <span className={`tag tone-${tone}`}>
              {project ? (
                <FolderKanban size={12} aria-hidden="true" />
              ) : (
                <BookOpen size={12} aria-hidden="true" />
              )}
              {contextLabel}
            </span>
          ) : null}
          <span
            className={`task-due${due.overdue ? ' is-overdue' : ''}${due.soon ? ' is-soon' : ''}`}
          >
            <CalendarDays size={12} aria-hidden="true" />
            {due.text}
          </span>
          <span className={`priority priority--${task.priority}`}>
            <Flag size={12} aria-hidden="true" />
            {PRIORITY_LABELS[task.priority] || 'Normal'}
          </span>
          {repeat ? (
            <span className="task-repeat" title={`Wiederholt sich: ${repeat}`}>
              <Repeat size={12} aria-hidden="true" />
              {repeat}
            </span>
          ) : null}
          {task.source === 'webuntis' ? (
            <span className="task-source" title="Aus WebUntis übernommen">
              <CloudCog size={12} aria-hidden="true" />
              WebUntis
            </span>
          ) : null}
        </div>
      </div>

      <button
        type="button"
        className="icon-btn icon-btn--quiet task-row__delete"
        onClick={() => onDelete(task.id)}
        aria-label={`Aufgabe „${task.title}“ löschen`}
        title="Aufgabe löschen"
      >
        <Trash2 size={17} />
      </button>
    </li>
  );
}
