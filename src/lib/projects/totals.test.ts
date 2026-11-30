import { describe, expect, it } from "vitest";
import { sumProgress } from "./totals";

describe("sumProgress", () => {
  it("sums counts and returns null share when empty", () => {
    expect(sumProgress([]).pct(0)).toBeNull();
    const t = sumProgress([
      { total: 10, translated: 5, outdated: 2, missing: 3 },
      { total: 10, translated: 10, outdated: 0, missing: 0 },
    ]);
    expect(t).toMatchObject({ total: 20, translated: 15, outdated: 2, missing: 3 });
    expect(t.pct(t.translated)).toBe(75);
  });
});
