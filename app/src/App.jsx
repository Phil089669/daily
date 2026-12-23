import { lazy, Suspense, useEffect, useMemo, useRef, useState } from 'react';
import { ArchiveRestore, CheckCircle2, Sparkles, TriangleAlert, WifiOff, X } from 'lucide-react';
import BottomNav from './BottomNav.jsx';
import ConfirmDialog from '../../src/components/ConfirmDialog.jsx';
import ReminderToast from '../../src/components/ReminderToast.jsx';
import Topbar from '../../src/components/Topbar.jsx';
import ViewLoading from '../../src/components/ViewLoading.jsx';
import useMobileViewport from '../../src/hooks/useMobileViewport.js';
import { loadState, saveState } from '../../src/data/store.js';
import { useReminders } from '../../src/hooks/useReminders.js';
import {
  backupStatusInfo,
  hasBackupWorthyData,
  loadBackupStatus,
} from '../../src/lib/backupStatus.js';
import { DAY_KEYS, toDateKey, todayKey } from '../../src/lib/dates.js';
import { learnId, normalizeLearning } from '../../src/lib/learning.js';
import { normalizeRepeat } from '../../src/lib/format.js';
import { normalizeFirstName } from '../../src/lib/setup.js';
import { toggleTaskOccurrence } from '../../src/lib/tasks.js';
import { buildDayClosure } from '../../src/lib/weekly.js';
import { INTRO_STORAGE_KEY, IS_PUBLIC_APP, STORAGE_KEYS } from '../../src/lib/appVariant.js';
import { createAiQuotaQueue } from '../../src/lib/aiActionGate.js';
import { normalizeAiQuota, quotaSummary } from '../../src/lib/aiPlans.js';
import {
  INVISIBLE_INPUT_NOTICE,
  INPUT_CLEANED_STORAGE_KEY,
  announceInputCleaned,
  cleanDeepStrings,
  subscribeInputCleaned,
} from '../../src/lib/cleanInput.js';
import { SourceApiError } from '../../src/lib/sourcesApi.js';
import { VIEW_HINTS } from './navigation.js';
import {
  buildPublicSetupChanges,
  normalizePublicProfileFields,
  withPublicProfile,
} from './publicSetup.js';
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
import TodayPage from './TodayPage.jsx';
import {
  completeStudyPlanEntry,
  isStudyPlanTask,
  reconcileStudyPlans,
  setStudyPlanSkipDate,
} from './studyPlan.js';
import { readinessTopicKey } from './readiness.js';
import { recordTopicHistory } from './topicHistory.js';
import { applyTimetableRows } from '../../src/lib/photoImport.js';
import { legalHref } from './legal.js';
import {
  AUTO_BACKUP_DELETE_ERROR,
  AUTO_BACKUP_ERROR,
  autoBackupState,
  deleteOldAutoBackups,
  loadAutoBackupInfo,
  runDailyAutoBackup,
} from './autoBackup.js';
import { paymentPreviewAvailable } from './payment.js';

// Areas other than the home page load on first open, so the start stays small.
const IntroSlides = lazy(() => import('./IntroSlides.jsx'));
const ShareImportModal = lazy(() => import('../../src/components/learn/ShareImportModal.jsx'));
const PhotoTimetableButton = lazy(() => import('./PhotoTimetable.jsx'));
const PhotoExamButton = lazy(() => import('./PhotoExam.jsx'));
const PublicMaterialAddModal = lazy(() => import('./PublicMaterialAddModal.jsx'));
const StudyPlanPractice = lazy(() => import('./StudyPlanPractice.jsx'));
const SetupWizard = lazy(() => import('./PublicSetupWizard.jsx'));
const Timetable = lazy(() => import('../../src/views/Timetable.jsx'));
const TasksView = lazy(() => import('../../src/views/TasksView.jsx'));
const ProjectsView = lazy(() => import('../../src/views/ProjectsView.jsx'));
const LearnView = lazy(() => import('../../src/views/LearnView.jsx'));
const SettingsView = lazy(() => import('./PublicSettingsView.jsx'));
const ProView = lazy(() => import('./ProView.jsx'));
const WeeklyView = lazy(() => import('../../src/views/WeeklyView.jsx'));
const CalendarView = lazy(() => import('./CalendarView.jsx'));
const FocusView = lazy(() => import('./FocusView.jsx'));
const ClosureView = lazy(() => import('./ClosureView.jsx'));
const NotesView = lazy(() => import('./NotesView.jsx'));
const GradesView = lazy(() => import('./GradesView.jsx'));
const TopicsView = lazy(() => import('./TopicsView.jsx'));
const ExamMode = lazy(() => import('./ExamMode.jsx'));
const StudyPlanView = lazy(() => import('./StudyPlanView.jsx'));
const StudyReadinessCards = lazy(() => import('./StudyReadinessCards.jsx'));

const nowIso = () => new Date().toISOString();

function readShareCodeFromLocation() {
  try {
    const code = new URLSearchParams(window.location.search).get('material');
    return typeof code === 'string' ? code.slice(0, 80000) : '';
  } catch {
    return '';
  }
}

function readIntroSeen() {
  try {
    return window.localStorage.getItem(INTRO_STORAGE_KEY) === '1';
  } catch {
    return false;
  }
}

const newId = (prefix) =>
  `${prefix}-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`;

export default function App() {
  useMobileViewport();
  const [state, setState] = useState(() => {
    const loaded = withPublicProfile(loadState());
    return IS_PUBLIC_APP ? { ...loaded, aiQuota: normalizeAiQuota(loaded.aiQuota) } : loaded;
  });
  const quotaQueueRef = useRef(null);
  if (!quotaQueueRef.current) quotaQueueRef.current = createAiQuotaQueue(state.aiQuota);
  const [quotaTick, setQuotaTick] = useState(() => Date.now());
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
  const [showIntro, setShowIntro] = useState(
    () => state.meta.onboardingDone === true && state.meta.tourDone === false && !readIntroSeen(),
  );
  const [calendarImportOpen, setCalendarImportOpen] = useState(false);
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
  const [autoBackup, setAutoBackup] = useState(() => autoBackupState());
  const [autoBackupDeleting, setAutoBackupDeleting] = useState(false);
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
  const autoBackupRunningRef = useRef(false);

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

  useEffect(() => {
    setStorageOk(saveState(state));
  }, [state]);

  useEffect(() => {
    if (!IS_PUBLIC_APP || state.meta.onboardingDone !== true) return undefined;
    let cancelled = false;
    const run = async () => {
      if (autoBackupRunningRef.current) return;
      autoBackupRunningRef.current = true;
      try {
        const result = await runDailyAutoBackup({ storage: window.localStorage });
        if (cancelled) return;
        setAutoBackup(
          autoBackupState(
            result,
            result.status === 'failed' ? result.error || AUTO_BACKUP_ERROR : '',
          ),
        );
      } catch {
        if (!cancelled) {
          setAutoBackup((previous) => ({ ...previous, error: AUTO_BACKUP_ERROR }));
        }
      } finally {
        autoBackupRunningRef.current = false;
      }
    };
    void run();
    const handleVisibility = () => {
      if (document.visibilityState === 'visible') void run();
    };
    document.addEventListener('visibilitychange', handleVisibility);
    return () => {
      cancelled = true;
      document.removeEventListener('visibilitychange', handleVisibility);
    };
  }, [state.meta.onboardingDone]);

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
    quotaQueueRef.current?.setQuota(state.aiQuota);
  }, [state.aiQuota]);

  useEffect(() => {
    if (!IS_PUBLIC_APP) return undefined;
    const refreshQuota = () => {
      setQuotaTick(Date.now());
      setState((previous) => {
        const next = normalizeAiQuota(previous.aiQuota);
        const current = previous.aiQuota;
        if (
          current &&
          current.planId === next.planId &&
          current.month === next.month &&
          current.used === next.used
        ) {
          return previous;
        }
        quotaQueueRef.current?.setQuota(next);
        return { ...previous, aiQuota: next };
      });
    };
    const timer = window.setInterval(refreshQuota, 60000);
    const handleVisibility = () => {
      if (document.visibilityState === 'visible') refreshQuota();
    };
    document.addEventListener('visibilitychange', handleVisibility);
    return () => {
      window.clearInterval(timer);
      document.removeEventListener('visibilitychange', handleVisibility);
    };
  }, []);

  useEffect(() => {
    if (view !== 'settings' && view !== 'plans' && !selectedModules.includes(view)) {
      setView('today');
      window.scrollTo({ top: 0, behavior: 'auto' });
    }
  }, [selectedModulesKey, view]);

  useEffect(() => {
    // Dayclear has one coherent dark silver look; legacy design settings stay ignored.
    const root = document.documentElement;
    root.dataset.design = 'dayclear';
    root.dataset.family = 'glass';
    const themeMeta = document.querySelector('meta[name="theme-color"]');
    if (themeMeta) themeMeta.setAttribute('content', '#060708');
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

  // Weak results can appear at any time (trainer, quiz, mock exam, exam mode).
  // Rebuild future plan units automatically, keeping completed units and never
  // planning the same slot twice. At the same time keep one safe-share value
  // per day and subject for the rings, curve and weekly summary.
  useEffect(() => {
    if (!IS_PUBLIC_APP || !hasLearningModules(selectedModules)) return;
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
    // selectedModulesKey covers module changes; today covers a new calendar day;
    // timetable and WebUntis lessons rebuild the plan when the timetable changes.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [state.learning, state.timetable, state.schoolLessons, today, selectedModulesKey]);

  const quota = quotaSummary(state.aiQuota, new Date(quotaTick));

  /**
   * Single place where every public AI action is counted. It asks the
   * exchangeable gate (aiActionGate.js) before the call and gives the action
   * back when the request fails. Replay, reuse, share and manual work never
   * pass through here and therefore cost nothing.
   */
  const runAiAction = async (kind, task) => {
    if (!IS_PUBLIC_APP) return task();
    const queue = quotaQueueRef.current;
    let decision;
    try {
      decision = await queue.reserve(kind, new Date());
    } catch (error) {
      if (error?.code === 'quota_exhausted' && error.decision) {
        throw new SourceApiError(
          `Für diesen Monat sind keine KI-Aktionen mehr übrig. Neue Aktionen gibt es ab ${error.decision.summary.resetLabel}.`,
          'quota_exhausted',
          { quota: error.decision.summary },
        );
      }
      throw error;
    }
    const reserved = decision.quota;
    mutate({ aiQuota: reserved });
    try {
      return await task();
    } catch (error) {
      const refunded = await queue.release(reserved, new Date());
      mutate({ aiQuota: refunded });
      throw error;
    }
  };

  /** Reserves one AI action before the exam clock starts, so grading cannot run out mid-exam. */
  const reserveAiAction = async (kind) => {
    if (!IS_PUBLIC_APP) return null;
    const queue = quotaQueueRef.current;
    let decision;
    try {
      decision = await queue.reserve(kind, new Date());
    } catch (error) {
      if (error?.code === 'quota_exhausted' && error.decision) {
        throw new SourceApiError(
          `Für diesen Monat sind keine KI-Aktionen mehr übrig. Neue Aktionen gibt es ab ${error.decision.summary.resetLabel}.`,
          'quota_exhausted',
          { quota: error.decision.summary },
        );
      }
      throw error;
    }
    mutate({ aiQuota: decision.quota });
    return { month: decision.quota.month, kind };
  };

  const releaseAiAction = async (reserved) => {
    if (!IS_PUBLIC_APP || !reserved) return;
    const refunded = await quotaQueueRef.current.release(reserved, new Date());
    mutate({ aiQuota: refunded });
  };

  const runReservedAiAction = async (reserved, task) => {
    void reserved;
    return task();
  };

  const backupInfo = backupStatusInfo(backupStatus, new Date());
  const showBackupReminder =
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

  const openExamForPlan = (task) => {
    const targetView =
      ['trainer', 'learn', 'cards', 'quiz'].find((id) => selectedModules.includes(id)) || '';
    if (!targetView) return;
    setPlanPractice(null);
    navigate(targetView);
    setExamInitialSubjectId(task?.subjectId || '');
    setExamOpen(true);
    window.scrollTo({ top: 0, behavior: 'auto' });
  };

  const openExamMode = () => {
    setStudyPlanOpen(false);
    setPlanPractice(null);
    setExamInitialSubjectId('');
    setExamOpen(true);
    window.scrollTo({ top: 0, behavior: 'auto' });
  };

  const completePracticeTask = (entry) => {
    if (!entry) return;
    mutate((previous) => {
      const result = completeStudyPlanEntry({
        learning: previous.learning,
        tasks: previous.tasks,
        planId: entry.planId,
        entryId: entry.entryId,
        now: nowIso(),
      });
      return result.completed && !result.alreadyDone ? { tasks: result.tasks } : {};
    });
    setPlanPractice(null);
  };

  // A graded "Jetzt üben" round counts as a real trainer result for exam
  // readiness and the grade history. If it belongs to a plan unit, that unit
  // is checked off in the same update so a later plan rebuild keeps it done.
  const assessPracticeTask = async (entry, attempt) => {
    if (!entry || !attempt) return;
    const { savePracticeRound } = await import('./practiceRound.js');
    mutate((previous) => {
      const now = nowIso();
      const learning = savePracticeRound(previous.learning, {
        entry,
        attempt,
        today,
        now,
      });
      if (!entry.planId || !entry.entryId || attempt.empty === true) return { learning };
      const done = completeStudyPlanEntry({
        learning,
        tasks: previous.tasks,
        planId: entry.planId,
        entryId: entry.entryId,
        now,
      });
      return { learning, tasks: done.tasks };
    });
  };

  const openReadinessPractice = (rec) => {
    if (!rec) return;
    setReadinessCards(null);
    setReadinessHandoff(null);
    setPlanPractice({
      entryId: '',
      planId: '',
      subjectId: rec.subjectId || '',
      subjectName: rec.subjectName || 'Fach',
      topic: rec.topic || '',
      kind: 'learn',
      recommended: true,
      minutes: 15,
      examId: '',
      sessionKey: newId('practice'),
    });
  };

  // Starts a card round for the recommended subject, preferring cards that
  // mention the topic. Without any cards it opens the normal cards view.
  const openReadinessCards = (rec) => {
    if (!rec) return;
    const learning = normalizeLearning(state.learning);
    const subjectCards = learning.cards.filter(
      (card) => card.subjectId === (rec.subjectId || ''),
    );
    const topicKey = readinessTopicKey(rec.topic);
    const topicCards = topicKey.length >= 3
      ? subjectCards.filter((card) =>
          `${card.front || ''} ${card.back || ''}`.toLowerCase().includes(topicKey),
        )
      : [];
    const cards = topicCards.length ? topicCards : subjectCards;
    if (!cards.length) {
      navigate('cards', 'cards');
      setReadinessHandoff({
        mode: 'cards',
        subjectName: rec.subjectName || 'Fach',
        topic: rec.topic || '',
      });
      return;
    }
    setPlanPractice(null);
    setExamOpen(false);
    setReadinessHandoff(null);
    setReadinessCards({ cards, subjectName: rec.subjectName || 'Fach', topic: rec.topic || '' });
  };

  // Opens the mock exam area with a visible recommendation for its setup.
  const openReadinessMock = (rec) => {
    if (!rec) return;
    setExamOpen(false);
    navigate('trainer', 'mock');
    setReadinessHandoff({
      mode: 'mock',
      subjectName: rec.subjectName || 'Fach',
      topic: rec.topic || '',
    });
  };

  const rateReadinessCard = (updatedCard, rating) => {
    if (!updatedCard?.id) return;
    const at = nowIso();
    const review = rating
      ? {
          id: learnId('review'),
          cardId: updatedCard.id,
          subjectId: updatedCard.subjectId || '',
          examId: updatedCard.examId || null,
          rating,
          at,
          day: toDateKey(new Date(at)),
        }
      : null;
    mutate((previous) => {
      const current = normalizeLearning(previous.learning);
      return {
        learning: {
          ...current,
          cards: current.cards.map((card) => (card.id === updatedCard.id ? updatedCard : card)),
          reviews: review ? [...(current.reviews || []), review].slice(-2000) : current.reviews,
        },
      };
    });
  };

  const skipTodayForPlans = (skip) => {
    const apply = () =>
      mutate((previous) => {
        const result = setStudyPlanSkipDate({
          state: previous,
          planId: '',
          date: today,
          skip,
          today,
        });
        return { learning: result.learning, tasks: result.tasks };
      });
    if (!skip) {
      apply();
      return;
    }
    setConfirm({
      title: 'Heute ausfallen lassen?',
      message:
        'Die offenen Lernplan-Aufgaben für heute rücken nach hinten. Nichts wird doppelt geplant.',
      confirmLabel: 'Tag ausfallen lassen',
      onConfirm: apply,
    });
  };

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

  const finishSetup = (setup) => {
    mutate((previous) => buildPublicSetupChanges(previous, setup));
    if (typeof setup?.remindersEnabled === 'boolean') {
      setReminders((previous) => ({ ...previous, enabled: setup.remindersEnabled }));
    }
    setLearnTab('subjects');
    setView('today');
    setShowIntro(!readIntroSeen());
    window.scrollTo({ top: 0, behavior: 'auto' });
  };

  const finishIntro = () => {
    mutate((previous) => ({ meta: { ...previous.meta, tourDone: true } }));
    try {
      window.localStorage.setItem(INTRO_STORAGE_KEY, '1');
    } catch {
      // Blocked storage: tourDone in saved state still prevents a second tour.
    }
    setShowIntro(false);
    window.requestAnimationFrame(() => {
      document.getElementById('main')?.focus({ preventScroll: true });
    });
  };

  const saveIntroProfile = ({ name = '', grade = '' } = {}) => {
    mutate((previous) => ({
      meta: {
        ...previous.meta,
        ...normalizePublicProfileFields({ ...previous.meta, grade }),
        ownerName: normalizeFirstName(name),
      },
    }));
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
    mutate((previous) => ({
      meta: { ...previous.meta, ownerName: normalizeFirstName(name) },
    }));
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
      return { meta: { ...previous.meta, modules: next } };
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

  const addFirstTask = (title) => {
    addTask({ title, dueDate: selectedDate, priority: 'normal' });
    finishIntro();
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

  // Confirmed timetable photo rows; nothing is saved before this call.
  const importTimetable = (rows, mode = 'add') => {
    const outcome = applyTimetableRows(state, rows, { mode, makeId: newId, now: nowIso() });
    if (outcome.error) return outcome;
    mutate({ timetable: outcome.timetable, timetableWeeks: outcome.timetableWeeks });
    return outcome;
  };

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

  const handleConfirm = () => {
    if (confirm?.onConfirm) confirm.onConfirm();
    setConfirm(null);
  };

  const deleteOldAutoBackupsNow = async () => {
    if (autoBackupDeleting) return;
    setAutoBackupDeleting(true);
    try {
      const result = await deleteOldAutoBackups();
      if (!result.ok) {
        setAutoBackup((previous) => ({
          ...previous,
          error: result.error || AUTO_BACKUP_DELETE_ERROR,
        }));
        return;
      }
      const info = await loadAutoBackupInfo({ now: new Date() });
      setAutoBackup(autoBackupState(info));
    } finally {
      setAutoBackupDeleting(false);
    }
  };

  const requestDeleteOldAutoBackups = () => {
    if (autoBackupDeleting) return;
    setConfirm({
      title: 'Alte Sicherungen löschen?',
      message:
        'Ältere automatische Sicherungen werden gelöscht. Die neueste Sicherung und die manuelle Sicherungsdatei bleiben erhalten.',
      confirmLabel: 'Alte Sicherungen löschen',
      onConfirm: () => {
        void deleteOldAutoBackupsNow();
      },
    });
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
      <div className="dc-setup-root">
        <Suspense
          fallback={
            <div className="view-loading setup-loading" role="status">
              Dayclear wird vorbereitet …
            </div>
          }
        >
          <SetupWizard
            initialName={state.meta.ownerName || ''}
            initialProfile={state.meta}
            remindersEnabled={reminders.enabled}
            today={today}
            onFinish={finishSetup}
            quota={IS_PUBLIC_APP ? quota : null}
            onRunAiAction={runAiAction}
          />
        </Suspense>
      </div>
    );
  }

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
          />

          <main className="main" id="main" tabIndex={-1}>
            <div key={view} className={`dc-stage dc-stage--${navDir}`}>
            {inputNotice ? (
              <div className="notice-banner notice-banner--ok" role="status" aria-live="polite">
                <Sparkles size={18} aria-hidden="true" />
                <div>
                  <p>{INVISIBLE_INPUT_NOTICE}</p>
                </div>
                <button
                  type="button"
                  className="icon-btn icon-btn--quiet notice-banner__close"
                  onClick={() => setInputNotice(false)}
                  aria-label="Hinweis schließen"
                  title="Schließen"
                >
                  <X size={15} />
                </button>
              </div>
            ) : null}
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
            {autoBackup.error && view !== 'settings' ? (
              <div
                className="notice-banner notice-banner--error"
                role="alert"
                data-auto-backup-banner
              >
                <TriangleAlert size={18} aria-hidden="true" />
                <div>
                  <p>{autoBackup.error}</p>
                </div>
                <button
                  type="button"
                  className="btn btn--soft btn--sm notice-banner__action"
                  onClick={requestDeleteOldAutoBackups}
                  disabled={autoBackupDeleting}
                >
                  Alte Sicherungen löschen
                </button>
              </div>
            ) : null}
            {!online ? (
              <div className="offline-banner" role="status" aria-live="polite">
                <WifiOff size={18} aria-hidden="true" />
                <div>
                  <strong>Du bist offline.</strong>
                  <p>
                    Dayclear läuft mit den zuletzt gespeicherten Daten weiter. Deine Eingaben
                    bleiben in diesem Browser. KI-Anfragen brauchen wieder Internet.
                  </p>
                </div>
              </div>
            ) : null}

            {showBackupReminder ? (
              <div className="notice-banner notice-banner--backup" role="status">
                <ArchiveRestore size={18} aria-hidden="true" />
                <div>
                  <strong>{backupInfo.never ? 'Noch keine Sicherung' : backupInfo.label}.</strong>
                  <p>
                    {backupInfo.never
                      ? 'Lade eine Sicherungsdatei herunter, damit deine Daten nicht verloren gehen. Eine Datei reicht – ohne Server und ohne Konto.'
                      : `${backupInfo.reminder} Eine Sicherungsdatei reicht – ohne Server und ohne Konto.`}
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
                Speichern im Browser ist gerade nicht möglich. Deine Änderungen gehen beim
                Neuladen verloren.
              </div>
            ) : null}

            <Suspense fallback={<ViewLoading />}>
            {view === 'today' ? (
              <TodayPage
                state={state}
                sharedState={sharedState}
                today={today}
                selectedDate={selectedDate}
                showLearning={learningEnabled}
                showTimetable={timetableEnabled}
                showClosureCard={closureEnabled}
                showWeeklyLink={weeklyEnabled}
                showTasks={tasksEnabled}
                showProjects={projectsEnabled}
                showTrainerPlan={trainerEnabled}
                hasCards={selectedModules.includes('cards')}
                hasTrainer={selectedModules.includes('trainer')}
                mutate={mutate}
                onSetPriority={setPriority}
                onToggleTask={toggleTask}
                onDeleteTask={deleteTask}
                onAddEvent={addEvent}
                onDeleteEvent={deleteEvent}
                onSaveDayClosure={saveDayClosure}
                onNavigate={navigate}
                onOpenPlan={() => navigate('learn', 'plan')}
                onPractice={(task) =>
                  setPlanPractice(task ? { ...task, sessionKey: newId('practice') } : null)
                }
                onOpenExam={openExamForPlan}
                onSkipToday={skipTodayForPlans}
                onPracticeReadiness={openReadinessPractice}
                onOpenCards={selectedModules.includes('cards') ? openReadinessCards : undefined}
                onOpenMock={selectedModules.includes('trainer') ? openReadinessMock : undefined}
              />
            ) : null}

            {view === 'weekly' ? (
              <WeeklyView
                state={sharedState}
                today={today}
                onNavigate={navigate}
                emptyAction={weeklyEmptyAction}
                showLearning={learningEnabled}
                showClosure={closureEnabled}
              />
            ) : null}

            {view === 'timetable' ? (
              <Timetable
                state={state}
                selectedDate={selectedDate}
                onSaveLesson={saveLesson}
                onDeleteLesson={deleteLesson}
                photoImport={
                  <PhotoTimetableButton
                    quota={quota}
                    onRunAiAction={runAiAction}
                    onApply={importTimetable}
                    hasExisting={
                      DAY_KEYS.some((day) => (state.timetable[day] || []).length > 0) ||
                      (state.timetableWeeks || []).length > 0
                    }
                    onOpenPlans={() => navigate('plans')}
                    onOpenSettings={() => navigate('settings')}
                  />
                }
                onDeleteTimetableWeek={deleteTimetableWeek}
                onNavigate={navigate}
              />
            ) : null}

            {view === 'tasks' ? (
              <TasksView
                state={sharedState}
                selectedDate={selectedDate}
                today={today}
                onAddTask={addTask}
                onToggleTask={toggleTask}
                onDeleteTask={deleteTask}
                showSubjects={schoolTermsEnabled}
              />
            ) : null}

            {view === 'projects' ? (
              <ProjectsView
                state={state}
                today={today}
                showSchoolTerms={schoolTermsEnabled}
                onSaveProject={saveProject}
                onRequestDeleteProject={requestDeleteProject}
                onToggleTask={toggleTask}
                onAddProjectTask={addProjectTask}
                onNavigate={navigate}
              />
            ) : null}

            {view === 'learn' || view === 'trainer' || view === 'cards' || view === 'quiz' ? (
              IS_PUBLIC_APP && studyPlanOpen ? (
                <Suspense fallback={<ViewLoading />}>
                  <StudyPlanView
                    state={state}
                    mutate={mutate}
                    today={today}
                    onNavigate={navigate}
                    onPractice={(task) =>
                      setPlanPractice(task ? { ...task, sessionKey: newId('practice') } : null)
                    }
                    onOpenExam={openExamForPlan}
                    requestConfirm={setConfirm}
                  />
                </Suspense>
              ) : IS_PUBLIC_APP && examOpen ? (
                <ExamMode
                  state={state}
                  mutate={mutate}
                  requestConfirm={setConfirm}
                  quota={quota}
                  onRunAiAction={runAiAction}
                  onReserveAiAction={reserveAiAction}
                  onReleaseAiAction={releaseAiAction}
                  onRunReservedAiAction={runReservedAiAction}
                  onNavigate={navigate}
                  initialSubjectId={examInitialSubjectId}
                  onClose={() => {
                    setExamOpen(false);
                    setExamInitialSubjectId('');
                  }}
                />
              ) : (
                <>
                  {IS_PUBLIC_APP && readinessHandoff ? (
                    <div className="glass dc-readiness-handoff" role="note" data-readiness-handoff>
                      <div>
                        <strong>
                          Empfehlung: {readinessHandoff.subjectName} · {readinessHandoff.topic}
                        </strong>
                        <span>
                          {readinessHandoff.mode === 'mock'
                            ? 'Wähle für die Probeklausur dieses Fach und dieses Thema.'
                            : 'Wähle für die Karten dieses Fach.'}
                        </span>
                      </div>
                      <button
                        type="button"
                        className="text-link"
                        onClick={() => setReadinessHandoff(null)}
                      >
                        Ausblenden
                      </button>
                    </div>
                  ) : null}
                  <LearnView
                    key={view}
                    state={state}
                    today={today}
                    mutate={mutate}
                    requestConfirm={setConfirm}
                    onNavigate={navigate}
                    tab={learnTab}
                    onTabChange={(nextTab) => {
                      if (IS_PUBLIC_APP && nextTab === 'plan') {
                        setStudyPlanOpen(true);
                        setLearnTab('plan');
                        window.scrollTo({ top: 0, behavior: 'auto' });
                        return;
                      }
                      setStudyPlanOpen(false);
                      setLearnTab(nextTab);
                    }}
                    online={online}
                    moduleScope={view}
                    showWeeklyLink={weeklyEnabled}
                    quota={IS_PUBLIC_APP ? quota : null}
                    onRunAiAction={runAiAction}
                    onOpenExam={openExamMode}
                    canOpenTrainer={trainerEnabled}
                    renderPhotoExam={
                      IS_PUBLIC_APP
                        ? (options) => (
                            <PhotoExamButton
                              {...options}
                              quota={quota}
                              onRunAiAction={runAiAction}
                              onOpenPlans={() => navigate('plans')}
                              onOpenSettings={() => navigate('settings')}
                            />
                          )
                        : undefined
                    }
                    renderPublicMaterialModal={
                      IS_PUBLIC_APP
                        ? (options) => <PublicMaterialAddModal {...options} />
                        : undefined
                    }
                  />
                </>
              )
            ) : null}

            {view === 'calendar' ? (
              <CalendarView
                state={state}
                today={today}
                selectedDate={selectedDate}
                onAddEvent={addEvent}
                onDeleteEvent={deleteEvent}
                onImportIcs={applyIcsImport}
                requestConfirm={setConfirm}
                openIcsImport={calendarImportOpen}
                onIcsImportOpened={() => setCalendarImportOpen(false)}
              />
            ) : null}

            {view === 'focus' ? (
              <FocusView state={state} mutate={mutate} />
            ) : null}

            {view === 'closure' ? (
              <ClosureView
                state={sharedState}
                today={today}
                onSaveDayClosure={saveDayClosure}
                onNavigate={navigate}
                showLearning={learningEnabled}
                showWeeklyLink={weeklyEnabled}
              />
            ) : null}

            {view === 'notes' ? (
              <NotesView
                state={state}
                today={today}
                mutate={mutate}
                requestConfirm={setConfirm}
              />
            ) : null}

            {view === 'grades' ? (
              <GradesView
                state={state}
                today={today}
                mutate={mutate}
                requestConfirm={setConfirm}
              />
            ) : null}

            {view === 'topics' ? (
              <TopicsView
                state={state}
                today={today}
                mutate={mutate}
                onNavigate={navigate}
                canTrain={trainerEnabled}
              />
            ) : null}

            {view === 'plans' ? (
              <ProView
                quota={IS_PUBLIC_APP ? quota : null}
                onNavigate={navigate}
                hasLearning={learningEnabled}
                paymentPreview={paymentPreview}
              />
            ) : null}

            {view === 'settings' ? (
              <SettingsView
                reminders={reminders}
                onChangeReminders={setReminders}
                onNavigate={navigate}
                onChangeName={changeOwnerName}
                onChangeProfile={changeProfile}
                state={state}
                role={activeRole}
                modules={selectedModules}
                onChangeRole={changeRole}
                onChangeModules={changeModules}
                onToggleModule={toggleModuleFromSettings}
                onMoveModule={moveModuleFromSettings}
                onApplyRolePreset={applyRolePreset}
                onImportTasks={addAiTasks}
                onImportProject={addAiProject}
                canInstall={Boolean(installPrompt)}
                installed={installed}
                onInstall={installApp}
                requestConfirm={setConfirm}
                backupStatus={backupStatus}
                onBackupStatusChange={setBackupStatus}
                autoBackup={autoBackup}
                onAutoBackupChange={setAutoBackup}
                quota={IS_PUBLIC_APP ? quota : null}
                onRunAiAction={runAiAction}
              />
            ) : null}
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

      <ReminderToast reminders={activeReminders} onDismiss={dismissReminder} />

      {IS_PUBLIC_APP && planPractice ? (
        <Suspense fallback={null}>
          <StudyPlanPractice
            key={planPractice.sessionKey || planPractice.entryId || planPractice.topic || 'practice'}
            entry={planPractice}
            state={state}
            today={today}
            quota={quota}
            onAssess={assessPracticeTask}
            onRunAiAction={runAiAction}
            onComplete={completePracticeTask}
            onClose={() => setPlanPractice(null)}
            onPracticeNext={openReadinessPractice}
            onCards={selectedModules.includes('cards') ? openReadinessCards : undefined}
            onOpenSettings={() => {
              setPlanPractice(null);
              navigate('settings');
            }}
            onOpenPlans={() => {
              setPlanPractice(null);
              navigate('plans');
            }}
          />
        </Suspense>
      ) : null}

      {IS_PUBLIC_APP && readinessCards ? (
        <Suspense fallback={null}>
          <StudyReadinessCards
            cards={readinessCards.cards}
            subjectName={readinessCards.subjectName}
            topic={readinessCards.topic}
            today={today}
            onRate={rateReadinessCard}
            onClose={() => setReadinessCards(null)}
          />
        </Suspense>
      ) : null}

      {shareImportCode ? (
        <Suspense fallback={null}>
          <ShareImportModal
            initialCode={shareImportCode}
            learning={state.learning}
            mutate={mutate}
            onImported={handleShareImported}
            onClose={closeShareImport}
          />
        </Suspense>
      ) : null}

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
