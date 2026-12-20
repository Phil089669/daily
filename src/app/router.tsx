import { createHashRouter, Navigate } from 'react-router'
import { TodayPage } from '../features/today/TodayPage.tsx'
import { AppShell } from './AppShell'

// Heute loads with the app; other pages load on first visit (the service worker caches all of them for offline use).
const page = (load: () => Promise<{ default: React.ComponentType }>) => async () => ({ Component: (await load()).default })

// Hash routing: GitHub Pages has no fallback for client-side routes.
export const router = createHashRouter([
  {
    element: <AppShell />,
    children: [
      { index: true, element: <TodayPage />, handle: { wide: true } },
      { path: 'gewohnheiten', lazy: page(() => import('../features/habits/HabitsPage.tsx').then((m) => ({ default: m.HabitsPage }))) },
      { path: 'gewohnheiten/neu', lazy: page(() => import('../features/habits/HabitFormPage.tsx').then((m) => ({ default: m.HabitFormPage }))) },
      { path: 'gewohnheiten/:id', lazy: page(() => import('../features/habits/HabitFormPage.tsx').then((m) => ({ default: m.HabitFormPage }))) },
      { path: 'kategorien', lazy: page(() => import('../features/habits/CategoriesPage.tsx').then((m) => ({ default: m.CategoriesPage }))) },
      { path: 'planen', lazy: page(() => import('../features/plan/PlanPage.tsx').then((m) => ({ default: m.PlanPage }))) },
      { path: 'planen/woche', handle: { wide: true }, lazy: page(() => import('../features/plan/WeekPage.tsx').then((m) => ({ default: m.WeekPage }))) },
      { path: 'planen/block/neu', lazy: page(() => import('../features/plan/BlockFormPage.tsx').then((m) => ({ default: m.BlockFormPage }))) },
      { path: 'planen/block/:id', lazy: page(() => import('../features/plan/BlockFormPage.tsx').then((m) => ({ default: m.BlockFormPage }))) },
      { path: 'planen/termine', lazy: page(() => import('../features/plan/AppointmentsPage.tsx').then((m) => ({ default: m.AppointmentsPage }))) },
      { path: 'planen/termine/neu', lazy: page(() => import('../features/plan/AppointmentFormPage.tsx').then((m) => ({ default: m.AppointmentFormPage }))) },
      { path: 'planen/termine/:id', lazy: page(() => import('../features/plan/AppointmentFormPage.tsx').then((m) => ({ default: m.AppointmentFormPage }))) },
      { path: 'planen/projekte', lazy: page(() => import('../features/plan/ProjectsPage.tsx').then((m) => ({ default: m.ProjectsPage }))) },
      { path: 'planen/projekte/neu', lazy: page(() => import('../features/plan/ProjectPage.tsx').then((m) => ({ default: m.ProjectPage }))) },
      { path: 'planen/projekte/:id', lazy: page(() => import('../features/plan/ProjectPage.tsx').then((m) => ({ default: m.ProjectPage }))) },
      { path: 'sport', handle: { wide: true }, lazy: page(() => import('../features/sport/SportPage.tsx').then((m) => ({ default: m.SportPage }))) },
      { path: 'sport/einheit/:day/:workoutId', handle: { wide: true }, lazy: page(() => import('../features/sport/SessionPage.tsx').then((m) => ({ default: m.SessionPage }))) },
      { path: 'sport/uebung/neu', lazy: page(() => import('../features/sport/ExerciseFormPage.tsx').then((m) => ({ default: m.ExerciseFormPage }))) },
      { path: 'sport/uebung/:id', handle: { wide: true }, lazy: page(() => import('../features/sport/ExercisePage.tsx').then((m) => ({ default: m.ExercisePage }))) },
      { path: 'sport/uebung/:id/bearbeiten', lazy: page(() => import('../features/sport/ExerciseFormPage.tsx').then((m) => ({ default: m.ExerciseFormPage }))) },
      { path: 'sport/einheiten/neu', lazy: page(() => import('../features/sport/WorkoutFormPage.tsx').then((m) => ({ default: m.WorkoutFormPage }))) },
      { path: 'sport/einheiten/:id', lazy: page(() => import('../features/sport/WorkoutFormPage.tsx').then((m) => ({ default: m.WorkoutFormPage }))) },
      { path: 'sport/plan', lazy: page(() => import('../features/sport/SportPlanPage.tsx').then((m) => ({ default: m.SportPlanPage }))) },
      { path: 'sport/bildquellen', lazy: page(() => import('../features/sport/SourcesPage.tsx').then((m) => ({ default: m.SourcesPage }))) },
      { path: 'lernen', handle: { wide: true }, lazy: page(() => import('../features/learn/LearnPage.tsx').then((m) => ({ default: m.LearnPage }))) },
      { path: 'lernen/neu', lazy: page(() => import('../features/learn/ExamSetupPage.tsx').then((m) => ({ default: m.ExamSetupPage }))) },
      { path: 'lernen/neu/:examId', lazy: page(() => import('../features/learn/ExamSetupPage.tsx').then((m) => ({ default: m.ExamSetupPage }))) },
      { path: 'lernen/karten', handle: { immersive: true }, lazy: page(() => import('../features/learn/CardsPage.tsx').then((m) => ({ default: m.CardsPage }))) },
      { path: 'lernen/:examId', handle: { wide: true }, lazy: page(() => import('../features/learn/PathPage.tsx').then((m) => ({ default: m.PathPage }))) },
      { path: 'lernen/:examId/karten', handle: { immersive: true }, lazy: page(() => import('../features/learn/CardsPage.tsx').then((m) => ({ default: m.CardsPage }))) },
      { path: 'lernen/:examId/:nodeId', handle: { immersive: true }, lazy: page(() => import('../features/learn/PlayerPage.tsx').then((m) => ({ default: m.PlayerPage }))) },
      { path: 'quant', handle: { wide: true }, lazy: page(() => import('../features/quant/QuantHome.tsx')) },
      { path: 'quant/grundlagen', handle: { wide: true }, lazy: page(() => import('../features/quant/Basics.tsx')) },
      { path: 'quant/modul/:moduleId', handle: { wide: true }, lazy: page(() => import('../features/quant/ModulePage.tsx')) },
      { path: 'quant/uebung/:exerciseId', handle: { wide: true, immersive: true }, lazy: page(() => import('../features/quant/ExercisePage.tsx')) },
      // Denken became Lernen; old links and home screen bookmarks still land there.
      { path: 'denken', element: <Navigate to="/lernen" replace /> },
      { path: 'fokus', handle: { wide: true }, lazy: page(() => import('../features/focus/FocusPage.tsx').then((m) => ({ default: m.FocusPage }))) },
      { path: 'statistik', handle: { wide: true }, lazy: page(() => import('../features/stats/StatsPage.tsx').then((m) => ({ default: m.StatsPage }))) },
      { path: 'statistik/:id', lazy: page(() => import('../features/stats/HabitStatsPage.tsx').then((m) => ({ default: m.HabitStatsPage }))) },
      { path: 'einstellungen', lazy: page(() => import('../features/settings/SettingsPage.tsx').then((m) => ({ default: m.SettingsPage }))) },
    ],
  },
])
