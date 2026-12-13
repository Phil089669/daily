import type { Upload } from './learnApi.ts'

const maxSide = 1600
const maxTotalBytes = 12 * 1024 * 1024

function base64(buffer: ArrayBuffer): string {
  const bytes = new Uint8Array(buffer)
  let binary = ''
  for (let start = 0; start < bytes.length; start += 0x8000) binary += String.fromCharCode(...bytes.subarray(start, start + 0x8000))
  return btoa(binary)
}

/** Photos are scaled down to 1600 px and saved as JPEG, which keeps text readable at a fraction of the size. */
async function shrinkImage(file: File): Promise<Upload> {
  const bitmap = await createImageBitmap(file)
  const scale = Math.min(1, maxSide / Math.max(bitmap.width, bitmap.height))
  const canvas = document.createElement('canvas')
  canvas.width = Math.round(bitmap.width * scale)
  canvas.height = Math.round(bitmap.height * scale)
  canvas.getContext('2d')!.drawImage(bitmap, 0, 0, canvas.width, canvas.height)
  bitmap.close()
  const blob = await new Promise<Blob>((resolve, reject) => canvas.toBlob((result) => (result ? resolve(result) : reject(new Error('Bild'))), 'image/jpeg', 0.8))
  return { name: file.name, mediaType: 'image/jpeg', data: base64(await blob.arrayBuffer()) }
}

export type Prepared = { files: Upload[]; error: string | null }

/** Turns picked files into uploads; PDFs go as they are. */
export async function prepareMaterial(files: File[]): Promise<Prepared> {
  const uploads: Upload[] = []
  let total = 0
  for (const file of files) {
    let upload: Upload
    if (file.type === 'application/pdf') {
      upload = { name: file.name, mediaType: 'application/pdf', data: base64(await file.arrayBuffer()) }
    } else if (file.type.startsWith('image/')) {
      try {
        upload = await shrinkImage(file)
      } catch {
        return { files: uploads, error: `„${file.name}“ ließ sich nicht öffnen. HEIC-Fotos am besten als JPEG teilen.` }
      }
    } else {
      return { files: uploads, error: `„${file.name}“: nur Fotos und PDFs gehen.` }
    }
    total += (upload.data.length * 3) / 4
    if (total > maxTotalBytes) return { files: uploads, error: 'Zusammen sind die Dateien zu groß (höchstens 12 MB). Lass ein paar weg.' }
    uploads.push(upload)
  }
  return { files: uploads, error: null }
}
