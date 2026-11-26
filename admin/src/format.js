const relative = {};

// "5 minutes ago"; style 'short' gives "5 min. ago" where space is tight.
export function ago(ms, style = 'long') {
  relative[style] ??= new Intl.RelativeTimeFormat(undefined, { numeric: 'auto', style });
  const seconds = (ms - Date.now()) / 1000;
  for (const [unit, size] of [['year', 31536000], ['month', 2592000], ['day', 86400], ['hour', 3600], ['minute', 60]]) {
    if (Math.abs(seconds) >= size) return relative[style].format(Math.round(seconds / size), unit);
  }
  return 'just now';
}

export const dateTime = (ms) => new Date(ms).toLocaleString(undefined, { dateStyle: 'medium', timeStyle: 'short' });

export const shortDate = (date) => date.toLocaleDateString(undefined, { day: 'numeric', month: 'short' });

let regionNames;
export function countryName(code) {
  if (code === '??') return 'Unknown';
  try {
    regionNames ??= new Intl.DisplayNames(undefined, { type: 'region' });
    return regionNames.of(code) || code;
  } catch {
    return code;
  }
}

export function bytes(n) {
  return n >= 1024 * 1024 ? `${(n / 1024 / 1024).toFixed(1)} MB` : `${Math.round(n / 1024)} KB`;
}
