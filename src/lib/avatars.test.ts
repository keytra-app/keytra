import { describe, expect, it } from "vitest";
import {
  AVATAR_MAX_BYTES,
  avatarUrl,
  isAvatarColor,
  sniffAvatarMime,
  validateAvatar,
} from "./avatars";

const PNG = Uint8Array.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0, 0, 0, 13]);
const WEBP = new TextEncoder().encode("RIFF\x24\x00\x00\x00WEBPVP8 ");
const bytes = (text: string) => new TextEncoder().encode(text);

describe("validateAvatar", () => {
  it("accepts PNG and WebP by magic bytes", () => {
    expect(validateAvatar(PNG)).toEqual({ ok: true, mime: "image/png" });
    expect(validateAvatar(WEBP)).toEqual({ ok: true, mime: "image/webp" });
  });

  it("rejects SVG, other formats and truncated signatures", () => {
    const svg = bytes('<svg xmlns="http://www.w3.org/2000/svg" onload="alert(1)"/>');
    expect(validateAvatar(svg).ok).toBe(false);
    expect(validateAvatar(bytes("GIF89a......")).ok).toBe(false);
    expect(validateAvatar(Uint8Array.from([0xff, 0xd8, 0xff, 0xe0])).ok).toBe(false); // JPEG
    expect(validateAvatar(bytes("RIFF\0\0\0\0WAVE")).ok).toBe(false);
    expect(sniffAvatarMime(PNG.subarray(0, 7))).toBeNull();
  });

  it("enforces the size limit and rejects empty files", () => {
    const big = new Uint8Array(AVATAR_MAX_BYTES + 1);
    big.set(PNG);
    expect(validateAvatar(big)).toMatchObject({ ok: false });
    expect(validateAvatar(big.subarray(0, AVATAR_MAX_BYTES))).toMatchObject({ ok: true });
    expect(validateAvatar(new Uint8Array())).toMatchObject({ ok: false });
  });
});

describe("avatar helpers", () => {
  it("knows the color presets", () => {
    expect(isAvatarColor("emerald")).toBe(true);
    expect(isAvatarColor("red")).toBe(false);
    expect(isAvatarColor(null)).toBe(false);
  });

  it("builds cache-busting URLs", () => {
    expect(avatarUrl("user", "u1", null)).toBeNull();
    expect(avatarUrl("project", "p1", new Date(1000))).toBe("/api/avatars/project/p1?v=1000");
  });
});
