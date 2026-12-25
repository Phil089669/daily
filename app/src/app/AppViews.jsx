import { Suspense } from 'react';
import ViewLoading from '../../../src/components/ViewLoading.jsx';
import { IS_PUBLIC_APP } from '../../../src/lib/appVariant.js';
import { DAY_KEYS } from '../../../src/lib/dates.js';
import TodayPage from '../TodayPage.jsx';
import PrintButton from '../PrintButton.jsx';
import {
  CalendarView,
  ClosureView,
  ExamMode,
  FinalExamView,
  FocusView,
  GradesView,
  LearnView,
  MistakeBookView,
  NotesView,
  PhotoExamButton,
  PhotoTimetableButton,
  ProView,
  ProjectsView,
  PublicMaterialAddModal,
  SettingsView,
  StudyPlanView,
  TasksView,
  Timetable,
  TopicsView,
  WeeklyView,
} from './lazyViews.js';
import { newId } from './ids.js';

/** The active area inside the main stage: one view per selected module. */
export default function AppViews({
  view,
  state,
  sharedState,
  today,
  selectedDate,
  learningEnabled,
  timetableEnabled,
  closureEnabled,
  weeklyEnabled,
  tasksEnabled,
  projectsEnabled,
  trainerEnabled,
  schoolTermsEnabled,
  weeklyEmptyAction,
  selectedModules,
  quota,
  reminders,
  setReminders,
  activeRole,
  installPrompt,
  installed,
  backupStatus,
  autoBackup,
  paymentPreview,
  calendarImportOpen,
  learnTab,
  studyPlanOpen,
  examOpen,
  examInitialSubjectId,
  readinessHandoff,
  mutate,
  setConfirm,
  setPriority,
  toggleTask,
  deleteTask,
  addEvent,
  deleteEvent,
  saveDayClosure,
  addTask,
  navigate,
  setPlanPractice,
  openExamForPlan,
  skipTodayForPlans,
  openReadinessPractice,
  openReadinessCards,
  openFinalExamCards,
  openReadinessMock,
  importTimetable,
  saveLesson,
  deleteLesson,
  deleteTimetableWeek,
  saveProject,
  requestDeleteProject,
  addProjectTask,
  setExamOpen,
  setExamInitialSubjectId,
  reserveAiAction,
  releaseAiAction,
  runReservedAiAction,
  runAiAction,
  setReadinessHandoff,
  setLearnTab,
  setStudyPlanOpen,
  online,
  openExamMode,
  changeOwnerName,
  changeProfile,
  changeRole,
  changeModules,
  toggleModuleFromSettings,
  moveModuleFromSettings,
  applyRolePreset,
  addAiTasks,
  addAiProject,
  installApp,
  setBackupStatus,
  setAutoBackup,
  setCalendarImportOpen,
  applyIcsImport,
}) {
  return (
    <>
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
          onOpenMistakes={() => navigate('mistakes')}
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
          today={today}
          selectedDate={selectedDate}
          printAction={
            <PrintButton
              kind="week"
              state={state}
              today={today}
              selectedDate={selectedDate}
              label="Wochenplan drucken"
            />
          }
          onImportIcs={applyIcsImport}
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
              window.requestAnimationFrame(() => {
                window.requestAnimationFrame(() => {
                  const trigger = document.querySelector('[data-open-exam]');
                  if (trigger && typeof trigger.focus === 'function') {
                    trigger.focus({ preventScroll: true });
                  }
                });
              });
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
                      <Suspense
                        fallback={
                          <p className="learn-quiet" role="status">
                            Foto-Import wird vorbereitet …
                          </p>
                        }
                      >
                        <PhotoExamButton
                          {...options}
                          quota={quota}
                          onRunAiAction={runAiAction}
                          onOpenPlans={() => navigate('plans')}
                          onOpenSettings={() => navigate('settings')}
                        />
                      </Suspense>
                    )
                  : undefined
              }
              renderPublicMaterialModal={
                IS_PUBLIC_APP
                  ? (options) => (
                      <Suspense fallback={null}>
                        <PublicMaterialAddModal {...options} />
                      </Suspense>
                    )
                  : undefined
              }
            />
          </>
        )
      ) : null}

      {view === 'finalexam' ? (
        <Suspense fallback={<ViewLoading />}>
          <FinalExamView
            state={state}
            today={today}
            mutate={mutate}
            navigate={navigate}
            selectedModules={selectedModules}
            onPracticeTopic={openReadinessPractice}
            onPracticeCards={openFinalExamCards}
          />
        </Suspense>
      ) : null}

      {view === 'mistakes' ? (
        <Suspense fallback={<ViewLoading />}>
          <MistakeBookView state={state} today={today} />
        </Suspense>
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

      {view === 'focus' ? <FocusView state={state} mutate={mutate} /> : null}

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
        <NotesView state={state} today={today} mutate={mutate} requestConfirm={setConfirm} />
      ) : null}

      {view === 'grades' ? (
        <GradesView state={state} today={today} mutate={mutate} requestConfirm={setConfirm} />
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
          onMergeSync={async (bundle) => {
            const [{ mergeSyncState }, { loadMistakeBook, saveMistakeBook }] = await Promise.all([
              import('../../../src/lib/deviceSync.js'),
              import('../mistakeBook.js'),
            ]);
            const merged = mergeSyncState(state, bundle, {
              now: new Date(),
              mistakeBook: loadMistakeBook(),
            });
            mutate(merged.state);
            if (merged.mistakeBook) saveMistakeBook(merged.mistakeBook);
            return merged.summary;
          }}
          quota={IS_PUBLIC_APP ? quota : null}
          onRunAiAction={runAiAction}
        />
      ) : null}
    </>
  );
}
