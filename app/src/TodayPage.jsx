import { useMemo } from 'react';
import TodayView from '../../src/views/TodayView.jsx';
import DayGlance from './DayGlance.jsx';
import ExamDay from './ExamDay.jsx';
import StudyReadiness from './StudyReadiness.jsx';
import WeekAhead from './WeekAhead.jsx';
import { buildReadinessReport } from './readiness.js';

/**
 * Public start page composition: today first, then the week overview with all
 * exams, topics, tasks and plan actions in one place, then the rest (readiness
 * ring, Top 3, events, projects). The old duplicate start-page tiles are
 * switched off so every entry appears exactly once.
 */
export default function TodayPage({
  state,
  sharedState,
  today,
  selectedDate = today,
  showLearning = true,
  showTimetable = true,
  showClosureCard = true,
  showWeeklyLink = true,
  showTasks = true,
  showProjects = true,
  showTrainerPlan = true,
  hasCards = false,
  hasTrainer = false,
  mutate,
  onSetPriority,
  onToggleTask,
  onDeleteTask,
  onAddEvent,
  onDeleteEvent,
  onSaveDayClosure,
  onNavigate,
  onOpenPlan,
  onPractice,
  onOpenExam,
  onSkipToday,
  onPracticeReadiness,
  onOpenCards,
  onOpenMock,
}) {
  const readiness = useMemo(
    () => (showLearning ? buildReadinessReport(state, today) : null),
    [state, today, showLearning],
  );

  const weekAheadSlot =
    showLearning || showTasks ? (
      <WeekAhead
        state={state}
        today={today}
        showLearning={showLearning}
        showTasks={showTasks}
        recommendations={readiness?.recommendations || []}
        onOpenExams={showLearning ? () => onNavigate?.('learn', 'exams') : undefined}
        onOpenTopics={showLearning ? () => onNavigate?.('learn', 'subjects') : undefined}
        onOpenTasks={showTasks ? () => onNavigate?.('tasks') : undefined}
        onOpenPlan={showLearning ? onOpenPlan : undefined}
        onSkipToday={showLearning ? onSkipToday : undefined}
        onPracticeTask={onPractice}
        onOpenExam={onOpenExam}
        onToggleTask={showTasks ? onToggleTask : undefined}
        onPracticeReadiness={onPracticeReadiness}
        onOpenCards={hasCards ? onOpenCards : undefined}
        onOpenMock={hasTrainer ? onOpenMock : undefined}
      />
    ) : null;

  const afterWeekSlot = showLearning ? (
    <StudyReadiness
      state={state}
      today={today}
      onOpenPlan={onOpenPlan}
      onPractice={onPracticeReadiness}
      onOpenCards={hasCards ? onOpenCards : undefined}
      onOpenMock={hasTrainer ? onOpenMock : undefined}
      hideRecommendations
    />
  ) : null;

  return (
    <>
      <DayGlance
        state={state}
        today={today}
        showLearning={showLearning}
        showTasks={showTasks}
        showTimetable={showTimetable}
      />
      {showLearning ? (
        <ExamDay
          state={state}
          today={today}
          mutate={mutate}
          hideCountdown
          onStartExam={(exam) =>
            onOpenExam?.({
              subjectId: exam?.subjectId || '',
              examId: exam?.examId || exam?.id || '',
            })
          }
          onOpenPlan={onOpenPlan}
        />
      ) : null}
      <TodayView
        state={sharedState}
        selectedDate={selectedDate}
        today={today}
        onSetPriority={onSetPriority}
        onToggleTask={onToggleTask}
        onDeleteTask={onDeleteTask}
        onAddEvent={onAddEvent}
        onDeleteEvent={onDeleteEvent}
        onSaveDayClosure={onSaveDayClosure}
        onNavigate={onNavigate}
        showTrading={false}
        showLearning={showLearning}
        showTimetable={showTimetable}
        showClosureCard={showClosureCard}
        showWeeklyLink={showWeeklyLink}
        showTasks={showTasks}
        showProjects={showProjects}
        showTrainerPlan={showTrainerPlan}
        hideWeekAheadOverlaps
        weekAheadSlot={weekAheadSlot}
        afterWeekSlot={afterWeekSlot}
      />
    </>
  );
}
