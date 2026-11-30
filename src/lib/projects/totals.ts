import { formatPercentage } from "@/lib/i18n/locales";

type Counts = { total: number; translated: number; outdated: number; missing: number };

export type ProgressTotals = Counts & {
  /** Share of all translation slots; null while there is nothing to translate (shown as "—"). */
  pct: (n: number) => number | null;
};

/** Sums per-locale (or per-project) counts. Client-safe: no server imports. */
export function sumProgress(rows: readonly Counts[]): ProgressTotals {
  const sum: Counts = { total: 0, translated: 0, outdated: 0, missing: 0 };
  for (const row of rows) {
    sum.total += row.total;
    sum.translated += row.translated;
    sum.outdated += row.outdated;
    sum.missing += row.missing;
  }
  return { ...sum, pct: (n) => (sum.total > 0 ? formatPercentage(n, sum.total) : null) };
}
