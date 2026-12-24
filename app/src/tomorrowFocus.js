import { addDays } from '../../src/lib/dates.js';
import { PRIORITY_ORDER } from '../../src/lib/format.js';

const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;

/**
 * Picks the most important open task that is due today, tomorrow or earlier.
 * Priority wins (high > medium > normal), then the earlier due date, then the
 * title. Returns null when there is no such task.
 */
export function pickTomorrowFocus(tasks, today) {
  if (!DATE_RE.test(String(today || ''))) return null;
  const tomorrow = addDays(today, 1);
  const candidates = (Array.isArray(tasks) ? tasks : []).filter(
    (task) =>
      task &&
      task.done !== true &&
      DATE_RE.test(String(task.dueDate || '')) &&
      task.dueDate <= tomorrow,
  );
  candidates.sort(
    (a, b) =>
      (PRIORITY_ORDER[a.priority] ?? PRIORITY_ORDER.normal) -
        (PRIORITY_ORDER[b.priority] ?? PRIORITY_ORDER.normal) ||
      String(a.dueDate).localeCompare(String(b.dueDate)) ||
      String(a.title || '').localeCompare(String(b.title || ''), 'de'),
  );
  return candidates[0] || null;
}

/** Short due bucket for the suggestion line. */
export function focusDueState(task, today) {
  const due = String(task?.dueDate || '');
  if (!DATE_RE.test(due) || !DATE_RE.test(String(today || ''))) return '';
  if (due < today) return 'overdue';
  if (due === today) return 'today';
  if (due === addDays(today, 1)) return 'tomorrow';
  return 'later';
}
