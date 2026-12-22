import { nextRepeatDate } from './dates.js';
import { normalizeRepeat } from './format.js';

/**
 * Toggles one task and returns the new list. Checking off a recurring task
 * adds its next open occurrence with the following due date.
 */
export function toggleTaskOccurrence(tasks, taskId, { now, today, makeId }) {
  const target = tasks.find((task) => task.id === taskId);
  if (!target) return tasks;

  const markingDone = !target.done;
  const updated = tasks.map((task) =>
    task.id === taskId
      ? {
          ...task,
          done: markingDone,
          completedAt: markingDone ? now : null,
          updatedAt: now,
        }
      : task,
  );
  if (!markingDone) return updated;

  const repeat = normalizeRepeat(target.repeat);
  if (repeat === 'none') return updated;

  const nextDue = nextRepeatDate(target.dueDate, repeat, today);
  if (!nextDue) return updated;

  // Never plan the same occurrence twice.
  const alreadyPlanned = tasks.some(
    (task) =>
      !task.done &&
      task.id !== target.id &&
      task.title === target.title &&
      task.dueDate === nextDue &&
      normalizeRepeat(task.repeat) === repeat,
  );
  if (alreadyPlanned) return updated;

  return [
    {
      ...target,
      id: makeId('task'),
      dueDate: nextDue,
      repeat,
      done: false,
      completedAt: null,
      createdAt: now,
      updatedAt: now,
      source: 'local',
      externalId: null,
    },
    ...updated,
  ];
}
