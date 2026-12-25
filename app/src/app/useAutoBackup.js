import { useEffect, useRef, useState } from 'react';
import { IS_PUBLIC_APP } from '../../../src/lib/appVariant.js';
import { BEFORE_DATA_WRITE_EVENT } from '../../../src/lib/dataWriteEvent.js';
import { whenIdle } from './idle.js';

const AUTO_BACKUP_ERROR =
  'Die automatische Sicherung hat nicht geklappt, weil der Speicher auf diesem Gerät voll oder gesperrt ist.';
const AUTO_BACKUP_DELETE_ERROR =
  'Alte Sicherungen konnten nicht gelöscht werden, weil der Speicher auf diesem Gerät gesperrt ist.';
// Muss zu AUTO_BACKUP_BEFORE_CHANGE_MIN_MS in autoBackup.js passen.
const BEFORE_CHANGE_MIN_INTERVAL_MS = 15000;

function emptyAutoBackup() {
  return {
    count: 0,
    lastAutoAt: null,
    latestAt: null,
    latestKind: '',
    latestId: '',
    entries: [],
    error: '',
  };
}

function captureLocalStorage(storage) {
  const raw = new Map();
  for (let index = 0; index < storage.length; index += 1) {
    const key = storage.key(index);
    if (key === null || key === undefined) continue;
    raw.set(key, storage.getItem(key));
  }
  const keys = Array.from(raw.keys());
  return {
    getItem(key) {
      return raw.has(key) ? raw.get(key) : null;
    },
    setItem() {},
    removeItem() {},
    key(index) {
      return keys[index] ?? null;
    },
    get length() {
      return keys.length;
    },
  };
}

/**
 * Automatic on-device backup: status, daily refresh, cleanup of old backups
 * and (Runde 34) a snapshot of the previous state before important data is
 * written. Snapshots are throttled so typing does not write continuously.
 */
export function useAutoBackup({ state, setConfirm }) {
  const [autoBackup, setAutoBackup] = useState(() => emptyAutoBackup());
  const [autoBackupDeleting, setAutoBackupDeleting] = useState(false);
  const autoBackupRunningRef = useRef(false);
  const lastCaptureRef = useRef(0);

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
    const refresh = async () => {
      try {
        const { autoBackupState, loadAutoBackupInfo } = await import('../autoBackup.js');
        const info = await loadAutoBackupInfo({ now: new Date() });
        if (cancelled) return;
        setAutoBackup((previous) => ({
          ...autoBackupState(info, previous.error || ''),
        }));
      } catch {
        // The daily run below reports storage errors; a failed read stays quiet here.
      }
    };
    const handleBeforeDataWrite = () => {
      const nowMs = Date.now();
      if (nowMs - lastCaptureRef.current < BEFORE_CHANGE_MIN_INTERVAL_MS) return;
      lastCaptureRef.current = nowMs;
      let snapshot;
      try {
        snapshot = captureLocalStorage(window.localStorage);
      } catch {
        return;
      }
      void (async () => {
        try {
          const { AUTO_BACKUP_ERROR: errorText, autoBackupState, saveBeforeChangeAutoBackup } =
            await import('../autoBackup.js');
          const result = await saveBeforeChangeAutoBackup({
            storage: snapshot,
            now: new Date(),
            minIntervalMs: 0,
          });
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
        }
      })();
    };
    void refresh();
    const cancelIdle = whenIdle(() => void run(), { timeout: 4000, fallbackDelay: 1800 });
    const handleVisibility = () => {
      if (document.visibilityState === 'visible') void run();
    };
    window.addEventListener(BEFORE_DATA_WRITE_EVENT, handleBeforeDataWrite);
    document.addEventListener('visibilitychange', handleVisibility);
    return () => {
      cancelled = true;
      cancelIdle();
      window.removeEventListener(BEFORE_DATA_WRITE_EVENT, handleBeforeDataWrite);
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
