import { promises as fs } from 'node:fs';
import path from 'node:path';

/**
 * Local credential and status store for the Tagesklar server.
 * The file lives only on this PC (default: server/.data/sources.json) and is
 * never exposed to the browser with secrets. Public views mask the ICS link
 * and omit the WebUntis password.
 */

const EMPTY = { version: 1, calendar: null, webuntis: null };

export function maskUrl(value) {
  const raw = String(value || '');
  try {
    const url = new URL(raw);
    const pathParts = url.pathname.split('/').filter(Boolean);
    const tail = pathParts.length ? `…/${pathParts[pathParts.length - 1].slice(0, 18)}` : '/…';
    const query = url.search ? '?…' : '';
    return `${url.origin}/${tail}${query}`;
  } catch {
    return raw.length > 28 ? `${raw.slice(0, 12)}…${raw.slice(-8)}` : raw;
  }
}

export function createSourceStore(dataDir) {
  const dir = dataDir;
  const file = path.join(dir, 'sources.json');

  async function read() {
    try {
      const raw = await fs.readFile(file, 'utf8');
      const parsed = JSON.parse(raw);
      if (!parsed || typeof parsed !== 'object') return { ...EMPTY };
      return {
        version: 1,
        calendar: parsed.calendar && typeof parsed.calendar === 'object' ? parsed.calendar : null,
        webuntis: parsed.webuntis && typeof parsed.webuntis === 'object' ? parsed.webuntis : null,
      };
    } catch (error) {
      if (error?.code === 'ENOENT') return { ...EMPTY };
      throw error;
    }
  }

  async function write(data) {
    await fs.mkdir(dir, { recursive: true });
    const temp = `${file}.${process.pid}.tmp`;
    await fs.writeFile(temp, JSON.stringify(data, null, 2), { encoding: 'utf8', mode: 0o600 });
    await fs.rename(temp, file);
    try {
      await fs.chmod(file, 0o600);
    } catch {
      // Windows uses the user profile for access control; chmod may be ignored.
    }
  }

  async function update(mutator) {
    const data = await read();
    mutator(data);
    await write(data);
    return data;
  }

  function publicView(data) {
    return {
      calendar: data.calendar
        ? {
            connected: true,
            name: data.calendar.name || 'Kalender',
            urlMasked: maskUrl(data.calendar.url),
            connectedAt: data.calendar.connectedAt || null,
            lastSyncAt: data.calendar.lastSyncAt || null,
            lastStatus: data.calendar.lastStatus || (data.calendar.lastSyncAt ? 'ok' : 'idle'),
            lastError: data.calendar.lastError || null,
            lastCount: typeof data.calendar.lastCount === 'number' ? data.calendar.lastCount : null,
          }
        : null,
      webuntis: data.webuntis
        ? {
            connected: true,
            school: data.webuntis.school || '',
            server: data.webuntis.server || '',
            username: data.webuntis.username || '',
            connectedAt: data.webuntis.connectedAt || null,
            lastSyncAt: data.webuntis.lastSyncAt || null,
            lastStatus: data.webuntis.lastStatus || (data.webuntis.lastSyncAt ? 'ok' : 'idle'),
            lastError: data.webuntis.lastError || null,
            counts: data.webuntis.counts || null,
            unavailable: data.webuntis.unavailable || null,
          }
        : null,
    };
  }

  return { read, write, update, publicView, file };
}
