#!/usr/bin/env node
/**
 * Tagesklar local server.
 * Serves the built app (dist/) and a small /api for calendar (ICS) and
 * WebUntis. Binds to 127.0.0.1 only. Credentials stay in server/.data.
 *
 * Usage: node server/index.mjs [--port=4173] [--api-only]
 */
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { createAppServer } from './app.mjs';

const here = path.dirname(fileURLToPath(import.meta.url));
const root = path.resolve(here, '..');

function readArg(name) {
  const prefix = `--${name}=`;
  const hit = process.argv.find((arg) => arg.startsWith(prefix));
  return hit ? hit.slice(prefix.length) : null;
}

/** Uses --port=, then a valid PORT env value, otherwise 4173 (never port 0). */
function resolvePort() {
  for (const candidate of [readArg('port'), process.env.PORT]) {
    if (candidate === null || candidate === undefined || String(candidate).trim() === '') continue;
    const parsed = Number(candidate);
    if (Number.isInteger(parsed) && parsed > 0 && parsed < 65536) return parsed;
  }
  return 4173;
}

const port = resolvePort();
const apiOnly = process.argv.includes('--api-only');
const host = '127.0.0.1';
const distDir = path.join(root, 'dist');
const dataDir = process.env.TAGESKLAR_DATA_DIR || path.join(here, '.data');

const server = createAppServer({ dataDir, distDir, apiOnly });

server.on('error', (error) => {
  if (error.code === 'EADDRINUSE') {
    console.error(
      `Port ${port} ist schon belegt. Läuft Tagesklar bereits? Wähle einen anderen Port mit --port=4180.`,
    );
  } else {
    console.error('Der lokale Server konnte nicht starten:', error.message);
  }
  process.exit(1);
});

server.listen(port, host, () => {
  if (apiOnly) {
    console.log(`Tagesklar API läuft auf http://${host}:${port} (nur /api).`);
  } else {
    console.log(`Tagesklar läuft auf http://localhost:${port}/`);
    console.log('Zum Beenden Strg+C drücken oder dieses Fenster schließen.');
  }
});

function shutdown() {
  server.close(() => process.exit(0));
  setTimeout(() => process.exit(0), 1500).unref();
}
process.on('SIGINT', shutdown);
process.on('SIGTERM', shutdown);
