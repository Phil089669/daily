/**
 * Server side of the local backup: access files (calendar link, WebUntis
 * credentials, AI key/cost state, Kraken read-only keys) and uploaded learning
 * material files. Secrets are only returned to the same-origin browser when
 * the user explicitly chooses to include access data in the backup.
 */
import { promises as fs } from 'node:fs';
import path from 'node:path';

const ACCESS_FILES = {
  sources: 'sources.json',
  ai: 'ai.json',
  kraken: 'kraken.json',
};
const ACCESS_KEYS = Object.keys(ACCESS_FILES);
const MAX_ACCESS_FILE_BYTES = 512 * 1024;

export class BackupError extends Error {
  constructor(status, message, code = 'backup_error') {
    super(message);
    this.name = 'BackupError';
    this.status = status;
    this.code = code;
  }
}

function isPlainObject(value) {
  return Boolean(value) && typeof value === 'object' && !Array.isArray(value);
}

export function createBackupService({ dataDir, learnFiles } = {}) {
  if (!dataDir) throw new Error('createBackupService benötigt dataDir.');
  if (!learnFiles) throw new Error('createBackupService benötigt learnFiles.');

  async function readAccessFile(fileName) {
    try {
      const raw = await fs.readFile(path.join(dataDir, fileName), 'utf8');
      const parsed = JSON.parse(raw);
      return isPlainObject(parsed) ? parsed : null;
    } catch (error) {
      if (error?.code === 'ENOENT' || error instanceof SyntaxError) return null;
      throw error;
    }
  }

  async function writeAccessFile(fileName, value) {
    const target = path.join(dataDir, fileName);
    await fs.mkdir(dataDir, { recursive: true });
    const temp = `${target}.${process.pid}.${Date.now()}.tmp`;
    await fs.writeFile(temp, JSON.stringify(value, null, 2), { encoding: 'utf8', mode: 0o600 });
    await fs.rename(temp, target);
    try {
      await fs.chmod(target, 0o600);
    } catch {
      // Windows uses the user profile for access control; chmod may be ignored.
    }
  }

  async function removeAccessFile(fileName) {
    try {
      await fs.unlink(path.join(dataDir, fileName));
    } catch (error) {
      if (error?.code !== 'ENOENT') throw error;
    }
  }

  async function exportBundle({ includeAccess = false } = {}) {
    let access = null;
    if (includeAccess) {
      access = {};
      for (const key of ACCESS_KEYS) {
        access[key] = await readAccessFile(ACCESS_FILES[key]);
      }
    }
    const files = await learnFiles.exportAll();
    return { access, learnFiles: files };
  }

  async function restoreBundle(body) {
    const input = isPlainObject(body) ? body : {};
    const hasAccess = Object.prototype.hasOwnProperty.call(input, 'access');
    const hasFiles = Object.prototype.hasOwnProperty.call(input, 'learnFiles');
    if (!hasAccess && !hasFiles) {
      throw new BackupError(
        400,
        'Die Sicherung enthält keine Server-Daten zum Wiederherstellen.',
        'validation',
      );
    }

    // Validate everything before touching existing files.
    if (hasAccess) {
      if (!isPlainObject(input.access)) {
        throw new BackupError(400, 'Die Zugangsdaten in der Sicherung sind ungültig.', 'validation');
      }
      for (const key of ACCESS_KEYS) {
        const value = input.access[key];
        if (value === null || value === undefined) continue;
        if (!isPlainObject(value) || JSON.stringify(value).length > MAX_ACCESS_FILE_BYTES) {
          throw new BackupError(
            400,
            'Die Zugangsdaten in der Sicherung sind ungültig.',
            'validation',
          );
        }
      }
    }

    const preparedFiles = hasFiles ? await learnFiles.prepareImport(input.learnFiles) : null;
    const previousAccess = {};
    if (hasAccess) {
      for (const key of ACCESS_KEYS) {
        previousAccess[key] = await readAccessFile(ACCESS_FILES[key]);
      }
    }

    try {
      if (hasAccess) {
        for (const key of ACCESS_KEYS) {
          const value = input.access[key];
          if (isPlainObject(value)) {
            await writeAccessFile(ACCESS_FILES[key], value);
          } else {
            await removeAccessFile(ACCESS_FILES[key]);
          }
        }
      }
      if (preparedFiles) {
        await learnFiles.applyImport(preparedFiles);
      }
    } catch (error) {
      if (hasAccess) {
        for (const key of ACCESS_KEYS) {
          try {
            const value = previousAccess[key];
            if (isPlainObject(value)) {
              await writeAccessFile(ACCESS_FILES[key], value);
            } else {
              await removeAccessFile(ACCESS_FILES[key]);
            }
          } catch {
            // Best effort: keep the original error as the response.
          }
        }
      }
      throw error;
    }

    return {
      accessRestored: hasAccess,
      filesRestored: preparedFiles ? preparedFiles.length : 0,
    };
  }

  return { exportBundle, restoreBundle };
}
