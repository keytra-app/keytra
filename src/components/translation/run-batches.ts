import { BATCH_SIZE, type BatchResponse } from "@/lib/translation/shared";

// Stops a run that can't succeed (wrong key, quota) before it burns through every batch.
const MAX_CONSECUTIVE_FAILURES = 2;

export type RunSummary = {
  translated: number;
  skipped: BatchResponse["skipped"];
  unchanged: number;
  /** Keys in failed batches. */
  failed: number;
  errors: string[];
  /** Keys never sent because the run was cancelled or stopped. */
  remaining: number;
  cancelled: boolean;
};

export const toBatches = <T>(items: T[]): T[][] =>
  Array.from({ length: Math.ceil(items.length / BATCH_SIZE) }, (_, i) =>
    items.slice(i * BATCH_SIZE, (i + 1) * BATCH_SIZE),
  );

/** Sends the batches one after another. `send` throws on a failed batch. */
export async function runBatches(
  keyIds: string[],
  send: (batch: string[], signal: AbortSignal) => Promise<BatchResponse>,
  signal: AbortSignal,
  onProgress: (batchesDone: number, keysDone: number) => void,
): Promise<RunSummary> {
  const summary: RunSummary = {
    translated: 0,
    skipped: [],
    unchanged: 0,
    failed: 0,
    errors: [],
    remaining: keyIds.length,
    cancelled: false,
  };
  let failuresInRow = 0;

  for (const [index, batch] of toBatches(keyIds).entries()) {
    if (signal.aborted) break;
    try {
      const result = await send(batch, signal);
      summary.translated += result.saved.length;
      summary.skipped.push(...result.skipped);
      summary.unchanged += result.unchanged;
      failuresInRow = 0;
    } catch (error) {
      if (signal.aborted) break;
      summary.failed += batch.length;
      const message = error instanceof Error ? error.message : "Unbekannter Fehler.";
      if (!summary.errors.includes(message)) summary.errors.push(message);
      failuresInRow++;
    }
    summary.remaining -= batch.length;
    onProgress(index + 1, keyIds.length - summary.remaining);
    if (failuresInRow >= MAX_CONSECUTIVE_FAILURES) break;
  }

  summary.cancelled = signal.aborted;
  return summary;
}
