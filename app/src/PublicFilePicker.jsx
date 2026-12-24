import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Camera,
  ChevronLeft,
  ChevronRight,
  ImagePlus,
  RefreshCw,
  ShieldCheck,
  Trash2,
  TriangleAlert,
} from 'lucide-react';
import { formatFileSize } from '../../src/lib/learning.js';
import { PHOTO_PRIVACY_NOTE } from '../../src/lib/photoImport.js';
import {
  MAX_PUBLIC_FILES,
  PUBLIC_FILE_ACCEPT,
  PUBLIC_PHOTO_ACCEPT,
  validateIntakeFiles,
} from '../../src/lib/fileIntake.js';
import { prepareIntakeFile } from '../../src/lib/publicFileReader.js';

let idCounter = 0;

function progressTextFor(event) {
  switch (event?.phase) {
    case 'heic':
    case 'photo':
      return 'Foto wird vorbereitet …';
    case 'pdf-open':
      return 'PDF wird vorbereitet …';
    case 'pdf-page':
      return `PDF: Seite ${event.page} von ${event.total} wird vorbereitet …`;
    default:
      return 'Datei wird vorbereitet …';
  }
}

/**
 * Public file intake: accepts photos (JPG, PNG, WebP, HEIC/HEIF) and PDFs,
 * several at once, via picker, camera or drag and drop onto the page.
 * Converts everything to JPEG pages on the device before anything is sent.
 */
export function usePublicIntake({ maxFiles = MAX_PUBLIC_FILES, photoOnly = false } = {}) {
  const [files, setFiles] = useState([]);
  const [preparing, setPreparing] = useState(false);
  const [error, setError] = useState('');
  const filesRef = useRef(files);
  const preparingRef = useRef(false);
  const mountedRef = useRef(true);

  useEffect(() => {
    filesRef.current = files;
  }, [files]);

  useEffect(
    () => () => {
      mountedRef.current = false;
    },
    [],
  );

  const addFiles = useCallback(
    async (incoming) => {
      if (preparingRef.current) {
        setError('Bitte warte, bis die Dateien fertig vorbereitet sind.');
        return;
      }
      const list = Array.from(incoming || []).filter(Boolean);
      if (!list.length) return;
      const existing = filesRef.current.length;
      if (existing + list.length > maxFiles) {
        setError(
          `Zu viele Dateien auf einmal. Bitte wähle höchstens ${maxFiles} Dateien. Entferne zuerst eine Datei.`,
        );
        return;
      }
      const checked = validateIntakeFiles(list);
      if (checked.error) {
        setError(checked.error);
        return;
      }
      if (photoOnly && checked.items.some((item) => item.pdf || item.kind === 'pdf')) {
        setError('Bitte wähle ein Foto (JPG, PNG, WebP oder HEIC). PDFs kannst du im Material-Import nutzen.');
        return;
      }
      setError('');
      const stamp = Date.now().toString(36);
      const entries = checked.items.map((item, index) => {
        idCounter += 1;
        return {
          id: `intake-${stamp}-${idCounter}-${index}`,
          name: item.name,
          kind: item.kind,
          mime: item.mime,
          heic: item.heic,
          pdf: item.pdf,
          sourceSize: item.size,
          size: item.size,
          status: item.ok ? 'preparing' : 'error',
          error: item.ok ? '' : item.error,
          progressText: item.ok ? (item.pdf ? 'PDF wird vorbereitet …' : 'Foto wird vorbereitet …') : '',
          pages: [],
          activePage: 0,
          readingPage: null,
        };
      });
      filesRef.current = [...filesRef.current, ...entries];
      setFiles((previous) => [...previous, ...entries]);
      preparingRef.current = true;
      setPreparing(true);
      for (let index = 0; index < entries.length; index += 1) {
        const entry = entries[index];
        const source = checked.items[index]?.file;
        if (entry.status !== 'preparing' || !source) continue;
        if (!mountedRef.current) break;
        try {
          const prepared = await prepareIntakeFile(source, {
            onProgress: (event) => {
              if (!mountedRef.current) return;
              setFiles((previous) =>
                previous.map((file) =>
                  file.id === entry.id
                    ? { ...file, progressText: progressTextFor(event) }
                    : file,
                ),
              );
            },
          });
          if (!mountedRef.current) break;
          setFiles((previous) =>
            previous.map((file) =>
              file.id === entry.id
                ? {
                    ...file,
                    status: 'ready',
                    progressText: '',
                    error: '',
                    kind: prepared.kind,
                    mime: prepared.mime,
                    heic: prepared.heic,
                    pdf: prepared.pdf,
                    size: prepared.size,
                    pages: prepared.pages,
                    activePage: 0,
                    readingPage: null,
                  }
                : file,
            ),
          );
        } catch (err) {
          if (!mountedRef.current) break;
          setFiles((previous) =>
            previous.map((file) =>
              file.id === entry.id
                ? {
                    ...file,
                    status: 'error',
                    progressText: '',
                    error:
                      err?.message ||
                      'Die Datei konnte nicht gelesen werden. Bitte wähle eine andere Datei.',
                    pages: [],
                  }
                : file,
            ),
          );
        }
      }
      preparingRef.current = false;
      if (mountedRef.current) setPreparing(false);
    },
    [maxFiles, photoOnly],
  );

  const pick = useCallback(
    (event) => {
      const picked = Array.from(event?.target?.files || []);
      if (event?.target) event.target.value = '';
      if (picked.length) addFiles(picked);
    },
    [addFiles],
  );

  const removeFile = useCallback((id) => {
    if (preparingRef.current) return;
    setFiles((previous) => {
      const next = previous.filter((file) => file.id !== id);
      filesRef.current = next;
      return next;
    });
    setError('');
  }, []);

  const setActivePage = useCallback((id, pageIndex) => {
    setFiles((previous) =>
      previous.map((file) => {
        if (file.id !== id) return file;
        const last = Math.max(0, (file.pages?.length || 1) - 1);
        return { ...file, activePage: Math.max(0, Math.min(last, pageIndex)) };
      }),
    );
  }, []);

  const setReading = useCallback((id, pageIndex) => {
    setFiles((previous) =>
      previous.map((file) => {
        if (file.id !== id) return file;
        const last = Math.max(0, (file.pages?.length || 1) - 1);
        if (pageIndex === null || pageIndex === undefined) {
          return { ...file, readingPage: null };
        }
        const clamped = Math.max(0, Math.min(last, pageIndex));
        return { ...file, readingPage: clamped, activePage: clamped };
      }),
    );
  }, []);

  const clear = useCallback(() => {
    if (preparingRef.current) return;
    filesRef.current = [];
    setFiles([]);
    setError('');
  }, []);

  const readyFiles = useMemo(
    () => files.filter((file) => file.status === 'ready' && file.pages?.length > 0),
    [files],
  );
  const readyPageCount = useMemo(
    () => readyFiles.reduce((sum, file) => sum + file.pages.length, 0),
    [readyFiles],
  );
  const preparingCount = useMemo(
    () => files.filter((file) => file.status === 'preparing').length,
    [files],
  );
  const errorCount = useMemo(
    () => files.filter((file) => file.status === 'error').length,
    [files],
  );

  return {
    files,
    readyFiles,
    readyPageCount,
    preparing,
    preparingCount,
    errorCount,
    error,
    setError,
    addFiles,
    pick,
    removeFile,
    setActivePage,
    setReading,
    clear,
  };
}

function pageDescription(item, page, pageIndex) {
  if (item.readingPage !== null && item.readingPage !== undefined) {
    return item.pages.length > 1
      ? `Seite ${pageIndex + 1} von ${item.pages.length} wird gelesen …`
      : 'Wird gelesen …';
  }
  if (item.kind === 'pdf') {
    const pages = item.pages.length;
    return `PDF · ${pages} ${pages === 1 ? 'Seite' : 'Seiten'} · Seite ${pageIndex + 1} von ${pages} · ${formatFileSize(item.size)}`;
  }
  return `Foto · ${formatFileSize(page.size)}`;
}

function IntakeFileCard({ item, intake, disabled, note }) {
  const isReading = item.readingPage !== null && item.readingPage !== undefined;
  const pageCount = item.pages?.length || 0;
  const pageIndex = isReading ? item.readingPage : item.activePage || 0;
  const page = item.pages?.[pageIndex] || item.pages?.[0] || null;
  const busy = disabled || intake.preparing || isReading;
  return (
    <li
      className={`photo-file photo-file--${item.status}${isReading ? ' is-reading' : ''}`}
      aria-label={`Datei ${item.name}`}
    >
      <div className="photo-file__top">
        {item.status === 'error' ? (
          <span className="photo-file__thumb photo-file__thumb--error" aria-hidden="true">
            <TriangleAlert size={20} />
          </span>
        ) : item.status === 'preparing' ? (
          <span className="photo-file__thumb photo-file__thumb--busy" aria-hidden="true">
            <RefreshCw size={18} className="learn-spin" />
          </span>
        ) : page ? (
          <img
            className="photo-file__thumb"
            src={page.previewUrl}
            alt={`Vorschau: ${item.name}${pageCount > 1 ? `, Seite ${pageIndex + 1} von ${pageCount}` : ''}`}
          />
        ) : null}
        <div className="photo-file__meta">
          <strong className="photo-file__name">{item.name}</strong>
          {item.status === 'error' ? (
            <p className="form-error photo-file__error" role="alert">
              {item.error}
            </p>
          ) : item.status === 'preparing' ? (
            <p className="learn-quiet photo-file__status" role="status">
              <RefreshCw size={13} className="learn-spin" aria-hidden="true" />
              {item.progressText || 'Datei wird vorbereitet …'}
            </p>
          ) : page ? (
            <small className={`photo-file__desc${isReading ? ' photo-file__reading' : ''}`} role={isReading ? 'status' : undefined}>
              {pageDescription(item, page, pageIndex)}
            </small>
          ) : null}
          {note?.text ? (
            <p
              className={`photo-file__note photo-file__note--${note.tone || 'ok'}`}
              role={note.tone === 'error' ? 'alert' : 'status'}
            >
              {note.text}
            </p>
          ) : null}
        </div>
        <button
          type="button"
          className="photo-file__remove"
          onClick={() => intake.removeFile(item.id)}
          disabled={disabled || intake.preparing || isReading}
          aria-label={`${item.name} entfernen`}
          title="Datei entfernen"
        >
          <Trash2 size={16} aria-hidden="true" />
        </button>
      </div>
      {item.status === 'ready' && pageCount > 1 ? (
        <div className="photo-pager" role="group" aria-label={`Seiten von ${item.name}`}>
          <button
            type="button"
            className="photo-page-btn"
            onClick={() => intake.setActivePage(item.id, pageIndex - 1)}
            disabled={busy || pageIndex <= 0}
            aria-label="Vorherige Seite"
            title="Vorherige Seite"
          >
            <ChevronLeft size={18} aria-hidden="true" />
          </button>
          <span className="photo-pager__label" aria-live="polite">
            Seite {pageIndex + 1} von {pageCount}
            {isReading ? ' · wird gelesen' : ''}
          </span>
          <button
            type="button"
            className="photo-page-btn"
            onClick={() => intake.setActivePage(item.id, pageIndex + 1)}
            disabled={busy || pageIndex >= pageCount - 1}
            aria-label="Nächste Seite"
            title="Nächste Seite"
          >
            <ChevronRight size={18} aria-hidden="true" />
          </button>
        </div>
      ) : null}
    </li>
  );
}

/**
 * Picker with preview cards, page pager, progress and honest limits.
 * Drop files anywhere on the page while this picker is visible.
 */
export function PublicIntakePicker({
  intake,
  disabled = false,
  hint,
  privacy = PHOTO_PRIVACY_NOTE,
  fileNotes = null,
  photoOnly = false,
}) {
  const imageRef = useRef(null);
  const cameraRef = useRef(null);
  const pickButtonRef = useRef(null);
  const dragDepthRef = useRef(0);
  const wasPreparingRef = useRef(false);
  const [dragging, setDragging] = useState(false);
  const restorePickFocus = () => {
    const focusPick = () => {
      const button = pickButtonRef.current;
      if (!button || !button.isConnected) return;
      const dialog = button.closest('dialog[open]');
      if (!dialog) return;
      if (!dialog.contains(document.activeElement) || document.activeElement === document.body) {
        button.focus({ preventScroll: true });
      }
    };
    window.requestAnimationFrame(focusPick);
    window.setTimeout(focusPick, 80);
    window.setTimeout(focusPick, 240);
  };
  const handlePicked = (event) => {
    intake.pick(event);
    restorePickFocus();
  };

  useEffect(() => {
    if (disabled) {
      setDragging(false);
      return undefined;
    }
    const hasFiles = (event) => Array.from(event.dataTransfer?.types || []).includes('Files');
    const onDragEnter = (event) => {
      if (!hasFiles(event)) return;
      event.preventDefault();
      dragDepthRef.current += 1;
      setDragging(true);
    };
    const onDragOver = (event) => {
      if (!hasFiles(event)) return;
      event.preventDefault();
      if (event.dataTransfer) event.dataTransfer.dropEffect = 'copy';
      setDragging(true);
    };
    const onDragLeave = (event) => {
      if (!hasFiles(event)) return;
      dragDepthRef.current = Math.max(0, dragDepthRef.current - 1);
      if (!dragDepthRef.current) setDragging(false);
    };
    const onDrop = (event) => {
      if (!hasFiles(event)) return;
      event.preventDefault();
      dragDepthRef.current = 0;
      setDragging(false);
      if (!intake.preparing) intake.addFiles(event.dataTransfer.files);
    };
    window.addEventListener('dragenter', onDragEnter);
    window.addEventListener('dragover', onDragOver);
    window.addEventListener('dragleave', onDragLeave);
    window.addEventListener('drop', onDrop);
    return () => {
      window.removeEventListener('dragenter', onDragEnter);
      window.removeEventListener('dragover', onDragOver);
      window.removeEventListener('dragleave', onDragLeave);
      window.removeEventListener('drop', onDrop);
      dragDepthRef.current = 0;
    };
  }, [disabled, intake.addFiles, intake.preparing]);

  useEffect(() => {
    const wasPreparing = wasPreparingRef.current;
    wasPreparingRef.current = Boolean(intake.preparing);
    if (!wasPreparing || intake.preparing) return undefined;
    const frame = window.requestAnimationFrame(() => {
      const button = pickButtonRef.current;
      if (!button || !button.isConnected) return;
      const dialog = button.closest('dialog[open]');
      if (dialog && !dialog.contains(document.activeElement)) {
        button.focus({ preventScroll: true });
      }
    });
    return () => window.cancelAnimationFrame(frame);
  }, [intake.preparing]);

  const selectedCount = intake.readyFiles.length;
  const totalSelected = intake.files.length;
  return (
    <div className={`photo-pick photo-drop${dragging ? ' is-dragging' : ''}`}>
      <p className="photo-pick__hint">
        {hint ||
          (photoOnly
            ? 'Foto auswählen – per Dateiauswahl, Kamera oder Ziehen auf die Seite.'
            : 'Fotos oder PDFs auswählen – mehrere auf einmal oder per Ziehen auf die Seite.')}
      </p>
      <div className="photo-pick__buttons">
        <button
          ref={pickButtonRef}
          type="button"
          className="btn btn--soft btn--sm"
          onClick={() => {
            if (!intake.preparing) imageRef.current?.click();
          }}
          disabled={disabled}
        >
          <ImagePlus size={16} aria-hidden="true" />
          Datei auswählen
        </button>
        <button
          type="button"
          className="btn btn--soft btn--sm"
          onClick={() => cameraRef.current?.click()}
          disabled={disabled || intake.preparing}
        >
          <Camera size={16} aria-hidden="true" />
          Foto aufnehmen
        </button>
      </div>
      {photoOnly ? (
        <input
          ref={imageRef}
          className="learn-hidden-input"
          type="file"
          accept={PUBLIC_PHOTO_ACCEPT}
          onChange={handlePicked}
          tabIndex={-1}
          aria-hidden="true"
        />
      ) : (
        <input
          ref={imageRef}
          className="learn-hidden-input"
          type="file"
          accept={PUBLIC_FILE_ACCEPT}
          multiple
          onChange={handlePicked}
          tabIndex={-1}
          aria-hidden="true"
        />
      )}
      <input
        ref={cameraRef}
        className="learn-hidden-input"
        type="file"
        accept={PUBLIC_PHOTO_ACCEPT}
        capture="environment"
        onChange={handlePicked}
        tabIndex={-1}
        aria-hidden="true"
      />
      <p className={`photo-drop-hint${dragging ? ' is-active' : ''}`} role={dragging ? 'status' : undefined}>
        {dragging
          ? photoOnly
            ? 'Foto hier loslassen …'
            : 'Dateien hier loslassen …'
          : photoOnly
            ? 'Das Foto kannst du auch mit der Maus auf die Seite ziehen.'
            : 'Fotos und PDFs kannst du auch mit der Maus auf die Seite ziehen.'}
      </p>
      {intake.error ? (
        <p className="form-error" role="alert">
          {intake.error}
        </p>
      ) : null}
      {intake.files.length ? (
        <>
          <p className="photo-pick__summary" role="status">
            {totalSelected} {totalSelected === 1 ? 'Datei' : 'Dateien'} ausgewählt
            {intake.errorCount
              ? `, ${intake.errorCount} ${intake.errorCount === 1 ? 'Datei ist' : 'Dateien sind'} nicht lesbar`
              : ''}
            {intake.preparingCount
              ? `, ${intake.preparingCount} ${intake.preparingCount === 1 ? 'wird' : 'werden'} vorbereitet`
              : selectedCount
                ? `, ${selectedCount} ${selectedCount === 1 ? 'ist' : 'sind'} bereit`
                : ''}
            .
          </p>
          <ul className="photo-files">
            {intake.files.map((item) => (
              <IntakeFileCard
                key={item.id}
                item={item}
                intake={intake}
                disabled={disabled}
                note={fileNotes ? fileNotes[item.id] : null}
              />
            ))}
          </ul>
        </>
      ) : null}
      <p className="photo-privacy">
        <ShieldCheck size={15} aria-hidden="true" />
        <span>{privacy}</span>
      </p>
    </div>
  );
}
