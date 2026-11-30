import { describe, expect, it } from "vitest";
import { clearFailures, isRateLimited, recordFailure } from "./rate-limit";

describe("login rate limit", () => {
  it("blocks after 10 failures and resets after the window", () => {
    const key = "a@b.c|1.2.3.4";
    const t0 = 1_000_000;
    for (let i = 0; i < 9; i++) recordFailure(key, t0);
    expect(isRateLimited(key, t0)).toBe(false);
    recordFailure(key, t0);
    expect(isRateLimited(key, t0)).toBe(true);
    expect(isRateLimited(key, t0 + 15 * 60 * 1000)).toBe(false);
  });

  it("supports a custom limit", () => {
    const key = "account|a@b.c";
    for (let i = 0; i < 10; i++) recordFailure(key);
    expect(isRateLimited(key, Date.now(), 50)).toBe(false);
    expect(isRateLimited(key)).toBe(true);
  });

  it("clears on success", () => {
    const key = "x@y.z|ip";
    for (let i = 0; i < 10; i++) recordFailure(key);
    clearFailures(key);
    expect(isRateLimited(key)).toBe(false);
  });
});
