/**
 * Browser-side preparation of learning files before they are uploaded to the
 * local server: photos are scaled down and turned into JPEG, PDFs are only
 * checked for size and read as base64.
 */

const MAX_IMAGE_DIMENSION = 1600;
const IMAGE_QUALITY = 0.82;
export const MAX_PDF_BYTES = 10 * 1024 * 1024;

export function blobToBase64(blob) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error('read_failed'));
    reader.onload = () => {
      const result = String(reader.result || '');
      const comma = result.indexOf(',');
      resolve(comma >= 0 ? result.slice(comma + 1) : result);
    };
    reader.readAsDataURL(blob);
  });
}

async function loadBitmap(file) {
  if (typeof createImageBitmap === 'function') {
    try {
      return await createImageBitmap(file);
    } catch {
      // fall through to the <img> path (older browsers, some phone formats)
    }
  }
  return new Promise((resolve, reject) => {
    const url = URL.createObjectURL(file);
    const image = new Image();
    image.onload = () => {
      URL.revokeObjectURL(url);
      resolve({ source: image, width: image.naturalWidth, height: image.naturalHeight, close: null });
    };
    image.onerror = () => {
      URL.revokeObjectURL(url);
      reject(new Error('image_decode_failed'));
    };
    image.src = url;
  });
}

function jpegName(name) {
  const base = String(name || 'Foto').replace(/\.[a-z0-9]{1,6}$/i, '');
  return `${base || 'Foto'}.jpg`;
}

/**
 * Scales a photo down to at most 1600 px on the long side and encodes it as
 * JPEG. Returns { dataBase64, mime, size, width, height, name }.
 */
export async function prepareImageForUpload(file) {
  if (!file || !/^image\//i.test(file.type || '')) {
    throw new Error('Bitte wähle ein Foto oder Bild aus (JPG, PNG oder WebP).');
  }
  let source;
  try {
    source = await loadBitmap(file);
  } catch {
    throw new Error('Das Bild konnte nicht gelesen werden. Bitte wähle ein Foto als JPG oder PNG.');
  }
  const width = source.width || source.source?.naturalWidth || 0;
  const height = source.height || source.source?.naturalHeight || 0;
  if (!width || !height) {
    if (typeof source.close === 'function') source.close();
    throw new Error('Das Bild konnte nicht gelesen werden. Bitte wähle ein Foto als JPG oder PNG.');
  }
  const scale = Math.min(1, MAX_IMAGE_DIMENSION / Math.max(width, height));
  const targetWidth = Math.max(1, Math.round(width * scale));
  const targetHeight = Math.max(1, Math.round(height * scale));
  const canvas = document.createElement('canvas');
  canvas.width = targetWidth;
  canvas.height = targetHeight;
  const context = canvas.getContext('2d');
  if (!context) {
    if (typeof source.close === 'function') source.close();
    throw new Error('Das Bild konnte nicht verkleinert werden.');
  }
  // White background so transparent PNGs do not turn black in JPEG.
  context.fillStyle = '#ffffff';
  context.fillRect(0, 0, targetWidth, targetHeight);
  context.drawImage(source.source || source, 0, 0, targetWidth, targetHeight);
  if (typeof source.close === 'function') source.close();

  const blob = await new Promise((resolve) => canvas.toBlob(resolve, 'image/jpeg', IMAGE_QUALITY));
  if (!blob) throw new Error('Das Bild konnte nicht verkleinert werden.');
  const dataBase64 = await blobToBase64(blob);
  return {
    dataBase64,
    mime: 'image/jpeg',
    size: blob.size,
    width: targetWidth,
    height: targetHeight,
    name: jpegName(file.name),
  };
}

/** Reads a PDF (up to 10 MB) as base64 for upload. */
export async function preparePdfForUpload(file) {
  const isPdf = file && (file.type === 'application/pdf' || /\.pdf$/i.test(file.name || ''));
  if (!isPdf) throw new Error('Bitte wähle eine PDF-Datei aus.');
  if (!file.size) throw new Error('Die PDF-Datei ist leer.');
  if (file.size > MAX_PDF_BYTES) {
    throw new Error('Die PDF-Datei ist zu groß (maximal 10 MB).');
  }
  const dataBase64 = await blobToBase64(file);
  return {
    dataBase64,
    mime: 'application/pdf',
    size: file.size,
    name: file.name || 'Dokument.pdf',
  };
}
