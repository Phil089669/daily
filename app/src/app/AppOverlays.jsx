import { Suspense } from 'react';
import { Undo2, X } from 'lucide-react';
import ConfirmDialog from '../../../src/components/ConfirmDialog.jsx';
import ReminderToast from '../../../src/components/ReminderToast.jsx';
import { IS_PUBLIC_APP } from '../../../src/lib/appVariant.js';
import { SearchModal, ShareImportModal, StudyPlanPractice, StudyReadinessCards } from './lazyViews.js';

/** Floating layers above the app: reminders, practice, cards, share import, confirm. */
export default function AppOverlays({
  activeReminders,
  dismissReminder,
  planPractice,
  setPlanPractice,
  readinessCards,
  setReadinessCards,
  shareImportCode,
  state,
  today,
  quota,
  selectedModules,
  mutate,
  navigate,
  assessPracticeTask,
  completePracticeTask,
  runAiAction,
  openReadinessPractice,
  openReadinessCards,
  rateReadinessCard,
  handleShareImported,
  closeShareImport,
  searchOpen,
  onCloseSearch,
  confirm,
  handleConfirm,
  setConfirm,
  undoNotice,
  onUndoDelete,
  onDismissUndo,
}) {
  return (
    <>
      {undoNotice ? (
        <div
          className="dc-undo-toast glass"
          role="status"
          aria-live="polite"
          data-undo-toast={undoNotice.kind || 'undo'}
        >
          <span className="dc-undo-toast__icon" aria-hidden="true">
            <Undo2 size={16} />
          </span>
          <p className="dc-undo-toast__text">{undoNotice.message || 'Gelöscht.'}</p>
          <button
            type="button"
            className="btn btn--soft btn--sm"
            onClick={onUndoDelete}
            data-undo-action
          >
            Rückgängig
          </button>
          <button
            type="button"
            className="icon-btn icon-btn--quiet"
            onClick={onDismissUndo}
            aria-label="Hinweis schließen"
            title="Schließen"
          >
            <X size={15} />
          </button>
        </div>
      ) : null}
      <ReminderToast reminders={activeReminders} onDismiss={dismissReminder} />

      {IS_PUBLIC_APP && searchOpen ? (
        <Suspense fallback={null}>
          <SearchModal
            state={state}
            today={today}
            selectedModules={selectedModules}
            onNavigate={navigate}
            onClose={onCloseSearch}
          />
        </Suspense>
      ) : null}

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
