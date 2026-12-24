import { toDateKey } from '../../../src/lib/dates.js';
import { learnId } from './learningLite.js';
import { newId } from './ids.js';

const nowIso = () => new Date().toISOString();
const readinessTopicKey = (value) =>
  String(value ?? '')
    .replace(/[\u0000-\u001f\u007f]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, 110)
    .toLowerCase();

/** Exam mode, practice rounds, readiness recommendations and study-plan skipping. */
export function useLearningActions({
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
}) {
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

  const completePracticeTask = async (entry) => {
    if (!entry) return;
    const { completeStudyPlanEntry } = await import('../studyPlan.js');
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
    const { savePracticeRound } = await import('../practiceRound.js');
    const { completeStudyPlanEntry } = await import('../studyPlan.js');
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
    const learning = state?.learning && typeof state.learning === 'object' ? state.learning : {};
    const subjectCards = (Array.isArray(learning.cards) ? learning.cards : []).filter(
      (card) => card.subjectId === (rec.subjectId || ''),
    );
    const topicKey = readinessTopicKey(rec.topic);
    const topicCards =
      topicKey.length >= 3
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
      const raw = previous.learning && typeof previous.learning === 'object' ? previous.learning : {};
      const current = {
        ...raw,
        cards: Array.isArray(raw.cards) ? raw.cards : [],
        reviews: Array.isArray(raw.reviews) ? raw.reviews : [],
      };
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
    const apply = async () => {
      const { setStudyPlanSkipDate } = await import('../studyPlan.js');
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
    };
    if (!skip) {
      void apply();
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

  return {
    openExamForPlan,
    openExamMode,
    completePracticeTask,
    assessPracticeTask,
    openReadinessPractice,
    openReadinessCards,
    openReadinessMock,
    rateReadinessCard,
    skipTodayForPlans,
  };
}
