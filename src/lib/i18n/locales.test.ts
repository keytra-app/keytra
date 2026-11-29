import { describe, expect, it } from "vitest";
import { formatPercent } from "@/lib/format";
import { formatPercentage } from "./locales";

describe("formatPercentage", () => {
  it("is 0 without a total instead of dividing by zero", () => {
    expect(formatPercentage(0, 0)).toBe(0);
  });

  it("rounds to whole percent", () => {
    expect(formatPercentage(1, 3)).toBe(33);
    expect(formatPercentage(2, 3)).toBe(67);
    expect(formatPercentage(5, 5)).toBe(100);
  });

  it("never reports 100% while something is left", () => {
    expect(formatPercentage(999, 1000)).toBe(99);
  });
});

describe("formatPercent", () => {
  it("shows a dash when there is nothing to count", () => {
    expect(formatPercent(null)).toBe("—");
    expect(formatPercent(42)).toBe("42%");
  });
});
