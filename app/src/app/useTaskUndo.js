import { useEffect, useState } from 'react';
import { removeTaskForUndo, restoreTaskFromUndo } from '../undo.js';

const UNDO_MS = 6500;

/** Short undo window for deleted tasks (global toast, restores at old index). */
export function useTaskUndo({ tasks, mutate }) {
  const [undoNotice, setUndoNotice] = useState(null);

  useEffect(() => {
    if (!undoNotice) return undefined;
    const timer = window.setTimeout(() => setUndoNotice(null), UNDO_MS);
    return () => window.clearTimeout(timer);
  }, [undoNotice]);

  const deleteTask = (taskId) => {
    const result = removeTaskForUndo(tasks, taskId);
    if (!result.removed) return;
    mutate(() => ({ tasks: result.tasks }));
    setUndoNotice({
      kind: 'task',
      item: result.removed,
      index: result.index,
      message: `Aufgabe „${String(result.removed.title || '').slice(0, 60)}“ gelöscht.`,
    });
  };

  const undoDelete = () => {
    if (!undoNotice || undoNotice.kind !== 'task') return;
    const { item, index } = undoNotice;
    mutate((previous) => ({ tasks: restoreTaskFromUndo(previous.tasks, item, index) }));
    setUndoNotice(null);
  };

  const dismissUndo = () => setUndoNotice(null);

  return { undoNotice, deleteTask, undoDelete, dismissUndo };
}
