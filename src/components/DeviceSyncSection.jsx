import { useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowLeftRight,
  Camera,
  Check,
  ClipboardPaste,
  Copy,
  ImageUp,
  QrCode,
  RefreshCw,
  ShieldCheck,
  Smartphone,
  TriangleAlert,
} from 'lucide-react';
import CardHead from './CardHead.jsx';
import {
  SYNC_MAX_CHARS,
  SYNC_PREFIX,
  SYNC_PREFIX_Z,
  SYNC_QR_MAX_CHARS,
  buildSyncCode,
  formatSyncCounts,
  formatSyncRelation,
  formatSyncTimestamp,
  hasSyncableData,
  previewSyncCode,
  summarizeMerge,
} from '../lib/deviceSync.js';
import { createQrMatrix, qrSvgMarkup, qrSvgPath } from '../lib/qr.js';
import { decodeQrFromImageFile } from '../lib/qrImage.js';

const PREVIEW_KEYS = [
  'tasks',
  'subjects',
  'cards',
  'exams',
  'examSubjects',
  'notes',
  'materials',
  'quizzes',
  'missedQuestions',
  'mockAttempts',
  'plans',
  'sessions',
  'reviews',
  'trainerTopics',
  'trainerAttempts',
  'trainerReviews',
];

const PRIMARY_TILES = [
  { key: 'tasks', one: 'Aufgabe', many: 'Aufgaben' },
  { key: 'subjects', one: 'Fach', many: 'Fächer' },
  { key: 'cards', one: 'Karte', many: 'Karten' },
  { key: 'exams', one: 'Prüfung', many: 'Prüfungen' },
];

const EXTRA_KEYS = [
  'notes',
  'materials',
  'quizzes',
  'missedQuestions',
  'mockAttempts',
  'plans',
  'sessions',
  'reviews',
];

const QR_PREVIEW_WIDTH = 320;

function QrImage({ matrix }) {
  const path = useMemo(() => qrSvgPath(matrix), [matrix]);
  const dimension = matrix.size + 8;
  return (
    <svg
      className="sync-qr__svg"
      viewBox={`0 0 ${dimension} ${dimension}`}
      role="img"
      aria-label="QR-Code für den Geräte-Abgleich"
      shapeRendering="crispEdges"
    >
      <rect width={dimension} height={dimension} fill="#ffffff" />
      <path d={path} fill="#000000" />
    </svg>
  );
}

function CountTiles({ counts }) {
  return (
    <div className="sync-count-grid">
      {PRIMARY_TILES.map((tile) => (
        <div className="sync-count" key={tile.key}>
          <strong>{counts?.[tile.key] ?? 0}</strong>
          <span>{counts?.[tile.key] === 1 ? tile.one : tile.many}</span>
        </div>
      ))}
    </div>
  );
}

function downloadSvgFile(filename, markup) {
  const blob = new Blob([markup], { type: 'image/svg+xml;charset=utf-8' });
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

/**
 * Device-to-device sync card for Settings: generate a copyable/QR code on one
 * device, paste or scan it on the other and merge without duplicates. Uses no
 * server; photos and PDFs never go into a code.
 */
export default function DeviceSyncSection({ state, onMergeSync }) {
  const [mode, setMode] = useState('full');
  const [generating, setGenerating] = useState(false);
  const [genError, setGenError] = useState('');
  const [result, setResult] = useState(null);
  const [copied, setCopied] = useState(false);
  const [copyError, setCopyError] = useState('');
  const [pasteText, setPasteText] = useState('');
  const [checking, setChecking] = useState(false);
  const [imageBusy, setImageBusy] = useState(false);
  const [pasteError, setPasteError] = useState('');
  const [preview, setPreview] = useState(null);
  const [merging, setMerging] = useState(false);
  const [mergeMessage, setMergeMessage] = useState('');
  const [mergeError, setMergeError] = useState('');
  const [scanning, setScanning] = useState(false);
  const [scanError, setScanError] = useState('');
  const [scanNote, setScanNote] = useState('');
  const codeOutRef = useRef(null);
  const imageInputRef = useRef(null);
  const videoRef = useRef(null);
  const streamRef = useRef(null);
  const scanTimerRef = useRef(null);
  const scanStartTimerRef = useRef(null);
  const scanActiveRef = useRef(false);

  const canSync = hasSyncableData(state);
  const canScan =
    typeof window !== 'undefined' &&
    typeof window.BarcodeDetector === 'function' &&
    Boolean(navigator.mediaDevices?.getUserMedia);

  const qrMatrix = useMemo(() => {
    if (!result?.ok || !result.qrAvailable) return null;
    try {
      return createQrMatrix(result.text);
    } catch {
      return null;
    }
  }, [result]);

  const stopScan = (updateState = true) => {
    scanActiveRef.current = false;
    if (scanTimerRef.current) {
      window.clearTimeout(scanTimerRef.current);
      scanTimerRef.current = null;
    }
    if (scanStartTimerRef.current) {
      window.clearTimeout(scanStartTimerRef.current);
      scanStartTimerRef.current = null;
    }
    const video = videoRef.current;
    if (video) {
      try {
        video.pause();
      } catch {
        // Ignore pause errors while the element is being removed.
      }
      video.srcObject = null;
    }
    const stream = streamRef.current;
    if (stream) {
      for (const track of stream.getTracks()) {
        try {
          track.stop();
        } catch {
          // Camera track already ended.
        }
      }
      streamRef.current = null;
    }
    if (updateState) setScanning(false);
  };

  useEffect(
    () => () => {
      stopScan(false);
    },
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [],
  );

  const generateCode = async (overrideMode) => {
    if (generating) return;
    const nextMode = overrideMode || mode;
    setMode(nextMode);
    setGenerating(true);
    setGenError('');
    setCopyError('');
    setCopied(false);
    setMergeMessage('');
    setMergeError('');
    try {
      const next = await buildSyncCode(state, { mode: nextMode, now: new Date() });
      setResult(next);
    } catch (error) {
      setResult(null);
      setGenError(error?.message || 'Der Abgleich-Code konnte nicht erzeugt werden.');
    } finally {
      setGenerating(false);
    }
  };

  const copyCode = async () => {
    if (!result?.ok) return;
    setCopyError('');
    try {
      await navigator.clipboard.writeText(result.text);
      setCopied(true);
    } catch {
      const element = codeOutRef.current;
      if (element) {
        element.focus();
        element.select();
        try {
          const ok = document.execCommand('copy');
          if (ok) setCopied(true);
          else setCopyError('Kopieren hat nicht geklappt. Wähle den Text im Feld aus und kopiere ihn von Hand.');
        } catch {
          setCopyError('Kopieren hat nicht geklappt. Wähle den Text im Feld aus und kopiere ihn von Hand.');
        }
      } else {
        setCopyError('Kopieren hat nicht geklappt. Wähle den Text im Feld aus und kopiere ihn von Hand.');
      }
    }
  };

  const saveQr = () => {
    if (!qrMatrix) return;
    downloadSvgFile('tagesklar-abgleich-qr.svg', qrSvgMarkup(qrMatrix));
  };

  const checkCode = async (rawValue) => {
    const value = typeof rawValue === 'string' ? rawValue : pasteText;
    if (checking) return;
    if (!String(value || '').trim()) {
      setPasteError('Füge zuerst einen Abgleich-Code ein.');
      setPreview(null);
      return;
    }
    setChecking(true);
    setPasteError('');
    setMergeError('');
    setMergeMessage('');
    setPreview(null);
    setScanNote('');
    try {
      const next = await previewSyncCode(value, state, { now: new Date() });
      setPreview(next);
    } catch (error) {
      setPasteError(error?.message || 'Der Abgleich-Code konnte nicht gelesen werden.');
    } finally {
      setChecking(false);
    }
  };

  const startScan = async () => {
    if (scanning || checking) return;
    setScanError('');
    setScanNote('');
    setPasteError('');
    setPreview(null);
    setMergeError('');
    setMergeMessage('');
    if (!canScan) {
      setScanError(
        'Kamera-Scannen geht in diesem Browser nicht. Kopiere den Code auf dem anderen Gerät und füge ihn hier ein.',
      );
      return;
    }
    let detector;
    try {
      detector = new window.BarcodeDetector({ formats: ['qr_code'] });
    } catch {
      setScanError(
        'Kamera-Scannen geht in diesem Browser nicht. Kopiere den Code auf dem anderen Gerät und füge ihn hier ein.',
      );
      return;
    }
    let stream;
    try {
      stream = await navigator.mediaDevices.getUserMedia({
        video: { facingMode: { ideal: 'environment' } },
        audio: false,
      });
    } catch {
      setScanError('Kein Kamerazugriff. Erlaube die Kamera oder wähle ein Bild aus der Galerie.');
      return;
    }
    streamRef.current = stream;
    scanActiveRef.current = true;
    setScanning(true);
    setScanNote('QR-Code in den Rahmen halten …');

    const scanTick = async () => {
      if (!scanActiveRef.current) return;
      const video = videoRef.current;
      if (video && video.readyState >= 2) {
        try {
          const codes = await detector.detect(video);
          const hit = codes.find(
            (code) =>
              typeof code.rawValue === 'string' &&
              (code.rawValue.startsWith(SYNC_PREFIX) ||
                code.rawValue.startsWith(SYNC_PREFIX_Z)),
          );
          if (hit) {
            const value = hit.rawValue;
            stopScan();
            setPasteText(value);
            await checkCode(value);
            return;
          }
        } catch {
          // A single failed frame is normal while the camera focuses.
        }
      }
      if (scanActiveRef.current) {
        scanTimerRef.current = window.setTimeout(scanTick, 350);
      }
    };

    scanStartTimerRef.current = window.setTimeout(() => {
      const video = videoRef.current;
      if (video && streamRef.current) {
        video.srcObject = streamRef.current;
        try {
          const playing = video.play();
          if (playing?.catch) playing.catch(() => {});
        } catch {
          // Ignore autoplay errors; the next tick still tries to read frames.
        }
      }
      scanTick();
    }, 80);
  };

  const handleImageFile = async (file) => {
    if (!file || imageBusy || checking) return;
    setImageBusy(true);
    setScanError('');
    setScanNote('Bild wird gelesen …');
    setPasteError('');
    setMergeError('');
    setMergeMessage('');
    setPreview(null);
    try {
      const decoded = await decodeQrFromImageFile(file);
      const value = String(decoded?.value || '').trim();
      if (!value.startsWith(SYNC_PREFIX) && !value.startsWith(SYNC_PREFIX_Z)) {
        setPasteText('');
        setScanNote('');
        setScanError(
          'Der QR-Code auf dem Bild ist kein Tagesklar-Abgleich-Code. Nutze den Code aus Einstellungen → Geräte-Abgleich.',
        );
        return;
      }
      setPasteText(value);
      setScanNote('');
      await checkCode(value);
      setScanError('');
    } catch (error) {
      setScanNote('');
      setScanError(error?.message || 'Das Bild konnte nicht gelesen werden.');
    } finally {
      setImageBusy(false);
    }
  };

  const discardPreview = () => {
    setPreview(null);
    setPasteError('');
    setMergeError('');
  };

  const applyMerge = async () => {
    if (!preview || merging || !onMergeSync) return;
    setMerging(true);
    setMergeError('');
    setMergeMessage('');
    try {
      const summary = await onMergeSync(preview.bundle);
      setMergeMessage(`Zusammengeführt. ${summarizeMerge(summary)}`);
      setPreview(null);
      setPasteText('');
      setPasteError('');
      setScanNote('');
    } catch (error) {
      setMergeError(error?.message || 'Der Code konnte nicht zusammengeführt werden.');
    } finally {
      setMerging(false);
    }
  };

  const changePasteText = (value) => {
    setPasteText(value);
    setPasteError('');
    setMergeError('');
    setMergeMessage('');
    setScanNote('');
    if (preview) setPreview(null);
  };

  const selectMode = (nextMode) => {
    if (nextMode === mode) return;
    setMode(nextMode);
    setResult(null);
    setGenError('');
    setCopied(false);
    setCopyError('');
  };

  const previewTraining = preview
    ? formatSyncCounts(preview.counts, ['trainerTopics', 'trainerAttempts', 'trainerReviews'])
    : '';
  const previewExtra = preview ? formatSyncCounts(preview.counts, EXTRA_KEYS) : '';
  const previewAdded = preview ? formatSyncCounts(preview.summary.added, PREVIEW_KEYS) : '';
  const previewUpdated = preview ? formatSyncCounts(preview.summary.updated, PREVIEW_KEYS) : '';

  return (
    <section className="card glass settings-section" aria-labelledby="device-sync-title">
      <CardHead
        icon={ArrowLeftRight}
        tone="teal"
        titleId="device-sync-title"
        title="Geräte-Abgleich"
        subtitle="Handy und PC ohne Konto zusammenbringen."
      />

      <p className="settings-backup-text">
        Erzeuge auf einem Gerät einen Abgleich-Code und füge ihn auf dem anderen Gerät ein.
        Aufgaben, Fächer, Prüfungen, Lernfortschritt, Karteikarten und Trainingsdaten werden
        zusammengeführt statt überschrieben. Tagesabschlüsse kommen nur über die Sicherung mit.
        Beide Geräte brauchen dafür kein Internet und kein Konto.
      </p>

      <div className="sync-flow" aria-hidden="true">
        <span>
          <Smartphone size={15} /> Gerät A: Code erzeugen
        </span>
        <span>
          <ArrowLeftRight size={15} /> Gerät B: Code einfügen und zusammenführen
        </span>
      </div>

      <div className="sync-block">
        <h3 className="sync-subtitle">Code erzeugen</h3>
        <p className="sync-step-text">
          Wähle, wie viel mitkommt. Der Code wird als Text und – wenn er kurz genug ist – als
          QR-Bild ausgegeben.
        </p>
        <div className="sync-mode" role="group" aria-label="Umfang des Abgleich-Codes">
          <button
            type="button"
            className={`sync-mode__btn${mode === 'full' ? ' is-active' : ''}`}
            aria-pressed={mode === 'full'}
            onClick={() => selectMode('full')}
          >
            Alles
          </button>
          <button
            type="button"
            className={`sync-mode__btn${mode === 'important' ? ' is-active' : ''}`}
            aria-pressed={mode === 'important'}
            onClick={() => selectMode('important')}
          >
            Nur Wichtiges
          </button>
        </div>
        <p className="sync-mode-note">
          {mode === 'full'
            ? 'Alles: Aufgaben, Fächer, Prüfungen, Karten, Lernfortschritt, Trainingsdaten, Lernzettel und Textmaterialien.'
            : 'Nur Wichtiges: Aufgaben, Fächer, Prüfungen, Karten und Trainingsdaten – ohne Lernzettel, Textmaterialien, Quizverlauf, Probeklausuren, Lernpläne, Lerntimer-Sitzungen und Kartenverlauf.'}
        </p>
        <p className="sync-exclude">
          <strong>Fotos und PDFs bleiben außen vor.</strong> Termine, Projekte, Trading,
          Tagesabschlüsse, Einstellungen und Zugänge sind ebenfalls nicht im Code.
        </p>

        <div className="backup-actions">
          <button
            type="button"
            className="btn btn--primary"
            onClick={() => generateCode()}
            disabled={generating || !canSync}
          >
            <QrCode size={17} aria-hidden="true" />
            {generating ? 'Code wird erzeugt…' : 'Code erzeugen'}
          </button>
        </div>
        {!canSync ? (
          <p className="sync-hint" role="note">
            Es gibt noch keine Aufgaben oder Lerndaten, die übertragen werden könnten.
            Tagesabschlüsse überträgst du mit der Sicherungsdatei.
          </p>
        ) : null}
        {genError ? (
          <p className="backup-feedback backup-feedback--error" role="alert">
            <TriangleAlert size={15} aria-hidden="true" />
            {genError}
          </p>
        ) : null}

        {result?.tooLarge ? (
          <div className="sync-limit" role="alert">
            <TriangleAlert size={17} aria-hidden="true" />
            <div>
              <strong>Code zu groß</strong>
              <p>{result.message}</p>
              {result.mode === 'full' ? (
                <button
                  type="button"
                  className="btn btn--soft btn--sm"
                  onClick={() => generateCode('important')}
                  disabled={generating}
                >
                  Nur Wichtiges erzeugen
                </button>
              ) : null}
            </div>
          </div>
        ) : null}

        {result?.ok ? (
          <div className="sync-result" role="region" aria-label="Erzeugter Abgleich-Code">
            <div className="sync-result__head">
              <strong>Code erzeugt</strong>
              <span className="pill">
                {result.chars.toLocaleString('de-DE')} von{' '}
                {SYNC_MAX_CHARS.toLocaleString('de-DE')} Zeichen
              </span>
            </div>
            <p className="sync-hint">
              {mode === 'full' ? 'Umfang: Alles' : 'Umfang: Nur Wichtiges'}
              {result.omittedTrainerAttempts > 0
                ? ` · ${result.omittedTrainerAttempts} ältere ${
                    result.omittedTrainerAttempts === 1
                      ? 'Trainingsaufgabe passt'
                      : 'Trainingsaufgaben passen'
                  } nicht mehr hinein und bleiben auf diesem Gerät.`
                : ''}
            </p>
            <label className="sync-code-label" htmlFor="sync-code-out">
              Abgleich-Code (kopieren)
            </label>
            <textarea
              id="sync-code-out"
              ref={codeOutRef}
              className="sync-code-text"
              value={result.text}
              readOnly
              rows={4}
              spellCheck={false}
              onFocus={(event) => event.target.select()}
            />
            <div className="sync-code-actions">
              <button type="button" className="btn btn--primary btn--sm" onClick={copyCode}>
                {copied ? (
                  <Check size={15} aria-hidden="true" />
                ) : (
                  <Copy size={15} aria-hidden="true" />
                )}
                {copied ? 'Kopiert' : 'Code kopieren'}
              </button>
              <button
                type="button"
                className="btn btn--soft btn--sm"
                onClick={() => generateCode(mode)}
                disabled={generating}
              >
                <RefreshCw size={15} aria-hidden="true" />
                Neu erzeugen
              </button>
              {qrMatrix ? (
                <button type="button" className="btn btn--soft btn--sm" onClick={saveQr}>
                  QR-Bild speichern
                </button>
              ) : null}
            </div>
            {copyError ? (
              <p className="backup-feedback backup-feedback--error" role="alert">
                <TriangleAlert size={15} aria-hidden="true" />
                {copyError}
              </p>
            ) : null}
            {copied ? (
              <p className="sync-copied" role="status">
                <Check size={14} aria-hidden="true" />
                In die Zwischenablage kopiert.
              </p>
            ) : null}

            {qrMatrix ? (
              <div className="sync-qr">
                <div
                  className="sync-qr__frame"
                  style={{ width: `min(${QR_PREVIEW_WIDTH}px, 100%)` }}
                >
                  <QrImage matrix={qrMatrix} />
                </div>
                <p className="sync-qr__caption">
                  Fotografiere dieses Bild mit dem anderen Gerät ab oder kopiere den Text oben
                  und füge ihn auf dem anderen Gerät unter „Code einfügen“ ein.
                </p>
              </div>
            ) : (
              <>
                <p className="sync-hint sync-hint--qr" role="note">
                  Ein QR-Bild geht nur bis {SYNC_QR_MAX_CHARS.toLocaleString('de-DE')} Zeichen;
                  dieser Code hat {result.chars.toLocaleString('de-DE')} Zeichen. Kopiere den Text.
                  Mit weniger Daten („Nur Wichtiges“) passt er vielleicht in ein QR-Bild.
                </p>
                {mode === 'full' ? (
                  <div className="sync-code-actions">
                    <button
                      type="button"
                      className="btn btn--soft btn--sm"
                      onClick={() => generateCode('important')}
                      disabled={generating}
                    >
                      Nur Wichtiges mit QR erzeugen
                    </button>
                  </div>
                ) : null}
              </>
            )}
          </div>
        ) : null}
      </div>

      <div className="sync-block sync-block--paste">
        <div className="sync-paste-head">
          <h3 className="sync-subtitle">Code einfügen</h3>
          <div className="sync-scan-actions">
            <button
              type="button"
              className="btn btn--soft btn--sm"
              onClick={() => imageInputRef.current?.click()}
              disabled={scanning || checking || imageBusy}
            >
              <ImageUp size={15} aria-hidden="true" />
              {imageBusy ? 'Bild wird gelesen …' : 'Bild aus Galerie wählen'}
            </button>
            {canScan ? (
              <button
                type="button"
                className="btn btn--soft btn--sm"
                onClick={startScan}
                disabled={scanning || checking || imageBusy}
              >
                <Camera size={15} aria-hidden="true" />
                {scanning ? 'Kamera läuft…' : 'QR mit Kamera scannen'}
              </button>
            ) : null}
            <input
              ref={imageInputRef}
              type="file"
              accept="image/*"
              className="sync-image-input"
              tabIndex={-1}
              aria-hidden="true"
              onChange={(event) => {
                const file = event.target.files?.[0];
                event.target.value = '';
                handleImageFile(file);
              }}
            />
          </div>
        </div>
        <p className="sync-step-text">
          Auf dem anderen Gerät den Code einfügen. Vor dem Übernehmen siehst du, was drin ist
          und ob der Code neuer oder älter als der eigene Stand ist.
        </p>

        {scanning ? (
          <div className="sync-scan">
            <video ref={videoRef} playsInline muted aria-label="Kamerabild für QR-Code" />
            <div>
              <p className="sync-hint">{scanNote || 'QR-Code in den Rahmen halten …'}</p>
              <button type="button" className="btn btn--soft btn--sm" onClick={() => stopScan()}>
                Scannen abbrechen
              </button>
            </div>
          </div>
        ) : null}
        {scanError ? (
          <p className="backup-feedback backup-feedback--error" role="alert">
            <TriangleAlert size={15} aria-hidden="true" />
            {scanError}
          </p>
        ) : null}
        {scanNote && !scanning && !preview && !pasteError ? (
          <p className="sync-hint" role="status">
            {scanNote}
          </p>
        ) : null}
        {!canScan ? (
          <p className="sync-hint">
            Tipp: Fotografiere den QR-Code oder wähle ein Bild aus der Galerie. In Browsern mit
            Kamera-Scannen reicht ein Tippen auf „QR mit Kamera scannen“.
          </p>
        ) : null}

        <div className="field sync-paste-field">
          <label htmlFor="sync-code-in">Abgleich-Code von Gerät A</label>
          <textarea
            id="sync-code-in"
            className="sync-code-text"
            value={pasteText}
            onChange={(event) => changePasteText(event.target.value)}
            placeholder="TAGESKLAR-SYNC-1… hier einfügen"
            rows={4}
            spellCheck={false}
            autoCapitalize="off"
            autoCorrect="off"
          />
        </div>
        <div className="sync-code-actions">
          <button
            type="button"
            className="btn btn--primary btn--sm"
            onClick={() => checkCode()}
            disabled={checking || !pasteText.trim()}
          >
            <ClipboardPaste size={15} aria-hidden="true" />
            {checking ? 'Code wird geprüft…' : 'Code prüfen'}
          </button>
          {pasteText && !preview ? (
            <button
              type="button"
              className="btn btn--ghost btn--sm"
              onClick={() => changePasteText('')}
              disabled={checking}
            >
              Feld leeren
            </button>
          ) : null}
        </div>
        {pasteError ? (
          <p className="backup-feedback backup-feedback--error" role="alert">
            <TriangleAlert size={15} aria-hidden="true" />
            {pasteError}
          </p>
        ) : null}

        {preview ? (
          <div className="backup-preview sync-preview" role="region" aria-label="Vorschau des Abgleich-Codes">
            <div className="backup-preview__head">
              <span className="icon-tile icon-tile--sm tone-teal" aria-hidden="true">
                <QrCode size={16} />
              </span>
              <div>
                <strong>Code geprüft</strong>
                <p>
                  {preview.bundle.scope === 'important' ? 'Nur Wichtiges' : 'Alles'} · Stand im
                  Code: {formatSyncTimestamp(preview.bundle.updatedAt)}
                </p>
              </div>
            </div>

            <CountTiles counts={preview.counts} />
            {previewTraining ? (
              <p className="sync-extra">
                <strong>Training:</strong> {previewTraining}
              </p>
            ) : null}
            {previewExtra ? (
              <p className="sync-extra">
                <strong>Weitere Lerninhalte:</strong> {previewExtra}
              </p>
            ) : null}

            <div className={`sync-relation sync-relation--${preview.comparison.relation}`}>
              <strong>{formatSyncRelation(preview.comparison)}</strong>
              <span>
                Stand im Code: {formatSyncTimestamp(preview.bundle.updatedAt)} · Auf diesem
                Gerät:{' '}
                {preview.comparison.localStamp
                  ? formatSyncTimestamp(preview.comparison.localStamp)
                  : 'noch keine Daten'}
              </span>
            </div>

            <p className="sync-newline">
              {previewAdded ? (
                <>
                  <strong>Neu für dieses Gerät:</strong> {previewAdded}.{' '}
                </>
              ) : (
                <>Alles aus dem Code ist auf diesem Gerät schon vorhanden. </>
              )}
              {previewUpdated ? (
                <>
                  <strong>Wird aktualisiert (neuerer Stand im Code):</strong> {previewUpdated}.
                </>
              ) : null}
            </p>
            <ul className="sync-note-list">
              <li>Fotos und PDFs bleiben außen vor.</li>
              <li>Tagesabschlüsse sind nicht im Code; dafür gibt es die Sicherung.</li>
              {preview.bundle.scope === 'important' ? (
                <li>
                  „Nur Wichtiges“ enthält keine Lernzettel, Textmaterialien, Quizverläufe,
                  Probeklausuren, Lernpläne, Lerntimer-Sitzungen und keinen Kartenverlauf.
                </li>
              ) : null}
              <li>
                Zusammenführen statt überschreiben: Vorhandenes bleibt erhalten, gleiche
                Einträge werden erkannt und nicht doppelt angelegt.
              </li>
            </ul>

            <div className="backup-preview__actions">
              <button
                type="button"
                className="btn btn--soft"
                onClick={discardPreview}
                disabled={merging}
              >
                Verwerfen
              </button>
              <button
                type="button"
                className="btn btn--primary"
                onClick={applyMerge}
                disabled={merging || !onMergeSync}
              >
                {merging ? 'Wird zusammengeführt…' : 'Zusammenführen'}
              </button>
            </div>
          </div>
        ) : null}

        {mergeMessage ? (
          <p className="backup-feedback backup-feedback--ok sync-merge-message" role="status">
            <Check size={15} aria-hidden="true" />
            {mergeMessage}
          </p>
        ) : null}
        {mergeError ? (
          <p className="backup-feedback backup-feedback--error" role="alert">
            <TriangleAlert size={15} aria-hidden="true" />
            {mergeError}
          </p>
        ) : null}
      </div>

      <p className="settings-note">
        <ShieldCheck size={14} aria-hidden="true" />
        Der Abgleich läuft direkt zwischen deinen Geräten – ohne Konto und ohne Internet. Der
        Code ist nicht verschlüsselt; teile ihn nur mit deinen eigenen Geräten. Für ein
        vollständiges Abbild inklusive Fotos, Tagesabschlüssen und Einstellungen nutze die
        Sicherungsdatei.
      </p>
    </section>
  );
}
