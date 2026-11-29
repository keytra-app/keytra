// Constants and types shared by client and server.

export const BATCH_SIZE = 25;

export type TranslateMode = "missing" | "outdated" | "open";

export type SavedMachineTranslation = { keyId: string; value: string; updatedAt: string };

export type BatchResponse = {
  saved: SavedMachineTranslation[];
  /** No usable answer (e.g. placeholders lost) or the source changed meanwhile. */
  skipped: { namespace: string; key: string }[];
  /** Translated by someone else in the meantime; never overwritten. */
  unchanged: number;
};
