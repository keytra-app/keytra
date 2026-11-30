// shortcut: in-memory, so limits are per process; move to a DB table for multi-instance setups.
const WINDOW_MS = 15 * 60 * 1000;
const MAX_FAILURES = 10;

const failures = new Map<string, { count: number; resetAt: number }>();

/** True while `key` has reached `max` failures inside the current window. */
export function isRateLimited(key: string, now = Date.now(), max = MAX_FAILURES): boolean {
  const entry = failures.get(key);
  if (!entry) return false;
  if (entry.resetAt <= now) {
    failures.delete(key);
    return false;
  }
  return entry.count >= max;
}

export function recordFailure(key: string, now = Date.now()): void {
  const entry = failures.get(key);
  if (!entry || entry.resetAt <= now) {
    // Drop stale entries so the map can't grow without bound under spraying.
    if (failures.size > 10_000) {
      for (const [k, v] of failures) if (v.resetAt <= now) failures.delete(k);
    }
    failures.set(key, { count: 1, resetAt: now + WINDOW_MS });
  } else {
    entry.count += 1;
  }
}

export const clearFailures = (key: string) => failures.delete(key);
