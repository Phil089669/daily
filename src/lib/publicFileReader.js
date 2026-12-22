/**
 * Browser-side file reader for the public Dayclear app.
 *
 * Turns picked files into the same format the photo import already uses:
 * JPEG pages, at most 1600 px on the long side. Everything happens on the
 * device; only the resulting JPEG pages go to the AI later.
 *
 * - HEIC/HEIF photos are decoded with libheif-js (pure JavaScript) when the
 *   browser cannot show them itself (for example Chrome on Windows).
 * - PDFs are rendered page by page with PDF.js.
 */
import { blobToBase64, imageResizePlan, MAX_IMAGE_DIMENSION, prepareImageForUpload } from './media.js';
import {
  HEIC_BROKEN_MESSAGE,
  IMAGE_BROKEN_MESSAGE,
  MAX_PDF_PAGES,
  PDF_BROKEN_MESSAGE,
  classifyIntakeFile,
  pdfErrorMessage,
  pdfPageFailedMessage,
  pdfPagePlan,
  pdfTooManyPagesMessage,
} from './fileIntake.js';

const JPEG_QUALITY = 0.85;
export const HEIC_LIBRARY_UNAVAILABLE_MESSAGE =
  'Die HEIC-Umwandlung konnte nicht geladen werden. Bitte prüfe deine Internetverbindung und versuche es noch einmal.';
export const HEIC_TOO_BIG_MESSAGE =
  'Das HEIC-Foto ist zu groß, um es auf diesem Gerät umzuwandeln. Bitte wähle ein kleineres Foto oder einen Screenshot.';

function jpegName(name) {
  const base = String(name || 'Foto')
    .replace(/\.[a-z0-9]{1,6}$/i, '')
    .replace(/[\r\n\t]+/g, ' ')
    .trim();
  return `${base || 'Foto'}.jpg`;
}

function pdfPageName(name, pageNumber) {
  const base = String(name || 'Dokument')
    .replace(/\.[a-z0-9]{1,6}$/i, '')
    .replace(/[\r\n\t]+/g, ' ')
    .trim();
  return `${base || 'Dokument'}-seite-${pageNumber}.jpg`;
}

function withType(file, mime) {
  if (String(file.type || '').toLowerCase() === mime) return file;
  try {
    return new File([file], file.name || 'Datei', { type: mime });
  } catch {
    return file;
  }
}

function canvasToJpegBlob(canvas) {
  return new Promise((resolve) => {
    try {
      canvas.toBlob(resolve, 'image/jpeg', JPEG_QUALITY);
    } catch {
      resolve(null);
    }
  });
}

async function canvasToPage(canvas, { width, height, name }) {
  const blob = await canvasToJpegBlob(canvas);
  if (!blob) throw new Error(IMAGE_BROKEN_MESSAGE);
  const dataBase64 = await blobToBase64(blob);
  if (!dataBase64) throw new Error(IMAGE_BROKEN_MESSAGE);
  return {
    dataBase64,
    mime: 'image/jpeg',
    size: blob.size,
    width,
    height,
    name,
    previewUrl: `data:image/jpeg;base64,${dataBase64}`,
  };
}

async function drawableToPage(sourceCanvas, width, height, name) {
  const plan = imageResizePlan(width, height, MAX_IMAGE_DIMENSION);
  if (!plan) throw new Error(IMAGE_BROKEN_MESSAGE);
  const canvas = document.createElement('canvas');
  canvas.width = plan.width;
  canvas.height = plan.height;
  const context = canvas.getContext('2d');
  if (!context) throw new Error(IMAGE_BROKEN_MESSAGE);
  context.fillStyle = '#ffffff';
  context.fillRect(0, 0, plan.width, plan.height);
  context.drawImage(sourceCanvas, 0, 0, plan.width, plan.height);
  return canvasToPage(canvas, { width: plan.width, height: plan.height, name });
}

async function prepareRasterPhoto(file, name) {
  let prepared;
  try {
    prepared = await prepareImageForUpload(file);
  } catch {
    throw new Error(IMAGE_BROKEN_MESSAGE);
  }
  return {
    dataBase64: prepared.dataBase64,
    mime: prepared.mime,
    size: prepared.size,
    width: prepared.width,
    height: prepared.height,
    name: jpegName(name),
    previewUrl: `data:${prepared.mime};base64,${prepared.dataBase64}`,
  };
}

/** Decodes a HEIC/HEIF file with libheif-js into a drawn canvas. */
export async function decodeHeicWithLibheif(file, { loadLibheif } = {}) {
  let libheif;
  try {
    if (loadLibheif) {
      libheif = await loadLibheif();
    } else {
      const mod = await import('libheif-js');
      libheif = mod?.default || mod;
    }
  } catch {
    throw new Error(HEIC_LIBRARY_UNAVAILABLE_MESSAGE);
  }
  if (!libheif || typeof libheif.HeifDecoder !== 'function') {
    throw new Error(HEIC_LIBRARY_UNAVAILABLE_MESSAGE);
  }
  let buffer;
  try {
    buffer = new Uint8Array(await file.arrayBuffer());
  } catch {
    throw new Error(HEIC_BROKEN_MESSAGE);
  }
  if (!buffer.length) throw new Error(HEIC_BROKEN_MESSAGE);
  let images;
  try {
    const decoder = new libheif.HeifDecoder();
    images = decoder.decode(buffer);
  } catch {
    throw new Error(HEIC_BROKEN_MESSAGE);
  }
  if (!Array.isArray(images) || !images.length) throw new Error(HEIC_BROKEN_MESSAGE);
  // A HEIC file can hold a full image plus thumbnails; use the biggest one.
  const image = images.reduce((best, entry) => {
    const bestArea = (Number(best?.get_width?.()) || 0) * (Number(best?.get_height?.()) || 0);
    const area = (Number(entry?.get_width?.()) || 0) * (Number(entry?.get_height?.()) || 0);
    return area > bestArea ? entry : best;
  }, images[0]);
  const width = Number(image?.get_width?.()) || 0;
  const height = Number(image?.get_height?.()) || 0;
  if (!width || !height) throw new Error(HEIC_BROKEN_MESSAGE);
  if (width * height > 50_000_000) throw new Error(HEIC_TOO_BIG_MESSAGE);
  let sourceCanvas;
  let context;
  try {
    sourceCanvas = document.createElement('canvas');
    sourceCanvas.width = width;
    sourceCanvas.height = height;
    context = sourceCanvas.getContext('2d');
  } catch {
    throw new Error(HEIC_TOO_BIG_MESSAGE);
  }
  if (!context) throw new Error(HEIC_TOO_BIG_MESSAGE);
  let imageData;
  try {
    imageData = context.createImageData(width, height);
  } catch {
    throw new Error(HEIC_TOO_BIG_MESSAGE);
  }
  let displayed = false;
  try {
    await new Promise((resolve, reject) => {
      let settled = false;
      let timer = null;
      const finish = (ok) => {
        if (settled) return;
        settled = true;
        if (timer) clearTimeout(timer);
        if (ok) resolve();
        else reject(new Error(HEIC_BROKEN_MESSAGE));
      };
      try {
        image.display(imageData, (result) => finish(Boolean(result)));
        // Some libheif builds call the callback asynchronously; a safety timer
        // avoids a hang if a broken file never calls back.
        timer = setTimeout(() => finish(false), 20_000);
        if (settled && timer) clearTimeout(timer);
      } catch {
        finish(false);
      }
    });
    displayed = true;
  } catch {
    displayed = false;
  }
  try {
    if (typeof image.free === 'function') image.free();
  } catch {
    // Nothing to release.
  }
  if (!displayed) {
    sourceCanvas.width = 0;
    sourceCanvas.height = 0;
    throw new Error(HEIC_BROKEN_MESSAGE);
  }
  try {
    context.putImageData(imageData, 0, 0);
  } catch {
    throw new Error(HEIC_BROKEN_MESSAGE);
  }
  return { canvas: sourceCanvas, width, height };
}

async function prepareHeicPhoto(file, name, { loadLibheif } = {}) {
  const normalized = withType(file, 'image/heic');
  // Safari on iPhone can decode HEIC natively; Chrome on Windows cannot.
  try {
    return await prepareRasterPhoto(normalized, name);
  } catch {
    // Fall through to the in-browser decoder.
  }
  const decoded = await decodeHeicWithLibheif(normalized, { loadLibheif });
  try {
    return await drawableToPage(decoded.canvas, decoded.width, decoded.height, jpegName(name));
  } finally {
    decoded.canvas.width = 0;
    decoded.canvas.height = 0;
  }
}

let pdfjsPromise = null;

async function loadPdfjsDefault() {
  if (!pdfjsPromise) {
    pdfjsPromise = (async () => {
      const pdfjs = await import('pdfjs-dist');
      const workerModule = await import('pdfjs-dist/build/pdf.worker.min.mjs?url');
      const workerSrc = workerModule?.default || workerModule;
      if (!workerSrc) throw new Error('pdf_worker_missing');
      pdfjs.GlobalWorkerOptions.workerSrc = String(workerSrc);
      return pdfjs;
    })().catch((error) => {
      pdfjsPromise = null;
      throw error;
    });
  }
  return pdfjsPromise;
}

/**
 * Renders every PDF page (up to MAX_PDF_PAGES) to a JPEG page, one after the
 * other. Calls onProgress({ phase: 'pdf-page', page, total }) before each page.
 */
export async function readPdfPages(file, { onProgress, loadPdfjs = loadPdfjsDefault } = {}) {
  let buffer;
  try {
    buffer = await file.arrayBuffer();
  } catch {
    throw new Error(PDF_BROKEN_MESSAGE);
  }
  if (!buffer || !buffer.byteLength) throw new Error(PDF_BROKEN_MESSAGE);
  onProgress?.({ phase: 'pdf-open', name: file.name });
  let pdfjs;
  try {
    pdfjs = await loadPdfjs();
  } catch {
    throw new Error(pdfErrorMessage({ message: 'worker loading failed' }));
  }
  if (!pdfjs || typeof pdfjs.getDocument !== 'function') {
    throw new Error(pdfErrorMessage({ message: 'worker loading failed' }));
  }
  let task;
  let doc;
  try {
    task = pdfjs.getDocument({
      data: new Uint8Array(buffer),
      isEvalSupported: false,
      useWasm: false,
      useWorkerFetch: false,
      disableRange: true,
      disableStream: true,
      disableAutoFetch: true,
      verbosity: 0,
    });
    doc = await task.promise;
  } catch (error) {
    throw new Error(pdfErrorMessage(error));
  }
  const total = Number(doc?.numPages) || 0;
  let pages = [];
  try {
    if (total < 1) throw new Error(PDF_BROKEN_MESSAGE);
    if (total > MAX_PDF_PAGES) throw new Error(pdfTooManyPagesMessage(total));
    for (let pageNumber = 1; pageNumber <= total; pageNumber += 1) {
      onProgress?.({ phase: 'pdf-page', page: pageNumber, total });
      let page;
      try {
        page = await doc.getPage(pageNumber);
      } catch {
        throw new Error(pdfPageFailedMessage(pageNumber));
      }
      try {
        const base = page.getViewport({ scale: 1 });
        const plan = pdfPagePlan(base?.width, base?.height, MAX_IMAGE_DIMENSION);
        if (!plan) throw new Error(pdfPageFailedMessage(pageNumber));
        const viewport = page.getViewport({ scale: plan.scale });
        const canvas = document.createElement('canvas');
        canvas.width = Math.max(1, Math.floor(viewport.width));
        canvas.height = Math.max(1, Math.floor(viewport.height));
        const context = canvas.getContext('2d');
        if (!context) throw new Error(pdfPageFailedMessage(pageNumber));
        context.fillStyle = '#ffffff';
        context.fillRect(0, 0, canvas.width, canvas.height);
        await page.render({
          canvasContext: context,
          viewport,
          canvas,
          background: '#ffffff',
        }).promise;
        const rendered = await canvasToPage(canvas, {
          width: canvas.width,
          height: canvas.height,
          name: pdfPageName(file.name, pageNumber),
        });
        pages.push({
          ...rendered,
          index: pageNumber - 1,
          page: pageNumber,
          total,
        });
        canvas.width = 0;
        canvas.height = 0;
      } catch (error) {
        if (error?.message === PDF_BROKEN_MESSAGE || /^Seite \d+ des PDFs/.test(error?.message || '')) {
          throw error;
        }
        throw new Error(pdfPageFailedMessage(pageNumber));
      } finally {
        try {
          page.cleanup?.();
        } catch {
          // Nothing else to clean up.
        }
      }
    }
  } finally {
    try {
      await doc?.destroy?.();
    } catch {
      // Nothing else to clean up.
    }
    try {
      task?.destroy?.();
    } catch {
      // Nothing else to clean up.
    }
  }
  return pages;
}

/**
 * Turns one picked file into ready JPEG pages. Throws an Error with a clear
 * German sentence for unsupported, broken or oversized files.
 */
export async function prepareIntakeFile(file, { onProgress, loadPdfjs, loadLibheif } = {}) {
  const check = classifyIntakeFile(file);
  if (!check.ok) throw new Error(check.error);
  const name = check.name;
  if (check.pdf) {
    onProgress?.({ phase: 'pdf-open', name });
    const pages = await readPdfPages(file, {
      onProgress,
      loadPdfjs,
    });
    return {
      kind: 'pdf',
      mime: 'application/pdf',
      heic: false,
      pdf: true,
      name,
      size: check.size,
      pages,
    };
  }
  if (check.heic) {
    onProgress?.({ phase: 'heic', name });
    const page = await prepareHeicPhoto(file, name, { loadLibheif });
    return {
      kind: 'photo',
      mime: check.mime,
      heic: true,
      pdf: false,
      name,
      size: check.size,
      pages: [{ ...page, index: 0, page: 1, total: 1 }],
    };
  }
  onProgress?.({ phase: 'photo', name });
  const normalized = withType(file, check.mime);
  const page = await prepareRasterPhoto(normalized, name);
  return {
    kind: 'photo',
    mime: check.mime,
    heic: false,
    pdf: false,
    name,
    size: check.size,
    pages: [{ ...page, index: 0, page: 1, total: 1 }],
  };
}
