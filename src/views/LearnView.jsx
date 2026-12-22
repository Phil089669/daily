import { lazy, Suspense, useEffect, useMemo, useState } from 'react';
import {
  Archive,
  ArrowRight,
  BarChart3,
  BookOpen,
  BookOpenCheck,
  CalendarDays,
  CheckCircle2,
  Clock,
  FolderOpen,
  GraduationCap,
  Info,
  Layers,
  Lightbulb,
  ListChecks,
  NotebookPen,
  Plus,
  RotateCcw,
  Sparkles,
} from 'lucide-react';
import CardHead from '../components/CardHead.jsx';
import ViewLoading from '../components/ViewLoading.jsx';
import { PlanStatusCard } from '../components/AiPlanUi.jsx';
import LearnSubjects from '../components/learn/LearnSubjects.jsx';
import PracticeSession from '../components/learn/PracticeSession.jsx';
import StudyTimer from '../components/learn/StudyTimer.jsx';
import { browserFilesReady, subscribeBrowserFiles } from '../lib/browserFiles.js';
import '../learn.css';

// Each learning tab loads only when opened; the trainer is not part of the start.
const LearnCards = lazy(() => import('../components/learn/LearnCards.jsx'));
const LearnExams = lazy(() => import('../components/learn/LearnExams.jsx'));
const LearnLibrary = lazy(() => import('../components/learn/LearnLibrary.jsx'));
const LearnMaterials = lazy(() => import('../components/learn/LearnMaterials.jsx'));
const LearnMethods = lazy(() => import('../components/learn/LearnMethods.jsx'));
const LearnMockExam = lazy(() => import('../components/learn/LearnMockExam.jsx'));
const LearnNotes = lazy(() => import('../components/learn/LearnNotes.jsx'));
const LearnProgress = lazy(() => import('../components/learn/LearnProgress.jsx'));
const LearnQuiz = lazy(() => import('../components/learn/LearnQuiz.jsx'));
const LearnStudyPlan = lazy(() => import('../components/learn/LearnStudyPlan.jsx'));
const LearnTrainer = lazy(() => import('../components/learn/LearnTrainer.jsx'));
import { SubjectBadge } from '../components/learn/SubjectGlyph.jsx';
import { aiApi } from '../lib/aiApi.js';
import { formatWeekdayDate, toDateKey } from '../lib/dates.js';
import { pickText } from '../lib/runtime.js';
import { IS_PUBLIC_APP } from '../lib/appVariant.js';
import {
  aiSummaryFromState,
  dueCards,
  EMPTY_AI_SUMMARY,
  examCountdown,
  examDisplayTitle,
  examTypeLabel,
  getAllExams,
  learnId,
  normalizeLearning,
  nowIso,
  sortExamsByDate,
} from '../lib/learning.js';

const TABS = [
  { id: 'subjects', label: 'Fächer', icon: BookOpen },
  { id: 'exams', label: 'Arbeiten', icon: CalendarDays },
  { id: 'materials', label: 'Materialien', icon: FolderOpen },
  { id: 'notes', label: 'Lernzettel', icon: NotebookPen },
  { id: 'cards', label: 'Karteikarten', icon: Layers },
];

const EXAM_TABS = [
  { id: 'trainer', label: 'Prüfungstrainer', icon: GraduationCap },
  { id: 'quiz', label: 'Quiz', icon: ListChecks },
  { id: 'mock', label: 'Probeklausur', icon: BookOpenCheck },
  { id: 'plan', label: 'Lernplan', icon: CalendarDays },
  { id: 'methods', label: 'Lernmethoden', icon: Lightbulb },
  { id: 'timer', label: 'Timer', icon: Clock },
  { id: 'progress', label: 'Fortschritt', icon: BarChart3 },
];

const LIBRARY_TAB = { id: 'library', label: 'Meine Materialien', icon: Archive };
const ALL_TABS = [...TABS, ...EXAM_TABS, LIBRARY_TAB];

// Public module views use the same learning engine, scoped to one module.
const PUBLIC_SCOPES = {
  learn: {
    label: 'Bereiche im Lernen',
    primary: ['subjects', 'exams', 'materials', 'notes'],
    support: [],
  },
  trainer: {
    label: 'Prüfungsvorbereitung',
    primary: ['trainer', 'mock', 'plan', 'methods', 'progress'],
    support: ['subjects', 'materials', 'notes'],
  },
  cards: {
    label: 'Karteikarten',
    primary: ['cards'],
    support: ['subjects', 'materials', 'notes'],
  },
  quiz: {
    label: 'Quiz',
    primary: ['quiz'],
    support: ['subjects', 'materials', 'notes'],
  },
};

const TAB_OWNER = {
  subjects: 'learn',
  exams: 'learn',
  materials: 'learn',
  notes: 'learn',
  cards: 'cards',
  trainer: 'trainer',
  quiz: 'quiz',
  mock: 'trainer',
  plan: 'trainer',
  methods: 'trainer',
  progress: 'trainer',
  timer: 'focus',
};

export default function LearnView({
  state,
  today,
  mutate,
  requestConfirm,
  onNavigate,
  tab,
  onTabChange,
  online = true,
  moduleScope = '',
  showWeeklyLink = true,
  quota = null,
  onRunAiAction,
  canOpenTrainer = true,
  renderPhotoExam,
  renderPublicMaterialModal,
}) {
  const publicScope = PUBLIC_SCOPES[moduleScope] ? moduleScope : '';
  const scope = publicScope ? PUBLIC_SCOPES[publicScope] : null;
  const allowedTabs = scope
    ? [...scope.primary, ...scope.support, 'library']
    : ALL_TABS.filter((entry) => entry.id !== 'library').map((entry) => entry.id);
  const requestedTab = ALL_TABS.some((entry) => entry.id === tab) ? tab : '';
  const activeTab = allowedTabs.includes(requestedTab)
    ? requestedTab
    : scope
      ? scope.primary[0]
      : 'subjects';
  const [materialAddRequest, setMaterialAddRequest] = useState(0);
  const [openLibraryNoteId, setOpenLibraryNoteId] = useState('');
  const [practice, setPractice] = useState(null);
  const [trainerRequest, setTrainerRequest] = useState(null);
  const [ai, setAi] = useState(EMPTY_AI_SUMMARY);
  const [filesReady, setFilesReady] = useState(() => browserFilesReady());

  useEffect(() => {
    if (filesReady) return undefined;
    return subscribeBrowserFiles(() => setFilesReady(true));
  }, [filesReady]);

  useEffect(() => {
    let active = true;
    aiApi
      .getState()
      .then((data) => {
        if (active) setAi(aiSummaryFromState(data));
      })
      .catch(() => {
        if (active) setAi((previous) => ({ ...previous, loading: false, offline: true }));
      });
    return () => {
      active = false;
    };
  }, []);

  const applyAiState = (next) => {
    if (next && typeof next === 'object') setAi(aiSummaryFromState(next));
  };

  const learning = useMemo(() => normalizeLearning(state.learning), [state.learning]);
  const exams = useMemo(() => getAllExams(state), [state]);
  const upcoming = useMemo(
    () => sortExamsByDate(exams.filter((exam) => exam.date >= today)),
    [exams, today],
  );
  const due = dueCards(learning.cards, today);
  const dueCount = due.length;
  const needText = learning.materials.filter((material) => !material.text.trim());
  const nextExams = upcoming.slice(0, 3);
  const nearest = upcoming[0] || null;
  const nearestSubject = nearest
    ? learning.subjects.find((subject) => subject.id === nearest.subjectId) || null
    : null;
  const nearestCountdown = nearest ? examCountdown(nearest.date, today) : null;
  const nearestHasNote = nearest
    ? learning.notes.some((note) => note.examId === nearest.id || note.examId === nearest.refId)
    : false;

  const subjectFor = (exam) =>
    learning.subjects.find((subject) => subject.id === exam.subjectId) || null;

  const switchTab = (nextTab) => {
    if (!ALL_TABS.some((entry) => entry.id === nextTab)) return;
    if (scope && !allowedTabs.includes(nextTab)) {
      const target = TAB_OWNER[nextTab];
      if (target && onNavigate) onNavigate(target, nextTab);
      return;
    }
    if (onTabChange) onTabChange(nextTab);
    window.scrollTo({ top: 0, behavior: 'auto' });
  };

  // One click from the study plan to the matching task in the exam trainer.
  const openTrainerTopic = (topic, mode = 'single', subjectId = '') => {
    setTrainerRequest({ topic, mode, subjectId, nonce: Date.now() });
    switchTab('trainer');
  };

  const openMaterialAdd = () => {
    if (learning.subjects.length === 0 && exams.length === 0) {
      switchTab('subjects');
      return;
    }
    setMaterialAddRequest((value) => value + 1);
    switchTab('materials');
  };

  const rateCard = (updatedCard, rating) => {
    const at = nowIso();
    const review = rating
      ? {
          id: learnId('review'),
          cardId: updatedCard.id,
          subjectId: updatedCard.subjectId || '',
          examId: updatedCard.examId || null,
          rating,
          at,
          day: toDateKey(new Date()),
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

  const missedDue = learning.missedQuestions.filter(
    (item) => !item.dueDate || item.dueDate <= today,
  );

  const todos = [];
  if (learning.subjects.length === 0) {
    todos.push({
      key: 'subjects',
      tone: 'blue',
      icon: BookOpen,
      title: 'Noch kein Fach',
      text: 'Lege eins an, dann kann die KI Lernzettel und Karten daraus bauen.',
      actionLabel: 'Erstes Fach anlegen',
      onAction: () => switchTab('subjects'),
    });
  } else {
    if (dueCount > 0) {
      todos.push({
        key: 'cards',
        tone: 'teal',
        icon: Layers,
        title: 'Karteikarten üben',
        text: `${dueCount} ${dueCount === 1 ? 'Karte ist' : 'Karten sind'} heute fällig.`,
        actionLabel: 'Jetzt üben',
        primary: true,
        onAction: () => setPractice(due),
      });
    }
    if (missedDue.length > 0) {
      todos.push({
        key: 'missed',
        tone: 'amber',
        icon: RotateCcw,
        title: 'Falsche Quizfragen wiederholen',
        text: `${missedDue.length} ${missedDue.length === 1 ? 'Frage ist' : 'Fragen sind'} heute zur Wiederholung fällig.`,
        actionLabel: 'Zum Quiz',
        onAction: () => switchTab('quiz'),
      });
    }
    if (needText.length > 0) {
      todos.push({
        key: 'text',
        tone: 'amber',
        icon: FolderOpen,
        title: 'Materialien ohne Text',
        text: `${needText.length} ${needText.length === 1 ? 'Material hat' : 'Materialien haben'} noch keinen Text. Ohne Text können sie nicht in Lernzettel einfließen.`,
        actionLabel: 'Ansehen',
        onAction: () => switchTab('materials'),
      });
    }
    if (!nearest) {
      todos.push({
        key: 'exam',
        tone: 'blue',
        icon: CalendarDays,
        title: 'Nächste Arbeit eintragen',
        text: 'Noch keine kommende Arbeit. Trage Datum und Art ein, damit der Countdown läuft.',
        actionLabel: 'Zu den Arbeiten',
        onAction: () => switchTab('exams'),
      });
    }
    if (nearest && nearestCountdown.days <= 7 && !nearestHasNote) {
      todos.push({
        key: 'note',
        tone: nearestSubject?.color || 'blue',
        icon: NotebookPen,
        title: 'Lernzettel für die nächste Arbeit',
        text: `Für „${examDisplayTitle(nearest)}“ gibt es noch keinen Lernzettel.`,
        actionLabel: 'Lernzettel',
        onAction: () => switchTab('notes'),
      });
    }
    if (todos.length === 0) {
      todos.push({
        key: 'quiet',
        tone: 'teal',
        icon: CheckCircle2,
        title: 'Nichts Dringendes offen',
        text: nearest
          ? `Die nächste Arbeit ist ${examDisplayTitle(nearest)} ${
              nearestCountdown.long === 'Heute'
                ? 'heute'
                : nearestCountdown.long === 'Morgen'
                  ? 'morgen'
                  : nearestCountdown.long
            }. Du kannst Materialien ergänzen oder Lernzettel lesen.`
          : 'Du kannst Fächer, Arbeiten und Materialien ergänzen oder Lernzettel schreiben.',
        actionLabel: '',
        onAction: null,
      });
    }
  }

  const tabCount = (id) => {
    if (id === 'subjects') return learning.subjects.length;
    if (id === 'exams') return exams.length;
    if (id === 'materials') return learning.materials.length;
    if (id === 'notes') return learning.notes.length;
    if (id === 'library') return learning.library.length;
    return learning.cards.length;
  };

  const openLibraryNote = (noteId) => {
    if (!noteId) return;
    setOpenLibraryNoteId(noteId);
    switchTab('notes');
  };

  const examTabBadge = (id) => {
    if (id === 'trainer') {
      return (
        learning.trainerReviews.filter(
          (review) => review.nextDueDate && review.nextDueDate <= today,
        ).length || null
      );
    }
    if (id === 'quiz') return learning.missedQuestions.length || null;
    if (id === 'plan') {
      return (
        (state.tasks || []).filter((task) => task.planId && !task.done && task.dueDate === today)
          .length || null
      );
    }
    return null;
  };

  const regionLabel = ALL_TABS.find((tab) => tab.id === activeTab)?.label || 'Lernen';

  const overviewLead = nearest
    ? `Nächste Arbeit: ${examDisplayTitle(nearest)} · ${formatWeekdayDate(nearest.date)} (${nearestCountdown.long})`
    : 'Noch keine kommende Arbeit eingetragen.';

  const canStartMaterials = learning.subjects.length > 0 || exams.length > 0;
  const quotaBlocked = Boolean(quota && quota.remaining <= 0);
  const showStart =
    activeTab === 'subjects' && learning.cards.length === 0 && canStartMaterials;
  let firstEntryNote = '';
  if (ai.loading) {
    firstEntryNote = 'KI-Zugang wird geprüft …';
  } else if (ai.offline) {
    firstEntryNote = IS_PUBLIC_APP
      ? 'Die KI-Einstellungen konnten in diesem Browser nicht geladen werden. Lade die Seite neu; eigene Karten kannst du trotzdem hier anlegen.'
      : pickText(
          'Die KI-Einstellungen konnten in diesem Browser nicht geladen werden. Lade die Seite neu; eigene Karten kannst du trotzdem hier anlegen.',
          'Die KI-Einstellungen konnten nicht geladen werden. Die KI funktioniert, wenn du Tagesklar am PC startest. Eigene Karten kannst du trotzdem anlegen.',
        );
  } else if (!ai.hasKey) {
    firstEntryNote = pickText(
      'Für die KI fehlt ein KI-Schlüssel. Trage ihn in den Einstellungen ein – dann arbeitet die KI direkt in diesem Browser. Eigene Karten gehen auch ohne.',
      'Für die KI fehlt ein KI-Schlüssel. In den Einstellungen einrichten – eigene Karten gehen auch ohne.',
    );
  } else if (quotaBlocked) {
    firstEntryNote =
      'Alle KI-Aktionen für diesen Monat sind aufgebraucht. Eigene Karten, gespeicherte Materialien und das Wiederholen gehen weiter. Neue Aktionen gibt es im nächsten Monat oder mit Dayclear Pro.';
  } else if (ai.limitReached) {
    firstEntryNote =
      'Das Monatslimit für KI ist erreicht. Eigene Karten und Texte einfügen gehen weiter.';
  } else {
    firstEntryNote = IS_PUBLIC_APP
      ? 'Die KI ist bereit. Du kannst Text einfügen oder ein Foto aufnehmen; die KI liest es direkt im Browser aus.'
      : pickText(
          'Die KI ist bereit. Du kannst Text einfügen oder ein Foto aufnehmen; die KI liest es direkt im Browser aus. Große PDFs gehen in der PC-App.',
          'Die KI ist bereit. In der PC-App lädst du PDFs oder Fotos hoch; online fügst du den Text deiner Unterlagen ein.',
        );
  }

  return (
    <div className="view learn-view">
      {quota ? (
        <PlanStatusCard
          quota={quota}
          onOpenPro={onNavigate ? () => onNavigate('plans') : undefined}
        />
      ) : null}
      {!publicScope || publicScope === 'learn' ? (
      <>
      <section className="learn-overview glass" aria-labelledby="learn-overview-title">
        <CardHead
          icon={GraduationCap}
          tone="blue"
          title="Überblick"
          titleId="learn-overview-title"
          subtitle={overviewLead}
        />
        <div className="learn-overview__grid">
          <div>
            <h3 className="learn-mini-title">Nächste Arbeiten</h3>
            {nextExams.length > 0 ? (
              <div className="learn-countdowns">
                {nextExams.map((exam) => {
                  const subject = subjectFor(exam);
                  const countdown = examCountdown(exam.date, today);
                  return (
                    <article
                      key={exam.id}
                      className={`learn-countdown tone-${subject?.color || 'blue'}${
                        countdown.urgent ? ' is-urgent' : ''
                      }`}
                    >
                      <div className="learn-countdown__top">
                        <span className="learn-countdown__date">
                          <CalendarDays size={13} aria-hidden="true" />
                          {formatWeekdayDate(exam.date)}
                        </span>
                        <span
                          className={`learn-countdown__badge${countdown.urgent ? ' is-urgent' : countdown.near ? ' is-near' : ''}`}
                        >
                          {countdown.long}
                        </span>
                      </div>
                      {IS_PUBLIC_APP ? (
                        <div className="learn-countdown__big" aria-hidden="true">
                          <strong>{countdown.past ? '–' : countdown.days}</strong>
                          <span>
                            {countdown.past
                              ? 'Vorbei'
                              : countdown.days === 0
                                ? 'Heute'
                                : countdown.days === 1
                                  ? 'Tag'
                                  : 'Tage'}
                          </span>
                        </div>
                      ) : null}
                      <strong className="learn-countdown__title">{examDisplayTitle(exam)}</strong>
                      <div className="learn-countdown__meta">
                        <SubjectBadge subject={subject} />
                        <span className="learn-pill">{examTypeLabel(exam.type)}</span>
                        {exam.imported ? <span className="learn-pill tone-sky">WebUntis</span> : null}
                      </div>
                    </article>
                  );
                })}
              </div>
            ) : (
              <div className="learn-empty-hint">
                <p className="learn-quiet">
                  Noch keine kommende Arbeit. Trage Fach und Datum ein, dann läuft dein Countdown.
                </p>
                <button
                  type="button"
                  className="btn btn--ghost btn--sm"
                  onClick={() => switchTab('exams')}
                >
                  <Plus size={15} aria-hidden="true" />
                  Arbeit eintragen
                </button>
              </div>
            )}
          </div>

          <div>
            <h3 className="learn-mini-title">Gerade ansteht</h3>
            <ul className="learn-todo-list">
              {todos.map((item) => {
                const Icon = item.icon;
                return (
                  <li key={item.key} className={`learn-todo tone-${item.tone}`}>
                    <span className="learn-todo__icon" aria-hidden="true">
                      <Icon size={16} />
                    </span>
                    <div className="learn-todo__text">
                      <strong>{item.title}</strong>
                      <p>{item.text}</p>
                    </div>
                    {item.onAction ? (
                      <button
                        type="button"
                        className={`btn btn--sm ${item.primary ? 'btn--primary' : 'btn--soft'}`}
                        onClick={item.onAction}
                      >
                        {item.actionLabel}
                      </button>
                    ) : null}
                  </li>
                );
              })}
            </ul>
          </div>
        </div>
      </section>

      {showStart ? (
        <section className="learn-start glass" aria-labelledby="learn-start-title">
          <div className="learn-start__head">
            <span className="icon-tile tone-teal" aria-hidden="true">
              <Sparkles size={19} />
            </span>
            <div>
              <h2 id="learn-start-title" className="learn-start__title">
                Erster Lerneinstieg
              </h2>
              <p className="learn-quiet">
                In zwei Schritten zu deinen ersten Lernkarten aus den eigenen Unterlagen.
              </p>
            </div>
          </div>
          <ol className="learn-start__steps">
            <li>
              <strong>Unterlagen hinzufügen:</strong>{' '}
              {IS_PUBLIC_APP
                ? 'Füge den Text deiner Unterlagen ein oder nimm ein Foto auf.'
                : pickText(
                    'Füge den Text deiner Unterlagen ein oder nimm ein Foto auf. Große PDFs lädst du in der PC-App hoch.',
                    'In der PC-App lädst du PDFs oder Fotos hoch. Sonst fügst du den Text deiner Unterlagen ein.',
                  )}
            </li>
            <li>
              <strong>Karten erstellen:</strong> Die KI baut daraus Lernzettel und Karteikarten.
              Eigene Karten kannst du auch von Hand anlegen.
            </li>
          </ol>
          <div className="learn-hint" role="note">
            <Info size={17} aria-hidden="true" />
            <div>
              <p>{firstEntryNote}</p>
            </div>
          </div>
          <div className="learn-start__foot">
            <button type="button" className="btn btn--primary" onClick={openMaterialAdd}>
              <Sparkles size={17} aria-hidden="true" />
              Erste Lernkarten aus meinen Unterlagen
            </button>
            <span className="learn-quiet">
              {pickText(
                'Öffnet „Material hinzufügen“ – dort fügst du Text ein oder wählst ein Foto.',
                'Öffnet „Material hinzufügen“ – dort lädst du eine Datei hoch oder fügst Text ein.',
              )}
            </span>
          </div>
        </section>
      ) : null}
      </>
      ) : null}

      {publicScope && scope.support.includes(activeTab) ? (
        <div className="learn-scope-back">
          <button
            type="button"
            className="btn btn--soft btn--sm"
            onClick={() => switchTab(scope.primary[0])}
          >
            ← Zurück zu{' '}
            {ALL_TABS.find((entry) => entry.id === scope.primary[0])?.label || 'Übersicht'}
          </button>
        </div>
      ) : null}

      {publicScope ? (
        <nav className="learn-tabs" aria-label={scope.label}>
          {[...scope.primary, 'library'].map((id) => {
            const entry = ALL_TABS.find((item) => item.id === id);
            if (!entry) return null;
            const Icon = entry.icon;
            const active = activeTab === entry.id;
            const badge =
              entry.id === 'library' || TABS.some((item) => item.id === entry.id)
                ? tabCount(entry.id)
                : examTabBadge(entry.id);
            return (
              <button
                key={entry.id}
                type="button"
                className={`learn-tab${active ? ' is-active' : ''}`}
                aria-pressed={active}
                onClick={() => switchTab(entry.id)}
              >
                <Icon size={16} aria-hidden="true" />
                <span>{entry.label}</span>
                {badge !== null && badge !== undefined ? (
                  <span className="learn-tab__count">{badge}</span>
                ) : null}
              </button>
            );
          })}
        </nav>
      ) : (
      <>
      <nav className="learn-tabs" aria-label="Bereiche im Lernen">
        {TABS.map((tab) => {
          const Icon = tab.icon;
          const active = activeTab === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              className={`learn-tab${active ? ' is-active' : ''}`}
              aria-pressed={active}
              onClick={() => switchTab(tab.id)}
            >
              <Icon size={16} aria-hidden="true" />
              <span>{tab.label}</span>
              <span className="learn-tab__count">{tabCount(tab.id)}</span>
            </button>
          );
        })}
      </nav>

      <div className="learn-exam-nav">
        <span className="learn-exam-nav__label">Prüfungsvorbereitung</span>
        <nav className="learn-tabs learn-tabs--exam" aria-label="Prüfungsvorbereitung">
          {EXAM_TABS.map((tab) => {
            const Icon = tab.icon;
            const active = activeTab === tab.id;
            const badge = examTabBadge(tab.id);
            return (
              <button
                key={tab.id}
                type="button"
                className={`learn-tab${active ? ' is-active' : ''}`}
                aria-pressed={active}
                onClick={() => switchTab(tab.id)}
              >
                <Icon size={16} aria-hidden="true" />
                <span>{tab.label}</span>
                {badge ? <span className="learn-tab__count">{badge}</span> : null}
              </button>
            );
          })}
        </nav>
      </div>
      </>
      )}

      <div role="region" aria-label={regionLabel}>
        <Suspense fallback={<ViewLoading label={`${regionLabel} wird geladen …`} />}>
        {activeTab === 'subjects' ? (
          <LearnSubjects
            state={state}
            learning={learning}
            mutate={mutate}
            today={today}
            requestConfirm={requestConfirm}
          />
        ) : null}

        {activeTab === 'exams' ? (
          <LearnExams
            state={state}
            learning={learning}
            mutate={mutate}
            today={today}
            requestConfirm={requestConfirm}
            onNavigate={onNavigate}
            renderPhotoExam={IS_PUBLIC_APP ? renderPhotoExam : undefined}
          />
        ) : null}

        {activeTab === 'materials' ? (
          <LearnMaterials
            state={state}
            learning={learning}
            mutate={mutate}
            requestConfirm={requestConfirm}
            ai={ai}
            onAiState={applyAiState}
            onNavigate={onNavigate}
            onOpenTab={switchTab}
            openAddRequest={materialAddRequest}
            onAddRequestHandled={() => setMaterialAddRequest(0)}
            quota={quota}
            onRunAiAction={onRunAiAction}
            renderPublicMaterialModal={
              IS_PUBLIC_APP ? renderPublicMaterialModal : undefined
            }
          />
        ) : null}

        {activeTab === 'notes' ? (
          <LearnNotes
            state={state}
            learning={learning}
            mutate={mutate}
            requestConfirm={requestConfirm}
            ai={ai}
            onAiState={applyAiState}
            onNavigate={onNavigate}
            onOpenTab={switchTab}
            openNoteRequest={openLibraryNoteId}
            onOpenNoteRequestHandled={() => setOpenLibraryNoteId('')}
            quota={quota}
            onRunAiAction={onRunAiAction}
          />
        ) : null}

        {activeTab === 'library' ? (
          <LearnLibrary
            learning={learning}
            mutate={mutate}
            today={today}
            requestConfirm={requestConfirm}
            onOpenNote={openLibraryNote}
            onOpenTab={switchTab}
            canOpenTrainer={canOpenTrainer || allowedTabs.includes('trainer')}
            onAddMaterial={IS_PUBLIC_APP ? openMaterialAdd : undefined}
          />
        ) : null}

        {activeTab === 'cards' ? (
          <LearnCards
            state={state}
            learning={learning}
            mutate={mutate}
            today={today}
            requestConfirm={requestConfirm}
            ai={ai}
            onAiState={applyAiState}
            onNavigate={onNavigate}
            onOpenTab={switchTab}
            onStartMaterials={openMaterialAdd}
            quota={quota}
            onRunAiAction={onRunAiAction}
          />
        ) : null}

        {activeTab === 'trainer' ? (
          <LearnTrainer
            state={state}
            learning={learning}
            mutate={mutate}
            today={today}
            requestConfirm={requestConfirm}
            ai={ai}
            onAiState={applyAiState}
            onNavigate={onNavigate}
            onOpenTab={switchTab}
            onStartCards={(cards) => setPractice(cards)}
            online={online}
            showWeeklyLink={showWeeklyLink}
            trainerRequest={trainerRequest}
            onTrainerRequestHandled={() => setTrainerRequest(null)}
            quota={quota}
            onRunAiAction={onRunAiAction}
          />
        ) : null}

        {activeTab === 'quiz' ? (
          <LearnQuiz
            state={state}
            learning={learning}
            mutate={mutate}
            today={today}
            ai={ai}
            onAiState={applyAiState}
            onNavigate={onNavigate}
            onOpenTab={switchTab}
            quota={quota}
            onRunAiAction={onRunAiAction}
          />
        ) : null}

        {activeTab === 'mock' ? (
          <LearnMockExam
            state={state}
            learning={learning}
            mutate={mutate}
            requestConfirm={requestConfirm}
            ai={ai}
            onAiState={applyAiState}
            onNavigate={onNavigate}
            onOpenTab={switchTab}
            quota={quota}
            onRunAiAction={onRunAiAction}
          />
        ) : null}

        {activeTab === 'plan' ? (
          <LearnStudyPlan
            state={state}
            learning={learning}
            mutate={mutate}
            today={today}
            onOpenTab={switchTab}
            onNavigate={onNavigate}
            onOpenTrainerTopic={openTrainerTopic}
          />
        ) : null}

        {activeTab === 'methods' ? (
          <LearnMethods state={state} today={today} onOpenTab={switchTab} />
        ) : null}

        {activeTab === 'progress' ? (
          <LearnProgress
            state={state}
            learning={learning}
            today={today}
            onOpenTab={switchTab}
            onNavigate={onNavigate}
            showWeeklyLink={showWeeklyLink}
          />
        ) : null}
        </Suspense>
      </div>

      <StudyTimer
        state={state}
        learning={learning}
        mutate={mutate}
        hidden={activeTab !== 'timer'}
      />

      {practice ? (
        <PracticeSession
          cards={practice}
          today={today}
          onRate={rateCard}
          onClose={() => setPractice(null)}
        />
      ) : null}
    </div>
  );
}
