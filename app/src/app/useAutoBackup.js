import { useEffect, useRef, useState } from 'react';
import { IS_PUBLIC_APP } from '../../../src/lib/appVariant.js';
import { whenIdle } from './idle.js';

const AUTO_BACKUP_ERROR =
  'Die automatische Sicherung hat nicht geklappt, weil der Speicher auf diesem Gerät voll oder gesperrt ist.';
const AUTO_BACKUP_DELETE_ERROR =
  'Alte Sicherungen konnten nicht gelöscht werden, weil der Speicher auf diesem Gerät gesperrt ist.';

function emptyAutoBackup() {
  return {
    count: 0,
    lastAutoAt: null,
    latestAt: null,
    latestKind: '',
    latestId: '',
    error: '',
  };
}

/** Daily automatic backup: status, visibility refresh and cleanup of old backups. */
export function useAutoBackup({ state, setConfirm }) {
  const [autoBackup, setAutoBackup] = useState(() => emptyAutoBackup());
  const [autoBackupDeleting, setAutoBackupDeleting] = useState(false);
  const autoBackupRunningRef = useRef(false);

  useEffect(() => {
    if (!IS_PUBLIC_APP || state.meta.onboardingDone !== true) return undefined;
    let cancelled = false;
    const run = async () => {
      if (autoBackupRunningRef.current) return;
      autoBackupRunningRef.current = true;
      try {
        const { AUTO_BACKUP_ERROR: errorText, autoBackupState, runDailyAutoBackup } =
          await import('../autoBackup.js');
        const result = await runDailyAutoBackup({ storage: window.localStorage });
        if (cancelled) return;
        setAutoBackup(
          autoBackupState(
            result,
            result.status === 'failed' ? result.error || errorText || AUTO_BACKUP_ERROR : '',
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
    const cancelIdle = whenIdle(() => void run(), { timeout: 4000, fallbackDelay: 1800 });
    const handleVisibility = () => {
      if (document.visibilityState === 'visible') void run();
    };
    document.addEventListener('visibilitychange', handleVisibility);
    return () => {
      cancelled = true;
      cancelIdle();
      document.removeEventListener('visibilitychange', handleVisibility);
    };
  }, [state.meta.onboardingDone]);

  const deleteOldAutoBackupsNow = async () => {
    if (autoBackupDeleting) return;
    setAutoBackupDeleting(true);
    try {
      const {
        AUTO_BACKUP_DELETE_ERROR: deleteErrorText,
        autoBackupState,
        deleteOldAutoBackups,
        loadAutoBackupInfo,
      } = await import('../autoBackup.js');
      const result = await deleteOldAutoBackups();
      if (!result.ok) {
        setAutoBackup((previous) => ({
          ...previous,
          error: result.error || deleteErrorText || AUTO_BACKUP_DELETE_ERROR,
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

  return { autoBackup, setAutoBackup, autoBackupDeleting, requestDeleteOldAutoBackups };
}
