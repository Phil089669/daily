/**
 * Local appearance & reminder settings. Kept separate from the synced content
 * store so the chosen design and reminder preferences stay on this device.
 */
import { STORAGE_KEYS } from '../lib/appVariant.js';
import { notifyBeforeDataWrite } from '../lib/dataWriteEvent.js';

export const SETTINGS_KEY = STORAGE_KEYS.settings;
export const DEFAULT_DESIGN = 'silber';
/** Steigt, wenn sich der Standard oder die Bedeutung gespeicherter Werte ändert. */
export const SETTINGS_VERSION = 2;

export const DESIGNS = [
  {
    id: 'silber',
    name: 'Silber',
    isDefault: true,
    badge: 'Standard',
    description:
      'Kühles, helles Milchglas über Perlgrau und Silber. Feine helle Kanten, dunkle Schrift und ein Hauch Champagner-Gold.',
  },
  {
    id: 'perle',
    name: 'Perle',
    badge: 'Warm',
    description:
      'Warmes, helles Perlmutt mit champagnerfarbenen Lichtflecken. Weiches Glas und ruhige Eleganz.',
  },
  {
    id: 'graphit',
    name: 'Graphit',
    badge: 'Dunkel',
    description:
      'Dunkles, edles Graphit mit silbrigem Glas und hellen Kanten. Ruhig und kontrastreich.',
  },
  {
    id: 'liquid',
    name: 'Liquid Glass',
    badge: 'Bisheriges Design',
    description:
      'Das bisherige dunkle Liquid Glass: violett-blaues Gemälde, dunkle Glasflächen mit Lichtbrechung an den Kanten.',
  },
  {
    id: 'midnight',
    name: 'Midnight Glass',
    badge: 'Bisheriges Design',
    description:
      'Das bisherige dunkle Design: ruhiges Nachtblau, klare Flächen und kräftige Akzente.',
  },
];

export const REMINDER_LEADS = [5, 15, 30, 60];
export const DEFAULT_REMINDERS = {
  enabled: true,
  eventsEnabled: true,
  eventLeadMinutes: 15,
  tasksEnabled: true,
  taskTime: '09:00',
  learnEnabled: true,
  learnTime: '17:00',
  quietEnabled: true,
  quietStart: '22:00',
  quietEnd: '07:00',
};

const DESIGN_IDS = DESIGNS.map((item) => item.id);

export function normalizeDesign(value) {
  return DESIGN_IDS.includes(value) ? value : DEFAULT_DESIGN;
}

/** Die helle Liquid-Glass-Familie (Silber, Perle, Graphit). */
export const GLASS_DESIGN_IDS = ['silber', 'perle', 'graphit'];

export function isGlassDesign(value) {
  return GLASS_DESIGN_IDS.includes(value);
}

export function normalizeReminderTime(value, fallback = '09:00') {
  const match = /^([01]\d|2[0-3]):([0-5]\d)$/.exec(String(value ?? '').trim());
  return match ? `${match[1]}:${match[2]}` : fallback;
}

/**
 * Normalises reminder preferences. Older saved settings only have `enabled`
 * and `leadMinutes`; those keep working and get the new defaults for tasks,
 * learning and quiet hours.
 */
export function normalizeReminders(value) {
  const source = value && typeof value === 'object' ? value : {};
  const legacyLead = Number(source.leadMinutes);
  const leadCandidate = Number(
    source.eventLeadMinutes ?? (REMINDER_LEADS.includes(legacyLead) ? legacyLead : NaN),
  );
  const bool = (raw, fallback) => (typeof raw === 'boolean' ? raw : fallback);
  return {
    enabled: bool(source.enabled, DEFAULT_REMINDERS.enabled),
    eventsEnabled: bool(source.eventsEnabled, DEFAULT_REMINDERS.eventsEnabled),
    eventLeadMinutes: REMINDER_LEADS.includes(leadCandidate)
      ? leadCandidate
      : DEFAULT_REMINDERS.eventLeadMinutes,
    tasksEnabled: bool(source.tasksEnabled, DEFAULT_REMINDERS.tasksEnabled),
    taskTime: normalizeReminderTime(source.taskTime, DEFAULT_REMINDERS.taskTime),
    learnEnabled: bool(source.learnEnabled, DEFAULT_REMINDERS.learnEnabled),
    learnTime: normalizeReminderTime(source.learnTime, DEFAULT_REMINDERS.learnTime),
    quietEnabled: bool(source.quietEnabled, DEFAULT_REMINDERS.quietEnabled),
    quietStart: normalizeReminderTime(source.quietStart, DEFAULT_REMINDERS.quietStart),
    quietEnd: normalizeReminderTime(source.quietEnd, DEFAULT_REMINDERS.quietEnd),
  };
}

function readSettings() {
  try {
    const raw = window.localStorage.getItem(SETTINGS_KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw);
    return parsed && typeof parsed === 'object' ? parsed : {};
  } catch {
    return {};
  }
}

function writeSettings(settings) {
  try {
    const nextRaw = JSON.stringify(settings);
    const previousRaw = window.localStorage.getItem(SETTINGS_KEY);
    if (previousRaw && previousRaw !== nextRaw) notifyBeforeDataWrite();
    window.localStorage.setItem(SETTINGS_KEY, nextRaw);
    return true;
  } catch {
    return false;
  }
}

/**
 * Bis Version 1 wurde das damalige Standard-Design ("liquid") beim Start
automatisch mitgespeichert. Deshalb gilt ein alter Eintrag "liquid" ohne
 * Versionsvermerk einmalig als neuer Standard "silber". Wer danach bewusst
 * Liquid Glass wählt, behält es, weil saveDesign die Version mitschreibt.
 */
function migrateDesign(settings) {
  if (settings.designVersion !== SETTINGS_VERSION && settings.design === 'liquid') {
    return 'silber';
  }
  return settings.design;
}

export function loadDesign() {
  return normalizeDesign(migrateDesign(readSettings()));
}

export function saveDesign(value) {
  return writeSettings({
    ...readSettings(),
    design: normalizeDesign(value),
    designVersion: SETTINGS_VERSION,
  });
}

export function loadReminders() {
  return normalizeReminders(readSettings().reminders);
}

export function saveReminders(value) {
  return writeSettings({ ...readSettings(), reminders: normalizeReminders(value) });
}
