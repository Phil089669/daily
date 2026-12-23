/**
 * German date display for public form fields. Native <input type="date">
 * follows the browser language (12/23/2026 on English browsers), so the
 * grades form shows and accepts DD.MM.YYYY on every device.
 */
const ISO_DATE = /^(\d{4})-(\d{2})-(\d{2})$/;

function validDate(year, month, day) {
  if (!Number.isInteger(year) || !Number.isInteger(month) || !Number.isInteger(day)) return false;
  const date = new Date(Date.UTC(year, month - 1, day));
  return (
    date.getUTCFullYear() === year &&
    date.getUTCMonth() === month - 1 &&
    date.getUTCDate() === day
  );
}

/** 2026-12-23 -> 23.12.2026; invalid input -> ''. */
export function formatGermanDate(value) {
  const match = ISO_DATE.exec(String(value || ''));
  if (!match) return '';
  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);
  if (!validDate(year, month, day)) return '';
  return `${match[3]}.${match[2]}.${match[1]}`;
}

/** Format digits while typing: 23122026 -> 23.12.2026. */
export function formatGermanDateInput(value) {
  const digits = String(value || '').replace(/\D/g, '').slice(0, 8);
  return [digits.slice(0, 2), digits.slice(2, 4), digits.slice(4, 8)].filter(Boolean).join('.');
}

/** 23.12.2026 (or 23122026) -> 2026-12-23; invalid input -> ''. */
export function parseGermanDate(value) {
  const text = String(value || '').trim();
  let day;
  let month;
  let year;
  const dotted = /^(\d{1,2})\.(\d{1,2})\.(\d{4})$/.exec(text);
  if (dotted) {
    day = Number(dotted[1]);
    month = Number(dotted[2]);
    year = Number(dotted[3]);
  } else if (/^\d{8}$/.test(text)) {
    day = Number(text.slice(0, 2));
    month = Number(text.slice(2, 4));
    year = Number(text.slice(4, 8));
  } else {
    return '';
  }
  if (!validDate(year, month, day)) return '';
  return `${String(year).padStart(4, '0')}-${String(month).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
}
