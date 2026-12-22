import { useEffect, useMemo, useState } from 'react';
import {
  BarChart3,
  BookOpen,
  BookOpenCheck,
  CalendarDays,
  CheckCircle2,
  Clock,
  FolderOpen,
  GraduationCap,
  Layers,
  Lightbulb,
  ListChecks,
  NotebookPen,
  RotateCcw,
} from 'lucide-react';
import CardHead from '../components/CardHead.jsx';
import LearnCards from '../components/learn/LearnCards.jsx';
import LearnExams from '../components/learn/LearnExams.jsx';
import LearnMaterials from '../components/learn/LearnMaterials.jsx';
import LearnMethods from '../components/learn/LearnMethods.jsx';
import LearnMockExam from '../components/learn/LearnMockExam.jsx';
import LearnNotes from '../components/learn/LearnNotes.jsx';
import LearnProgress from '../components/learn/LearnProgress.jsx';
import LearnQuiz from '../components/learn/LearnQuiz.jsx';
import LearnStudyPlan from '../components/learn/LearnStudyPlan.jsx';
import LearnSubjects from '../components/learn/LearnSubjects.jsx';
import PracticeSession from '../components/learn/PracticeSession.jsx';
import StudyTimer from '../components/learn/StudyTimer.jsx';
import { SubjectBadge } from '../components/learn/SubjectGlyph.jsx';
import { aiApi } from '../lib/aiApi.js';
import { formatWeekdayDate, toDateKey } from '../lib/dates.js';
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
  { id: 'quiz', label: 'Quiz', icon: ListChecks },
  { id: 'mock', label: 'Probeklausur', icon: BookOpenCheck },
  { id: 'plan', label: 'Lernplan', icon: CalendarDays },
  { id: 'methods', label: 'Lernmethoden', icon: Lightbulb },
  { id: 'timer', label: 'Timer', icon: Clock },
  { id: 'progress', label: 'Fortschritt', icon: BarChart3 },
];

const ALL_TABS = [...TABS, ...EXAM_TABS];

export default function LearnView({ state, today, mutate, requestConfirm, onNavigate }) {
  const [activeTab, setActiveTab] = useState('subjects');
  const [practice, setPractice] = useState(null);
  const [ai, setAi] = useState(EMPTY_AI_SUMMARY);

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

  const switchTab = (tab) => {
    setActiveTab(tab);
    window.scrollTo({ top: 0, behavior: 'auto' });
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
      title: 'Fächer anlegen',
      text: 'Lege deine Prüfungsfächer an, damit du Arbeiten, Materialien und Karten sortieren kannst.',
      actionLabel: 'Zu den Fächern',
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
    return learning.cards.length;
  };

  const examTabBadge = (id) => {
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

  return (
    <div className="view learn-view">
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
              <p className="learn-quiet">Noch keine Arbeiten eingetragen.</p>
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

      <div role="region" aria-label={regionLabel}>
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
          />
        ) : null}

        {activeTab === 'methods' ? (
          <LearnMethods state={state} today={today} onOpenTab={switchTab} />
        ) : null}

        {activeTab === 'progress' ? (
          <LearnProgress state={state} learning={learning} today={today} />
        ) : null}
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
