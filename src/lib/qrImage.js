/**
 * Reads a QR code from an image file chosen in the gallery or camera roll.
 * Uses the browser's BarcodeDetector when available; otherwise loads jsQR
 * only when needed, so the decoder stays out of the initial bundle.
 */

const MAX_IMAGE_BYTES = 25 * 1024 * 1024;
const MAX_DIMENSION = 2400;

let jsQrPromise = null;

function loadJsQr() {
  if (!jsQrPromise) {
    jsQrPromise = import('jsqr')
      .then((module) => module.default || module)
      .catch((error) => {
        jsQrPromise = null;
        throw error;
      });
  }
  return jsQrPromise;
}

function isImageFile(file) {
  const type = String(file?.type || '').toLowerCase();
  if (type.startsWith('image/')) return true;
  return /\.(jpe?g|png|webp|gif|bmp|heic|heif|avif)$/i.test(String(file?.name || ''));
}

async function loadImageSource(file) {
  if (typeof createImageBitmap === 'function') {
    try {
      const bitmap = await createImageBitmap(file, { imageOrientation: 'from-image' });
      return {
        source: bitmap,
        width: bitmap.width,
        height: bitmap.height,
        close: () => bitmap.close?.(),
      };
    } catch {
      // Fall through to the <img> path (older browsers, some phone formats).
    }
  }
  if (typeof Image === 'undefined' || typeof URL === 'undefined') {
    throw new Error('Dieser Browser kann das Bild nicht öffnen.');
  }
  const url = URL.createObjectURL(file);
  try {
    const image = await new Promise((resolve, reject) => {
      const element = new Image();
      element.onload = () => resolve(element);
      element.onerror = () => reject(new Error('image_decode_failed'));
      element.src = url;
    });
    return {
      source: image,
      width: image.naturalWidth || image.width,
      height: image.naturalHeight || image.height,
      close: () => URL.revokeObjectURL(url),
    };
  } catch {
    URL.revokeObjectURL(url);
    throw new Error('Das Bild konnte nicht geöffnet werden. Wähle ein Foto als JPG, PNG oder WebP.');
  }
}

async function detectWithBarcodeDetector(source) {
  if (typeof window === 'undefined' || typeof window.BarcodeDetector !== 'function') return '';
  try {
    const detector = new window.BarcodeDetector({ formats: ['qr_code'] });
    const codes = await detector.detect(source);
    for (const code of codes || []) {
      if (typeof code.rawValue === 'string' && code.rawValue.trim()) return code.rawValue;
    }
  } catch {
    // Unsupported format or detector failure: use the JavaScript decoder below.
  }
  return '';
}

function imageDataFromSource(source, width, height) {
  const scale = Math.min(1, MAX_DIMENSION / Math.max(width, height));
  const targetWidth = Math.max(1, Math.round(width * scale));
  const targetHeight = Math.max(1, Math.round(height * scale));
  const canvas = document.createElement('canvas');
  canvas.width = targetWidth;
  canvas.height = targetHeight;
  const context = canvas.getContext('2d', { willReadFrequently: true });
  if (!context) throw new Error('Das Bild konnte nicht gelesen werden.');
  context.imageSmoothingEnabled = true;
  context.drawImage(source, 0, 0, targetWidth, targetHeight);
  return context.getImageData(0, 0, targetWidth, targetHeight);
}

/**
 * Decodes a QR code from an image file.
 * Returns { value, method } and throws a German error for invalid or unreadable images.
 */
export async function decodeQrFromImageFile(file) {
  if (!file) throw new Error('Bitte wähle ein Bild aus.');
  if (!isImageFile(file)) {
    throw new Error('Bitte wähle eine Bilddatei aus (z. B. JPG, PNG oder WebP).');
  }
  if (Number(file.size) > MAX_IMAGE_BYTES) {
    throw new Error('Das Bild ist zu groß (höchstens 25 MB). Wähle ein kleineres Bild.');
  }
  const loaded = await loadImageSource(file);
  try {
    const nativeValue = await detectWithBarcodeDetector(loaded.source);
    if (nativeValue) return { value: nativeValue, method: 'native' };
    if (!loaded.width || !loaded.height) {
      throw new Error('Das Bild hat keine lesbare Größe.');
    }
    const imageData = imageDataFromSource(loaded.source, loaded.width, loaded.height);
    let jsQR;
    try {
      jsQR = await loadJsQr();
    } catch {
      throw new Error('Der QR-Leser konnte nicht geladen werden. Prüfe die Internetverbindung.');
    }
    const hit = jsQR(imageData.data, imageData.width, imageData.height, {
      inversionAttempts: 'attemptBoth',
    });
    if (hit?.data) return { value: hit.data, method: 'jsqr' };
    throw new Error(
      'Auf dem Bild wurde kein QR-Code erkannt. Fotografiere den Code scharf und gerade oder wähle ein anderes Bild.',
    );
  } finally {
    loaded.close();
  }
}
