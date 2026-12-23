import { useState } from 'react';
import { ArchiveRestore, Check, ShieldCheck, Trash2, TriangleAlert } from 'lucide-react';
import CardHead from '../../src/components/CardHead.jsx';
import { STORAGE_KEYS } from '../../src/lib/appVariant.js';
import { markRestoreDone } from '../../src/lib/backupStatus.js';
import {
  AUTO_BACKUP_DELETE_ERROR,
  AUTO_BACKUP_ERROR,
  AUTO_BACKUP_LIMIT,
  AUTO_BACKUP_RESTORE_ERROR,
  autoBackupState,
  deleteOldAutoBackups,
  formatAutoBackupTime,
  loadAutoBackupInfo,
  restoreLatestAutoBackup,
} from './autoBackup.js';

/**
 * Daily automatic on-device backup card. The manual file export/import in
 * BackupSection stays untouched right below it.
 */
export default function AutoBackupSection({
  autoBackup = {},
  onAutoBackupChange,
  requestConfirm,
  onBackupStatusChange,
}) {
  const [busy, setBusy] = useState('');
  const [restoreError, setRestoreError] = useState('');
  const [deleteError, setDeleteError] = useState('');
  const [message, setMessage] = useState('');
  const count = Math.max(0, Number(autoBackup.count) || 0);
  const error = autoBackup.error || '';
  const lastAutoLabel = autoBackup.lastAutoAt ? formatAutoBackupTime(autoBackup.lastAutoAt) : 'noch keine';
  const latestLabel = autoBackup.latestAt ? formatAutoBackupTime(autoBackup.latestAt) : '';

  const applySummary = (result, clearError = true) => {
    onAutoBackupChange?.(autoBackupState(result, clearError ? '' : error));
  };

  const handleRestore = async () => {
    if (busy) return;
    setBusy('restore');
    setRestoreError('');
    setDeleteError('');
    setMessage('');
    try {
      const result = await restoreLatestAutoBackup({
        storage: window.localStorage,
        now: new Date(),
      });
      if (!result.ok) {
        setRestoreError(result.error || AUTO_BACKUP_RESTORE_ERROR);
        applySummary(result, false);
        setBusy('');
        return;
      }
      const nextStatus = markRestoreDone(
        { exportedAt: result.restored?.exportedAt, now: new Date() },
        window.localStorage,
      );
      onBackupStatusChange?.(nextStatus);
      try {
        sessionStorage.setItem(STORAGE_KEYS.backupRestored, '1');
      } catch {
        // Session storage may be blocked; the reload still restores everything.
      }
      applySummary(result);
      setMessage('Sicherung wiederhergestellt. Dayclear wird neu geladen …');
      window.setTimeout(() => window.location.reload(), 500);
    } catch {
      setRestoreError(AUTO_BACKUP_RESTORE_ERROR);
      setBusy('');
    }
  };

  const requestRestore = () => {
    if (!count || busy || !requestConfirm) return;
    requestConfirm({
      title: 'Letzte Sicherung wiederherstellen?',
      message: `Dayclear sichert zuerst deinen jetzigen Stand. Danach werden deine aktuellen Daten durch die letzte Sicherung${
        latestLabel ? ` (${latestLabel})` : ''
      } ersetzt und die App neu geladen.`,
      confirmLabel: 'Wiederherstellen',
      onConfirm: () => {
        void handleRestore();
      },
    });
  };

  const performDelete = async () => {
    if (busy) return;
    setBusy('delete');
    setDeleteError('');
    setRestoreError('');
    setMessage('');
    try {
      const result = await deleteOldAutoBackups();
      if (!result.ok) {
        setDeleteError(result.error || AUTO_BACKUP_DELETE_ERROR);
        setBusy('');
        return;
      }
      const info = await loadAutoBackupInfo({ now: new Date() });
      applySummary(info);
      setMessage(
        result.deleted > 0
          ? 'Alte Sicherungen gelöscht.'
          : info.count > 0
            ? 'Die neueste Sicherung bleibt erhalten; ältere Sicherungen gibt es nicht.'
            : 'Es waren keine alten Sicherungen vorhanden.',
      );
    } catch {
      setDeleteError(AUTO_BACKUP_DELETE_ERROR);
    }
    setBusy('');
  };

  const requestDelete = () => {
    if (busy) return;
    if (!requestConfirm) {
      void performDelete();
      return;
    }
    requestConfirm({
      title: 'Alte Sicherungen löschen?',
      message:
        count > 1
          ? `Alle automatischen Sicherungen bis auf die neueste werden gelöscht (${count - 1} ältere). Die neueste Sicherung und die manuelle Sicherungsdatei bleiben erhalten.`
          : 'Ältere automatische Sicherungen werden gelöscht. Die neueste Sicherung und die manuelle Sicherungsdatei bleiben erhalten.',
      confirmLabel: 'Alte Sicherungen löschen',
      onConfirm: () => {
        void performDelete();
      },
    });
  };

  return (
    <section
      className="card glass settings-section auto-backup"
      aria-labelledby="auto-backup-title"
      data-auto-backup
    >
      <CardHead
        icon={ShieldCheck}
        tone="blue"
        titleId="auto-backup-title"
        title="Automatische Sicherung"
        subtitle="Beim ersten Öffnen jeden Tag automatisch auf diesem Gerät."
      />

      {error ? (
        <div className="auto-backup__error" role="alert" data-auto-backup-error>
          <TriangleAlert size={17} aria-hidden="true" />
          <div className="auto-backup__error-body">
            <p>{error || AUTO_BACKUP_ERROR}</p>
            <button
              type="button"
              className="btn btn--soft"
              data-auto-backup-delete
              onClick={requestDelete}
              disabled={busy === 'delete'}
            >
              <Trash2 size={16} aria-hidden="true" />
              {busy === 'delete' ? 'Wird gelöscht…' : 'Alte Sicherungen löschen'}
            </button>
          </div>
        </div>
      ) : null}

      <div className="auto-backup__rows">
        <div className="auto-backup__row">
          <span>Letzte automatische Sicherung</span>
          <strong data-auto-backup-last>{lastAutoLabel}</strong>
        </div>
        <div className="auto-backup__row">
          <span>Sicherungen auf diesem Gerät</span>
          <strong data-auto-backup-count>
            {count} von {AUTO_BACKUP_LIMIT}
          </strong>
        </div>
      </div>

      <div className="backup-actions auto-backup__actions">
        <button
          type="button"
          className="btn btn--primary"
          data-auto-backup-restore
          onClick={requestRestore}
          disabled={count === 0 || Boolean(busy)}
        >
          <ArchiveRestore size={17} aria-hidden="true" />
          {busy === 'restore' ? 'Wird wiederhergestellt…' : 'Wiederherstellen'}
        </button>
      </div>

      {restoreError ? (
        <p className="backup-feedback backup-feedback--error" role="alert">
          <TriangleAlert size={15} aria-hidden="true" />
          {restoreError}
        </p>
      ) : null}
      {deleteError ? (
        <p className="backup-feedback backup-feedback--error" role="alert">
          <TriangleAlert size={15} aria-hidden="true" />
          {deleteError}
        </p>
      ) : null}
      {message ? (
        <p className="backup-feedback backup-feedback--ok" role="status">
          <Check size={15} aria-hidden="true" />
          {message}
        </p>
      ) : null}

      <p className="settings-note">
        Dayclear sichert beim ersten Öffnen jeden Tag automatisch auf diesem Gerät. Die letzten
        sieben Sicherungen bleiben erhalten und werden nie ins Internet hochgeladen.
      </p>
    </section>
  );
}
