/**
 * Local text recognition (OCR) for photos and PDF pages.
 *
 * Runs fully in this browser: the WebAssembly engine, its worker and the
 * German language data are files of this app, loaded on demand from the same
 * origin. No image and no text leaves the device and no AI action is used.
 *
 * The module is imported lazily by the material dialog, so neither the
 * Tesseract library nor its assets load at app start.
 */

const MAX_CHARS = 30000;

let workerPromise = null;
let progressListener = null;

const assetBase = () => String(import.meta.env.BASE_URL || '/');

export function localOcrAssetPaths(base = assetBase()) {
  const root = `${base}ocr/`;
  return {
    workerPath: `${root}worker.min.js`,
    corePath: `${root}tesseract-core-simd-lstm.wasm.js`,
    langPath: root.replace(/\/$/, ''),
  };
}

/** Calm German progress text for the Tesseract status messages. */
export function localOcrProgressText(status = '', progress = 0) {
  const percent = Math.max(0, Math.min(100, Math.round(Number(progress) * 100)));
  switch (status) {
    case 'loading tesseract core':
      return 'Lokale Texterkennung wird geladen …';
    case 'initializing tesseract':
    case 'initialized tesseract':
      return 'Lokale Texterkennung wird vorbereitet …';
    case 'loading language traineddata':
    case 'loaded language traineddata':
      return 'Sprachdaten werden geladen …';
    case 'initializing api':
      return 'Texterkennung wird vorbereitet …';
    case 'recognizing text':
      return percent > 0 ? `Text wird lokal erkannt … ${percent} %` : 'Text wird lokal erkannt …';
    default:
      return 'Text wird lokal erkannt …';
  }
}

/** Normalises raw OCR output: keeps paragraphs, removes stray whitespace. */
export function cleanOcrText(raw) {
  return String(raw || '')
    .replace(/\r\n?/g, '\n')
    .replace(/\f/g, '\n')
    .split('\n')
    .map((line) => line.replace(/[ \t]+/g, ' ').trimEnd())
    .join('\n')
    .replace(/\n{3,}/g, '\n\n')
    .replace(/[ \t]{2,}/g, ' ')
    .trim()
    .slice(0, MAX_CHARS);
}

function localOcrError(message, code) {
  const error = new Error(message);
  error.code = code;
  return error;
}

async function createLocalOcrWorker() {
  const { createWorker } = await import('tesseract.js');
  const paths = localOcrAssetPaths();
  return createWorker('deu', 1, {
    ...paths,
    // A same-origin worker file instead of a blob URL keeps the strict CSP.
    workerBlobURL: false,
    logger: (message) => {
      if (progressListener) progressListener(message);
    },
    errorHandler: () => {},
  });
}

function getWorker() {
  if (!workerPromise) {
    workerPromise = createLocalOcrWorker().catch((error) => {
      workerPromise = null;
      throw error;
    });
  }
  return workerPromise;
}

/**
 * Recognizes printed text in one image (a data URL or Blob). Returns
 * `{ text, confidence, empty }`. Reuses one worker across calls.
 */
export async function recognizeImageText(image, { onProgress } = {}) {
  progressListener = typeof onProgress === 'function' ? onProgress : null;
  try {
    let worker;
    try {
      worker = await getWorker();
    } catch (error) {
      throw localOcrError(
        'Die lokale Texterkennung konnte nicht geladen werden. Bitte prüfe deine Internetverbindung oder füge den Text von Hand ein.',
        'ocr_unavailable',
      );
    }
    let result;
    try {
      result = await worker.recognize(image);
    } catch (error) {
      // A failed recognition may leave the worker unusable; start fresh next time.
      await disposeLocalOcr();
      throw localOcrError(
        'Der Text konnte lokal nicht erkannt werden. Bitte versuche es noch einmal oder füge den Text von Hand ein.',
        'ocr_failed',
      );
    }
    const text = cleanOcrText(result?.data?.text || '');
    const confidence = Number.isFinite(result?.data?.confidence)
      ? Math.round(result.data.confidence)
      : null;
    return { text, confidence, empty: !text };
  } finally {
    progressListener = null;
  }
}

/** Stops the worker (e.g. when the dialog closes). The next call starts fresh. */
export async function disposeLocalOcr() {
  const pending = workerPromise;
  workerPromise = null;
  progressListener = null;
  if (!pending) return;
  try {
    const worker = await pending;
    await worker.terminate();
  } catch {
    // Worker never started or is already gone.
  }
}
