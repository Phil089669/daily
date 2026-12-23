import { readdirSync, readFileSync } from 'node:fs';
import path from 'node:path';

/**
 * Reads the material dialog together with its extracted parts under
 * app/src/material, so source checks keep working after the split.
 */
export function readMaterialSource(root = process.cwd()) {
  const base = path.join(root, 'app/src');
  let source = readFileSync(path.join(base, 'PublicMaterialAddModal.jsx'), 'utf8');
  try {
    for (const name of readdirSync(path.join(base, 'material')).sort()) {
      if (name.endsWith('.js') || name.endsWith('.jsx')) {
        source += `\n${readFileSync(path.join(base, 'material', name), 'utf8')}`;
      }
    }
  } catch {
    // No split parts present.
  }
  return source;
}
