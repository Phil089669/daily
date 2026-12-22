import { useEffect, useRef, useState } from 'react';
import { loadReminders, saveReminders } from '../data/settings.js';
import {
  findDueReminderItems,
  isReminderStillRelevant,
  loadReminderLog,
  saveReminderLog,
  showBrowserNotification,
} from '../lib/reminders.js';

/**
 * Reminder settings plus the floating reminders that are due right now.
 * Runs locally while Tagesklar is open or in a background tab; no server and
 * no push service are involved.
 */
export function useReminders({ events = [], tasks = [], learning = null } = {}) {
  const [reminders, setReminders] = useState(() => loadReminders());
  const [activeReminders, setActiveReminders] = useState([]);
  const logRef = useRef(null);
  if (logRef.current === null) logRef.current = new Set(loadReminderLog());

  useEffect(() => {
    saveReminders(reminders);
  }, [reminders]);

  useEffect(() => {
    if (!reminders.enabled) {
      setActiveReminders([]);
      return undefined;
    }

    const check = () => {
      const now = new Date();

      setActiveReminders((previous) => {
        const next = previous.filter((item) =>
          isReminderStillRelevant(item, { events, tasks }, now),
        );
        return next.length === previous.length ? previous : next;
      });

      const due = findDueReminderItems({
        events,
        tasks,
        learning,
        now,
        settings: reminders,
        shown: logRef.current,
      });
      if (due.length === 0) return;

      for (const item of due) {
        logRef.current.add(item.key);
        void showBrowserNotification(item);
      }
      saveReminderLog([...logRef.current]);

      setActiveReminders((previous) => {
        const known = new Set(previous.map((item) => item.key));
        const added = due.filter((item) => !known.has(item.key));
        return added.length ? [...previous, ...added] : previous;
      });
    };

    check();
    const timer = window.setInterval(check, 15000);
    const handleVisibility = () => {
      if (document.visibilityState === 'visible') check();
    };
    document.addEventListener('visibilitychange', handleVisibility);
    return () => {
      window.clearInterval(timer);
      document.removeEventListener('visibilitychange', handleVisibility);
    };
  }, [events, tasks, learning, reminders]);

  const dismissReminder = (key) =>
    setActiveReminders((previous) => previous.filter((item) => item.key !== key));

  return { reminders, setReminders, activeReminders, dismissReminder };
}
