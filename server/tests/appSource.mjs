import { readdirSync, readFileSync } from 'node:fs';
import path from 'node:path';

/**
 * Reads App.jsx together with its extracted parts under app/src/app, so
 * source checks keep working after the split without caring which part owns
 * a given view, notice or helper.
 */
export function readAppSource(root = process.cwd()) {
  const base = path.join(root, 'app/src');
  const app = readFileSync(path.join(base, 'App.jsx'), 'utf8');
  let parts = '';
  try {
    for (const name of readdirSync(path.join(base, 'app')).sort()) {
      if (name.endsWith('.js') || name.endsWith('.jsx')) {
        parts += `\n${readFileSync(path.join(base, 'app', name), 'utf8')}`;
      }
    }
  } catch {
    // No split parts present.
  }
  return `${app}\n${parts}`;
}
