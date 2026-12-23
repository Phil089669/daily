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

export const LOCAL_OCR_APPROX_DOWNLOAD = 'ca. 2,8 MB';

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

/** Reads the browser's network hint when it exists; iOS Safari has none. */
export function readLocalOcrConnection() {
  if (typeof navigator === 'undefined') return null;
  return navigator.connection || navigator.mozConnection || navigator.webkitConnection || null;
}

/**
 * Offers the local engine only on a good network. Offline, explicit data
 * saving or a slow connection (2G/3G) blocks the first ~2.8 MB download;
 * unknown network info is treated as usable and the size is still shown
 * before the click.
 */
export function localOcrNetworkState(connection = readLocalOcrConnection()) {
  if (typeof navigator !== 'undefined' && navigator.onLine === false) {
    return { ok: false, reason: 'offline' };
  }
  if (!connection || typeof connection !== 'object') return { ok: true, reason: '' };
  if (connection.saveData === true) return { ok: false, reason: 'saveData' };
  const type = String(connection.effectiveType || '').toLowerCase();
  if (['slow-2g', '2g', '3g'].includes(type)) return { ok: false, reason: 'slow' };
  return { ok: true, reason: '' };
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

const SUPERSCRIPT = { 2: '²', 3: '³' };

/**
 * Only lines with real math syntax get the stronger repairs. A bare digit in
 * a numbered question ("Aufgabe 2: Was ist x?") or a date is not enough.
 */
function looksLikeMathLine(line) {
  const text = String(line || '');
  if (/[=<>≤≥^²³%]|[½¼¾⅓⅔⁄]|\*\*|°\s*\/\s*[oO0]/.test(text)) return true;
  if (/(?:\d|[A-Za-z)])\s*[+\-−·×]\s*(?:\d|[A-Za-z(])/.test(text)) return true;
  if (/\d\s*\*\s*[A-Za-z(]|[A-Za-z)]\s*\*\s*\d/.test(text)) return true;
  if (/\d\s*[A-Za-z]\s*[?*](?=\s*(?:[+\-−=)]|$))/.test(text)) return true;
  if (/[A-Za-z]\s*[23](?![0-9A-Za-z])/.test(text)) return true;
  const fraction = /\d+\s*\/\s*\d+/.test(text);
  const date = /\d{1,2}\s*\/\s*\d{1,2}\s*\/\s*\d{2,4}/.test(text);
  return fraction && !date;
}

function repairMathLine(line, math) {
  if (!math) return line;
  let next = line;

  // Unicode fractions become plain fractions: ½ -> 1/2.
  next = next
    .replace(/½/g, '1/2')
    .replace(/¼/g, '1/4')
    .replace(/¾/g, '3/4')
    .replace(/⅓/g, '1/3')
    .replace(/⅔/g, '2/3')
    .replace(/⁄/g, '/');

  // Percent is often read as "° / o" or "0/0" (with a space before the
  // misread zeros), and "50 %" stays spaced. A plain "100/0" is left alone.
  next = next
    .replace(/(\d)\s*(?:°|º)\s*\/\s*[oO0]/g, '$1 %')
    .replace(/(\d+(?:[.,]\d+)?)\s+0\s*\/\s*0\b/g, '$1 %')
    .replace(/(\d)\s*%/g, '$1 %');

  // Fractions with loose spaces around the slash: "1 / 2" -> "1/2".
  next = next.replace(/(\d)\s*\/\s*(\d)/g, '$1/$2');

  // Comparison signs read as two characters.
  next = next
    .replace(/[ \t]*>=[ \t]*/g, ' ≥ ')
    .replace(/[ \t]*<=[ \t]*/g, ' ≤ ')
    .replace(/^ ≥ /, '≥ ')
    .replace(/^ ≤ /, '≤ ');

  // A curly quote between a variable and its exponent stands in for "^".
  next = next.replace(/([A-Za-z])[“”„]([A-Za-z0-9])/g, '$1^$2');

  // Powers written with ^, ** or as a normal digit after a common variable.
  next = next.replace(
    /(^|[^A-Za-z])([A-Za-z])\s*(?:\*\*|\^)\s*([23])(?![0-9A-Za-z])/g,
    (match, before, base, power) => `${before}${base}${SUPERSCRIPT[power]}`,
  );
  next = next.replace(
    /(\([^()]{1,12}\))\s*(?:\*\*|\^)\s*([23])(?![0-9A-Za-z])/g,
    (match, base, power) => `${base}${SUPERSCRIPT[power]}`,
  );
  next = next.replace(
    /(?<![A-Za-z])([xyzabntf])([23])(?![0-9A-Za-z])/g,
    (match, base, power) => `${base}${SUPERSCRIPT[power]}`,
  );

  // A superscript read as "?" or "*" after a factor (x?, 3x*). A closing
  // question mark at the end of a line stays untouched unless the line is an
  // equation (so "Aufgabe 2 + 3: Was ist x?" never becomes "x²").
  const hasEquation = /[=<>≤≥]/.test(next);
  next = next.replace(
    /((?:\d+(?:[.,]\d+)?\s*)?[A-Za-z])\s*[?*](?=\s*(?:[+\-−=)]|$))/g,
    (match, base, offset, whole) => {
      const after = whole.slice(offset + match.length);
      if (match.trim().endsWith('?') && !after.trim() && !hasEquation) return match;
      return `${base}²`;
    },
  );

  // Multiplication stars between factors become a multiplication dot.
  next = next.replace(/\s*\*\s*/g, (match, offset, whole) => {
    const before = whole[offset - 1] || '';
    const after = whole[offset + match.length] || '';
    return /[\dA-Za-z)]/.test(before) && /[\dA-Za-z(]/.test(after) ? ' · ' : match;
  });
  next = next.replace(/[•∙]/g, '·');

  return next;
}

/**
 * Small, conservative clean-up for typical math read errors: x² (x?, x2,
 * x^2), ≥/≤, ·, fractions and percent. Plain question lines such as
 * "Was ist x?" stay untouched.
 */
export function repairMathOcr(raw) {
  return String(raw || '')
    .split('\n')
    .map((line) => (line.trim() ? repairMathLine(line, looksLikeMathLine(line)) : line))
    .join('\n')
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
    const text = repairMathOcr(cleanOcrText(result?.data?.text || ''));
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
