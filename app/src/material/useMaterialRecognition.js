import { useEffect, useRef, useState } from 'react';
import { aiApi } from '../../../src/lib/aiApi.js';
import { quotaShortageMessage } from '../../../src/lib/fileIntake.js';
import {
  disposeLocalOcr,
  localOcrNetworkState,
  localOcrProgressText,
  readLocalOcrConnection,
  recognizeImageText,
} from '../localOcr.js';
import { MAX_TEXT } from './texts.js';

/**
 * Owns AI and local text recognition for the material dialog: pending files,
 * progress, editable page texts, per-page keep/discard and the network check
 * that keeps the first ~2.8 MB local download off slow connections.
 */
export function useMaterialRecognition({
  readyFiles,
  texts,
  setTexts,
  hasKey,
  quotaBlocked,
  quota,
  intakePreparing,
  recognizing,
  setRecognizing,
  setRecognizingMode,
  setReadProgress,
  setAiError,
  setLocalError,
  onRunAiAction,
  onAiState,
}) {
  const localOcrUsedRef = useRef(false);
  const [localOcrStarted, setLocalOcrStarted] = useState(false);
  const [localNetwork, setLocalNetwork] = useState(() => localOcrNetworkState());

  useEffect(
    () => () => {
      if (localOcrUsedRef.current) void disposeLocalOcr();
    },
    [],
  );

  // Network hints can change while the dialog is open (Wi-Fi on, data saver,
  // offline). The window online/offline events also cover browsers without
  // a Network Information API (for example iOS Safari).
  useEffect(() => {
    const connection = readLocalOcrConnection();
    const update = () => setLocalNetwork(localOcrNetworkState(connection));
    connection?.addEventListener?.('change', update);
    window.addEventListener('online', update);
    window.addEventListener('offline', update);
    return () => {
      connection?.removeEventListener?.('change', update);
      window.removeEventListener('online', update);
      window.removeEventListener('offline', update);
    };
  }, []);

  const recognizeAll = async () => {
    if (recognizing || intakePreparing) return;
    if (!hasKey) {
      setAiError({
        message:
          'Für die Text-Erkennung fehlt ein KI-Schlüssel. Du kannst die Bilder trotzdem speichern und den Text später von Hand einfügen.',
        code: 'missing_key',
      });
      return;
    }
    if (quotaBlocked) {
      setAiError({
        message:
          'Alle KI-Aktionen für diesen Monat sind aufgebraucht. Du kannst die Bilder trotzdem speichern und den Text von Hand einfügen.',
        code: 'quota_exhausted',
      });
      return;
    }
    const pending = readyFiles.filter((file) => texts[file.id]?.status !== 'done');
    if (!pending.length) return;
    if (quota && Number.isFinite(quota.remaining) && quota.remaining < pending.length) {
      setAiError({
        message: quotaShortageMessage(pending.length, quota.remaining),
        code: 'quota_exhausted',
      });
      return;
    }
    setRecognizing(true);
    setRecognizingMode('ai');
    setAiError(null);
    setLocalError(null);
    const nextTexts = { ...texts };
    let fatal = null;
    try {
      for (let fileIndex = 0; fileIndex < pending.length; fileIndex += 1) {
        const file = pending[fileIndex];
        setReadProgress({
          fileName: file.name,
          fileIndex: fileIndex + 1,
          fileCount: pending.length,
          page: 1,
          pages: file.pages.length,
          stage: 'start',
        });
        const task = async () => {
          const pageTexts = [];
          for (let pageIndex = 0; pageIndex < file.pages.length; pageIndex += 1) {
            const page = file.pages[pageIndex];
            setReadProgress({
              fileName: file.name,
              fileIndex: fileIndex + 1,
              fileCount: pending.length,
              page: pageIndex + 1,
              pages: file.pages.length,
              stage: 'reading',
            });
            const pageName =
              file.pages.length > 1
                ? `${file.name} – Seite ${pageIndex + 1} von ${file.pages.length}`
                : file.name;
            try {
              const data = await aiApi.extractPhotoText({
                mime: page.mime,
                base64: page.dataBase64,
                fileName: pageName,
              });
              if (data?.state) onAiState?.(data.state);
              const cleanText = String(data?.text || '').trim().slice(0, MAX_TEXT);
              pageTexts.push({ text: cleanText, empty: !cleanText, included: true });
            } catch (err) {
              if (err?.data?.state) onAiState?.(err.data.state);
              if (err?.code === 'empty_ai_result') {
                pageTexts.push({ text: '', empty: true, included: true });
                continue;
              }
              throw err;
            }
          }
          if (!pageTexts.some((entry) => entry.text)) {
            const emptyError = new Error(
              file.pages.length > 1
                ? 'Auf den Seiten dieses PDFs wurde kein lesbarer Text erkannt. Du kannst die Bilder trotzdem speichern und den Text von Hand einfügen.'
                : 'Auf dem Foto wurde kein lesbarer Text erkannt. Du kannst es trotzdem speichern und den Text von Hand einfügen.',
            );
            emptyError.code = 'empty_ai_result';
            throw emptyError;
          }
          return pageTexts;
        };
        try {
          const pageTexts = await (onRunAiAction ? onRunAiAction('extract', task) : task());
          nextTexts[file.id] = { status: 'done', source: 'ai', pageTexts };
        } catch (err) {
          if (err?.data?.state) onAiState?.(err.data.state);
          nextTexts[file.id] = {
            status: 'error',
            pageTexts: [],
            error:
              err?.message ||
              'Der Text konnte nicht erkannt werden. Bitte versuche es noch einmal oder füge den Text von Hand ein.',
            code: err?.code || 'error',
          };
          if (
            ['missing_key', 'invalid_key', 'quota_exhausted', 'limit_reached', 'offline', 'network'].includes(
              err?.code,
            )
          ) {
            fatal = err;
          }
        }
        setTexts({ ...nextTexts });
        if (fatal) break;
      }
    } finally {
      setRecognizing(false);
      setRecognizingMode('');
      setReadProgress(null);
    }
  };

  // Local text recognition on this device: no key, no AI action, no upload of
  // the image. Edited text stays editable before anything is saved.
  const recognizeLocalAll = async () => {
    if (recognizing || intakePreparing) return;
    if (!localNetwork.ok) {
      setLocalError({
        message:
          'Du bist offline, dein Netz ist langsam oder Datensparen ist an. Für die lokale Erkennung werden einmal ca. 2,8 MB geladen. Verbinde dich mit gutem WLAN oder nutze die KI-Erkennung.',
        code: 'ocr_slow_network',
      });
      return;
    }
    const pending = readyFiles.filter((file) => texts[file.id]?.status !== 'done');
    if (!pending.length) return;
    setRecognizing(true);
    setRecognizingMode('local');
    setAiError(null);
    setLocalError(null);
    localOcrUsedRef.current = true;
    const nextTexts = { ...texts };
    let fatal = null;
    try {
      for (let fileIndex = 0; fileIndex < pending.length; fileIndex += 1) {
        const file = pending[fileIndex];
        const pageTexts = [];
        try {
          for (let pageIndex = 0; pageIndex < file.pages.length; pageIndex += 1) {
            const page = file.pages[pageIndex];
            setReadProgress({
              fileName: file.name,
              fileIndex: fileIndex + 1,
              fileCount: pending.length,
              page: pageIndex + 1,
              pages: file.pages.length,
              stage: 'reading',
              mode: 'local',
              text: 'Lokale Texterkennung wird geladen …',
            });
            const result = await recognizeImageText(`data:${page.mime};base64,${page.dataBase64}`, {
              onProgress: (message) => {
                const text = localOcrProgressText(message?.status, message?.progress);
                setReadProgress((previous) =>
                  previous && previous.mode === 'local' ? { ...previous, text } : previous,
                );
              },
            });
            setLocalOcrStarted(true);
            pageTexts.push({ text: result.text, empty: result.empty, included: true });
          }
          if (!pageTexts.some((entry) => entry.text)) {
            const emptyError = new Error(
              file.pages.length > 1
                ? 'Auf den Seiten dieses PDFs wurde lokal kein lesbarer Text erkannt. Du kannst die Bilder trotzdem speichern und den Text von Hand einfügen.'
                : 'Auf dem Foto wurde lokal kein lesbarer Text erkannt. Du kannst es trotzdem speichern und den Text von Hand einfügen.',
            );
            emptyError.code = 'empty_local_result';
            throw emptyError;
          }
          nextTexts[file.id] = { status: 'done', source: 'local', pageTexts };
        } catch (err) {
          nextTexts[file.id] = {
            status: 'error',
            pageTexts: [],
            error:
              err?.message ||
              'Der Text konnte lokal nicht erkannt werden. Bitte versuche es noch einmal oder füge den Text von Hand ein.',
            code: err?.code || 'error',
          };
          if (err?.code === 'ocr_unavailable') fatal = err;
        }
        setTexts({ ...nextTexts });
        if (fatal) {
          setLocalError({ message: fatal.message, code: fatal.code });
          break;
        }
      }
    } finally {
      setRecognizing(false);
      setRecognizingMode('');
      setReadProgress(null);
    }
  };

  const updateRecognizedText = (fileId, pageIndex, value) => {
    setTexts((previous) => {
      const current = previous[fileId];
      if (!current || current.status !== 'done') return previous;
      return {
        ...previous,
        [fileId]: {
          ...current,
          pageTexts: current.pageTexts.map((entry, index) =>
            index === pageIndex ? { ...entry, text: value, empty: !value.trim() } : entry,
          ),
        },
      };
    });
  };

  const setPageIncluded = (fileId, pageIndex, included) => {
    setTexts((previous) => {
      const current = previous[fileId];
      if (!current || current.status !== 'done') return previous;
      return {
        ...previous,
        [fileId]: {
          ...current,
          pageTexts: current.pageTexts.map((entry, index) =>
            index === pageIndex ? { ...entry, included: Boolean(included) } : entry,
          ),
        },
      };
    });
  };

  return {
    localOcrStarted,
    localNetwork,
    recognizeAll,
    recognizeLocalAll,
    updateRecognizedText,
    setPageIncluded,
  };
}
