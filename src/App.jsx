import { lazy, Suspense, useEffect, useRef, useState } from 'react';
import { ArchiveRestore, CheckCircle2, Sparkles, TriangleAlert, WifiOff, X } from 'lucide-react';
import BottomNav from './components/BottomNav.jsx';
import ConfirmDialog from './components/ConfirmDialog.jsx';
import LiquidBackdrop from './components/LiquidBackdrop.jsx';
import Rail from './components/Rail.jsx';
import ReminderToast from './components/ReminderToast.jsx';
import Topbar from './components/Topbar.jsx';
import ViewLoading from './components/ViewLoading.jsx';
import useMobileViewport from './hooks/useMobileViewport.js';
import { clearAllContent } from './data/sampleData.js';
import { isGlassDesign, loadDesign, saveDesign } from './data/settings.js';
import { loadState, saveState } from './data/store.js';
import { useReminders } from './hooks/useReminders.js';
import { useSources } from './hooks/useSources.js';
import {
  backupStatusInfo,
  hasBackupWorthyData,
  loadBackupStatus,
} from './lib/backupStatus.js';
import { DAY_KEYS, todayKey } from './lib/dates.js';
import { normalizeRepeat } from './lib/format.js';
import { pickText } from './lib/runtime.js';
import { buildSetupChanges, normalizeFirstName } from './lib/setup.js';
import { toggleTaskOccurrence } from './lib/tasks.js';
import { buildDayClosure } from './lib/weekly.js';
import { NAV_ITEMS, VIEW_HINTS } from './navigation.js';
import TodayView from './views/TodayView.jsx';

// Areas other than the home page load on first open, so the start stays small.
const SetupWizard = lazy(() => import('./components/SetupWizard.jsx'));
const Timetable = lazy(() => import('./views/Timetable.jsx'));
const TasksView = lazy(() => import('./views/TasksView.jsx'));
const ProjectsView = lazy(() => import('./views/ProjectsView.jsx'));
const LearnView = lazy(() => import('./views/LearnView.jsx'));
const TradingView = lazy(() => import('./views/TradingView.jsx'));
const SourcesView = lazy(() => import('./views/SourcesView.jsx'));
const SettingsView = lazy(() => import('./views/SettingsView.jsx'));
const WeeklyView = lazy(() => import('./views/WeeklyView.jsx'));

// Glass refraction is a visual extra: load it after the start is usable.
const LIQUID_GLASS_DELAY_MS = 700;

const THEME_COLORS = {
  silber: '#e8eaee',
  perle: '#f0e9dd',
  graphit: '#131417',
  liquid: '#0a1638',
  midnight: '#090c24',
};

import { STORAGE_KEYS } from './lib/appVariant.js';

const nowIso = () => new Date().toISOString();
const newId = (prefix) =>
  `${prefix}-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`;

export default function App() {
  useMobileViewport();
  const [state, setState] = useState(() => loadState());
  const [design, setDesign] = useState(() => loadDesign());
  const { reminders, setReminders, activeReminders, dismissReminder } = useReminders({
    events: state.events,
    tasks: state.tasks,
    learning: state.learning,
  });
  const [view, setView] = useState('today');
  const [learnTab, setLearnTab] = useState('subjects');
  const [selectedDate, setSelectedDate] = useState(() => todayKey());
  const [confirm, setConfirm] = useState(null);
  const [installPrompt, setInstallPrompt] = useState(null);
  const [installed, setInstalled] = useState(() => {
    if (typeof window === 'undefined') return false;
    return (
      window.matchMedia?.('(display-mode: standalone)').matches === true ||
      window.navigator.standalone === true
    );
  });
  const [online, setOnline] = useState(() =>
    typeof navigator === 'undefined' ? true : navigator.onLine !== false,
  );
  const [storageOk, setStorageOk] = useState(true);
  const [restoreNotice, setRestoreNotice] = useState(() => {
    try {
      if (sessionStorage.getItem(STORAGE_KEYS.backupRestored) === '1') {
        sessionStorage.removeItem(STORAGE_KEYS.backupRestored);
        return true;
      }
    } catch {
      // Session storage may be blocked; no notice then.
    }
    return false;
  });
  const [backupStatus, setBackupStatus] = useState(() => loadBackupStatus());
  const gestureRef = useRef(null);

  const today = todayKey();

  useEffect(() => {
    setStorageOk(saveState(state));
  }, [state]);

  useEffect(() => {
    const root = document.documentElement;
    root.dataset.design = design;
    if (isGlassDesign(design)) root.dataset.family = 'glass';
    else delete root.dataset.family;
    saveDesign(design);
    const themeMeta = document.querySelector('meta[name="theme-color"]');
    if (themeMeta) themeMeta.setAttribute('content', THEME_COLORS[design] || THEME_COLORS.midnight);
  }, [design]);

  useEffect(() => {
    if (design === 'midnight') return undefined;
    let cancelled = false;
    let cleanup;
    // Refraction is a visual extra: load and apply it after the start is usable.
    const timer = window.setTimeout(() => {
      import('./lib/liquidGlass.js')
        .then(({ initLiquidGlass }) => {
          if (!cancelled) cleanup = initLiquidGlass();
        })
        .catch(() => {});
    }, LIQUID_GLASS_DELAY_MS);
    return () => {
      cancelled = true;
      window.clearTimeout(timer);
      if (typeof cleanup === 'function') cleanup();
    };
  }, [design]);

  useEffect(() => {
    const handlePrompt = (event) => {
      event.preventDefault();
      setInstallPrompt(event);
    };
    const handleInstalled = () => {
      setInstallPrompt(null);
      setInstalled(true);
    };

    window.addEventListener('beforeinstallprompt', handlePrompt);
    window.addEventListener('appinstalled', handleInstalled);
    return () => {
      window.removeEventListener('beforeinstallprompt', handlePrompt);
      window.removeEventListener('appinstalled', handleInstalled);
    };
  }, []);

  useEffect(() => {
    const handleOnline = () => setOnline(true);
    const handleOffline = () => setOnline(false);
    window.addEventListener('online', handleOnline);
    window.addEventListener('offline', handleOffline);
    return () => {
      window.removeEventListener('online', handleOnline);
      window.removeEventListener('offline', handleOffline);
    };
  }, []);

  useEffect(() => {
    const refreshBackupStatus = () => setBackupStatus(loadBackupStatus());
    const handleVisibility = () => {
      if (document.visibilityState === 'visible') refreshBackupStatus();
    };
    window.addEventListener('focus', refreshBackupStatus);
    document.addEventListener('visibilitychange', handleVisibility);
    return () => {
      window.removeEventListener('focus', refreshBackupStatus);
      document.removeEventListener('visibilitychange', handleVisibility);
    };
  }, []);

  /** Applies a partial change and bumps the local revision for a later sync. */
  const mutate = (updater) => {
    setState((previous) => {
      const changes = (typeof updater === 'function' ? updater(previous) : updater) || {};
      const { meta: metaChanges, ...rest } = changes;
      return {
        ...previous,
        ...rest,
        meta: { ...previous.meta, ...(metaChanges || {}), updatedAt: nowIso() },
        sync: { ...previous.sync, revision: (previous.sync?.revision || 0) + 1 },
      };
    });
  };

  /** Merges a scanned or pasted device-sync code into the current state. */
  const mergeDeviceSync = async (bundle) => {
    const { mergeSyncState } = await import('./lib/deviceSync.js');
    const merged = mergeSyncState(state, bundle, { now: new Date() });
    setState(merged.state);
    return merged.summary;
  };

  const backupInfo = backupStatusInfo(backupStatus, new Date());
  const showBackupReminder =
    view === 'today' &&
    backupInfo.due &&
    !state.meta.sampleData &&
    hasBackupWorthyData(state);

  // Local server: source status, manual actions and the automatic sync at start.
  const sources = useSources(mutate);

  const navigate = (nextView, tab) => {
    if (nextView === 'learn') setLearnTab(tab || 'subjects');
    setView(nextView);
    window.scrollTo({ top: 0, behavior: 'auto' });
  };

  const openBackup = () => {
    navigate('settings');
    window.requestAnimationFrame(() => {
      window.requestAnimationFrame(() => {
        document.getElementById('backup-title')?.scrollIntoView({ block: 'start' });
      });
    });
  };

  const canStartSwipe = (target) => {
    if (!(target instanceof Element)) return false;
    if (
      target.closest(
        'input, textarea, select, [contenteditable="true"], dialog, .modal, .learn-tabs, .learn-exam-nav, .date-nav, .date-popover, .sync-qr, [data-swipe-ignore]',
      )
    ) {
      return false;
    }
    let node = target;
    while (node && node !== document.body) {
      if (node.scrollWidth > node.clientWidth + 8) {
        const style = window.getComputedStyle(node);
        if (/(auto|scroll)/.test(style.overflowX)) return false;
      }
      node = node.parentElement;
    }
    return true;
  };

  const handleWorkspaceTouchStart = (event) => {
    if (event.touches.length !== 1 || !canStartSwipe(event.target)) {
      gestureRef.current = null;
      return;
    }
    const touch = event.touches[0];
    gestureRef.current = {
      x: touch.clientX,
      y: touch.clientY,
      at: Date.now(),
      view,
    };
  };

  const handleWorkspaceTouchEnd = (event) => {
    const start = gestureRef.current;
    gestureRef.current = null;
    if (!start || start.view !== view || event.changedTouches.length !== 1) return;
    if (Date.now() - start.at > 800) return;
    if (
      document.activeElement &&
      document.activeElement.matches?.('input, textarea, select, [contenteditable="true"]')
    ) {
      return;
    }
    if (document.documentElement.classList.contains('keyboard-open')) return;
    const touch = event.changedTouches[0];
    const dx = touch.clientX - start.x;
    const dy = touch.clientY - start.y;
    if (Math.abs(dx) < 64 || Math.abs(dx) < Math.abs(dy) * 1.6) return;
    const index = NAV_ITEMS.findIndex((item) => item.id === view);
    const next = NAV_ITEMS[index + (dx < 0 ? 1 : -1)];
    if (next) navigate(next.id);
  };

  const handleWorkspaceTouchCancel = () => {
    gestureRef.current = null;
  };

  const finishSetup = (setup) => {
    mutate((previous) => buildSetupChanges(previous, setup));
    if (typeof setup?.remindersEnabled === 'boolean') {
      setReminders((previous) => ({ ...previous, enabled: setup.remindersEnabled }));
    }
    setLearnTab('subjects');
    setView('today');
    window.scrollTo({ top: 0, behavior: 'auto' });
  };

  const changeOwnerName = (name) => {
    mutate((previous) => ({
      meta: { ...previous.meta, ownerName: normalizeFirstName(name) },
    }));
  };

  // ---------- Priorities & tasks ----------

  const setPriority = (index, value) => {
    mutate((previous) => {
      const current = previous.priorities[selectedDate] || ['', '', ''];
      const next = [current[0] || '', current[1] || '', current[2] || ''];
      next[index] = value;
      return { priorities: { ...previous.priorities, [selectedDate]: next } };
    });
  };

  const addTask = ({
    title,
    subject = '',
    projectId = null,
    dueDate,
    priority = 'normal',
    repeat = 'none',
  }) => {
    const cleanTitle = String(title || '').trim();
    if (!cleanTitle) return;

    mutate((previous) => {
      const cleanSubject = String(subject || '').trim();
      let project = projectId
        ? previous.projects.find((item) => item.id === projectId) || null
        : null;
      if (!project && cleanSubject) {
        project =
          previous.projects.find(
            (item) => item.title.toLowerCase() === cleanSubject.toLowerCase(),
          ) || null;
      }

      const now = nowIso();
      const task = {
        id: newId('task'),
        title: cleanTitle,
        subject: project ? project.title : cleanSubject,
        projectId: project ? project.id : null,
        dueDate: dueDate || selectedDate,
        priority: ['high', 'medium', 'normal'].includes(priority) ? priority : 'normal',
        repeat: normalizeRepeat(repeat),
        done: false,
        completedAt: null,
        createdAt: now,
        updatedAt: now,
        source: 'local',
        externalId: null,
      };
      return { tasks: [task, ...previous.tasks] };
    });
  };

  const toggleTask = (taskId) => {
    mutate((previous) => ({
      tasks: toggleTaskOccurrence(previous.tasks, taskId, {
        now: nowIso(),
        today: todayKey(),
        makeId: newId,
      }),
    }));
  };

  const deleteTask = (taskId) => {
    mutate((previous) => ({
      tasks: previous.tasks.filter((task) => task.id !== taskId),
    }));
  };

  const saveDayClosure = (date, draft) => {
    const now = nowIso();
    mutate((previous) => {
      const entry = buildDayClosure(draft, {
        now,
        previous: previous.dayClosures?.[date] || null,
      });
      if (!entry) return {};
      return { dayClosures: { ...(previous.dayClosures || {}), [date]: entry } };
    });
  };

  // ---------- Appointments ----------

  const addEvent = ({ title, date, start, end, note = '' }) => {
    const cleanTitle = String(title || '').trim();
    if (!cleanTitle || !date || !start) return;

    mutate((previous) => {
      const now = nowIso();
      const event = {
        id: newId('event'),
        title: cleanTitle,
        date,
        start,
        end: end || '',
        note: String(note || '').trim(),
        calendarId: null,
        createdAt: now,
        updatedAt: now,
        source: 'local',
        externalId: null,
      };
      return { events: [...previous.events, event] };
    });
  };

  const deleteEvent = (eventId) => {
    mutate((previous) => ({
      events: previous.events.filter((event) => event.id !== eventId),
    }));
  };

  // ---------- Timetable ----------

  const saveLesson = (input) => {
    mutate((previous) => {
      const now = nowIso();
      const fields = {
        subject: input.subject.trim(),
        room: (input.room || '').trim(),
        start: input.start,
        end: input.end,
      };

      let existing = null;
      if (input.id) {
        for (const day of DAY_KEYS) {
          const found = (previous.timetable[day] || []).find((lesson) => lesson.id === input.id);
          if (found) {
            existing = found;
            break;
          }
        }
      }

      const lesson = existing
        ? { ...existing, ...fields, updatedAt: now }
        : {
            id: newId('lesson'),
            ...fields,
            createdAt: now,
            updatedAt: now,
            source: 'local',
            externalId: null,
          };

      const timetable = {};
      for (const day of DAY_KEYS) {
        let list = [...(previous.timetable[day] || [])];
        if (input.id) list = list.filter((item) => item.id !== input.id);
        if (day === input.day) list.push(lesson);
        timetable[day] = list;
      }
      return { timetable };
    });
  };

  const deleteLesson = (dayKey, lessonId) => {
    mutate((previous) => ({
      timetable: {
        ...previous.timetable,
        [dayKey]: (previous.timetable[dayKey] || []).filter((lesson) => lesson.id !== lessonId),
      },
    }));
  };

  // ---------- Projects ----------

  const saveProject = (input) => {
    mutate((previous) => {
      const now = nowIso();
      if (input.id) {
        return {
          projects: previous.projects.map((project) =>
            project.id === input.id
              ? {
                  ...project,
                  title: input.title,
                  note: input.note || '',
                  link: input.link || '',
                  status: input.status,
                  updatedAt: now,
                }
              : project,
          ),
        };
      }

      const project = {
        id: newId('project'),
        title: input.title,
        note: input.note || '',
        link: input.link || '',
        status: input.status || 'Idee',
        createdAt: now,
        updatedAt: now,
        source: 'local',
        externalId: null,
      };
      return { projects: [...previous.projects, project] };
    });
  };

  const deleteProject = (projectId) => {
    mutate((previous) => {
      const project = previous.projects.find((item) => item.id === projectId);
      const now = nowIso();
      return {
        projects: previous.projects.filter((item) => item.id !== projectId),
        // Keep the tasks, but unlink them and keep the project name as subject.
        tasks: previous.tasks.map((task) =>
          task.projectId === projectId
            ? {
                ...task,
                projectId: null,
                subject: project?.title || task.subject,
                updatedAt: now,
              }
            : task,
        ),
      };
    });
  };

  const addProjectTask = (projectId, title) => {
    addTask({ title, projectId, dueDate: selectedDate, priority: 'normal' });
  };

  // ---------- AI suggestions (after the editable preview was confirmed) ----------

  const addAiTasks = (rows) => {
    const list = Array.isArray(rows) ? rows : [];
    const now = nowIso();
    const tasks = [];
    for (const row of list) {
      const title = String(row?.title || '').trim().slice(0, 120);
      if (!title) continue;
      const subjectInput = String(row?.subject || '').trim().slice(0, 60);
      const project = subjectInput
        ? state.projects.find((item) => item.title.toLowerCase() === subjectInput.toLowerCase()) ||
          null
        : null;
      const due = /^\d{4}-\d{2}-\d{2}$/.test(row?.dueDate || '') ? row.dueDate : selectedDate;
      tasks.push({
        id: newId('task'),
        title,
        subject: project ? project.title : subjectInput,
        projectId: project ? project.id : null,
        dueDate: due,
        priority: ['high', 'medium', 'normal'].includes(row?.priority) ? row.priority : 'normal',
        repeat: 'none',
        done: false,
        completedAt: null,
        createdAt: now,
        updatedAt: now,
        source: 'local',
        externalId: null,
      });
    }
    if (!tasks.length) return 0;
    mutate((previous) => ({ tasks: [...tasks, ...previous.tasks] }));
    return tasks.length;
  };

  const addAiProject = (input) => {
    const title = String(input?.title || '').trim().slice(0, 70);
    if (!title) return 0;
    const now = nowIso();
    const project = {
      id: newId('project'),
      title,
      note: String(input?.note || '').trim().slice(0, 280),
      link: '',
      status: 'Idee',
      createdAt: now,
      updatedAt: now,
      source: 'local',
      externalId: null,
    };
    const steps = [];
    for (const step of Array.isArray(input?.steps) ? input.steps : []) {
      const stepTitle = String(step?.title || '').trim().slice(0, 120);
      if (!stepTitle) continue;
      const due = /^\d{4}-\d{2}-\d{2}$/.test(step?.dueDate || '') ? step.dueDate : selectedDate;
      steps.push({
        id: newId('task'),
        title: stepTitle,
        subject: title,
        projectId: project.id,
        dueDate: due,
        priority: ['high', 'medium', 'normal'].includes(step?.priority) ? step.priority : 'normal',
        repeat: 'none',
        done: false,
        completedAt: null,
        createdAt: now,
        updatedAt: now,
        source: 'local',
        externalId: null,
      });
    }
    mutate((previous) => ({
      projects: [...previous.projects, project],
      tasks: [...steps, ...previous.tasks],
    }));
    return steps.length;
  };

  const requestDeleteProject = (project) => {
    setConfirm({
      title: 'Projekt löschen?',
      message: `„${project.title}“ wird gelöscht. Verknüpfte Aufgaben bleiben erhalten und sind danach keinem Projekt mehr zugeordnet.`,
      confirmLabel: 'Projekt löschen',
      onConfirm: () => deleteProject(project.id),
    });
  };

  // ---------- Sample data & install ----------

  const requestClearSample = () => {
    setConfirm({
      title: 'Beispieldaten löschen?',
      message:
        'Alle Beispiel-Aufgaben, Stundenplan-Einträge, Projekte, Termine, Prioritäten, Tagesabschlüsse, Lerninhalte (Fächer, Arbeiten, Materialien, Lernzettel, Karteikarten) und Trading-Daten (Trades, Notizen) werden gelöscht. Danach startet Tagesklar leer. Ein gespeicherter Kraken-Schlüssel auf dem Server bleibt bestehen und kann im Trading-Bereich getrennt werden.',
      confirmLabel: 'Beispieldaten löschen',
      onConfirm: () => {
        const fileIds = new Set(
          (state.learning?.materials || []).map((material) => material.fileId).filter(Boolean),
        );
        setState((previous) => clearAllContent(previous));
        // Files live on the local server; remove them with the learning data.
        if (fileIds.size) {
          import('./lib/learnApi.js')
            .then(({ learnApi }) => {
              for (const fileId of fileIds) learnApi.deleteFile(fileId).catch(() => {});
            })
            .catch(() => {});
        }
      },
    });
  };

  const handleConfirm = () => {
    if (confirm?.onConfirm) confirm.onConfirm();
    setConfirm(null);
  };

  const installApp = async () => {
    if (!installPrompt) return;
    try {
      await installPrompt.prompt();
      await installPrompt.userChoice;
    } catch {
      // The browser can reject the prompt if it was already shown.
    }
    setInstallPrompt(null);
  };

  // ---------- Derived progress for the header ----------

  if (!state.meta.onboardingDone) {
    return (
      <>
        <LiquidBackdrop design={design} />
        <Suspense
          fallback={
            <div className="view-loading setup-loading" role="status">
              Tagesklar wird vorbereitet …
            </div>
          }
        >
          <SetupWizard
            initialName={state.meta.ownerName || ''}
            remindersEnabled={reminders.enabled}
            today={today}
            onFinish={finishSetup}
          />
        </Suspense>
      </>
    );
  }

  const dayTasks = state.tasks.filter((task) => task.dueDate === selectedDate);
  const dayDone = dayTasks.filter((task) => task.done).length;
  const progress = {
    done: dayDone,
    total: dayTasks.length,
    pct: dayTasks.length ? Math.round((dayDone / dayTasks.length) * 100) : 0,
  };

  const viewTitle =
    view === 'weekly'
      ? 'Wochenübersicht'
      : NAV_ITEMS.find((item) => item.id === view)?.label || 'Heute';
  const viewHint = VIEW_HINTS[view] || '';

  return (
    <>
      <a className="skip-link" href="#main">
        Zum Inhalt springen
      </a>

      <LiquidBackdrop design={design} />

      <div className="app">
        <Rail
          view={view}
          onNavigate={navigate}
          canInstall={Boolean(installPrompt)}
          onInstall={installApp}
        />

        <div
          className="workspace"
          onTouchStart={handleWorkspaceTouchStart}
          onTouchEnd={handleWorkspaceTouchEnd}
          onTouchCancel={handleWorkspaceTouchCancel}
        >
          <Topbar
            viewTitle={viewTitle}
            viewHint={viewHint}
            selectedDate={selectedDate}
            today={today}
            onSelectDate={setSelectedDate}
            progress={progress}
            showCalendar={
              view !== 'settings' && view !== 'learn' && view !== 'trading' && view !== 'weekly'
            }
          />

          <main className="main" id="main" tabIndex={-1}>
            {restoreNotice ? (
              <div className="notice-banner notice-banner--ok" role="status" aria-live="polite">
                <CheckCircle2 size={18} aria-hidden="true" />
                <div>
                  <strong>Sicherung wiederhergestellt.</strong>
                  <p>
                    Deine Daten, Einstellungen und Erinnerungen wurden aus der Datei geladen.
                  </p>
                </div>
                <button
                  type="button"
                  className="icon-btn icon-btn--quiet notice-banner__close"
                  onClick={() => setRestoreNotice(false)}
                  aria-label="Hinweis schließen"
                  title="Schließen"
                >
                  <X size={15} />
                </button>
              </div>
            ) : null}
            {!online ? (
              <div className="offline-banner" role="status" aria-live="polite">
                <WifiOff size={18} aria-hidden="true" />
                <div>
                  <strong>Du bist offline.</strong>
                  <p>
                    {pickText(
                      'Tagesklar läuft mit den zuletzt gespeicherten Daten weiter. Deine Eingaben bleiben in diesem Browser.',
                      'Tagesklar läuft mit den zuletzt gespeicherten Daten weiter. Kalender-, WebUntis- und Kraken-Abgleich gehen erst wieder, wenn du online bist.',
                    )}
                  </p>
                </div>
              </div>
            ) : null}

            {showBackupReminder ? (
              <div className="notice-banner notice-banner--backup" role="status">
                <ArchiveRestore size={18} aria-hidden="true" />
                <div>
                  <strong>{backupInfo.label}.</strong>
                  <p>
                    {backupInfo.reminder} Eine Sicherungsdatei reicht – ohne Server und ohne
                    Konto.
                  </p>
                </div>
                <button
                  type="button"
                  className="btn btn--soft btn--sm notice-banner__action"
                  onClick={openBackup}
                >
                  Zur Sicherung
                </button>
              </div>
            ) : null}

            {!storageOk ? (
              <div className="alert-banner" role="alert">
                <TriangleAlert size={17} aria-hidden="true" />
                Speichern im Browser ist nicht möglich – der Speicher ist voll oder gesperrt. Deine
                Änderungen gehen beim Neuladen verloren; lade vorher eine Sicherung herunter.
              </div>
            ) : null}

            {state.meta.sampleData && view !== 'settings' ? (
              <div className="demo-banner">
                <span className="demo-banner__icon" aria-hidden="true">
                  <Sparkles size={16} />
                </span>
                <p>
                  <strong>Beispielinhalte aktiv.</strong> Du kannst alles bearbeiten oder in den
                  Einstellungen löschen.
                </p>
                <button
                  type="button"
                  className="btn btn--soft btn--sm"
                  onClick={() => navigate('settings')}
                >
                  Verwalten
                </button>
              </div>
            ) : null}

            <Suspense fallback={<ViewLoading />}>
            {view === 'today' ? (
              <TodayView
                state={state}
                selectedDate={selectedDate}
                today={today}
                onSetPriority={setPriority}
                onToggleTask={toggleTask}
                onDeleteTask={deleteTask}
                onAddEvent={addEvent}
                onDeleteEvent={deleteEvent}
                onSaveDayClosure={saveDayClosure}
                onNavigate={navigate}
              />
            ) : null}

            {view === 'weekly' ? (
              <WeeklyView state={state} today={today} onNavigate={navigate} />
            ) : null}

            {view === 'timetable' ? (
              <Timetable
                state={state}
                selectedDate={selectedDate}
                onSaveLesson={saveLesson}
                onDeleteLesson={deleteLesson}
              />
            ) : null}

            {view === 'tasks' ? (
              <TasksView
                state={state}
                selectedDate={selectedDate}
                today={today}
                onAddTask={addTask}
                onToggleTask={toggleTask}
                onDeleteTask={deleteTask}
              />
            ) : null}

            {view === 'projects' ? (
              <ProjectsView
                state={state}
                today={today}
                onSaveProject={saveProject}
                onRequestDeleteProject={requestDeleteProject}
                onToggleTask={toggleTask}
                onAddProjectTask={addProjectTask}
                onNavigate={navigate}
              />
            ) : null}

            {view === 'learn' ? (
              <LearnView
                state={state}
                today={today}
                mutate={mutate}
                requestConfirm={setConfirm}
                onNavigate={navigate}
                tab={learnTab}
                onTabChange={setLearnTab}
                online={online}
              />
            ) : null}

            {view === 'trading' ? (
              <TradingView
                state={state}
                today={today}
                mutate={mutate}
                requestConfirm={setConfirm}
              />
            ) : null}

            {view === 'sources' ? (
              <SourcesView
                sources={sources}
                state={state}
                requestConfirm={setConfirm}
                canInstall={Boolean(installPrompt)}
                installed={installed}
                onInstall={installApp}
              />
            ) : null}

            {view === 'settings' ? (
              <SettingsView
                design={design}
                onChangeDesign={setDesign}
                reminders={reminders}
                onChangeReminders={setReminders}
                sampleActive={state.meta.sampleData}
                onRequestClearSample={requestClearSample}
                onNavigate={navigate}
                onChangeName={changeOwnerName}
                state={state}
                onImportTasks={addAiTasks}
                onImportProject={addAiProject}
                canInstall={Boolean(installPrompt)}
                installed={installed}
                onInstall={installApp}
                requestConfirm={setConfirm}
                backupStatus={backupStatus}
                onBackupStatusChange={setBackupStatus}
                onMergeSync={mergeDeviceSync}
              />
            ) : null}
            </Suspense>
          </main>
        </div>

        <BottomNav view={view} onNavigate={navigate} />
      </div>

      <ReminderToast reminders={activeReminders} onDismiss={dismissReminder} />

      {confirm ? (
        <ConfirmDialog
          title={confirm.title}
          message={confirm.message}
          confirmLabel={confirm.confirmLabel}
          onConfirm={handleConfirm}
          onCancel={() => setConfirm(null)}
        />
      ) : null}
    </>
  );
}
