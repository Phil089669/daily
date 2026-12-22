export const PRIORITY_LABELS = {
  high: 'Hoch',
  medium: 'Mittel',
  normal: 'Normal',
};

export const PRIORITY_ORDER = {
  high: 0,
  medium: 1,
  normal: 2,
};

export const PRIORITY_OPTIONS = ['normal', 'medium', 'high'];

export const PROJECT_STATUS = ['Idee', 'Läuft', 'Pausiert', 'Fertig'];

export const REPEAT_LABELS = {
  none: 'Einmalig',
  daily: 'Täglich',
  weekdays: 'Werktags',
  weekly: 'Wöchentlich',
};

export const REPEAT_OPTIONS = ['none', 'daily', 'weekdays', 'weekly'];

export function normalizeRepeat(value) {
  return REPEAT_OPTIONS.includes(value) ? value : 'none';
}

/** Label for a repeat value, or an empty string when the task does not repeat. */
export function repeatLabel(value) {
  const repeat = normalizeRepeat(value);
  return repeat === 'none' ? '' : REPEAT_LABELS[repeat];
}

const TONES = ['violet', 'blue', 'teal', 'sky', 'indigo'];

/** Stable colour tone for a subject, project or tag. */
export function toneFor(text = '') {
  let sum = 0;
  for (const character of String(text)) sum += character.codePointAt(0);
  return TONES[sum % TONES.length];
}

/** Accepts normal web links, with or without https://. Only http(s) is allowed. */
export function normalizeUrl(raw) {
  const value = String(raw || '').trim();
  if (!value) return { url: '', error: '' };

  const candidate = /^[a-z][a-z0-9+.-]*:/i.test(value) ? value : `https://${value}`;
  try {
    const parsed = new URL(candidate);
    if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
      return { url: '', error: 'Bitte einen Link mit http:// oder https:// eingeben.' };
    }
    return { url: parsed.href, error: '' };
  } catch {
    return { url: '', error: 'Der Link sieht nicht gültig aus.' };
  }
}

export function hostFromUrl(url) {
  try {
    return new URL(url).hostname.replace(/^www\./, '');
  } catch {
    return '';
  }
}
