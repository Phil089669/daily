import { ArchiveRestore, CheckCircle2, Sparkles, TriangleAlert, WifiOff, X } from 'lucide-react';
import { INVISIBLE_INPUT_NOTICE } from '../../../src/lib/cleanInput.js';

/** Banners above the active view: input cleanup, restore, backup, offline, storage. */
export default function AppNotices({
  inputNotice,
  onDismissInputNotice,
  restoreNotice,
  onDismissRestoreNotice,
  autoBackup,
  view,
  onDeleteOldBackups,
  autoBackupDeleting,
  online,
  showBackupReminder,
  backupInfo,
  onOpenBackup,
  storageOk,
}) {
  return (
    <>
      {inputNotice ? (
        <div className="notice-banner notice-banner--ok" role="status" aria-live="polite">
          <Sparkles size={18} aria-hidden="true" />
          <div>
            <p>{INVISIBLE_INPUT_NOTICE}</p>
          </div>
          <button
            type="button"
            className="icon-btn icon-btn--quiet notice-banner__close"
            onClick={onDismissInputNotice}
            aria-label="Hinweis schließen"
            title="Schließen"
          >
            <X size={15} />
          </button>
        </div>
      ) : null}
      {restoreNotice ? (
        <div className="notice-banner notice-banner--ok" role="status" aria-live="polite">
          <CheckCircle2 size={18} aria-hidden="true" />
          <div>
            <strong>Sicherung wiederhergestellt.</strong>
            <p>
              {restoreNotice === 'auto'
                ? 'Dein letzter Stand auf diesem Gerät wurde aus der automatischen Sicherung wiederhergestellt – nicht aus einer Datei. Eine Sicherungsdatei bleibt der Schutz, wenn der Browser Speicher löscht.'
                : 'Deine Daten, Einstellungen und Erinnerungen wurden aus der Datei geladen.'}
            </p>
          </div>
          <button
            type="button"
            className="icon-btn icon-btn--quiet notice-banner__close"
            onClick={onDismissRestoreNotice}
            aria-label="Hinweis schließen"
            title="Schließen"
          >
            <X size={15} />
          </button>
        </div>
      ) : null}
      {autoBackup.error && view !== 'settings' ? (
        <div className="notice-banner notice-banner--error" role="alert" data-auto-backup-banner>
          <TriangleAlert size={18} aria-hidden="true" />
          <div>
            <p>{autoBackup.error}</p>
          </div>
          <button
            type="button"
            className="btn btn--soft btn--sm notice-banner__action"
            onClick={onDeleteOldBackups}
            disabled={autoBackupDeleting}
          >
            Alte Sicherungen löschen
          </button>
        </div>
      ) : null}
      {!online ? (
        <div className="offline-banner" role="status" aria-live="polite">
          <WifiOff size={18} aria-hidden="true" />
          <div>
            <strong>Du bist offline.</strong>
            <p>
              Das geht offline: App öffnen, Aufgaben, Stundenplan und Lernkarten bearbeiten sowie
              rechtliche Seiten lesen. Deine Eingaben bleiben in diesem Browser.
            </p>
            <p className="offline-banner__list">
              Das braucht Internet: KI-Funktionen, ICS-Link-Import und Foto-Erkennung.
            </p>
          </div>
        </div>
      ) : null}

      {showBackupReminder ? (
        <div className="notice-banner notice-banner--backup" role="status">
          <ArchiveRestore size={18} aria-hidden="true" />
          <div>
            <strong>{backupInfo.never ? 'Noch keine Sicherung' : backupInfo.label}.</strong>
            <p>
              {backupInfo.never
                ? 'Lade eine Sicherungsdatei herunter, damit deine Daten nicht verloren gehen. Eine Datei reicht – ohne Server und ohne Konto.'
                : `${backupInfo.reminder} Eine Sicherungsdatei reicht – ohne Server und ohne Konto.`}
            </p>
          </div>
          <button type="button" className="btn btn--soft btn--sm notice-banner__action" onClick={onOpenBackup}>
            Zur Sicherung
          </button>
        </div>
      ) : null}

      {!storageOk ? (
        <div className="alert-banner" role="alert">
          <TriangleAlert size={17} aria-hidden="true" />
          Speichern im Browser ist nicht möglich – der Speicher ist voll oder gesperrt. Deine
          Änderungen gehen beim Neuladen verloren; lade vorher eine Sicherung herunter.
        </div>
      ) : null}
    </>
  );
}
