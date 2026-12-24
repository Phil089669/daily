import { Suspense, useEffect, useMemo, useRef, useState } from 'react';
import BottomNav from './BottomNav.jsx';
import Topbar from '../../src/components/Topbar.jsx';
import ViewLoading from '../../src/components/ViewLoading.jsx';
import useMobileViewport from '../../src/hooks/useMobileViewport.js';
import { loadState, saveState } from './app/publicStore.js';
import { useReminders } from '../../src/hooks/useReminders.js';
import { backupStatusInfo, hasBackupWorthyData, loadBackupStatus } from '../../src/lib/backupStatus.js';
import { DAY_KEYS, todayKey } from '../../src/lib/dates.js';
import { normalizeRepeat } from '../../src/lib/format.js';
import { normalizeFirstName } from '../../src/lib/setup.js';
import { toggleTaskOccurrence } from '../../src/lib/tasks.js';
import { IS_PUBLIC_APP, STORAGE_KEYS } from '../../src/lib/appVariant.js';
import { normalizeAiQuota } from '../../src/lib/aiPlans.js';
import {
  INPUT_CLEANED_STORAGE_KEY,
  announceInputCleaned,
  cleanAndNotify,
  cleanDeepStrings,
  subscribeInputCleaned,
} from '../../src/lib/cleanInput.js';
import { VIEW_HINTS } from './navigation.js';
import { normalizePublicProfileFields, withPublicProfile } from './publicSetup.js';
import {
  hasLearningModules,
  hasSchoolContent,
  moveModule,
  normalizeModules,
  normalizeRole,
  resolveNavigation,
  resolvePublicAccess,
  rolePreset,
  toggleModule,
} from './modules.js';
import { buildNavItems, moduleTitle } from './moduleUi.jsx';
import { isStudyPlanTask } from './app/studyPlanFlags.js';
import { whenIdle } from './app/idle.js';
import { legalHref } from './legal.js';
import { paymentPreviewAvailable } from './payment.js';

import IntroSlides from './IntroSlides.jsx';
import { useSettingsPrefetch } from './app/hooks.js';
import { finishIntroMeta, introDue, rememberIntroSeen } from './app/onboarding.js';
import { cleanIntroProfileName } from './app/introProfile.js';
import { newId } from './app/ids.js';
import { useTaskUndo } from './app/useTaskUndo.js';
import AppNotices from './app/AppNotices.jsx';
import DemoBanner from './DemoBanner.jsx';
import { isDemoMode } from './demoMode.js';
import { useDemoExit } from './useDemoExit.js';
import AppViews from './app/AppViews.jsx';
import AppOverlays from './app/AppOverlays.jsx';
import { useAiQuotaActions } from './app/useAiQuotaActions.js';
import { useAutoBackup } from './app/useAutoBackup.js';
import { useLearningActions } from './app/useLearningActions.js';

const nowIso = () => new Date().toISOString();
const DEMO_MODE = isDemoMode();

function readShareCodeFromLocation() {
  try {
    const code = new URLSearchParams(window.location.search).get('material');
    return typeof code === 'string' ? code.slice(0, 80000) : '';
  } catch {
    return '';
  }
}


export default function App() {
  useMobileViewport();
  const [state, setState] = useState(() => {
    const loaded = withPublicProfile(loadState());
    return IS_PUBLIC_APP ? { ...loaded, aiQuota: normalizeAiQuota(loaded.aiQuota) } : loaded;
  });
  const initialAccess = resolvePublicAccess(state.meta);
  const sharedTasks = useMemo(
    () => (IS_PUBLIC_APP ? state.tasks.filter((task) => !isStudyPlanTask(task)) : state.tasks),
    [state.tasks],
  );
  const sharedState = useMemo(
    () => (sharedTasks === state.tasks ? state : { ...state, tasks: sharedTasks }),
    [state, sharedTasks],
  );
  const { reminders, setReminders, activeReminders, dismissReminder } = useReminders({
    events: state.events,
    tasks: sharedTasks,
    learning: hasLearningModules(initialAccess.modules) ? state.learning : null,
  });
  const [view, setView] = useState('today');
  const [navDir, setNavDir] = useState('next');
  const [showIntro, setShowIntro] = useState(() => introDue(state.meta));
  const [calendarImportOpen, setCalendarImportOpen] = useState(false);
  const [searchOpen, setSearchOpen] = useState(false);
  const [learnTab, setLearnTab] = useState('subjects');
  const [examOpen, setExamOpen] = useState(false);
  const [examInitialSubjectId, setExamInitialSubjectId] = useState('');
  const [studyPlanOpen, setStudyPlanOpen] = useState(false);
  const [planPractice, setPlanPractice] = useState(null);
  const [readinessCards, setReadinessCards] = useState(null);
  const [readinessHandoff, setReadinessHandoff] = useState(null);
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
  const demoExit = useDemoExit();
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
  const { autoBackup, setAutoBackup, autoBackupDeleting, requestDeleteOldAutoBackups } =
    useAutoBackup({ state, setConfirm });
  const [paymentPreview] = useState(() => {
    const previewFlag =
      import.meta.env.DEV === true || import.meta.env.VITE_PAYMENT_PREVIEW === '1';
    return IS_PUBLIC_APP && paymentPreviewAvailable(previewFlag, window.location.search);
  });
  const [inputNotice, setInputNotice] = useState(() => {
    try {
      if (sessionStorage.getItem(INPUT_CLEANED_STORAGE_KEY) === '1') {
        sessionStorage.removeItem(INPUT_CLEANED_STORAGE_KEY);
        return true;
      }
    } catch {
      // Session storage may be blocked; no reload notice then.
    }
    return false;
  });
  const [shareImportCode, setShareImportCode] = useState(() => readShareCodeFromLocation());
  const gestureRef = useRef(null);

  const today = todayKey();
  const { role: activeRole, modules: selectedModules } = resolvePublicAccess(state.meta);
  const selectedModulesKey = selectedModules.join('|');
  const navItems = buildNavItems(selectedModules);
  const viewOrder = navItems.map((item) => item.id);
  const learningEnabled = hasLearningModules(selectedModules);
  const timetableEnabled = selectedModules.includes('timetable');
  const schoolTermsEnabled = hasSchoolContent(selectedModules);
  const closureEnabled = selectedModules.includes('closure');
  const weeklyEnabled = selectedModules.includes('weekly');
  const tasksEnabled = selectedModules.includes('tasks');
  const projectsEnabled = selectedModules.includes('projects');
  const focusEnabled = selectedModules.includes('focus');
  const trainerEnabled = selectedModules.includes('trainer');
  const weeklyEmptyAction = tasksEnabled
    ? { view: 'tasks', label: 'Aufgaben öffnen' }
    : focusEnabled
      ? { view: 'focus', label: 'Fokus starten' }
      : closureEnabled
        ? { view: 'closure', label: 'Tag abschließen' }
        : learningEnabled
          ? { view: 'learn', label: 'Zum Lernen' }
          : { view: 'settings', label: 'Bereiche einrichten' };

  useSettingsPrefetch(!showIntro);

  useEffect(() => {
    setStorageOk(saveState(state));
  }, [state]);

  useEffect(() => {
    const unsubscribe = subscribeInputCleaned(() => setInputNotice(true));
    return unsubscribe;
  }, []);

  useEffect(() => {
    if (!inputNotice) return undefined;
    const timer = window.setTimeout(() => setInputNotice(false), 6500);
    return () => window.clearTimeout(timer);
  }, [inputNotice]);

  useEffect(() => {
    if (view !== 'settings' && view !== 'plans' && !selectedModules.includes(view)) {
      setView('today');
      window.scrollTo({ top: 0, behavior: 'auto' });
    }
  }, [selectedModulesKey, view]);

  useEffect(() => {
    // Dayclear has one coherent silver look; dark/light comes from the stored
    // appearance preference (already applied before React starts).
    const root = document.documentElement;
    root.dataset.design = 'dayclear';
    root.dataset.family = 'glass';
    try {
      performance.mark?.('dayclear:ready');
    } catch {
      // Performance marks are optional.
    }
  }, []);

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
      const rawChanges = (typeof updater === 'function' ? updater(previous) : updater) || {};
      // Public Dayclear: hidden/control characters never get saved.
      const cleaned = cleanDeepStrings(rawChanges);
      if (cleaned.removed > 0) {
        queueMicrotask(() => announceInputCleaned());
      }
      const changes = cleaned.value || {};
      const { meta: metaChanges, ...rest } = changes;
      return {
        ...previous,
        ...rest,
        meta: { ...previous.meta, ...(metaChanges || {}), updatedAt: nowIso() },
        sync: { ...previous.sync, revision: (previous.sync?.revision || 0) + 1 },
      };
    });
  };

  const { undoNotice, deleteTask, undoDelete, dismissUndo } = useTaskUndo({
    tasks: state.tasks,
    mutate,
  });

  // Weak results can appear at any time (trainer, quiz, mock exam, exam mode).
  // Rebuild future plan units automatically, keeping completed units and never
  // planning the same slot twice. At the same time keep one safe-share value
  // per day and subject for the rings, curve and weekly summary.
  useEffect(() => {
    if (!IS_PUBLIC_APP || !hasLearningModules(selectedModules) || showIntro) return undefined;
    let cancelled = false;
    const cancelIdle = whenIdle(async () => {
      const [{ reconcileStudyPlans }, { recordTopicHistory }] = await Promise.all([
        import('./studyPlan.js'),
        import('./topicHistory.js'),
      ]);
      if (cancelled) return;
      setState((previous) => {
        const result = reconcileStudyPlans(previous, today);
        const learning = recordTopicHistory(result.learning, today);
        const historyChanged = learning !== result.learning;
        if (!result.changed && !historyChanged) return previous;
        return {
          ...previous,
          learning,
          tasks: result.tasks,
          meta: { ...previous.meta, updatedAt: nowIso() },
          sync: { ...previous.sync, revision: (previous.sync?.revision || 0) + 1 },
        };
      });
    }, { timeout: 5000, fallbackDelay: 2200 });
    return () => {
      cancelled = true;
      cancelIdle();
    };
    // selectedModulesKey covers module changes; today covers a new calendar day;
    // timetable and WebUntis lessons rebuild the plan when the timetable changes.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [state.learning, state.timetable, state.schoolLessons, today, selectedModulesKey, showIntro]);

  const { quota, runAiAction, reserveAiAction, releaseAiAction, runReservedAiAction } =
    useAiQuotaActions(state, setState, mutate);

  const backupInfo = backupStatusInfo(backupStatus, new Date());
  const showBackupReminder =
    !DEMO_MODE &&
    view === 'today' &&
    backupInfo.due &&
    hasBackupWorthyData(state);

  const navigate = (requestedView, tab) => {
    // Public study plan: the existing "Zum Lernplan" entry points and the
    // "Lernplan" tab all open the calm 3-step plan view instead of the old form.
    const wantsStudyPlan =
      IS_PUBLIC_APP && requestedView === 'learn' && tab === 'plan' && learningEnabled;
    if (wantsStudyPlan) {
      const planView =
        ['trainer', 'learn', 'cards', 'quiz'].find((id) => selectedModules.includes(id)) || '';
      if (!planView) return;
      setExamOpen(false);
      setExamInitialSubjectId('');
      setPlanPractice(null);
      setReadinessCards(null);
      setReadinessHandoff(null);
      setStudyPlanOpen(true);
      setLearnTab('plan');
      const currentIndex = viewOrder.indexOf(view);
      const nextIndex = viewOrder.indexOf(planView);
      if (planView !== view) setNavDir(nextIndex >= currentIndex ? 'next' : 'prev');
      setView(planView);
      window.scrollTo({ top: 0, behavior: 'auto' });
      return;
    }
    const target = resolveNavigation(selectedModules, requestedView, tab);
    if (!target) return;
    const nextView = target.view;
    const nextTab = target.tab;
    if (nextView !== 'settings' && nextView !== 'plans' && !viewOrder.includes(nextView)) return;
    setExamOpen(false);
    setExamInitialSubjectId('');
    setStudyPlanOpen(false);
    setPlanPractice(null);
    setReadinessCards(null);
    setReadinessHandoff(null);
    if (nextView === 'learn' || nextView === 'trainer' || nextView === 'cards' || nextView === 'quiz') {
      setLearnTab(nextTab || (nextView === 'learn' ? 'subjects' : nextView));
    }
    const currentIndex = viewOrder.indexOf(view);
    const nextIndex = viewOrder.indexOf(nextView);
    if (nextView !== view) {
      setNavDir(nextIndex >= currentIndex ? 'next' : 'prev');
    }
    setView(nextView);
    window.scrollTo({ top: 0, behavior: 'auto' });
  };

  const {
    openExamForPlan,
    openExamMode,
    completePracticeTask,
    assessPracticeTask,
    openReadinessPractice,
    openReadinessCards,
    openReadinessMock,
    rateReadinessCard,
    skipTodayForPlans,
  } = useLearningActions({
    state,
    mutate,
    navigate,
    today,
    selectedModules,
    setConfirm,
    setPlanPractice,
    setReadinessCards,
    setReadinessHandoff,
    setExamOpen,
    setExamInitialSubjectId,
    setStudyPlanOpen,
  });

  // Starts the card round for the Abschlussprüfung mode with the cards that
  // are currently due for the exam subject, without inventing extra cards.
  const openFinalExamCards = (cards, subjectName = '') => {
    if (!Array.isArray(cards) || cards.length === 0) return;
    setStudyPlanOpen(false);
    setExamOpen(false);
    setExamInitialSubjectId('');
    setPlanPractice(null);
    setReadinessHandoff(null);
    setReadinessCards({ cards, subjectName: subjectName || 'Fach', topic: '' });
  };

  useEffect(() => {
    if (typeof window === 'undefined') return undefined;
    const handleShortcut = (event) => {
      if (event.defaultPrevented || event.isComposing || event.repeat) return;
      if (document.querySelector('dialog[open]')) return;
      const desktop = window.matchMedia?.('(min-width: 960px)').matches;
      if (!desktop) return;
      const target = event.target;
      if (
        target &&
        typeof target.closest === 'function' &&
        target.closest('input, textarea, select, [contenteditable="true"], [role="textbox"]')
      ) {
        return;
      }
      const key = String(event.key || '').toLowerCase();
      const modifier = event.ctrlKey || event.metaKey;
      if (modifier && !event.altKey && key === 'k') {
        event.preventDefault();
        setSearchOpen(true);
        return;
      }
      if (modifier || event.altKey) return;
      if (key === '/') {
        event.preventDefault();
        setSearchOpen(true);
        return;
      }
      if (key === 'n') {
        event.preventDefault();
        setSearchOpen(false);
        navigate('tasks');
        let attempts = 0;
        const openTaskForm = () => {
          const toggle = document.querySelector('[data-task-add-toggle]');
          if (toggle) {
            if (toggle.getAttribute('aria-expanded') !== 'true') toggle.click();
            window.setTimeout(() => {
              const title = document.getElementById('task-title');
              if (title && typeof title.focus === 'function') title.focus();
            }, 40);
            return;
          }
          attempts += 1;
          if (attempts < 80) window.setTimeout(openTaskForm, 50);
        };
        window.setTimeout(openTaskForm, 80);
      }
    };
    window.addEventListener('keydown', handleShortcut);
    return () => window.removeEventListener('keydown', handleShortcut);
  }, [navigate]);


  const clearShareParam = () => {
    try {
      const url = new URL(window.location.href);
      if (!url.searchParams.has('material')) return;
      url.searchParams.delete('material');
      window.history.replaceState({}, '', `${url.pathname}${url.search}${url.hash}`);
    } catch {
      // URL cleanup is optional; the import still works.
    }
  };

  const closeShareImport = () => {
    clearShareParam();
    setShareImportCode('');
  };

  const handleShareImported = () => {
    clearShareParam();
    setShareImportCode('');
    setLearnTab('library');
    const target = resolveNavigation(selectedModules, 'learn', 'library');
    if (target) navigate(target.view, target.tab);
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
    const index = viewOrder.indexOf(view);
    const nextId = viewOrder[index + (dx < 0 ? 1 : -1)];
    if (nextId) navigate(nextId);
  };

  const handleWorkspaceTouchCancel = () => {
    gestureRef.current = null;
  };

  const finishIntro = () => {
    mutate((previous) => ({ meta: finishIntroMeta(previous.meta) }));
    rememberIntroSeen();
    setShowIntro(false);
    window.requestAnimationFrame(() => {
      document.getElementById('main')?.focus({ preventScroll: true });
    });
  };

  const saveIntroProfile = ({ name = '', grade = '' } = {}) => {
    mutate((previous) => ({ meta: { ...previous.meta, ...normalizePublicProfileFields({ ...previous.meta, grade }), ownerName: cleanIntroProfileName(name) } }));
  };

  const openCalendarFromIntro = () => {
    finishIntro();
    if (!selectedModules.includes('calendar')) {
      mutate((previous) => ({
        meta: {
          ...previous.meta,
          modules: normalizeModules([...(previous.meta.modules || selectedModules), 'calendar']),
        },
      }));
    }
    setCalendarImportOpen(true);
    setView('calendar');
    window.scrollTo({ top: 0, behavior: 'auto' });
  };

  const changeOwnerName = (name) => {
    const cleanName = cleanAndNotify(name, { singleLine: true, maxLength: 40 }).trim();
    mutate((previous) => ({ meta: { ...previous.meta, ownerName: normalizeFirstName(cleanName) } }));
  };

  const changeProfile = (patch) => {
    mutate((previous) => ({
      meta: {
        ...previous.meta,
        ...normalizePublicProfileFields({ ...previous.meta, ...patch }),
      },
    }));
  };

  const changeRole = (nextRole) => {
    mutate((previous) => ({
      meta: { ...previous.meta, role: normalizeRole(nextRole) },
    }));
  };

  const changeModules = (nextModules) => {
    mutate((previous) => {
      const current = normalizeModules(previous.meta.modules);
      const next = normalizeModules(
        typeof nextModules === 'function' ? nextModules(current) : nextModules,
      );
      if (next.join('|') === current.join('|')) return {};
      return { meta: { ...previous.meta, modules: next, finalExamChoice: true, mistakeBookChoice: true } };
    });
  };

  const applyRolePreset = () => {
    changeModules(rolePreset(activeRole));
  };

  const toggleModuleFromSettings = (id) => {
    changeModules((current) => toggleModule(current, id));
  };

  const moveModuleFromSettings = (id, direction) => {
    changeModules((current) => moveModule(current, id, direction));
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
    const cleanTitle = cleanAndNotify(title || '', { singleLine: true, maxLength: 120 }).trim();
    if (!cleanTitle) return;
    const cleanSubject = cleanAndNotify(subject || '', { singleLine: true, maxLength: 60 }).trim();

    mutate((previous) => {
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

  const addFirstTask = (title) => {
    addTask({ title, dueDate: selectedDate, priority: 'normal' });
    finishIntro();
  };

  const saveDayClosure = (date, draft) => {
    const now = nowIso();
    import('../../src/lib/weekly.js').then(({ buildDayClosure }) => {
      mutate((previous) => {
        const entry = buildDayClosure(draft, { now, previous: previous.dayClosures?.[date] || null });
        return entry ? { dayClosures: { ...(previous.dayClosures || {}), [date]: entry } } : {};
      });
    }).catch(() => {});
  };

  // ---------- Appointments ----------

  const addEvent = ({ title, date, start, end, note = '' }) => {
    const cleanTitle = cleanAndNotify(title || '', { singleLine: true, maxLength: 120 }).trim();
    const cleanNote = cleanAndNotify(note || '', { maxLength: 1000 }).trim(); if (!cleanTitle || !date || !start) return;

    mutate((previous) => {
      const now = nowIso();
      const event = {
        id: newId('event'),
        title: cleanTitle,
        date,
        start,
        end: end || '',
        note: cleanNote,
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
    const cleanSubject = cleanAndNotify(input.subject || '', { singleLine: true, maxLength: 40 }).trim();
    const cleanRoom = cleanAndNotify(input.room || '', { singleLine: true, maxLength: 20 }).trim(); if (!cleanSubject) return;
    mutate((previous) => {
      const now = nowIso();
      const fields = {
        subject: cleanSubject,
        room: cleanRoom,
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

  // Confirmed timetable photo rows; nothing is saved before this call.
  const importTimetable = (rows, mode = 'add') =>
    import('../../src/lib/photoImport.js').then(({ applyTimetableRows }) => {
      const outcome = applyTimetableRows(state, rows, { mode, makeId: newId, now: nowIso() });
      if (outcome.error) return outcome;
      mutate({ timetable: outcome.timetable, timetableWeeks: outcome.timetableWeeks });
      return outcome;
    });

  const deleteTimetableWeek = (lessonId) => {
    mutate((previous) => ({
      timetableWeeks: (previous.timetableWeeks || []).filter((item) => item.id !== lessonId),
    }));
  };

  // Confirmed ICS preview plan; only chosen, non-duplicate entries are saved.
  const applyIcsImport = async (plan, selection) => {
    const { mergeIcsPlan } = await import('./icsImport.js');
    const outcome = mergeIcsPlan(state, plan, selection, nowIso());
    mutate(outcome.changes);
    return outcome;
  };

  // ---------- Projects ----------

  const saveProject = (input) => {
    const cleanProjectTitle = cleanAndNotify(input.title || '', { singleLine: true, maxLength: 70 }).trim();
    const cleanProjectNote = cleanAndNotify(input.note || '', { maxLength: 280 }).trim();
    if (!cleanProjectTitle) return;
    mutate((previous) => {
      const now = nowIso();
      if (input.id) {
        return {
          projects: previous.projects.map((project) =>
            project.id === input.id
              ? {
                  ...project,
                  title: cleanProjectTitle,
                  note: cleanProjectNote,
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
        title: cleanProjectTitle,
        note: cleanProjectNote,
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
      const title = cleanAndNotify(row?.title || '', { singleLine: true, maxLength: 120 }).trim();
      if (!title) continue;
      const subjectInput = cleanAndNotify(row?.subject || '', { singleLine: true, maxLength: 60 }).trim();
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
    const title = cleanAndNotify(input?.title || '', { singleLine: true, maxLength: 70 }).trim(); if (!title) return 0;
    const now = nowIso();
    const project = {
      id: newId('project'),
      title,
      note: cleanAndNotify(input?.note || '', { maxLength: 280 }).trim(),
      link: '',
      status: 'Idee',
      createdAt: now,
      updatedAt: now,
      source: 'local',
      externalId: null,
    };
    const steps = [];
    for (const step of Array.isArray(input?.steps) ? input.steps : []) {
      const stepTitle = cleanAndNotify(step?.title || '', { singleLine: true, maxLength: 120 }).trim();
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

  if (showIntro) {
    return (
      <div className="dc-setup-root">
        <Suspense
          fallback={
            <div className="view-loading setup-loading" role="status">
              Einführung wird geladen …
            </div>
          }
        >
          <IntroSlides
            onDone={finishIntro}
            onSaveProfile={saveIntroProfile}
            onOpenCalendar={openCalendarFromIntro}
            onAddFirstTask={addFirstTask}
            initialName={state.meta.ownerName || ''}
            initialGrade={state.meta.grade || ''}
            role={activeRole}
            modules={selectedModules}
          />
        </Suspense>
      </div>
    );
  }

  const dayTasks = sharedState.tasks.filter((task) => task.dueDate === selectedDate);
  const dayDone = dayTasks.filter((task) => task.done).length;
  const progress = {
    done: dayDone,
    total: dayTasks.length,
    pct: dayTasks.length ? Math.round((dayDone / dayTasks.length) * 100) : 0,
  };

  const viewTitle = moduleTitle(view);
  const viewHint = VIEW_HINTS[view] || '';

  return (
    <>
      <a className="skip-link" href="#main">
        Zum Inhalt springen
      </a>

      <div className="app">
        {DEMO_MODE ? <DemoBanner onExit={demoExit.exit} exiting={demoExit.exiting} /> : null}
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
            showCalendar={view === 'today' || view === 'tasks' || view === 'timetable'}
            onOpenSearch={() => setSearchOpen(true)}
          />

          <main className="main" id="main" tabIndex={-1}>
            <div key={view} className={`dc-stage dc-stage--${navDir}`}>
            <AppNotices
              inputNotice={inputNotice}
              onDismissInputNotice={() => setInputNotice(false)}
              restoreNotice={restoreNotice}
              onDismissRestoreNotice={() => setRestoreNotice(false)}
              autoBackup={autoBackup}
              view={view}
              onDeleteOldBackups={requestDeleteOldAutoBackups}
              autoBackupDeleting={autoBackupDeleting}
              online={online}
              showBackupReminder={showBackupReminder}
              backupInfo={backupInfo}
              onOpenBackup={openBackup}
              storageOk={storageOk}
            />
            <Suspense fallback={<ViewLoading />}>
              <AppViews
                view={view}
                state={state}
                sharedState={sharedState}
                today={today}
                selectedDate={selectedDate}
                learningEnabled={learningEnabled}
                timetableEnabled={timetableEnabled}
                closureEnabled={closureEnabled}
                weeklyEnabled={weeklyEnabled}
                tasksEnabled={tasksEnabled}
                projectsEnabled={projectsEnabled}
                trainerEnabled={trainerEnabled}
                schoolTermsEnabled={schoolTermsEnabled}
                weeklyEmptyAction={weeklyEmptyAction}
                selectedModules={selectedModules}
                quota={quota}
                reminders={reminders}
                setReminders={setReminders}
                activeRole={activeRole}
                installPrompt={installPrompt}
                installed={installed}
                backupStatus={backupStatus}
                autoBackup={autoBackup}
                paymentPreview={paymentPreview}
                calendarImportOpen={calendarImportOpen}
                learnTab={learnTab}
                studyPlanOpen={studyPlanOpen}
                examOpen={examOpen}
                examInitialSubjectId={examInitialSubjectId}
                readinessHandoff={readinessHandoff}
                mutate={mutate}
                setConfirm={setConfirm}
                setPriority={setPriority}
                toggleTask={toggleTask}
                deleteTask={deleteTask}
                addEvent={addEvent}
                deleteEvent={deleteEvent}
                saveDayClosure={saveDayClosure}
                addTask={addTask}
                navigate={navigate}
                setPlanPractice={setPlanPractice}
                openExamForPlan={openExamForPlan}
                skipTodayForPlans={skipTodayForPlans}
                openReadinessPractice={openReadinessPractice}
                openReadinessCards={openReadinessCards}
                openFinalExamCards={openFinalExamCards}
                openReadinessMock={openReadinessMock}
                importTimetable={importTimetable}
                saveLesson={saveLesson}
                deleteLesson={deleteLesson}
                deleteTimetableWeek={deleteTimetableWeek}
                saveProject={saveProject}
                requestDeleteProject={requestDeleteProject}
                addProjectTask={addProjectTask}
                setExamOpen={setExamOpen}
                setExamInitialSubjectId={setExamInitialSubjectId}
                reserveAiAction={reserveAiAction}
                releaseAiAction={releaseAiAction}
                runReservedAiAction={runReservedAiAction}
                runAiAction={runAiAction}
                setReadinessHandoff={setReadinessHandoff}
                setLearnTab={setLearnTab}
                setStudyPlanOpen={setStudyPlanOpen}
                online={online}
                openExamMode={openExamMode}
                changeOwnerName={changeOwnerName}
                changeProfile={changeProfile}
                changeRole={changeRole}
                changeModules={changeModules}
                toggleModuleFromSettings={toggleModuleFromSettings}
                moveModuleFromSettings={moveModuleFromSettings}
                applyRolePreset={applyRolePreset}
                addAiTasks={addAiTasks}
                addAiProject={addAiProject}
                installApp={installApp}
                setBackupStatus={setBackupStatus}
                setAutoBackup={setAutoBackup}
                setCalendarImportOpen={setCalendarImportOpen}
                applyIcsImport={applyIcsImport}
              />
            </Suspense>
            </div>
            <footer className="app-footer">
              <nav aria-label="Rechtliches">
                <a className="app-footer__overview" href={legalHref('')}>
                  Rechtliches
                </a>
                <a href={legalHref('impressum')}>Impressum</a>
                <a href={legalHref('datenschutz')}>Datenschutz</a>
                <a href={legalHref('agb')}>AGB</a>
                <a href={legalHref('widerruf')}>Widerruf</a>
              </nav>
            </footer>
          </main>
        </div>

        <BottomNav view={view} onNavigate={navigate} items={navItems} />
      </div>

      <AppOverlays
        activeReminders={activeReminders}
        dismissReminder={dismissReminder}
        planPractice={planPractice}
        setPlanPractice={setPlanPractice}
        readinessCards={readinessCards}
        setReadinessCards={setReadinessCards}
        shareImportCode={shareImportCode}
        state={state}
        today={today}
        quota={quota}
        selectedModules={selectedModules}
        mutate={mutate}
        navigate={navigate}
        assessPracticeTask={assessPracticeTask}
        completePracticeTask={completePracticeTask}
        runAiAction={runAiAction}
        openReadinessPractice={openReadinessPractice}
        openReadinessCards={openReadinessCards}
        rateReadinessCard={rateReadinessCard}
        handleShareImported={handleShareImported}
        closeShareImport={closeShareImport}
        searchOpen={searchOpen}
        onCloseSearch={() => setSearchOpen(false)}
        confirm={confirm}
        handleConfirm={handleConfirm}
        setConfirm={setConfirm}
        undoNotice={undoNotice}
        onUndoDelete={undoDelete}
        onDismissUndo={dismissUndo}
      />
    </>
  );
}
