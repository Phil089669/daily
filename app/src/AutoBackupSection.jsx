import { useState } from 'react';
import { ArchiveRestore, Check, ShieldCheck, Trash2, TriangleAlert } from 'lucide-react';
import CardHead from '../../src/components/CardHead.jsx';
import { STORAGE_KEYS } from '../../src/lib/appVariant.js';
import { markAutoRestoreDone } from '../../src/lib/backupStatus.js';
import {
  AUTO_BACKUP_BEFORE_CHANGE_MIN_MS,
  AUTO_BACKUP_DELETE_ERROR,
  AUTO_BACKUP_ERROR,
  AUTO_BACKUP_LIMIT,
  AUTO_BACKUP_RESTORE_ERROR,
  autoBackupKindLabel,
  autoBackupState,
  deleteOldAutoBackups,
  formatAutoBackupFullTime,
  loadAutoBackupInfo,
  restoreLatestAutoBackup,
} from './autoBackup.js';

/**
 * Automatic on-device backup card: the last three states before important
 * changes (plus daily open and restore safety states). The manual file
 * export/import in PublicBackupSection stays right below it.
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
  const entries = (Array.isArray(autoBackup.entries) ? autoBackup.entries : []).slice(
    0,
    AUTO_BACKUP_LIMIT,
  );
  const latestEntry = entries[0] || null;
  const latestLabel = latestEntry ? formatAutoBackupFullTime(latestEntry.createdAt) : '';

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
      const nextStatus = markAutoRestoreDone(new Date(), window.localStorage);
      onBackupStatusChange?.(nextStatus);
      try {
        sessionStorage.setItem(STORAGE_KEYS.backupRestored, 'auto');
      } catch {
        // Session storage may be blocked; the reload still restores everything.
      }
      applySummary(result);
      setMessage('Letzter Stand wiederhergestellt. Dayclear wird neu geladen …');
      window.setTimeout(() => window.location.reload(), 500);
    } catch {
      setRestoreError(AUTO_BACKUP_RESTORE_ERROR);
      setBusy('');
    }
  };

  const requestRestore = () => {
    if (!count || busy || !requestConfirm) return;
    requestConfirm({
      title: 'Letzten Stand wiederherstellen?',
      message: `Dayclear sichert zuerst deinen jetzigen Stand. Danach werden deine aktuellen Daten durch den letzten Stand${
        latestLabel ? ` (${latestLabel})` : ''
      } ersetzt und die App neu geladen.`,
      confirmLabel: 'Letzten Stand wiederherstellen',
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

  const seconds = Math.round(AUTO_BACKUP_BEFORE_CHANGE_MIN_MS / 1000);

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
        subtitle="Vor wichtigen Änderungen bleibt ein Stand auf diesem Gerät."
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
          <span>Letzter Stand</span>
          <strong data-auto-backup-last>{latestLabel || 'noch keine'}</strong>
        </div>
        <div className="auto-backup__row">
          <span>Stände auf diesem Gerät</span>
          <strong data-auto-backup-count>
            {count} von {AUTO_BACKUP_LIMIT}
          </strong>
        </div>
      </div>

      {entries.length ? (
        <ul className="auto-backup__list" data-auto-backup-list aria-label="Gespeicherte Stände">
          {entries.map((entry, index) => (
            <li
              key={entry.id || `${entry.createdAt || 'stand'}-${index}`}
              className="auto-backup__item"
              data-auto-backup-entry={entry.kind || 'auto'}
            >
              <span className="auto-backup__when">{formatAutoBackupFullTime(entry.createdAt)}</span>
              <span className="auto-backup__kind">{autoBackupKindLabel(entry.kind)}</span>
            </li>
          ))}
        </ul>
      ) : null}

      <div className="backup-actions auto-backup__actions">
        <button
          type="button"
          className="btn btn--primary"
          data-auto-backup-restore
          onClick={requestRestore}
          disabled={count === 0 || Boolean(busy)}
        >
          <ArchiveRestore size={17} aria-hidden="true" />
          {busy === 'restore' ? 'Wird wiederhergestellt…' : 'Letzten Stand wiederherstellen'}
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
        Beim ersten Öffnen am Tag und vor wichtigen Änderungen sichert Dayclear einen Stand auf
        diesem Gerät – höchstens alle {seconds} Sekunden und nicht bei jedem Tastendruck. Die
        letzten {AUTO_BACKUP_LIMIT} Stände bleiben erhalten; ältere werden automatisch entfernt.
        Alles bleibt lokal: kein Konto, und nichts wird an uns übertragen.
      </p>
    </section>
  );
}
