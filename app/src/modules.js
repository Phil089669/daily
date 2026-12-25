/**
 * Pure role and module catalog for the public Dayclear app.
 * No React, no DOM: setup, settings, navigation and Node tests share it.
 */

export const DEFAULT_ROLE = 'schueler';

export const ROLES = [
  {
    id: 'schueler',
    label: 'Schüler',
    sentence: 'Schule, Fächer, Prüfungen',
    long: 'Für den Schulalltag mit Fächern, Prüfungen, Stundenplan und Lernen.',
    preview: 'school',
  },
  {
    id: 'student',
    label: 'Student',
    sentence: 'Module und Abgaben',
    long: 'Für Studium und Abgaben mit Projekten, Terminen und Fokuszeit.',
    preview: 'student',
  },
  {
    id: 'beruf',
    label: 'Ausbildung / Beruf',
    sentence: 'Aufgaben, Termine, Fokus',
    long: 'Für Ausbildung und Beruf mit Aufgaben, Terminen und Tagesabschluss.',
    preview: 'work',
  },
  {
    id: 'eltern',
    label: 'Eltern',
    sentence: 'Familie, Termine',
    long: 'Für Familie und Alltag mit Aufgaben, Projekten und Terminen.',
    preview: 'family',
  },
  {
    id: 'frei',
    label: 'Selbst und frei',
    sentence: 'Alles manuell',
    long: 'Für alles, was du selbst planen willst – alle Bereiche stehen offen.',
    preview: 'free',
  },
];

export const MODULE_GROUPS = {
  general: 'Allgemein',
  school: 'Schule & Lernen',
};

export const MODULE_CATALOG = [
  {
    id: 'today',
    label: 'Heute',
    group: 'general',
    sentence: 'Dein Tag auf einen Blick: Aufgaben, Termine und Fortschritt.',
    preview: 'today',
    locked: true,
  },
  {
    id: 'tasks',
    label: 'Aufgaben',
    group: 'general',
    sentence: 'Aufgaben sammeln, sortieren und abhaken.',
    preview: 'tasks',
  },
  {
    id: 'projects',
    label: 'Projekte',
    group: 'general',
    sentence: 'Vorhaben mit Schritten und Fortschritt planen.',
    preview: 'projects',
  },
  {
    id: 'calendar',
    label: 'Kalender & Termine',
    group: 'general',
    sentence: 'Termine anlegen und im Kalender im Blick behalten.',
    preview: 'calendar',
  },
  {
    id: 'focus',
    label: 'Fokus-Timer',
    group: 'general',
    sentence: 'Mit ruhigem Timer an einer Sache arbeiten.',
    preview: 'focus',
  },
  {
    id: 'closure',
    label: 'Tagesabschluss',
    group: 'general',
    sentence: 'Den Tag in zwei Minuten abschließen.',
    preview: 'closure',
  },
  {
    id: 'weekly',
    label: 'Wochenübersicht',
    group: 'general',
    sentence: 'Die letzten sieben Tage ehrlich im Rückblick.',
    preview: 'weekly',
  },
  {
    id: 'notes',
    label: 'Notizen',
    group: 'general',
    sentence: 'Gedanken und Merkzettel an einem Ort festhalten.',
    preview: 'notes',
  },
  {
    id: 'learn',
    label: 'Lernen',
    group: 'school',
    sentence: 'Fächer, Arbeiten, Materialien und Lernzettel an einem Ort.',
    preview: 'learn',
  },
  {
    id: 'trainer',
    label: 'Prüfungstrainer',
    group: 'school',
    sentence: 'Aufgaben und Probeklausuren passend zur Prüfung üben.',
    preview: 'trainer',
  },
  {
    id: 'finalexam',
    label: 'Abschlussprüfung',
    group: 'school',
    sentence: 'Prüfungsdatum, Tagesplan und Fortschritt bis zur Abschlussprüfung.',
    preview: 'trainer',
  },
  {
    id: 'mistakes',
    label: 'Fehlerheft',
    group: 'school',
    sentence: 'Falsch beantwortete Aufgaben sammeln, üben und als gesessen abhaken.',
    preview: 'trainer',
  },
  {
    id: 'cards',
    label: 'Karten',
    group: 'school',
    sentence: 'Karteikarten anlegen und im richtigen Moment wiederholen.',
    preview: 'cards',
  },
  {
    id: 'quiz',
    label: 'Quiz',
    group: 'school',
    sentence: 'Kurze Quizfragen aus deinen Materialien üben.',
    preview: 'quiz',
  },
  {
    id: 'topics',
    label: 'Themenpakete',
    group: 'school',
    sentence: 'Fertige Themenlisten für Fächer wie Mathematik und Deutsch.',
    preview: 'topics',
  },
  {
    id: 'timetable',
    label: 'Stundenplan',
    group: 'school',
    sentence: 'Deinen Stundenplan für die Woche eintragen.',
    preview: 'timetable',
  },
  {
    id: 'grades',
    label: 'Noten',
    group: 'school',
    sentence: 'Noten eintragen und den Schnitt im Blick behalten.',
    preview: 'grades',
  },
];

export const MODULE_BY_ID = Object.fromEntries(
  MODULE_CATALOG.map((entry) => [entry.id, entry]),
);

export const ROLE_BY_ID = Object.fromEntries(ROLES.map((entry) => [entry.id, entry]));

/** Module suggestions per role. Every role still starts with "today". */
export const ROLE_PRESETS = {
  schueler: [
    'today',
    'tasks',
    'projects',
    'timetable',
    'learn',
    'trainer',
    'finalexam',
    'mistakes',
    'cards',
    'quiz',
    'topics',
    'grades',
    'closure',
    'weekly',
  ],
  student: ['today', 'tasks', 'projects', 'calendar', 'focus', 'weekly'],
  beruf: ['today', 'tasks', 'projects', 'calendar', 'focus', 'closure', 'weekly'],
  eltern: ['today', 'tasks', 'projects', 'calendar', 'weekly', 'notes'],
  frei: ['today', 'tasks', 'projects', 'calendar', 'focus', 'closure', 'weekly', 'notes'],
};

/**
 * Existing Dayclear users keep every feature they had before roles existed:
 * old learning tabs, timer, closure and weekly review, plus the core modules.
 */
export const LEGACY_MODULES = [
  'today',
  'tasks',
  'projects',
  'timetable',
  'learn',
  'trainer',
  'finalexam',
  'mistakes',
  'cards',
  'quiz',
  'topics',
  'focus',
  'closure',
  'weekly',
];

// Modules that own the shared learning workspace (subjects, materials, notes).
// Abschlussprüfung reads and writes that learning data; Topics and Grades are
// school content, but do not open that workspace.
export const LEARNING_WORKSPACE_MODULE_IDS = ['learn', 'trainer', 'finalexam', 'mistakes', 'cards', 'quiz'];
export const SCHOOL_LEARNING_MODULE_IDS = LEARNING_WORKSPACE_MODULE_IDS;

export function normalizeRole(value) {
  return ROLES.some((entry) => entry.id === value) ? value : DEFAULT_ROLE;
}

export function roleById(value) {
  return ROLE_BY_ID[normalizeRole(value)];
}

export function moduleById(value) {
  return MODULE_BY_ID[value] || null;
}

/**
 * Keeps only known modules, removes duplicates and always locks "Heute" first.
 * A missing or invalid list falls back to "Heute" only; callers that need the
 * legacy default use resolvePublicAccess() or rolePreset().
 */
export function normalizeModules(value) {
  const list = Array.isArray(value) ? value : [];
  const seen = new Set();
  const rest = [];
  for (const id of list) {
    if (typeof id !== 'string') continue;
    const entry = MODULE_BY_ID[id];
    if (!entry || entry.locked || seen.has(id)) continue;
    seen.add(id);
    rest.push(id);
  }
  return ['today', ...rest];
}

export function rolePreset(value) {
  const role = normalizeRole(value);
  return normalizeModules(ROLE_PRESETS[role] || ROLE_PRESETS[DEFAULT_ROLE]);
}

/** "Heute" can never be disabled; unknown modules are ignored. */
export function toggleModule(modules, id) {
  const current = normalizeModules(modules);
  if (!MODULE_BY_ID[id] || id === 'today') return current;
  if (current.includes(id)) {
    if (current.length <= 1) return current;
    return current.filter((entry) => entry !== id);
  }
  return [...current, id];
}

/** Moves a module one step up (-1) or down (1). "Heute" stays first. */
export function moveModule(modules, id, direction) {
  const current = normalizeModules(modules);
  const index = current.indexOf(id);
  const step = direction < 0 ? -1 : direction > 0 ? 1 : 0;
  if (index <= 0 || step === 0) return current;
  const target = index + step;
  if (target <= 0 || target >= current.length) return current;
  const next = [...current];
  [next[index], next[target]] = [next[target], next[index]];
  return next;
}

/** Returns the selected modules and role for a state meta object. */
export function resolvePublicAccess(meta) {
  const source = meta && typeof meta === 'object' ? meta : {};
  const hasRole = Object.prototype.hasOwnProperty.call(source, 'role') && source.role;
  const hasModules = Array.isArray(source.modules) && source.modules.length > 0;
  const role = normalizeRole(source.role);
  let modules;
  if (hasModules) modules = normalizeModules(source.modules);
  else if (hasRole) modules = rolePreset(role);
  else modules = normalizeModules(LEGACY_MODULES);
  // Existing student profiles get the new Abschlussprüfung entry once. After
  // any explicit module choice the flag keeps it off if the user removes it.
  if (
    hasModules &&
    role === 'schueler' &&
    source.finalExamChoice !== true &&
    modules.includes('learn') &&
    modules.includes('trainer') &&
    !modules.includes('finalexam')
  ) {
    modules = normalizeModules([...modules, 'finalexam']);
  }
  if (
    hasModules &&
    role === 'schueler' &&
    source.mistakeBookChoice !== true &&
    (modules.includes('trainer') || modules.includes('finalexam')) &&
    !modules.includes('mistakes')
  ) {
    modules = normalizeModules([...modules, 'mistakes']);
  }
  return {
    role,
    modules,
    finalExamChoice: source.finalExamChoice === true,
    mistakeBookChoice: source.mistakeBookChoice === true,
    // Existing users without the flag never see the first-run tour again.
    tourDone: source.tourDone !== false,
  };
}

export function hasLearningModules(modules) {
  const list = normalizeModules(modules);
  return LEARNING_WORKSPACE_MODULE_IDS.some((id) => list.includes(id));
}

/** True when any school-only module (including Noten and Themenpakete) is selected. */
export function hasSchoolContent(modules) {
  return normalizeModules(modules).some(
    (id) => MODULE_CATALOG.find((entry) => entry.id === id)?.group === 'school',
  );
}

const WORKSPACE_VIEWS = ['learn', 'trainer', 'cards', 'quiz'];
const WORKSPACE_DEFAULT_TAB = {
  learn: 'subjects',
  trainer: 'trainer',
  cards: 'cards',
  quiz: 'quiz',
};
const WORKSPACE_SUPPORT_TABS = {
  learn: [],
  trainer: ['subjects', 'materials', 'notes', 'library'],
  cards: ['subjects', 'materials', 'notes', 'library'],
  quiz: ['subjects', 'materials', 'notes', 'library'],
};
const WORKSPACE_PRIMARY_TABS = {
  learn: ['subjects', 'exams', 'materials', 'notes', 'library'],
  trainer: ['trainer', 'mock', 'plan', 'methods', 'progress'],
  cards: ['cards'],
  quiz: ['quiz'],
};
const LEARNING_TAB_OWNER = {
  subjects: 'learn',
  exams: 'learn',
  materials: 'learn',
  notes: 'learn',
  library: 'learn',
  cards: 'cards',
  trainer: 'trainer',
  quiz: 'quiz',
  mock: 'trainer',
  plan: 'trainer',
  methods: 'trainer',
  progress: 'trainer',
  timer: 'focus',
};

/**
 * Resolves a requested view/tab to a selected module. Learning tabs always land
 * in the module that owns them (for example plan -> Prüfungstrainer), and tabs
 * that only exist as support inside another learning module stay reachable.
 * Returns null when no selected module can show the target.
 */
export function resolveNavigation(modules, requestedView, requestedTab = '') {
  const selected = normalizeModules(modules);
  const has = (id) => selected.includes(id);
  if (typeof requestedView !== 'string' || !requestedView) return null;
  let tab = typeof requestedTab === 'string' ? requestedTab : '';

  if (WORKSPACE_VIEWS.includes(requestedView)) {
    if (requestedView === 'learn') {
      const owner = tab ? LEARNING_TAB_OWNER[tab] : 'learn';
      if (owner === 'focus') {
        return has('focus') ? { view: 'focus', tab: '' } : null;
      }
      if (owner && owner !== 'learn') {
        if (has(owner)) return { view: owner, tab };
        if (has('learn')) return { view: 'learn', tab: 'subjects' };
        const fallback = WORKSPACE_VIEWS.find((id) => has(id));
        if (!fallback) return null;
        const support = WORKSPACE_SUPPORT_TABS[fallback];
        return {
          view: fallback,
          tab: support.includes(tab) ? tab : WORKSPACE_DEFAULT_TAB[fallback],
        };
      }
      if (has('learn')) {
        return {
          view: 'learn',
          tab: WORKSPACE_PRIMARY_TABS.learn.includes(tab) ? tab : 'subjects',
        };
      }
      const fallback = WORKSPACE_VIEWS.find((id) => has(id));
      if (!fallback) return null;
      const support = WORKSPACE_SUPPORT_TABS[fallback];
      return {
        view: fallback,
        tab: support.includes(tab) ? tab : WORKSPACE_DEFAULT_TAB[fallback],
      };
    }

    if (!has(requestedView)) return null;
    if (!tab) return { view: requestedView, tab: WORKSPACE_DEFAULT_TAB[requestedView] };
    if (
      WORKSPACE_PRIMARY_TABS[requestedView].includes(tab) ||
      WORKSPACE_SUPPORT_TABS[requestedView].includes(tab)
    ) {
      return { view: requestedView, tab };
    }
    return { view: requestedView, tab: WORKSPACE_DEFAULT_TAB[requestedView] };
  }

  if (requestedView === 'settings') return { view: 'settings', tab: '' };
  if (requestedView === 'plans') return { view: 'plans', tab: '' };
  if (has(requestedView)) return { view: requestedView, tab: '' };
  return null;
}

export function hasTimetable(modules) {
  return normalizeModules(modules).includes('timetable');
}

export function hasWeekly(modules) {
  return normalizeModules(modules).includes('weekly');
}

export function hasClosure(modules) {
  return normalizeModules(modules).includes('closure');
}

export function moduleLabels(modules) {
  return normalizeModules(modules).map((id) => MODULE_BY_ID[id]?.label || id);
}

/** Pure dock order: selected modules in their saved order, Settings last. */
export function navOrder(modules) {
  return [...normalizeModules(modules), 'settings'];
}

/** Human-readable German list: "A, B und C". */
export function formatModuleList(labels) {
  const list = Array.isArray(labels) ? labels.filter(Boolean) : [];
  if (list.length === 0) return '';
  if (list.length === 1) return list[0];
  return `${list.slice(0, -1).join(', ')} und ${list[list.length - 1]}`;
}
