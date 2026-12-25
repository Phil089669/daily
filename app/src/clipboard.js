/**
 * Runde 25: Copy helper with an honest result.
 *
 * Tries the async clipboard first and falls back to a temporary textarea with
 * execCommand('copy'). Reading the clipboard back is not part of copying: some
 * browsers (for example WebKit) do not allow reading it. When copying fails,
 * the caller shows the exact text in a selected field instead of claiming
 * success.
 */
export async function copyToClipboard(text) {
  const value = String(text ?? '');
  if (!value) return { ok: false, method: 'empty' };
  try {
    if (typeof navigator !== 'undefined' && navigator.clipboard?.writeText) {
      await navigator.clipboard.writeText(value);
      return { ok: true, method: 'clipboard' };
    }
  } catch {
    // Fallback below: older browsers, WebKit restrictions or denied permission.
  }
  try {
    if (typeof document === 'undefined') return { ok: false, method: 'manual' };
    const area = document.createElement('textarea');
    area.value = value;
    area.setAttribute('readonly', '');
    area.setAttribute('aria-hidden', 'true');
    area.className = 'dc-copy-stage';
    document.body.appendChild(area);
    area.focus();
    area.select();
    let ok = false;
    try {
      ok = document.execCommand('copy');
    } catch {
      ok = false;
    }
    area.remove();
    return ok ? { ok: true, method: 'execCommand' } : { ok: false, method: 'manual' };
  } catch {
    return { ok: false, method: 'manual' };
  }
}
