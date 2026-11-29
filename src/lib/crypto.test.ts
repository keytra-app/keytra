import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { decryptSecret, encryptSecret, isEncryptionConfigured, maskApiKey } from "./crypto";

describe("secret vault", () => {
  beforeEach(() => {
    vi.stubEnv("ENCRYPTION_KEY", "");
    vi.stubEnv("AUTH_SECRET", "a-long-enough-auth-secret");
  });
  afterEach(() => vi.unstubAllEnvs());

  it("round-trips and uses a fresh IV per call", () => {
    const a = encryptSecret("sk-test-123456789");
    const b = encryptSecret("sk-test-123456789");
    expect(a).toMatch(/^v1:[^:]+:[^:]+:[^:]+$/);
    expect(a).not.toBe(b);
    expect(decryptSecret(a)).toBe("sk-test-123456789");
  });

  it("rejects tampered ciphertext and a wrong master key", () => {
    const [v, iv, tag, data] = encryptSecret("secret-value").split(":");
    const flipped = Buffer.from(data, "base64");
    flipped[0] ^= 1;
    expect(() => decryptSecret([v, iv, tag, flipped.toString("base64")].join(":"))).toThrow(
      /manipuliert/,
    );
    const payload = encryptSecret("secret-value");
    vi.stubEnv("ENCRYPTION_KEY", "another-sixteen-chars-key");
    expect(() => decryptSecret(payload)).toThrow(/manipuliert/);
  });

  it("rejects malformed payloads", () => {
    expect(() => decryptSecret("plain")).toThrow(/Format/);
    expect(() => decryptSecret("v2:a:b:c")).toThrow(/Format/);
    expect(() => decryptSecret("v1:AAAA:AAAA:AAAA")).toThrow(/Format/);
  });

  it("refuses to encrypt without a usable master key", () => {
    vi.stubEnv("AUTH_SECRET", "change-me");
    expect(isEncryptionConfigured()).toBe(false);
    expect(() => encryptSecret("x")).toThrow(/ENCRYPTION_KEY/);
  });

  it("prefers ENCRYPTION_KEY over AUTH_SECRET", () => {
    vi.stubEnv("ENCRYPTION_KEY", "dedicated-encryption-key");
    const payload = encryptSecret("x");
    vi.stubEnv("ENCRYPTION_KEY", "");
    expect(() => decryptSecret(payload)).toThrow();
  });
});

describe("maskApiKey", () => {
  it("shows prefix and last four only", () => {
    expect(maskApiKey("sk-proj-abcdefghijklmnop9f2a")).toBe("sk-••••9f2a");
    expect(maskApiKey("abcdefghijklmnop1234")).toBe("••••1234");
    expect(maskApiKey("short")).toBe("••••");
  });
});
