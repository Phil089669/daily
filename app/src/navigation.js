import {
  House,
  CalendarDays,
  ListChecks,
  FolderKanban,
  GraduationCap,
  Settings,
} from 'lucide-react';

export const NAV_ITEMS = [
  { id: 'today', label: 'Heute', icon: House },
  { id: 'timetable', label: 'Stundenplan', mobileLabel: 'Stunden\u00ADplan', icon: CalendarDays },
  { id: 'tasks', label: 'Aufgaben', icon: ListChecks },
  { id: 'projects', label: 'Projekte', icon: FolderKanban },
  { id: 'learn', label: 'Lernen', icon: GraduationCap },
  { id: 'settings', label: 'Einstellungen', mobileLabel: 'Einstell\u00ADungen', icon: Settings },
];

export const VIEW_HINTS = {
  today: 'Dein Überblick',
  timetable: 'Deine Woche',
  tasks: 'Was zu tun ist',
  projects: 'Ideen und Vorhaben',
  learn: 'Fächer, Arbeiten und Karten',
  settings: 'Profil, Design und Daten',
  weekly: 'Deine letzten sieben Tage',
};
