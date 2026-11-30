const date = new Intl.DateTimeFormat("en-US", { dateStyle: "medium" });
const dateTime = new Intl.DateTimeFormat("en-US", {
  dateStyle: "medium",
  timeStyle: "short",
  hourCycle: "h23",
});

const MINUTE = 60;
const HOUR = 3600;
const DAY = 86400;
const MONTH = 30 * DAY;

/** "just now", "4m ago", "3h ago", "2d ago", then the date. */
export function formatRelativeTime(iso: string, nowMs: number): string {
  const thenMs = new Date(iso).getTime();
  if (Number.isNaN(thenMs)) return "";

  // Slightly future timestamps (clock skew) count as "just now".
  const sec = Math.round((nowMs - thenMs) / 1000);

  if (sec < 45) return "just now";
  if (sec < HOUR) return `${Math.max(1, Math.round(sec / MINUTE))}m ago`;
  if (sec < DAY) return `${Math.floor(sec / HOUR)}h ago`;
  if (sec < MONTH) return `${Math.floor(sec / DAY)}d ago`;
  return date.format(new Date(thenMs));
}

export function formatDate(iso: string): string {
  return date.format(new Date(iso));
}

export function formatDateTime(iso: string): string {
  const value = new Date(iso);
  return Number.isNaN(value.getTime()) ? "" : dateTime.format(value);
}

/** `null` means there is nothing to count, shown as "—" instead of a misleading 0% or 100%. */
export const formatPercent = (pct: number | null): string => (pct === null ? "—" : `${pct}%`);
