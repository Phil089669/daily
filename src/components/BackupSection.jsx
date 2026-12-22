import { useRef, useState } from 'react';
import {
  ArchiveRestore,
  Check,
  Download,
  FileUp,
  Info,
  KeyRound,
  ShieldAlert,
  ShieldCheck,
  TriangleAlert,
} from 'lucide-react';
import CardHead from './CardHead.jsx';
import {
  applyBackupLocal,
  backupFileName,
  buildBackup,
  describeBackup,
  validateBackup,
} from '../lib/backup.js';
import { backupApi } from '../lib/backupApi.js';
import {
  backupStatusInfo,
  markBackupDone,
  markRestoreDone,
} from '../lib/backupStatus.js';
import { pickText } from '../lib/runtime.js';
import { IS_PUBLIC_APP, STORAGE_KEYS } from '../lib/appVariant.js';
import { INPUT_CLEANED_STORAGE_KEY } from '../lib/cleanInput.js';
import { cleanPublicFileName, publicErrorMessage } from '../lib/publicInput.js';

const PUBLIC_BACKUP_FILE_LIMIT = 5 * 1024 * 1024;

function formatFileSize(bytes) {
  if (bytes < 1024) return `${bytes} Bytes`;
  if (bytes < 1024 * 1024) {
    return `${(bytes / 1024).toLocaleString('de-DE', { maximumFractionDigits: 1 })} KB`;
  }
  return `${(bytes / (1024 * 1024)).toLocaleString('de-DE', { maximumFractionDigits: 1 })} MB`;
}

function downloadTextFile(filename, text) {
  const blob = new Blob([text], { type: 'application/json' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  link.rel = 'noopener';
  document.body.appendChild(link);
  link.click();
  link.remove();
  window.setTimeout(() => URL.revokeObjectURL(url), 1500);
}

function contentsLine(info, showLearning = true, showGrades = true) {
  const c = info.counts;
  const parts = [
    `${c.tasks} ${c.tasks === 1 ? 'Aufgabe' : 'Aufgaben'}`,
    `${c.events} ${c.events === 1 ? 'Termin' : 'Termine'}`,
    `${c.projects} ${c.projects === 1 ? 'Projekt' : 'Projekte'}`,
    `${c.dayClosures} ${c.dayClosures === 1 ? 'Tagesabschluss' : 'Tagesabschlüsse'}`,
  ];
  if (!IS_PUBLIC_APP || showLearning) {
    parts.push(
      `Lernen (${c.subjects} ${c.subjects === 1 ? 'Fach' : 'Fächer'}, ${c.cards} ${c.cards === 1 ? 'Karte' : 'Karten'}, ${c.exams} ${c.exams === 1 ? 'Arbeit' : 'Arbeiten'})`,
    );
  }
  if (IS_PUBLIC_APP) {
    parts.push(
      `Plan ${c.plan || 'Frei'} (${c.aiActionsUsed || 0} KI-Aktionen in diesem Monat verbraucht)`,
    );
    parts.push(`${c.notes || 0} ${c.notes === 1 ? 'Notiz' : 'Notizen'}`);
    if (showGrades || c.grades > 0) {
      parts.push(`${c.grades || 0} ${c.grades === 1 ? 'Note' : 'Noten'}`);
    }
    parts.push(showLearning ? 'Erinnerungen & Timer' : 'Erinnerungen');
  } else {
    parts.push(`${c.trades} ${c.trades === 1 ? 'Trade' : 'Trades'}`, `Design ${c.design}`);
    parts.push('Erinnerungen & Lerntimer');
  }
  return parts.join(' · ');
}

function credentialsLine(info) {
  if (!info.accessIncluded) {
    return pickText(
      'Zugänge: nicht enthalten',
      'Zugänge: nicht enthalten (bleiben auf diesem PC unverändert)',
    );
  }
  if (!info.credentialKinds.length) {
    return 'Zugänge: eingeschlossen, aber in dieser Sicherung ist keiner hinterlegt';
  }
  return `Zugänge: enthalten (${info.credentialKinds.join(', ')})`;
}

function filesLine(info) {
  if (!info.filesIncluded) {
    return IS_PUBLIC_APP
      ? 'Fotos und PDFs: nicht in dieser Sicherung enthalten'
      : pickText(
          'Hochgeladene Lernmaterialien: nicht in dieser Sicherung enthalten',
          'Hochgeladene Lernmaterialien: nicht in dieser Sicherung enthalten (am PC nicht erreichbar)',
        );
  }
  const count = info.counts.learnFiles;
  return `Hochgeladene Lernmaterialien: ${count} ${count === 1 ? 'Datei' : 'Dateien'}`;
}

function BackupContents({ info, showLearning = true, showGrades = true }) {
  return (
    <ul className="backup-contents">
      <li>Stand: {info.exportedLabel}</li>
      <li>Inhalt: {contentsLine(info, showLearning, showGrades)}</li>
      <li>{filesLine(info)}</li>
      {IS_PUBLIC_APP ? null : <li>{credentialsLine(info)}</li>}
    </ul>
  );
}

/**
 * Backup and restore card for Settings. One JSON file holds all local browser
 * data, uploaded learning files and — only when explicitly selected — access
 * data (calendar link, WebUntis login, AI key, Kraken read-only keys).
 */
export default function BackupSection({
  requestConfirm,
  backupStatus,
  onBackupStatusChange,
  showLearning = true,
  showGrades = true,
}) {
  const status = backupStatusInfo(backupStatus, new Date());
  const [includeAccess, setIncludeAccess] = useState(false);
  const [exporting, setExporting] = useState(false);
  const [exportMessage, setExportMessage] = useState('');
  const [exportWarning, setExportWarning] = useState('');
  const [exportError, setExportError] = useState('');
  const [pending, setPending] = useState(null);
  const [fileError, setFileError] = useState('');
  const [restoreError, setRestoreError] = useState('');
  const [restoring, setRestoring] = useState(false);
  const fileInputRef = useRef(null);

  const handleDownload = async () => {
    if (exporting) return;
    setExporting(true);
    setExportError('');
    setExportWarning('');
    setExportMessage('');
    let serverBundle = null;
    let serverWarning = '';
    // The public app has no server: the backup is built purely from this browser.
    if (!IS_PUBLIC_APP) {
      try {
        serverBundle = await backupApi.exportServer(includeAccess);
      } catch (error) {
        if (includeAccess) {
          setExportError(
            error?.code === 'offline'
              ? pickText(
                  'Zugänge und Schlüssel lassen sich nur am PC sichern. Wähle die Sicherung ohne Zugänge.',
                  'Die Zugänge lassen sich gerade nicht lesen. Wähle die Sicherung ohne Zugänge oder starte Tagesklar am PC neu.',
                )
              : error?.message || 'Die Zugänge konnten nicht gelesen werden.',
          );
          setExporting(false);
          return;
        }
        if (error?.code !== 'offline') {
          setExportError(
            error?.message ||
              'Die Sicherung konnte nicht erstellt werden, weil die Lernmaterialien am PC nicht gelesen werden konnten.',
          );
          setExporting(false);
          return;
        }
        serverWarning = pickText(
          'Online sind Zugänge und hochgeladene Lernmaterialien nicht in dieser Sicherung enthalten; die übrigen Daten sind vollständig.',
          'Tagesklar am PC war nicht erreichbar. Hochgeladene Lernmaterialien fehlen in dieser Sicherung; die übrigen Daten sind vollständig.',
        );
        setExportWarning(serverWarning);
      }
    }
    try {
      const now = new Date();
      const backup = buildBackup({
        includeCredentials: includeAccess,
        access: serverBundle?.access ?? null,
        learnFiles: serverBundle?.learnFiles ?? [],
        learnFilesIncluded: Boolean(serverBundle),
        now,
      });
      const text = JSON.stringify(backup, null, 2);
      const name = backupFileName({ includeCredentials: includeAccess, now });
      const info = describeBackup(backup);
      downloadTextFile(name, text);
      const nextStatus = markBackupDone(now, window.localStorage);
      onBackupStatusChange?.(nextStatus);
      setExportMessage(
        `Sicherung „${name}“ heruntergeladen (${formatFileSize(new Blob([text]).size)}).${
          IS_PUBLIC_APP ? ' Fotos, PDFs und KI-Schlüssel sind nicht enthalten.' : ` ${credentialsLine(info)}.`
        }`,
      );
    } catch (error) {
      setExportError(
        IS_PUBLIC_APP
          ? publicErrorMessage(error, 'Die Sicherung konnte nicht erstellt werden.')
          : error?.message || 'Die Sicherung konnte nicht erstellt werden.',
      );
    }
    setExporting(false);
  };

  const handleFileChange = async (event) => {
    const file = event.target.files?.[0];
    // Allow selecting the same file again after an error.
    event.target.value = '';
    if (!file) return;
    setFileError('');
    setRestoreError('');
    setPending(null);
    if (IS_PUBLIC_APP) {
      const isJson = file.type === '' || file.type === 'application/json' || /\.json$/i.test(file.name);
      if (!isJson) {
        setFileError('Bitte wähle eine JSON-Sicherungsdatei aus.');
        return;
      }
      if (Number(file.size) > PUBLIC_BACKUP_FILE_LIMIT) {
        setFileError('Die Sicherungsdatei ist zu groß (höchstens 5 MB).');
        return;
      }
    }
    try {
      const text = await file.text();
      const backup = validateBackup(text);
      setPending({
        backup,
        fileName: IS_PUBLIC_APP ? cleanPublicFileName(file.name, 'sicherung.json', 120) : file.name,
        info: describeBackup(backup),
      });
    } catch (error) {
      setFileError(
        IS_PUBLIC_APP
          ? publicErrorMessage(
              error,
              'Die Sicherungsdatei konnte nicht gelesen werden. Bitte wähle eine Sicherung von Dayclear.',
            )
          : error?.message ||
              'Die Sicherungsdatei konnte nicht gelesen werden. Bitte wähle eine Sicherung von Tagesklar.',
      );
    }
  };

  const performRestore = async (backup) => {
    setRestoring(true);
    setRestoreError('');
    try {
      const server = backup.server;
      const restoreFiles = server.filesIncluded;
      if (!IS_PUBLIC_APP && (server.accessIncluded || restoreFiles)) {
        await backupApi.restoreServer({
          ...(server.accessIncluded ? { access: server.access } : {}),
          ...(restoreFiles ? { learnFiles: server.learnFiles } : {}),
        });
      }
      applyBackupLocal(backup);
      const nextStatus = markRestoreDone(
        { exportedAt: backup.exportedAt, now: new Date() },
        window.localStorage,
      );
      onBackupStatusChange?.(nextStatus);
      try {
        sessionStorage.setItem(STORAGE_KEYS.backupRestored, '1');
        if (IS_PUBLIC_APP && backup.cleanedInput) {
          sessionStorage.setItem(INPUT_CLEANED_STORAGE_KEY, '1');
        }
      } catch {
        // Session storage may be blocked; the reload still restores everything.
      }
      setPending(null);
      setRestoreError('');
      setExportMessage('Sicherung wiederhergestellt. Tagesklar wird neu geladen …');
      window.setTimeout(() => window.location.reload(), 500);
    } catch (error) {
      setRestoring(false);
      setRestoreError(
        IS_PUBLIC_APP
          ? publicErrorMessage(
              error,
              'Die Sicherung konnte nicht wiederhergestellt werden. Bitte versuche es noch einmal.',
            )
          : error?.message ||
              'Die Sicherung konnte nicht wiederhergestellt werden. Bitte versuche es noch einmal.',
      );
    }
  };

  const requestRestore = () => {
    if (!pending || !requestConfirm) return;
    const { backup, info } = pending;
    const filesText = IS_PUBLIC_APP
      ? 'Fotos in diesem Browser bleiben unverändert.'
      : info.filesIncluded
        ? backup.server.learnFiles.length
          ? `Hochgeladene Lernmaterialien werden durch die ${backup.server.learnFiles.length} ${backup.server.learnFiles.length === 1 ? 'Datei' : 'Dateien'} aus der Sicherung ersetzt.`
          : 'Hochgeladene Lernmaterialien auf diesem PC werden entfernt, weil die Sicherung keine enthält.'
        : 'Hochgeladene Lernmaterialien auf diesem PC bleiben unverändert.';
    const accessText = IS_PUBLIC_APP
      ? ''
      : !info.accessIncluded
        ? 'Die Zugänge auf diesem PC (Kalender, WebUntis, KI, Kraken) bleiben unverändert.'
        : info.credentialKinds.length
          ? `Die Zugänge auf diesem PC werden ersetzt: ${info.credentialKinds.join(', ')}.`
          : 'Die Sicherung enthält keine Zugänge; vorhandene Zugänge auf diesem PC werden entfernt.';
    requestConfirm({
      title: 'Sicherung wiederherstellen?',
      message: `Alle aktuellen Daten in Tagesklar werden durch die Sicherung vom ${info.exportedLabel} ersetzt: ${contentsLine(info, showLearning, showGrades)}. ${filesText} ${accessText} Danach lädt Tagesklar neu.`,
      confirmLabel: 'Sicherung wiederherstellen',
      onConfirm: () => {
        void performRestore(backup);
      },
    });
  };

  return (
    <section className="card glass settings-section" aria-labelledby="backup-title">
      <CardHead
        icon={ArchiveRestore}
        tone="blue"
        titleId="backup-title"
        title="Sicherung"
        subtitle="Alle lokalen Daten in einer Datei sichern und wieder einlesen."
      />

      <div className={`backup-status${status.due ? ' is-due' : ''}`} role="status">
        <span className="backup-status__icon" aria-hidden="true">
          {status.due ? <ShieldAlert size={18} /> : <ShieldCheck size={18} />}
        </span>
        <div className="backup-status__text">
          <strong>{status.label}</strong>
          <p>
            {status.due
              ? status.reminder
              : 'Deine Daten sind in einer Datei gesichert. Neue Änderungen seitdem sind noch nicht in der Datei.'}
          </p>
        </div>
        <span className={`pill${status.due ? ' backup-status__pill' : ' pill--muted'}`}>
          {status.due ? 'Sicherung fällig' : 'Gesichert'}
        </span>
      </div>

      <p className="settings-backup-text">
        {IS_PUBLIC_APP
          ? [
              'Eine Sicherung enthält Aufgaben, Termine, Projekte, Tagesabschlüsse, eigene Notizen',
              showGrades ? ', Noten' : '',
              showLearning
                ? ', Lernen (Fächer, Arbeiten, Materialien, Lernzettel, Karteikarten, Quiz, Lernpläne), Erinnerungen'
                : ', Erinnerungen',
              ', Plan und KI-Aktionszähler sowie Einstellungen. Fotos und dein KI-Schlüssel werden nicht in der Sicherung gespeichert. Alles bleibt bei dir, ohne Konto.',
            ].join('')
          : 'Eine Sicherung enthält Aufgaben, Termine, Projekte, Tagesabschlüsse, Lernen (Fächer, Arbeiten, Materialien, Lernzettel, Karteikarten, Quiz, Lernpläne), Trading, Erinnerungen sowie Design und Einstellungen. Hochgeladene Fotos und PDFs fürs Lernen liegen ebenfalls darin. Alles bleibt bei dir, ohne Konto.'}
      </p>

      {IS_PUBLIC_APP ? null : (
        <label className={`backup-toggle${includeAccess ? ' is-on' : ''}`}>
          <input
            type="checkbox"
            checked={includeAccess}
            onChange={(event) => setIncludeAccess(event.target.checked)}
            disabled={exporting || restoring}
          />
          <span className="backup-toggle__text">
            <strong>Zugänge und Schlüssel einschließen</strong>
            <span>
              Zusätzlich in der Datei: ICS-Kalenderadresse, WebUntis-Zugang, KI-Schlüssel mit
              Kostenstand und Kraken-Read-only-Schlüssel. Die Datei ist dann{' '}
              <strong>nicht verschlüsselt</strong> – bewahre sie sicher auf und teile sie nicht.
              Ohne Häkchen bleiben Zugänge auf diesem PC unverändert.
            </span>
          </span>
        </label>
      )}

      <div className="backup-actions">
        <button
          type="button"
          className="btn btn--primary"
          onClick={handleDownload}
          disabled={exporting || restoring}
        >
          <Download size={17} aria-hidden="true" />
          {exporting ? 'Sicherung wird erstellt…' : 'Sicherung herunterladen'}
        </button>
        <button
          type="button"
          className="btn btn--soft"
          onClick={() => fileInputRef.current?.click()}
          disabled={exporting || restoring}
        >
          <FileUp size={17} aria-hidden="true" />
          Sicherung wiederherstellen
        </button>
        <input
          ref={fileInputRef}
          type="file"
          accept=".json,application/json"
          className="backup-file-input"
          onChange={handleFileChange}
          aria-label="Sicherungsdatei auswählen"
          tabIndex={-1}
        />
      </div>

      {exportError ? (
        <p className="backup-feedback backup-feedback--error" role="alert">
          <TriangleAlert size={15} aria-hidden="true" />
          {exportError}
        </p>
      ) : null}
      {exportWarning ? (
        <p className="backup-feedback backup-feedback--note" role="status">
          <Info size={15} aria-hidden="true" />
          {exportWarning}
        </p>
      ) : null}
      {exportMessage ? (
        <p className="backup-feedback backup-feedback--ok" role="status">
          <Check size={15} aria-hidden="true" />
          {exportMessage}
        </p>
      ) : null}
      {fileError ? (
        <p className="backup-feedback backup-feedback--error" role="alert">
          <TriangleAlert size={15} aria-hidden="true" />
          {fileError}
        </p>
      ) : null}

      {pending ? (
        <div className="backup-preview" role="region" aria-label="Ausgewählte Sicherung">
          <div className="backup-preview__head">
            <span className="icon-tile icon-tile--sm tone-blue" aria-hidden="true">
              <ArchiveRestore size={16} />
            </span>
            <div>
              <strong>{pending.fileName}</strong>
              <p>Diese Sicherung wurde geprüft und kann eingelesen werden.</p>
            </div>
          </div>
          <BackupContents info={pending.info} showLearning={showLearning} showGrades={showGrades} />
          {IS_PUBLIC_APP && pending.info.containsSecrets ? (
            <p className="backup-preview__warning">
              <ShieldAlert size={15} aria-hidden="true" />
              Diese Sicherung enthält einen KI-Schlüssel oder Zugangsdaten. Dayclear übernimmt diese
              Daten nicht und entfernt sie beim Einlesen. Lösche die Datei danach sicher.
            </p>
          ) : null}
          {!IS_PUBLIC_APP && pending.info.includesCredentials ? (
            <p className="backup-preview__warning">
              <ShieldAlert size={15} aria-hidden="true" />
              Diese Sicherung enthält Zugänge. Beim Wiederherstellen werden die Zugänge auf diesem
              PC ersetzt.
            </p>
          ) : !IS_PUBLIC_APP && pending.info.accessIncluded ? (
            <p className="backup-preview__warning">
              <ShieldAlert size={15} aria-hidden="true" />
              Zugänge sind eingeschlossen, aber in dieser Sicherung ist keiner hinterlegt. Beim
              Wiederherstellen werden vorhandene Zugänge auf diesem PC entfernt.
            </p>
          ) : null}
          {pending.info.filesIncluded ? (
            <p className="backup-preview__note">
              <KeyRound size={14} aria-hidden="true" />
              Hochgeladene Lernmaterialien werden mit den Dateien aus der Sicherung abgeglichen.
            </p>
          ) : (
            <p className="backup-preview__note">
              <KeyRound size={14} aria-hidden="true" />
              {IS_PUBLIC_APP
                ? 'Fotos sind nicht in dieser Sicherung enthalten und bleiben in diesem Browser unverändert.'
                : pickText(
                    'Hochgeladene Lernmaterialien sind nicht in dieser Sicherung enthalten.',
                    'Hochgeladene Lernmaterialien sind nicht in dieser Sicherung enthalten und bleiben auf diesem PC unverändert.',
                  )}
            </p>
          )}
          {restoreError ? (
            <p className="backup-feedback backup-feedback--error" role="alert">
              <TriangleAlert size={15} aria-hidden="true" />
              {restoreError}
            </p>
          ) : null}
          <div className="backup-preview__actions">
            <button
              type="button"
              className="btn btn--soft"
              onClick={() => {
                setPending(null);
                setRestoreError('');
              }}
              disabled={restoring}
            >
              Abbrechen
            </button>
            <button
              type="button"
              className="btn btn--danger"
              onClick={requestRestore}
              disabled={restoring}
            >
              {restoring ? 'Wird wiederhergestellt…' : 'Sicherung einlesen und ersetzen'}
            </button>
          </div>
        </div>
      ) : null}

      <p className="settings-note">
        <ShieldAlert size={14} aria-hidden="true" />
        {IS_PUBLIC_APP
          ? 'Bewahre die Sicherungsdatei an einem sicheren Ort auf. Sie enthält deine Inhalte und Einstellungen, aber keine Fotos und keinen KI-Schlüssel. Es wird nichts ins Internet hochgeladen oder veröffentlicht.'
          : 'Bewahre die Sicherungsdatei an einem sicheren Ort auf. Ohne Zugänge enthält sie nur deine Inhalte und Einstellungen; mit Zugängen auch Schlüssel im Klartext. Es wird nichts ins Internet hochgeladen oder veröffentlicht.'}
      </p>
    </section>
  );
}
