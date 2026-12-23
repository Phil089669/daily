/**
 * One delivery pipeline for every local Dayclear notification.
 *
 * Both the reminder hook and the focus timer send their items through this
 * module. It stores one shared log of delivered keys (localStorage), so the
 * same hint can never appear twice – even when both paths fire in the same
 * tick or when a page reloads. System notifications are only sent for due
 * tasks and finished focus blocks, and only while reminders and browser
 * notifications are enabled and permission is granted.
 */
import { loadReminders } from '../../src/data/settings.js';
import {
  loadReminderLog,
  notificationPermission,
  saveReminderLog,
  showBrowserNotification,
} from '../../src/lib/reminders.js';

export const SYSTEM_NOTIFICATION_KINDS = Object.freeze(['task', 'focus']);

export function createNotificationPipeline({
  readLog = loadReminderLog,
  writeLog = saveReminderLog,
  readSettings = loadReminders,
  getPermission = notificationPermission,
  send = showBrowserNotification,
} = {}) {
  const shown = new Set(readLog());
  const pending = new Set();
  const sent = [];

  function has(key) {
    return shown.has(key);
  }

  function keys() {
    return [...shown];
  }

  function systemAllowed(item, settings, permission) {
    if (!item || !SYSTEM_NOTIFICATION_KINDS.includes(item.kind)) return false;
    if (settings.enabled === false) return false;
    if (settings.browserNotificationsEnabled === false) return false;
    if (permission !== 'granted') return false;
    return true;
  }

  /**
   * Accept items once. Accepted items are written to the shared log and
   * returned for in-app hints; eligible task/focus items are also handed to
   * the browser notification gate. Duplicate keys are dropped silently.
   */
  function dispatch(items) {
    const list = (Array.isArray(items) ? items : [items]).filter(
      (item) => item && typeof item.key === 'string' && item.key,
    );
    if (list.length === 0) return [];

    const settings = readSettings() || {};
    const permission = getPermission();
    const fresh = [];
    const seenNow = new Set();
    for (const item of list) {
      if (shown.has(item.key) || seenNow.has(item.key)) continue;
      seenNow.add(item.key);
      shown.add(item.key);
      fresh.push(item);
    }
    if (fresh.length === 0) return [];

    writeLog(keys());

    for (const item of fresh) {
      if (!systemAllowed(item, settings, permission)) continue;
      let result;
      try {
        result = send(item);
      } catch {
        result = false;
      }
      if (result && typeof result.then === 'function') {
        const task = Promise.resolve(result)
          .then((ok) => {
            if (ok) sent.push(item.key);
            return Boolean(ok);
          })
          .catch(() => false)
          .finally(() => pending.delete(task));
        pending.add(task);
      } else if (result) {
        sent.push(item.key);
      }
    }
    return fresh;
  }

  async function whenIdle() {
    if (pending.size > 0) await Promise.all([...pending]);
  }

  return { dispatch, has, keys, whenIdle, sent };
}

let sharedPipeline = null;

export function getNotificationPipeline() {
  if (!sharedPipeline) sharedPipeline = createNotificationPipeline();
  return sharedPipeline;
}

/** Test-only helper: drop the module singleton so a fresh log is read. */
export function resetNotificationPipeline() {
  sharedPipeline = null;
}
