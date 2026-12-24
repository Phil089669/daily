/**
 * Short undo helpers for task and card deletion. Pure, no DOM: the same
 * functions run in the public app and in Node tests. Restoration keeps the
 * original position and never creates duplicates.
 */
function clampIndex(index, length) {
  const value = Number.isInteger(index) ? index : length;
  return Math.min(length, Math.max(0, value));
}

function removeForUndo(list, itemId) {
  const items = Array.isArray(list) ? list : [];
  const index = items.findIndex((item) => item && item.id === itemId);
  if (index < 0) return { items, removed: null, index: -1 };
  return {
    items: [...items.slice(0, index), ...items.slice(index + 1)],
    removed: items[index],
    index,
  };
}

function restoreForUndo(list, removed, index) {
  const items = Array.isArray(list) ? [...list] : [];
  if (!removed || !removed.id) return items;
  if (items.some((item) => item && item.id === removed.id)) return items;
  items.splice(clampIndex(index, items.length), 0, removed);
  return items;
}

export function removeTaskForUndo(tasks, taskId) {
  const { items, removed, index } = removeForUndo(tasks, taskId);
  return { tasks: items, removed, index };
}

export function restoreTaskFromUndo(tasks, removed, index) {
  return restoreForUndo(tasks, removed, index);
}

export function removeCardForUndo(cards, cardId) {
  const { items, removed, index } = removeForUndo(cards, cardId);
  return { cards: items, removed, index };
}

export function restoreCardFromUndo(cards, removed, index) {
  return restoreForUndo(cards, removed, index);
}
