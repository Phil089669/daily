import { useRef, useState } from 'react';
import {
  ArchiveRestore,
  Check,
  Download,
  FileUp,
  Info,
  LockKeyhole,
  ShieldAlert,
  ShieldCheck,
  TriangleAlert,
} from 'lucide-react';
import '../css/backupEncrypt.css';
import CardHead from '../../../src/components/CardHead.jsx';
import {
  backupStatusInfo,
  markBackupDone,
  markRestoreDone,
} from '../../../src/lib/backupStatus.js';
import { STORAGE_KEYS } from '../../../src/lib/appVariant.js';
import { INPUT_CLEANED_STORAGE_KEY } from '../../../src/lib/cleanInput.js';
import { cleanPublicFileName, publicErrorMessage } from '../../../src/lib/publicInput.js';
import { BACKUP_PASSWORD_TOO_SHORT_MESSAGE } from '../backupCrypto.js';
import {
  ENCRYPTED_BACKUP_DAMAGED_MESSAGE,
  PUBLIC_BACKUP_MAX_BYTES,
  WRONG_BACKUP_PASSWORD_MESSAGE,
  applyPublicBackup,
  backupFileName,
  buildPublicBackup,
  decryptPublicBackup,
  encryptedBackupFileName,
  encryptPublicBackup,
  inspectPublicBackup,
} from '../backupPublic.js';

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

function settingsSentence(info) {
  if (!info.appearanceIncluded) {
    return 'Erinnerungen (Darstellung ist nicht in dieser Datei und bleibt unverändert)';
  }
  return `Erinnerungen und Darstellung (${info.themeLabel})`;
}

function contentsSummary(info, { includeSettings = true } = {}) {
  const c = info.counts;
  const parts = [
    `${c.tasks} ${c.tasks === 1 ? 'Aufgabe' : 'Aufgaben'}`,
    `${c.projects} ${c.projects === 1 ? 'Projekt' : 'Projekte'}`,
    `${c.cards} ${c.cards === 1 ? 'Karte' : 'Karteikarten'}`,
    `${c.grades} ${c.grades === 1 ? 'Note' : 'Noten'}`,
    `${c.lessons} ${c.lessons === 1 ? 'Stunde' : 'Stunden'} im Stundenplan`,
    `${c.exams} ${c.exams === 1 ? 'Prüfung' : 'Prüfungen'}`,
  ];
  if (includeSettings) {
    parts.push(
      `Einstellungen (${info.appearanceIncluded ? `Erinnerungen, Darstellung ${info.themeLabel}` : 'Erinnerungen'})`,
    );
  }
  return parts.join(', ');
}

function extraSummary(info) {
  const c = info.counts;
  const parts = [
    `${c.subjects} ${c.subjects === 1 ? 'Fach' : 'Fächer'}`,
    `${c.events} ${c.events === 1 ? 'Termin' : 'Termine'}`,
    `${c.notes} ${c.notes === 1 ? 'Notiz' : 'Notizen'}`,
    `${c.dayClosures} ${c.dayClosures === 1 ? 'Tagesabschluss' : 'Tagesabschlüsse'}`,
    `${Number(info.mistakeCount) || 0} ${Number(info.mistakeCount) === 1 ? 'Eintrag' : 'Einträge'} im Fehlerheft`,
  ];
  if (info.counts.plan) parts.push(`Plan ${info.counts.plan}`);
  return parts.join(' · ');
}

function FileFacts({ info }) {
  return (
    <ul className="backup-contents dc-backup-facts">
      <li>Stand: {info.exportedLabel}</li>
      <li>Inhalt: {contentsSummary(info, { includeSettings: false })}</li>
      <li>
        Fehlerheft:{' '}
        {info.mistakeBookIncluded
          ? `${Number(info.mistakeCount) || 0} ${Number(info.mistakeCount) === 1 ? 'Eintrag' : 'Einträge'}${
              Number(info.mistakeSettledCount) > 0
                ? ` (davon ${Number(info.mistakeSettledCount)} gesessen)`
                : ''
            }`
          : 'nicht in dieser älteren Sicherung – startet leer'}
      </li>
      <li>Einstellungen: {settingsSentence(info)}</li>
      <li>Außerdem: {extraSummary(info)}</li>
      <li>Fotos und PDFs: nicht in dieser Datei; sie bleiben in diesem Browser unverändert.</li>
    </ul>
  );
}

function OverwriteFacts({ info }) {
  const current = info.current;
  const counts = current?.counts;
  return (
    <div className="dc-backup-overwrite" data-backup-overwrite>
      <h4>Was überschrieben wird</h4>
      <p>
        Alle aktuellen Daten in Dayclear werden durch die Sicherung vom {info.exportedLabel}{' '}
        ersetzt – nicht zusammengeführt. Danach lädt Dayclear neu.
      </p>
      <p className="dc-backup-overwrite__current" data-backup-current>
        {counts && current?.hasAnyData
          ? `Aktuell in diesem Browser: ${counts.tasks} Aufgaben, ${counts.projects} Projekte, ${counts.cards} Karten, ${counts.grades} Noten, ${counts.lessons} Stunden, ${counts.exams} Prüfungen, ${Number(current?.mistakeCount) || 0} Fehlerheft-Einträge und Einstellungen.`
          : 'Bisher sind in diesem Browser keine Daten gespeichert; die Sicherung wird neu eingelesen.'}
      </p>
      <p className="dc-backup-overwrite__note">
        {info.appearanceIncluded
          ? `Die Darstellung wird auf „${info.themeLabel}“ gesetzt. Fotos und PDFs bleiben unverändert.`
          : 'Die Darstellung bleibt wie bisher. Fotos und PDFs bleiben unverändert.'}
      </p>
    </div>
  );
}

/**
 * Public Dayclear backup card: one JSON file with every local area (tasks,
 * projects, cards, grades, timetable, exams, settings and appearance) plus a
 * preview that says what is in the file and what will be replaced.
 */
export default function PublicBackupSection({
  requestConfirm,
  backupStatus,
  onBackupStatusChange,
}) {
  const status = backupStatusInfo(backupStatus, new Date());
  const [exporting, setExporting] = useState(false);
  const [exportMessage, setExportMessage] = useState('');
  const [exportError, setExportError] = useState('');
  const [exportPassword, setExportPassword] = useState('');
  const [pending, setPending] = useState(null);
  const [pendingEncrypted, setPendingEncrypted] = useState(null);
  const [decryptPassword, setDecryptPassword] = useState('');
  const [decryptError, setDecryptError] = useState('');
  const [decrypting, setDecrypting] = useState(false);
  const [fileError, setFileError] = useState('');
  const [restoreError, setRestoreError] = useState('');
  const [restoring, setRestoring] = useState(false);
  const fileInputRef = useRef(null);
  const decryptInputRef = useRef(null);

  const handleDownload = async () => {
    if (exporting || restoring) return;
    setExportError('');
    setExportMessage('');
    setFileError('');
    const password = exportPassword;
    if (password && password.length < 8) {
      setExportError(BACKUP_PASSWORD_TOO_SHORT_MESSAGE);
      return;
    }
    setExporting(true);
    try {
      const now = new Date();
      if (password) {
        const result = await encryptPublicBackup({ now, password });
        const { envelope, envelopeText, fileName } = result;
        downloadTextFile(fileName, envelopeText);
        const nextStatus = markBackupDone(now, window.localStorage);
        onBackupStatusChange?.(nextStatus);
        setExportPassword('');
        setExportMessage(
          `Verschlüsselte Sicherung „${fileName}“ heruntergeladen (${formatFileSize(new Blob([envelopeText]).size)}). Geschützt mit AES-GCM (256 Bit) und PBKDF2 (${envelope.iterations.toLocaleString('de-DE')} Iterationen, zufälliges Salz). Ohne Passwort nicht lesbar; das Passwort wurde nicht gespeichert.`,
        );
      } else {
        const backup = buildPublicBackup({ now });
        const text = JSON.stringify(backup, null, 2);
        const name = backupFileName({ now });
        downloadTextFile(name, text);
        const nextStatus = markBackupDone(now, window.localStorage);
        onBackupStatusChange?.(nextStatus);
        setExportMessage(
          `Sicherung „${name}“ heruntergeladen (${formatFileSize(new Blob([text]).size)}). Ohne Passwort ist die Datei im Klartext lesbar. Eine Datei mit Aufgaben, Projekten, Karten, Noten, Stundenplan, Prüfungen, Fehlerheft und Einstellungen. Fotos und KI-Schlüssel sind nicht enthalten.`,
        );
      }
    } catch (error) {
      setExportError(publicErrorMessage(error, 'Die Sicherung konnte nicht erstellt werden.'));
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
    setPendingEncrypted(null);
    setDecryptPassword('');
    setDecryptError('');
    setExportMessage('');
    const isJson = file.type === '' || file.type === 'application/json' || /\.json$/i.test(file.name);
    if (!isJson) {
      setFileError(
        'Diese Datei passt nicht zu Dayclear. Bitte wähle eine JSON-Sicherungsdatei, die Dayclear unter Einstellungen → Sicherung erstellt hat.',
      );
      return;
    }
    if (Number(file.size) > PUBLIC_BACKUP_MAX_BYTES) {
      setFileError('Die Sicherungsdatei ist zu groß (höchstens 5 MB).');
      return;
    }
    try {
      const text = await file.text();
      const result = inspectPublicBackup(text);
      if (!result.ok) {
        setFileError(result.message);
        return;
      }
      const fileName = cleanPublicFileName(file.name, 'sicherung.json', 120);
      if (result.encrypted) {
        setPendingEncrypted({ envelope: result.envelope, fileName });
        return;
      }
      setPending({
        backup: result.backup,
        fileName,
        info: result.info,
      });
    } catch (error) {
      setFileError(
        publicErrorMessage(
          error,
          'Die Sicherungsdatei konnte nicht gelesen werden. Bitte wähle eine Sicherung von Dayclear.',
        ),
      );
    }
  };

  const handleDecrypt = async (event) => {
    event?.preventDefault();
    if (!pendingEncrypted || decrypting) return;
    if (!decryptPassword) {
      setDecryptError('Bitte gib das Passwort für die verschlüsselte Sicherung ein.');
      decryptInputRef.current?.focus();
      return;
    }
    setDecrypting(true);
    setDecryptError('');
    try {
      const result = await decryptPublicBackup(pendingEncrypted.envelope, decryptPassword);
      if (!result.ok) {
        setDecryptError(result.message || ENCRYPTED_BACKUP_DAMAGED_MESSAGE);
        setDecryptPassword('');
        setDecrypting(false);
        window.setTimeout(() => decryptInputRef.current?.focus(), 0);
        return;
      }
      setPending({
        backup: result.backup,
        fileName: pendingEncrypted.fileName,
        info: result.info,
        encrypted: true,
      });
      setPendingEncrypted(null);
      setDecryptPassword('');
    } catch (error) {
      setDecryptError(
        publicErrorMessage(error, WRONG_BACKUP_PASSWORD_MESSAGE),
      );
      setDecryptPassword('');
      window.setTimeout(() => decryptInputRef.current?.focus(), 0);
    }
    setDecrypting(false);
  };

  const cancelEncrypted = () => {
    setPendingEncrypted(null);
    setDecryptPassword('');
    setDecryptError('');
    setExportMessage('');
  };

  const performRestore = async (backup) => {
    setRestoring(true);
    setRestoreError('');
    try {
      applyPublicBackup(backup);
      const nextStatus = markRestoreDone(
        { exportedAt: backup.exportedAt, now: new Date() },
        window.localStorage,
      );
      onBackupStatusChange?.(nextStatus);
      try {
        sessionStorage.setItem(STORAGE_KEYS.backupRestored, '1');
        if (backup.cleanedInput) {
          sessionStorage.setItem(INPUT_CLEANED_STORAGE_KEY, '1');
        }
      } catch {
        // Session storage may be blocked; the reload still restores everything.
      }
      setPending(null);
      setExportMessage('Sicherung wiederhergestellt. Dayclear wird neu geladen …');
      window.setTimeout(() => window.location.reload(), 500);
    } catch (error) {
      setRestoring(false);
      setRestoreError(
        publicErrorMessage(
          error,
          'Die Sicherung konnte nicht wiederhergestellt werden. Bitte versuche es noch einmal.',
        ),
      );
    }
  };

  const requestRestore = () => {
    if (!pending || !requestConfirm) return;
    const { backup, info } = pending;
    requestConfirm({
      title: 'Sicherung wiederherstellen?',
      message: `Alle aktuellen Daten in Dayclear werden durch die Sicherung vom ${info.exportedLabel} ersetzt (nicht zusammengeführt): ${contentsSummary(info)}, ${Number(info.mistakeCount) || 0} ${Number(info.mistakeCount) === 1 ? 'Fehlerheft-Eintrag' : 'Fehlerheft-Einträge'}${info.mistakeBookIncluded ? '' : ' (ältere Sicherung ohne Fehlerheft: startet leer)'}. Danach lädt Dayclear neu. Fotos bleiben unverändert.`,
      confirmLabel: 'Daten ersetzen und neu laden',
      onConfirm: () => {
        void performRestore(backup);
      },
    });
  };

  return (
    <section className="card glass settings-section" aria-labelledby="backup-title" data-public-backup>
      <CardHead
        icon={ArchiveRestore}
        tone="blue"
        titleId="backup-title"
        title="Sicherung"
        subtitle="Alle Daten in einer Datei sichern und dieselbe Datei wieder einlesen."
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
        Eine Sicherung enthält alle lokalen Daten in einer JSON-Datei: Aufgaben, Projekte,
        Karteikarten, Noten, Stundenplan, Prüfungen, Termine, Notizen, Tagesabschlüsse, Lernen,
        Plan und KI-Aktionszähler, das Fehlerheft (Einträge, „gesessen“-Stand und bearbeitete
        Versuche) sowie Einstellungen (Erinnerungen und Darstellung hell/dunkel). Fotos und dein
        KI-Schlüssel werden nie gespeichert. Ältere Sicherungen ohne Fehlerheft lassen sich weiter
        einlesen und starten mit einem leeren Fehlerheft. Alles bleibt bei dir, ohne Konto.
      </p>

      <div className="field backup-password-field">
        <label htmlFor="backup-export-password">
          <LockKeyhole size={14} aria-hidden="true" />
          Passwort für die Sicherung (optional)
        </label>
        <input
          id="backup-export-password"
          type="password"
          value={exportPassword}
          onChange={(event) => {
            setExportPassword(event.target.value);
            if (exportError) setExportError('');
          }}
          autoComplete="new-password"
          placeholder="Mindestens 8 Zeichen"
          aria-describedby="backup-export-password-hint"
          disabled={exporting || restoring || decrypting}
          data-backup-password
        />
        <p className="field__hint" id="backup-export-password-hint">
          Mit Passwort wird die Datei mit AES-GCM verschlüsselt (Schlüssel per PBKDF2 mit 600.000
          Iterationen und zufälligem Salz). Das Passwort bleibt auf diesem Gerät, wird nirgends
          gespeichert und nicht hochgeladen. Ohne Passwort bleibt die Datei wie bisher lesbar.
        </p>
      </div>

      <div className="backup-actions">
        <button
          type="button"
          className="btn btn--primary"
          onClick={handleDownload}
          disabled={exporting || restoring || decrypting}
          data-backup-export
        >
          <Download size={17} aria-hidden="true" />
          {exporting
            ? 'Sicherung wird erstellt…'
            : exportPassword
              ? 'Verschlüsselte Sicherung herunterladen'
              : 'Sicherung herunterladen'}
        </button>
        <button
          type="button"
          className="btn btn--soft"
          onClick={() => fileInputRef.current?.click()}
          disabled={exporting || restoring}
          data-backup-import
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
        <p className="backup-feedback backup-feedback--error" role="alert" data-backup-error>
          <TriangleAlert size={15} aria-hidden="true" />
          {exportError}
        </p>
      ) : null}
      {exportMessage ? (
        <p className="backup-feedback backup-feedback--ok" role="status" data-backup-export-message>
          <Check size={15} aria-hidden="true" />
          {exportMessage}
        </p>
      ) : null}
      {fileError ? (
        <p className="backup-feedback backup-feedback--error" role="alert" data-backup-error>
          <TriangleAlert size={15} aria-hidden="true" />
          {fileError}
        </p>
      ) : null}

      {pendingEncrypted ? (
        <div
          className="backup-preview"
          role="region"
          aria-label="Verschlüsselte Sicherung"
          data-backup-encrypted-prompt
        >
          <div className="backup-preview__head">
            <span className="icon-tile icon-tile--sm tone-blue" aria-hidden="true">
              <LockKeyhole size={16} />
            </span>
            <div>
              <strong>{pendingEncrypted.fileName}</strong>
              <p>
                Diese Sicherung ist mit einem Passwort geschützt (AES-GCM). Gib das Passwort ein,
                um sie zu entschlüsseln und zu prüfen.
              </p>
            </div>
          </div>
          <form className="backup-decrypt" onSubmit={handleDecrypt}>
            <div className="field backup-password-field">
              <label htmlFor="backup-decrypt-password">Passwort der Sicherung</label>
              <input
                ref={decryptInputRef}
                id="backup-decrypt-password"
                type="password"
                value={decryptPassword}
                onChange={(event) => {
                  setDecryptPassword(event.target.value);
                  if (decryptError) setDecryptError('');
                }}
                autoComplete="current-password"
                aria-describedby="backup-decrypt-password-hint"
                disabled={decrypting}
                data-backup-decrypt-password
              />
              <p className="field__hint" id="backup-decrypt-password-hint">
                Das Passwort wird nur im Browser zum Entschlüsseln verwendet und weder gespeichert
                noch gesendet.
              </p>
            </div>
            {decryptError ? (
              <p
                className="backup-feedback backup-feedback--error"
                role="alert"
                data-backup-decrypt-error
              >
                <TriangleAlert size={15} aria-hidden="true" />
                {decryptError}
              </p>
            ) : null}
            <div className="backup-preview__actions">
              <button
                type="button"
                className="btn btn--soft"
                onClick={cancelEncrypted}
                disabled={decrypting}
              >
                Abbrechen
              </button>
              <button
                type="submit"
                className="btn btn--primary"
                disabled={decrypting}
                data-backup-decrypt
              >
                {decrypting ? 'Wird entschlüsselt…' : 'Entschlüsseln und prüfen'}
              </button>
            </div>
          </form>
        </div>
      ) : null}

      {pending ? (
        <div className="backup-preview" role="region" aria-label="Ausgewählte Sicherung" data-backup-preview>
          <div className="backup-preview__head">
            <span className="icon-tile icon-tile--sm tone-blue" aria-hidden="true">
              <ArchiveRestore size={16} />
            </span>
            <div>
              <strong>{pending.fileName}</strong>
              <p>
                {pending.encrypted
                  ? 'Diese verschlüsselte Sicherung wurde mit deinem Passwort entschlüsselt und kann eingelesen werden.'
                  : 'Diese Datei ist eine Dayclear-Sicherung und kann eingelesen werden.'}
              </p>
            </div>
          </div>

          <div className="dc-backup-block" data-backup-inside>
            <h4>Was in der Datei ist</h4>
            <FileFacts info={pending.info} />
          </div>

          <OverwriteFacts info={pending.info} />

          {pending.info.containsSecrets ? (
            <p className="backup-preview__warning">
              <ShieldAlert size={15} aria-hidden="true" />
              Diese Sicherung enthält einen KI-Schlüssel oder Zugangsdaten. Dayclear übernimmt diese
              Daten nicht und entfernt sie beim Einlesen. Lösche die Datei danach sicher.
            </p>
          ) : null}

          <p className="backup-preview__note">
            <Info size={14} aria-hidden="true" />
            Es wird nichts ins Internet hochgeladen. Die Datei bleibt auf diesem Gerät.
          </p>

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
              data-backup-restore-confirm
            >
              {restoring ? 'Wird wiederhergestellt…' : 'Sicherung einlesen und ersetzen'}
            </button>
          </div>
        </div>
      ) : null}

      <p className="settings-note">
        <ShieldAlert size={14} aria-hidden="true" />
        Bewahre die Sicherungsdatei an einem sicheren Ort auf. Ohne Passwort liegt sie im Klartext
        vor; mit Passwort schützt AES-GCM sie vor Mitlesen. Sie enthält deine Inhalte und
        Einstellungen, aber keine Fotos und keinen KI-Schlüssel. Es wird nichts ins Internet
        hochgeladen oder veröffentlicht.
      </p>
    </section>
  );
}
