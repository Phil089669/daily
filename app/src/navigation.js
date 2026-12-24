import {
  House,
  CalendarDays,
  ListChecks,
  FolderKanban,
  GraduationCap,
  Settings,
} from 'lucide-react';

/** Kept for existing imports; the public app builds its dock from selected modules. */
export const NAV_ITEMS = [
  { id: 'today', label: 'Heute', icon: House },
  { id: 'timetable', label: 'Stundenplan', icon: CalendarDays },
  { id: 'tasks', label: 'Aufgaben', icon: ListChecks },
  { id: 'projects', label: 'Projekte', icon: FolderKanban },
  { id: 'learn', label: 'Lernen', icon: GraduationCap },
  { id: 'settings', label: 'Einstellungen', icon: Settings },
];

export const VIEW_HINTS = {
  today: 'Dein Überblick',
  timetable: 'Deine Woche',
  tasks: 'Was zu tun ist',
  projects: 'Ideen und Vorhaben',
  calendar: 'Termine im Blick',
  focus: 'Ruhig bei einer Sache',
  closure: 'Den Tag abschließen',
  weekly: 'Deine letzten sieben Tage',
  notes: 'Gedanken und Merkzettel',
  learn: 'Fächer, Arbeiten und Karten',
  trainer: 'Aufgaben und Probeklausuren',
  finalexam: 'Dein Weg bis zur Prüfung',
  mistakes: 'Falsche Aufgaben sammeln und üben',
  cards: 'Karteikarten wiederholen',
  quiz: 'Kurz abfragen',
  topics: 'Fertige Themenlisten',
  grades: 'Noten und Schnitt',
  settings: 'Profil, Erinnerungen und Daten',
  plans: 'Pläne und KI-Aktionen',
};
