import { addDays, currentMinutes, toDateKey, toMinutes } from './dates.js';
import { normalizeReminders } from '../data/settings.js';
import { summarizeLearningToday } from './today.js';
import { STORAGE_KEYS } from './appVariant.js';

export const REMINDER_LOG_KEY = STORAGE_KEYS.reminderLog;
export const DELIVERY_WINDOW_MINUTES = 120;

/** Stable key so the same appointment is only announced once per start time. */
export function reminderKey(event) {
  return `${event.id}|${event.date}|${event.start}`;
}

export function minutesUntil(event, now = new Date()) {
  return toMinutes(event.start) - currentMinutes(now);
}

/**
 * Appointments of the current day whose start is within the lead window and
 * that have not been announced yet. All-day entries without a start are skipped.
 */
export function findDueReminders(events, now, leadMinutes, shown) {
  if (!Array.isArray(events)) return [];
  const date = toDateKey(now);
  const nowMinutes = currentMinutes(now);

  return events
    .filter((event) => {
      if (!event || !event.start || event.date !== date) return false;
      if (event.allDay) return false;
      const diff = toMinutes(event.start) - nowMinutes;
      if (diff < 0 || diff > leadMinutes) return false;
      return !shown?.has(reminderKey(event));
    })
    .sort((a, b) => toMinutes(a.start) - toMinutes(b.start));
}

export function reminderWhenLabel(minutes) {
  if (minutes <= 0) return 'Jetzt';
  if (minutes === 1) return 'In 1 Minute';
  return `In ${minutes} Minuten`;
}

// ---------------------------------------------------------------------------
// Quiet hours
// ---------------------------------------------------------------------------

/** True when the local time of day (minutes since midnight) is in quiet hours. */
export function isQuietTime(minutes, settings) {
  const prefs = normalizeReminders(settings);
  if (!prefs.quietEnabled || prefs.quietStart === prefs.quietEnd) return false;
  const start = toMinutes(prefs.quietStart);
  const end = toMinutes(prefs.quietEnd);
  const value = ((Number(minutes) % 1440) + 1440) % 1440;
  if (start < end) return value >= start && value < end;
  return value >= start || value < end;
}

/**
 * Moves a scheduled local timestamp out of quiet hours to the end of the quiet
 * window (same day or next morning). Times outside quiet hours stay unchanged.
 */
export function shiftOutOfQuiet(timestamp, settings) {
  const prefs = normalizeReminders(settings);
  if (!prefs.quietEnabled || prefs.quietStart === prefs.quietEnd) return timestamp;
  const date = new Date(timestamp);
  const minutes = currentMinutes(date);
  if (!isQuietTime(minutes, prefs)) return timestamp;
  const start = toMinutes(prefs.quietStart);
  const end = toMinutes(prefs.quietEnd);
  const year = date.getFullYear();
  const month = date.getMonth();
  const day = date.getDate();
  if (start < end) return new Date(year, month, day, 0, end, 0, 0).getTime();
  if (minutes >= start) return new Date(year, month, day + 1, 0, end, 0, 0).getTime();
  return new Date(year, month, day, 0, end, 0, 0).getTime();
}

function localDateTimeMs(dateKey, time) {
  const [year, month, day] = String(dateKey).split('-').map(Number);
  const [hours, minutes] = String(time).split(':').map(Number);
  if (![year, month, day, hours, minutes].every(Number.isFinite)) return NaN;
  return new Date(year, month - 1, day, hours, minutes, 0, 0).getTime();
}

function isWithinDeliveryWindow(nowMs, scheduledMs) {
  if (!Number.isFinite(scheduledMs)) return false;
  return nowMs >= scheduledMs && nowMs - scheduledMs <= DELIVERY_WINDOW_MINUTES * 60000;
}

// ---------------------------------------------------------------------------
// Unified reminder items (events, tasks, learning)
// ---------------------------------------------------------------------------

function eventReminderItem(event, now) {
  const minutes = minutesUntil(event, now);
  const range = `${event.start}${event.end ? `–${event.end}` : ''}`;
  return {
    key: reminderKey(event),
    kind: 'event',
    kicker: `Termin · ${reminderWhenLabel(minutes)}`,
    title: event.title || 'Termin',
    meta: `${range}${event.note ? ` · ${event.note}` : ''}`,
    notificationTitle: `Erinnerung: ${event.title || 'Termin'}`,
    notificationBody: `${reminderWhenLabel(minutes)} · ${range}${event.note ? `\n${event.note}` : ''}`,
    ref: { id: event.id, date: event.date, start: event.start },
  };
}

function taskReminderItem(dateKey, todayKey, openTasks, shifted = false) {
  const count = openTasks.length;
  const first = openTasks[0];
  const titles = openTasks
    .slice(0, 3)
    .map((task) => String(task.title || '').trim())
    .filter(Boolean);
  const title =
    count === 1
      ? first.title || 'Aufgabe'
      : `${count} Aufgaben ${dateKey === todayKey ? 'heute' : 'gestern'} fällig`;

  let meta;
  if (count === 1) {
    const parts = [];
    if (first.subject) parts.push(first.subject);
    if (first.priority === 'high') parts.push('Hohe Priorität');
    if (!parts.length) parts.push(dateKey === todayKey ? 'Heute fällig' : 'Seit gestern offen');
    meta = parts.join(' · ');
  } else {
    const shownTitles = titles.slice(0, 2).join(', ');
    meta = `${shownTitles}${count > 2 ? ` und ${count - 2} weitere` : ''}`;
  }

  return {
    key: `task|${dateKey}`,
    kind: 'task',
    kicker: shifted
      ? 'Aufgabe · Nach ruhiger Zeit'
      : dateKey === todayKey
        ? 'Aufgabe · Heute fällig'
        : 'Aufgabe · Noch offen',
    title,
    meta,
    notificationTitle:
      count === 1 ? `Aufgabe fällig: ${first.title || 'Aufgabe'}` : `${count} Aufgaben fällig`,
    notificationBody: meta,
    ref: { taskIds: openTasks.map((task) => task.id) },
  };
}

function learningReminderItem(summary, dateKey, learnTime, shifted = false) {
  const examText = summary.examLabel ? `Nächste Arbeit: ${summary.examLabel}` : '';
  const details = summary.details.join(' · ');
  const meta =
    [details || (summary.hasWork ? '' : 'Nichts Dringendes offen'), examText]
      .filter(Boolean)
      .join(' · ') || 'Kurzer Blick in deine Lernunterlagen.';
  return {
    key: `learn|${dateKey}`,
    kind: 'learn',
    kicker: shifted ? 'Lernen · Nach ruhiger Zeit' : `Lernen · ${learnTime} Uhr`,
    title: 'Zeit fürs Lernen',
    meta,
    notificationTitle: 'Zeit fürs Lernen',
    notificationBody: meta,
    ref: {},
  };
}

function scheduledForDate(dateKey, time, prefs, nowMs) {
  const target = localDateTimeMs(dateKey, time);
  if (!Number.isFinite(target)) return null;
  const effective = shiftOutOfQuiet(target, prefs);
  if (!isWithinDeliveryWindow(nowMs, effective)) return null;
  return { at: effective, shifted: effective !== target };
}

/**
 * All reminders due right now: appointments within their lead time, open tasks
 * on their due day at the configured time, and the daily learning reminder.
 * Quiet hours suppress everything; a task or learning time inside quiet hours
 * waits until the quiet window ends. Each occurrence is only returned once
 * until its key is stored in the shown set.
 */
export function findDueReminderItems({
  events = [],
  tasks = [],
  learning = null,
  now = new Date(),
  settings,
  shown,
} = {}) {
  const prefs = normalizeReminders(settings);
  if (!prefs.enabled) return [];
  const nowMinutes = currentMinutes(now);
  if (isQuietTime(nowMinutes, prefs)) return [];

  const items = [];
  const todayKey = toDateKey(now);
  const yesterdayKey = addDays(todayKey, -1);
  const nowMs = now.getTime();

  if (prefs.eventsEnabled) {
    const dueEvents = findDueReminders(events, now, prefs.eventLeadMinutes, shown);
    for (const event of dueEvents) items.push(eventReminderItem(event, now));
  }

  if (prefs.tasksEnabled) {
    const list = Array.isArray(tasks) ? tasks : [];
    for (const dateKey of [todayKey, yesterdayKey]) {
      const schedule = scheduledForDate(dateKey, prefs.taskTime, prefs, nowMs);
      if (!schedule) continue;
      const key = `task|${dateKey}`;
      if (shown?.has(key)) continue;
      const openTasks = list.filter((task) => task && !task.done && task.dueDate === dateKey);
      if (!openTasks.length) continue;
      items.push(taskReminderItem(dateKey, todayKey, openTasks, schedule.shifted));
    }
  }

  if (prefs.learnEnabled) {
    const summary = summarizeLearningToday({ learning, tasks, events }, todayKey);
    if (summary.hasContent) {
      for (const dateKey of [todayKey, yesterdayKey]) {
        const schedule = scheduledForDate(dateKey, prefs.learnTime, prefs, nowMs);
        if (!schedule) continue;
        const key = `learn|${dateKey}`;
        if (shown?.has(key)) continue;
        items.push(learningReminderItem(summary, dateKey, prefs.learnTime, schedule.shifted));
      }
    }
  }

  return items;
}

/** Keeps a floating reminder only while its event or open task still exists. */
export function isReminderStillRelevant(item, { events = [], tasks = [] }, now = new Date()) {
  if (!item) return false;
  if (item.kind === 'event') {
    const ref = item.ref || {};
    const current = (events || []).find((event) => event.id === ref.id);
    return (
      Boolean(current) &&
      current.date === ref.date &&
      current.start === ref.start &&
      toMinutes(current.start) > currentMinutes(now)
    );
  }
  if (item.kind === 'task') {
    const ids = item.ref?.taskIds || [];
    return ids.some((id) => (tasks || []).some((task) => task.id === id && !task.done));
  }
  return true;
}

// ---------- Local log (so a reload does not repeat an announcement) ----------

export function loadReminderLog() {
  try {
    const raw = window.localStorage.getItem(REMINDER_LOG_KEY);
    const parsed = raw ? JSON.parse(raw) : [];
    return Array.isArray(parsed) ? parsed.filter((value) => typeof value === 'string') : [];
  } catch {
    return [];
  }
}

export function saveReminderLog(keys) {
  try {
    window.localStorage.setItem(REMINDER_LOG_KEY, JSON.stringify(keys.slice(-200)));
  } catch {
    // Storage can be full or blocked; reminders still work for this session.
  }
}

// ---------- Browser notifications (optional, permission required) ----------

export function notificationPermission() {
  if (typeof window === 'undefined' || !('Notification' in window)) return 'unsupported';
  return window.Notification.permission;
}

export async function requestNotificationPermission() {
  if (typeof window === 'undefined' || !('Notification' in window)) return 'unsupported';
  try {
    return await window.Notification.requestPermission();
  } catch {
    return window.Notification.permission || 'denied';
  }
}

function notificationContent(item) {
  return {
    title: item?.notificationTitle || `Erinnerung: ${item?.title || 'Tagesklar'}`,
    options: {
      body: item?.notificationBody || item?.meta || '',
      tag: `${STORAGE_KEYS.prefix}${String(item?.key || 'hinweis').replace(/[^a-zA-Z0-9_-]/g, '-')}`.slice(0, 120),
      icon: 'icons/tagesklar-icon-192.png',
      badge: 'icons/tagesklar-icon-192.png',
      lang: 'de',
      data: { url: '/' },
    },
  };
}

async function showViaServiceWorker(title, options) {
  try {
    const registration = await navigator.serviceWorker?.getRegistration();
    if (!registration?.showNotification) return false;
    await registration.showNotification(title, options);
    return true;
  } catch {
    return false;
  }
}

/**
 * Optional system notification, only with granted permission.
 * Mobile browsers (Android Chrome, iOS) only show notifications through the
 * service worker; desktop browsers also support the Notification constructor.
 */
export async function showBrowserNotification(item) {
  if (typeof window === 'undefined' || !('Notification' in window)) return false;
  if (window.Notification.permission !== 'granted') return false;

  const { title, options } = notificationContent(item);
  const mobile = /Android|iPhone|iPad|iPod/i.test(navigator.userAgent || '');
  if (mobile) return showViaServiceWorker(title, options);

  try {
    const notification = new window.Notification(title, options);
    notification.onclick = () => {
      window.focus();
      notification.close();
    };
    return true;
  } catch {
    return showViaServiceWorker(title, options);
  }
}
