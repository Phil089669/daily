/**
 * Reads positioned text items from a PDF in the browser with PDF.js.
 * Everything runs on the device; nothing is uploaded. Errors are turned into
 * plain German messages without library details.
 */
export const MAX_TIMETABLE_PDF_BYTES = 8_000_000;
export const MAX_TIMETABLE_PDF_PAGES = 10;

const TOO_BIG = 'Das PDF ist zu groß für den Import auf dem Gerät (höchstens 8 MB).';
const TOO_MANY_PAGES = `Das PDF hat zu viele Seiten. Erlaubt sind höchstens ${MAX_TIMETABLE_PDF_PAGES} Seiten für einen Stundenplan.`;
const BROKEN = 'Das PDF konnte nicht geöffnet werden. Bitte prüfe die Datei oder exportiere den Stundenplan erneut.';
const READ_FAILED = 'Das PDF konnte nicht gelesen werden. Bitte exportiere den Stundenplan erneut.';

let pdfjsPromise = null;

async function loadPdfjs() {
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

function userError(message) {
  const error = new Error(message);
  error.userMessage = message;
  return error;
}

export async function readPdfLayout(file) {
  if (!file) throw userError('Bitte wähle eine PDF-Datei aus.');
  const size = Number(file.size) || 0;
  if (size <= 0) throw userError('Die Datei ist leer. Bitte wähle ein Stundenplan-PDF aus.');
  if (size > MAX_TIMETABLE_PDF_BYTES) throw userError(TOO_BIG);
  let buffer;
  try {
    buffer = await file.arrayBuffer();
  } catch {
    throw userError(READ_FAILED);
  }
  if (!buffer || !buffer.byteLength) throw userError(BROKEN);
  const header = new TextDecoder('latin1').decode(new Uint8Array(buffer).slice(0, 5));
  if (!header.startsWith('%PDF-')) {
    throw userError('Das ist keine gültige PDF-Datei. Bitte wähle den Stundenplan als PDF aus.');
  }
  let pdfjs;
  try {
    pdfjs = await loadPdfjs();
  } catch {
    throw userError('Der PDF-Leser konnte nicht geladen werden. Prüfe deine Verbindung oder lade die Seite neu.');
  }
  if (!pdfjs || typeof pdfjs.getDocument !== 'function') {
    throw userError('Der PDF-Leser konnte nicht geladen werden. Lade die Seite neu und versuche es noch einmal.');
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
  } catch {
    throw userError(BROKEN);
  }
  try {
    const total = Number(doc?.numPages) || 0;
    if (total < 1) throw userError(BROKEN);
    if (total > MAX_TIMETABLE_PDF_PAGES) throw userError(TOO_MANY_PAGES);
    const pages = [];
    for (let pageNumber = 1; pageNumber <= total; pageNumber += 1) {
      let page;
      try {
        page = await doc.getPage(pageNumber);
        const viewport = page.getViewport({ scale: 1 });
        const content = await page.getTextContent();
        const items = [];
        for (const raw of Array.isArray(content?.items) ? content.items : []) {
          if (typeof raw?.str !== 'string' || !raw.str.trim()) continue;
          const transform = Array.isArray(raw.transform) ? raw.transform : [];
          items.push({
            text: raw.str,
            x: Number.isFinite(transform[4]) ? transform[4] : 0,
            y: Number.isFinite(transform[5]) ? transform[5] : 0,
            width: Number.isFinite(raw.width) ? raw.width : 0,
            height: Number.isFinite(raw.height) ? raw.height : 0,
          });
        }
        pages.push({
          page: pageNumber,
          width: Number(viewport?.width) || 0,
          height: Number(viewport?.height) || 0,
          items,
        });
      } catch (error) {
        if (error?.userMessage) throw error;
        throw userError(`Seite ${pageNumber} des PDFs konnte nicht gelesen werden. Bitte exportiere den Stundenplan erneut.`);
      } finally {
        try {
          page?.cleanup?.();
        } catch {
          // Nothing else to clean up.
        }
      }
    }
    return { pages, numPages: total, fileName: file.name || 'Stundenplan.pdf' };
  } finally {
    try {
      await doc?.destroy?.();
    } catch {
      // Ignore cleanup errors.
    }
  }
}
