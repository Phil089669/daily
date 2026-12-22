/**
 * Local storage for learning materials (photos and PDFs).
 *
 * Files stay on this PC in <dataDir>/learn/files/<id>.<ext>. The browser gets
 * an opaque file id and must send it back for reading or deleting; there is no
 * public URL and no directory listing. The real file type is detected from the
 * file bytes, not from the name or the declared MIME type.
 */
import { promises as fs } from 'node:fs';
import path from 'node:path';
import { randomBytes } from 'node:crypto';

export const MAX_IMAGE_BYTES = 5 * 1024 * 1024;
export const MAX_PDF_BYTES = 10 * 1024 * 1024;
/** Upper bound for the base64 text of a 10 MB PDF inside a JSON request. */
export const MAX_UPLOAD_BASE64_CHARS = Math.ceil(MAX_PDF_BYTES / 3) * 4 + 64;

const TYPES = {
  jpg: { mime: 'image/jpeg', kind: 'image' },
  png: { mime: 'image/png', kind: 'image' },
  webp: { mime: 'image/webp', kind: 'image' },
  pdf: { mime: 'application/pdf', kind: 'pdf' },
};

const ID_PATTERN = /^[a-f0-9]{24}\.(jpg|png|webp|pdf)$/;
const TOO_LARGE = 'Die Datei ist zu groß. Erlaubt sind Bilder bis 5 MB und PDFs bis 10 MB.';
const NOT_ALLOWED = 'Die Datei konnte nicht gelesen werden. Erlaubt sind JPG, PNG, WebP und PDF.';

export class LearnFileError extends Error {
  constructor(status, message, code = 'learn_file_error') {
    super(message);
    this.name = 'LearnFileError';
    this.status = status;
    this.code = code;
  }
}

function sniff(buffer) {
  if (!buffer || buffer.length < 4) return null;
  if (buffer[0] === 0xff && buffer[1] === 0xd8 && buffer[2] === 0xff) return 'jpg';
  if (
    buffer.length >= 8 &&
    buffer[0] === 0x89 &&
    buffer[1] === 0x50 &&
    buffer[2] === 0x4e &&
    buffer[3] === 0x47 &&
    buffer[4] === 0x0d &&
    buffer[5] === 0x0a &&
    buffer[6] === 0x1a &&
    buffer[7] === 0x0a
  ) {
    return 'png';
  }
  if (buffer.length >= 12 && buffer.toString('latin1', 0, 4) === 'RIFF' && buffer.toString('latin1', 8, 12) === 'WEBP') {
    return 'webp';
  }
  if (buffer.length >= 5 && buffer.toString('latin1', 0, 5) === '%PDF-') return 'pdf';
  return null;
}

/** Display name only: strip path parts and control characters. */
export function cleanFileName(value, fallback = 'Datei') {
  const base = String(value ?? '')
    .replace(/[\u0000-\u001f\u007f]/g, ' ')
    .split(/[\\/]/)
    .pop()
    .replace(/\s+/g, ' ')
    .trim();
  return (base || fallback).slice(0, 120);
}

function decodeBase64(value) {
  let raw = String(value ?? '').trim();
  raw = raw.replace(/^data:[^;,]{0,80};base64,/i, '').replace(/\s+/g, '');
  if (!raw) throw new LearnFileError(400, 'Bitte wähle eine Datei aus.', 'validation');
  if (raw.length > MAX_UPLOAD_BASE64_CHARS) throw new LearnFileError(413, TOO_LARGE, 'too_large');
  if (!/^[A-Za-z0-9+/]+={0,2}$/.test(raw) || raw.length % 4 === 1) {
    throw new LearnFileError(400, NOT_ALLOWED, 'validation');
  }
  return Buffer.from(raw, 'base64');
}

export function createLearnFiles({ dataDir }) {
  const dir = path.join(dataDir, 'learn', 'files');

  function filePath(fileId) {
    if (typeof fileId !== 'string' || !ID_PATTERN.test(fileId)) {
      throw new LearnFileError(404, 'Diese Datei wurde nicht gefunden.', 'not_found');
    }
    return path.join(dir, fileId);
  }

  async function save(body) {
    const input = body && typeof body === 'object' ? body : {};
    const buffer = decodeBase64(input.dataBase64 ?? input.data);
    const ext = sniff(buffer);
    if (!ext) throw new LearnFileError(400, NOT_ALLOWED, 'validation');
    const type = TYPES[ext];
    const limit = ext === 'pdf' ? MAX_PDF_BYTES : MAX_IMAGE_BYTES;
    if (buffer.length > limit) throw new LearnFileError(413, TOO_LARGE, 'too_large');

    const fileId = `${randomBytes(12).toString('hex')}.${ext}`;
    await fs.mkdir(dir, { recursive: true });
    await fs.writeFile(path.join(dir, fileId), buffer, { mode: 0o600 });
    try {
      await fs.chmod(path.join(dir, fileId), 0o600);
    } catch {
      // Windows uses the user profile for access control; chmod may be ignored.
    }
    return {
      fileId,
      mime: type.mime,
      kind: type.kind,
      size: buffer.length,
      name: cleanFileName(input.name, ext === 'pdf' ? 'Dokument.pdf' : 'Foto.jpg'),
    };
  }

  async function read(fileId) {
    const target = filePath(fileId);
    let buffer;
    try {
      buffer = await fs.readFile(target);
    } catch (error) {
      if (error?.code === 'ENOENT') {
        throw new LearnFileError(404, 'Diese Datei gibt es nicht mehr. Bitte lade sie neu hoch.', 'not_found');
      }
      throw error;
    }
    const ext = fileId.split('.').pop();
    const type = TYPES[ext] || TYPES.jpg;
    return { fileId, buffer, mime: type.mime, kind: type.kind, size: buffer.length };
  }

  async function remove(fileId) {
    const target = filePath(fileId);
    try {
      await fs.unlink(target);
    } catch (error) {
      if (error?.code !== 'ENOENT') throw error;
    }
    return { fileId };
  }

  // ---------- Backup export / restore ----------

  const MAX_BACKUP_FILES = 200;
  const MAX_BACKUP_DECODED_BYTES = 64 * 1024 * 1024;
  const INVALID_BACKUP_FILE = 'Die Sicherung enthält eine ungültige Lernmaterial-Datei.';

  async function exportAll() {
    let names = [];
    try {
      names = await fs.readdir(dir);
    } catch (error) {
      if (error?.code === 'ENOENT') return [];
      throw error;
    }
    names = names.filter((name) => ID_PATTERN.test(name)).sort();
    if (names.length > MAX_BACKUP_FILES) {
      throw new LearnFileError(
        413,
        'Es sind zu viele Lernmaterialien für eine Sicherung vorhanden.',
        'too_large',
      );
    }
    const files = [];
    let totalBytes = 0;
    for (const id of names) {
      let buffer;
      try {
        buffer = await fs.readFile(path.join(dir, id));
      } catch (error) {
        if (error?.code === 'ENOENT') continue;
        throw error;
      }
      totalBytes += buffer.length;
      if (totalBytes > MAX_BACKUP_DECODED_BYTES) {
        throw new LearnFileError(
          413,
          'Die Lernmaterialien sind zu groß für eine Sicherung (höchstens 64 MB). Bitte lade sie einzeln herunter oder lösche nicht mehr benötigte Dateien.',
          'too_large',
        );
      }
      files.push({ id, dataBase64: buffer.toString('base64') });
    }
    return files;
  }

  /** Validates every file before anything on disk is changed. */
  async function prepareImport(files) {
    if (!Array.isArray(files)) {
      throw new LearnFileError(400, INVALID_BACKUP_FILE, 'validation');
    }
    if (files.length > MAX_BACKUP_FILES) {
      throw new LearnFileError(
        413,
        'Es sind zu viele Lernmaterialien in der Sicherung.',
        'too_large',
      );
    }
    const prepared = [];
    const seen = new Set();
    let totalBytes = 0;
    for (const entry of files) {
      if (
        !entry ||
        typeof entry !== 'object' ||
        typeof entry.id !== 'string' ||
        !ID_PATTERN.test(entry.id) ||
        seen.has(entry.id) ||
        typeof entry.dataBase64 !== 'string'
      ) {
        throw new LearnFileError(400, INVALID_BACKUP_FILE, 'validation');
      }
      seen.add(entry.id);
      let buffer;
      try {
        buffer = decodeBase64(entry.dataBase64);
      } catch {
        throw new LearnFileError(400, INVALID_BACKUP_FILE, 'validation');
      }
      const ext = sniff(buffer);
      const expectedExt = entry.id.split('.').pop();
      if (!ext || ext !== expectedExt) {
        throw new LearnFileError(400, INVALID_BACKUP_FILE, 'validation');
      }
      const limit = ext === 'pdf' ? MAX_PDF_BYTES : MAX_IMAGE_BYTES;
      if (buffer.length > limit) {
        throw new LearnFileError(413, TOO_LARGE, 'too_large');
      }
      totalBytes += buffer.length;
      if (totalBytes > MAX_BACKUP_DECODED_BYTES) {
        throw new LearnFileError(
          413,
          'Die Lernmaterialien in der Sicherung sind zu groß.',
          'too_large',
        );
      }
      prepared.push({ id: entry.id, buffer });
    }
    return prepared;
  }

  /**
   * Replaces the learning files with rollback: new files are staged first, old
   * files are moved aside, then staged files are moved into place. When any
   * step fails, the previous files are put back.
   */
  async function applyImport(prepared) {
    await fs.mkdir(dir, { recursive: true });
    let existing = [];
    try {
      existing = await fs.readdir(dir);
    } catch (error) {
      if (error?.code !== 'ENOENT') throw error;
    }
    existing = existing.filter((name) => ID_PATTERN.test(name));
    const suffix = randomBytes(6).toString('hex');
    const staged = [];
    const moved = [];

    try {
      for (const { id, buffer } of prepared) {
        const tmp = path.join(dir, `.import-${suffix}-${id}.tmp`);
        await fs.writeFile(tmp, buffer, { mode: 0o600 });
        staged.push({ tmp, target: path.join(dir, id) });
      }
      for (const name of existing) {
        const from = path.join(dir, name);
        const backupPath = path.join(dir, `.rollback-${suffix}-${name}.bak`);
        await fs.rename(from, backupPath);
        moved.push({ from, backupPath });
      }
      for (const { tmp, target } of staged) {
        await fs.rename(tmp, target);
      }
    } catch (error) {
      for (const { tmp, target } of staged) {
        await fs.unlink(tmp).catch(() => {});
        await fs.unlink(target).catch(() => {});
      }
      for (const { from, backupPath } of [...moved].reverse()) {
        await fs.rename(backupPath, from).catch(() => {});
      }
      throw error;
    }

    for (const { target } of staged) {
      try {
        await fs.chmod(target, 0o600);
      } catch {
        // Windows may ignore POSIX modes; files stay in the local data folder.
      }
    }
    for (const { backupPath } of moved) {
      await fs.unlink(backupPath).catch(() => {});
    }
  }

  return { dir, save, read, remove, exportAll, prepareImport, applyImport };
}
