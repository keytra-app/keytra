import { describe, expect, it } from "vitest";
import { safeProviderError } from "./redact";

describe("safeProviderError", () => {
  it("removes every echo of the key", () => {
    const message = safeProviderError(new Error("bad key sk-secret, sk-secret"), "sk-secret");
    expect(message).toBe("bad key ••••, ••••");
  });

  it("keeps the message without a key", () => {
    expect(safeProviderError(new Error("offline"), null)).toBe("offline");
  });
});
