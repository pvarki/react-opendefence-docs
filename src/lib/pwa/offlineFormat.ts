/** Sizes and times for the offline sync, in the reader's language. */

export function formatBytes(bytes: number, locale: string): string {
  const gb = bytes >= 1e9;
  const value = gb ? bytes / 1e9 : bytes / 1e6;
  return new Intl.NumberFormat(locale, {
    style: "unit",
    unit: gb ? "gigabyte" : "megabyte",
    maximumFractionDigits: value < 10 ? 1 : 0,
  }).format(value);
}

/**
 * Time left at the speed so far; undefined until there is a speed to go by
 * (the first seconds, or the first file).
 */
export function estimateLeft(
  doneBytes: number,
  totalBytes: number,
  elapsedMs: number,
): number | undefined {
  if (elapsedMs < 2000 || doneBytes <= 0) return undefined;
  return ((totalBytes - doneBytes) / doneBytes) * elapsedMs;
}

export function formatDuration(ms: number, locale: string): string {
  const seconds = Math.max(1, Math.round(ms / 1000));
  const minutes = seconds >= 90;
  return new Intl.NumberFormat(locale, {
    style: "unit",
    unit: minutes ? "minute" : "second",
    unitDisplay: "long",
    maximumFractionDigits: 0,
  }).format(minutes ? Math.ceil(seconds / 60) : seconds);
}
