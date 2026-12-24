import {
  BarChart3,
  BookOpen,
  BookOpenCheck,
  BookX,
  CalendarClock,
  CalendarDays,
  CircleCheckBig,
  FolderKanban,
  GraduationCap,
  House,
  Layers,
  ListChecks,
  NotebookPen,
  Settings,
  Sparkles,
  Target,
  Timer,
} from 'lucide-react';
import { MODULE_BY_ID, ROLES, moduleById, normalizeModules } from './modules.js';

const MODULE_ICONS = {
  today: House,
  tasks: ListChecks,
  projects: FolderKanban,
  calendar: CalendarDays,
  focus: Timer,
  closure: CircleCheckBig,
  weekly: CalendarClock,
  notes: NotebookPen,
  learn: BookOpen,
  trainer: GraduationCap,
  finalexam: Target,
  mistakes: BookX,
  cards: Layers,
  quiz: ListChecks,
  topics: BookOpenCheck,
  timetable: CalendarDays,
  grades: BarChart3,
  settings: Settings,
};

const ROLE_ICONS = {
  schueler: GraduationCap,
  student: BookOpen,
  beruf: Timer,
  eltern: FolderKanban,
  frei: Sparkles,
};

export const SETTINGS_NAV_ITEM = {
  id: 'settings',
  label: 'Einstellungen',
  icon: Settings,
};

export function moduleIcon(id) {
  return MODULE_ICONS[id] || Sparkles;
}

export function roleIcon(id) {
  return ROLE_ICONS[id] || Sparkles;
}

/** Builds the dock items in selected order, with Settings fixed at the end. */
export function buildNavItems(modules = []) {
  const items = normalizeModules(modules)
    .map((id) => MODULE_BY_ID[id])
    .filter(Boolean)
    .map((entry) => ({
      id: entry.id,
      label: entry.label === 'Kalender' ? 'Kalender' : entry.label,
      icon: moduleIcon(entry.id),
    }));
  return [...items, SETTINGS_NAV_ITEM];
}

export function moduleTitle(id) {
  if (id === 'settings') return 'Einstellungen';
  if (id === 'plans') return 'Dayclear Pro';
  if (id === 'weekly') return 'Wochenübersicht';
  if (id === 'calendar') return 'Kalender & Termine';
  return moduleById(id)?.label || 'Dayclear';
}

/**
 * Small decorative preview for module cards and the tour. Pure CSS shapes,
 * no screenshots or external images needed.
 */
export function ModulePreview({ id, size = 'md' }) {
  const previewId = moduleById(id)?.preview || id;
  return (
    <span
      className={`dc-module-preview dc-module-preview--${previewId} dc-module-preview--${size}`}
      aria-hidden="true"
    >
      <span className="dc-module-preview__bar" />
      <span className="dc-module-preview__row dc-module-preview__row--a" />
      <span className="dc-module-preview__row dc-module-preview__row--b" />
      <span className="dc-module-preview__row dc-module-preview__row--c" />
      <span className="dc-module-preview__chip" />
    </span>
  );
}

export function RoleGlyph({ id, size = 20 }) {
  const Icon = roleIcon(id);
  return <Icon size={size} strokeWidth={1.7} aria-hidden="true" />;
}

export function getRole(id) {
  return ROLES.find((entry) => entry.id === id) || ROLES[0];
}
