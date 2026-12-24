import AutoBackupSection from '../AutoBackupSection.jsx';
import PublicBackupSection from './PublicBackupSection.jsx';

export default function BackupSettingsSection({
  autoBackup,
  onAutoBackupChange,
  onBackupStatusChange,
  requestConfirm,
  backupStatus,
}) {
  return (
    <>
      <AutoBackupSection
        autoBackup={autoBackup}
        onAutoBackupChange={onAutoBackupChange}
        requestConfirm={requestConfirm}
        onBackupStatusChange={onBackupStatusChange}
      />

      <PublicBackupSection
        requestConfirm={requestConfirm}
        backupStatus={backupStatus}
        onBackupStatusChange={onBackupStatusChange}
      />
    </>
  );
}
