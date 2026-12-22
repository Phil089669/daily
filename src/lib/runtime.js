/**
 * Build-time switch. `npm run build:web` (mode "web") builds the static
 * hosted version for GitHub Pages. There is no local Tagesklar server there,
 * so server-only features answer with a clear message instead of calling
 * /api paths that do not exist. Local builds (start.cmd) keep the server.
 */
export const STATIC_HOSTED =
  typeof __TAGESKLAR_STATIC__ !== 'undefined' && __TAGESKLAR_STATIC__ === true;

export const SERVER_OFFLINE_MESSAGE = STATIC_HOSTED
  ? 'Diese Funktion gibt es am PC mit Tagesklar.'
  : 'Tagesklar am PC ist gerade nicht erreichbar. Bitte starte die App neu.';

/** Online text in the hosted build, local-server text in the local build. */
export function pickText(onlineText, localText) {
  return STATIC_HOSTED ? onlineText : localText;
}
