import {
  House,
  CalendarDays,
  ListChecks,
  FolderKanban,
  GraduationCap,
  ChartCandlestick,
  CloudCog,
  Settings,
} from 'lucide-react';

export const NAV_ITEMS = [
  { id: 'today', label: 'Heute', icon: House },
  { id: 'timetable', label: 'Stundenplan', mobileLabel: 'Stunden\u00ADplan', icon: CalendarDays },
  { id: 'tasks', label: 'Aufgaben', icon: ListChecks },
  { id: 'projects', label: 'Projekte', icon: FolderKanban },
  { id: 'learn', label: 'Lernen', icon: GraduationCap },
  { id: 'trading', label: 'Trading', icon: ChartCandlestick },
  { id: 'sources', label: 'Quellen', icon: CloudCog },
  { id: 'settings', label: 'Einstellungen', mobileLabel: 'Einstell\u00ADungen', icon: Settings },
];

export const VIEW_HINTS = {
  today: 'Dein Überblick',
  timetable: 'Deine Woche',
  tasks: 'Was zu tun ist',
  projects: 'Ideen und Vorhaben',
  learn: 'Fächer, Arbeiten und Karten',
  trading: 'Trades, PnL und Journal',
  sources: 'Kalender und WebUntis',
  settings: 'Design und Daten',
  weekly: 'Deine letzten sieben Tage',
};
