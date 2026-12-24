import { lazy } from 'react';

// Areas other than the home page and the first-run intro load on first open,
// so the start stays small. IntroSlides ships with the startup bundle because
// it is the first screen and avoids extra round trips on a cold first visit.
export const SearchModal = lazy(() => import('../SearchModal.jsx'));
export const ShareImportModal = lazy(() => import('../../../src/components/learn/ShareImportModal.jsx'));
export const PhotoTimetableButton = lazy(() => import('../PhotoTimetable.jsx'));
export const PhotoExamButton = lazy(() => import('../PhotoExam.jsx'));
export const PublicMaterialAddModal = lazy(() => import('../PublicMaterialAddModal.jsx'));
export const StudyPlanPractice = lazy(() => import('../StudyPlanPractice.jsx'));
export const Timetable = lazy(() => import('../../../src/views/Timetable.jsx'));
export const TasksView = lazy(() => import('../../../src/views/TasksView.jsx'));
export const ProjectsView = lazy(() => import('../../../src/views/ProjectsView.jsx'));
export const LearnView = lazy(() => import('../../../src/views/LearnView.jsx'));
const loadSettingsView = () => import('../PublicSettingsView.jsx');
export const SettingsView = lazy(loadSettingsView);
export const ProView = lazy(() => import('../ProView.jsx'));
export const WeeklyView = lazy(() => import('../../../src/views/WeeklyView.jsx'));
export const CalendarView = lazy(() => import('../CalendarView.jsx'));
export const FocusView = lazy(() => import('../FocusView.jsx'));
export const ClosureView = lazy(() => import('../ClosureView.jsx'));
export const NotesView = lazy(() => import('../NotesView.jsx'));
export const GradesView = lazy(() => import('../GradesView.jsx'));
export const TopicsView = lazy(() => import('../TopicsView.jsx'));
export const FinalExamView = lazy(() => import('../FinalExamView.jsx'));
export const MistakeBookView = lazy(() => import('../MistakeBookView.jsx'));
export const ExamMode = lazy(() => import('../ExamMode.jsx'));
export const StudyPlanView = lazy(() => import('../StudyPlanView.jsx'));
export const StudyReadinessCards = lazy(() => import('../StudyReadinessCards.jsx'));

/** Loads the settings bundle ahead of the first click; failures retry on open. */
export function prefetchSettingsView() {
  return loadSettingsView().catch(() => undefined);
}
