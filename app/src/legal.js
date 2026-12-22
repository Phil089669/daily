/** Shared helpers for the public legal pages and the future checkout. */
export const LEGAL_CHECKOUT_NOTE = 'Mit dem Kauf akzeptierst du AGB und Widerrufsbelehrung';

export const LEGAL_PAGE_IDS = Object.freeze(['impressum', 'datenschutz', 'agb', 'widerruf']);

/** Returns the public URL of the legal overview or one legal detail page. */
export function legalHref(page = '') {
  const base = import.meta.env?.BASE_URL || '/';
  const clean = String(page || '')
    .replace(/^\/+|\/+$/g, '')
    .replace(/^rechtliches\/?/, '');
  return `${base}rechtliches/${clean ? `${clean}/` : ''}`;
}

/**
 * Returns the canonical legal URL when a legal path was opened without its
 * trailing slash (for example via the SPA fallback or the installed app).
 * Static legal pages themselves need no JavaScript.
 */
export function legalRedirectTarget(pathname = '', search = '', hash = '') {
  const base = import.meta.env?.BASE_URL || '/';
  const root = `${base}rechtliches`;
  const current = String(pathname || '');
  const known = current === root || LEGAL_PAGE_IDS.some((id) => current === `${root}/${id}`);
  return known ? `${current}/${search}${hash}` : null;
}
