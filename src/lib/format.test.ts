import { describe, expect, it } from "vitest";
import { formatRelativeTime } from "./format";

describe("formatRelativeTime", () => {
  const now = Date.parse("2026-11-30T12:00:00Z");
  const ago = (sec: number) => formatRelativeTime(new Date(now - sec * 1000).toISOString(), now);

  it("uses compact units", () => {
    expect([ago(-5), ago(10), ago(50), ago(240), ago(7200), ago(2 * 86400)]).toEqual([
      "just now",
      "just now",
      "1m ago",
      "4m ago",
      "2h ago",
      "2d ago",
    ]);
    expect(ago(60 * 86400)).toBe("Oct 1, 2026");
    expect(formatRelativeTime("nope", now)).toBe("");
  });
});
