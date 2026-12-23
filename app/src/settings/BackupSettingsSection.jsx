import AutoBackupSection from '../AutoBackupSection.jsx';
import BackupSection from '../../../src/components/BackupSection.jsx';

export default function BackupSettingsSection({
  autoBackup,
  onAutoBackupChange,
  onBackupStatusChange,
  requestConfirm,
  backupStatus,
  learningSelected,
  showGrades,
}) {
  return (
      <>
      <AutoBackupSection
        autoBackup={autoBackup}
        onAutoBackupChange={onAutoBackupChange}
        requestConfirm={requestConfirm}
        onBackupStatusChange={onBackupStatusChange}
      />

      <BackupSection
        requestConfirm={requestConfirm}
        backupStatus={backupStatus}
        onBackupStatusChange={onBackupStatusChange}
        showLearning={learningSelected}
        showGrades={showGrades}
      />
      </>
  );
}
