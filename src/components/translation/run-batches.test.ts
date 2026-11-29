import { describe, expect, it, vi } from "vitest";
import type { BatchResponse } from "@/lib/translation/shared";
import { runBatches, toBatches } from "./run-batches";

const ids = (n: number) => Array.from({ length: n }, (_, i) => String(i));
const ok = async (batch: string[]): Promise<BatchResponse> => ({
  saved: batch.map((keyId) => ({ keyId, value: "x", updatedAt: "" })),
  skipped: [],
  unchanged: 0,
});

describe("runBatches", () => {
  it("splits into batches of 25", () => {
    expect(toBatches(ids(92)).map((b) => b.length)).toEqual([25, 25, 25, 17]);
    expect(toBatches([])).toEqual([]);
  });

  it("translates everything sequentially", async () => {
    const progress = vi.fn();
    const summary = await runBatches(ids(30), ok, new AbortController().signal, progress);
    expect(summary).toMatchObject({ translated: 30, remaining: 0, cancelled: false });
    expect(progress).toHaveBeenLastCalledWith(2, 30);
  });

  it("stops after cancel", async () => {
    const controller = new AbortController();
    const send = vi.fn(ok);
    const summary = await runBatches(ids(75), send, controller.signal, () => controller.abort());
    expect(send).toHaveBeenCalledTimes(1);
    expect(summary).toMatchObject({ translated: 25, remaining: 50, cancelled: true });
  });

  it("gives up after two failed batches in a row", async () => {
    const send = vi.fn().mockRejectedValue(new Error("401"));
    const summary = await runBatches(ids(100), send, new AbortController().signal, () => {});
    expect(send).toHaveBeenCalledTimes(2);
    expect(summary).toMatchObject({ failed: 50, remaining: 50, errors: ["401"] });
  });
});
