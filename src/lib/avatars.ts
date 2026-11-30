import { apiError } from "@/lib/api/http";
import { AVATAR_COLORS, type AvatarColor } from "@/lib/avatar-colors";

export { AVATAR_COLORS, type AvatarColor };

export const AVATAR_MAX_BYTES = 128 * 1024;
export type AvatarMime = "image/png" | "image/webp";

export const isAvatarColor = (value: unknown): value is AvatarColor =>
  AVATAR_COLORS.some((c) => c === value);

const PNG_SIGNATURE = [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a];
const ascii = (bytes: Uint8Array, start: number, end: number) =>
  String.fromCharCode(...bytes.subarray(start, end));

/** The real type from the magic bytes; the client's MIME type and filename are ignored. */
export function sniffAvatarMime(bytes: Uint8Array): AvatarMime | null {
  if (bytes.length >= 8 && PNG_SIGNATURE.every((b, i) => bytes[i] === b)) return "image/png";
  if (bytes.length >= 12 && ascii(bytes, 0, 4) === "RIFF" && ascii(bytes, 8, 12) === "WEBP") {
    return "image/webp";
  }
  return null;
}

/** Raster only: SVG (scriptable) and everything else is rejected. */
export function validateAvatar(
  bytes: Uint8Array,
): { ok: true; mime: AvatarMime } | { ok: false; error: string } {
  if (bytes.length === 0) return { ok: false, error: "The image is empty." };
  if (bytes.length > AVATAR_MAX_BYTES) {
    return { ok: false, error: `The image must not exceed ${AVATAR_MAX_BYTES / 1024} KB.` };
  }
  const mime = sniffAvatarMime(bytes);
  if (!mime) return { ok: false, error: "Only PNG and WebP images are allowed." };
  return { ok: true, mime };
}

/** Versioned URL; the `v` parameter busts the one-hour browser cache after an upload. */
export const avatarUrl = (kind: "user" | "project", id: string, updatedAt: Date | null) =>
  updatedAt ? `/api/avatars/${kind}/${id}?v=${updatedAt.getTime()}` : null;

// Multipart framing around the file; anything larger is rejected before parsing.
const MAX_REQUEST_BYTES = AVATAR_MAX_BYTES + 16 * 1024;

/**
 * Reads a multipart upload with an optional `file` field. Returns the validated image (if a file
 * was sent) and the form for further fields.
 */
export async function readAvatarUpload(
  request: Request,
): Promise<{ image: { data: string; mime: AvatarMime } | null; form: FormData } | Response> {
  if (!request.headers.get("content-type")?.startsWith("multipart/form-data")) {
    return apiError(415, "Content-Type must be multipart/form-data.");
  }
  if (Number(request.headers.get("content-length") ?? 0) > MAX_REQUEST_BYTES) {
    return apiError(413, `The image must not exceed ${AVATAR_MAX_BYTES / 1024} KB.`);
  }
  const form = await request.formData().catch(() => null);
  if (!form) return apiError(400, "Invalid form data.");

  const file = form.get("file");
  if (file === null) return { image: null, form };
  if (!(file instanceof File)) return apiError(400, "file must be a file upload.");
  if (file.size > AVATAR_MAX_BYTES) {
    return apiError(413, `The image must not exceed ${AVATAR_MAX_BYTES / 1024} KB.`);
  }
  const bytes = new Uint8Array(await file.arrayBuffer());
  const result = validateAvatar(bytes);
  if (!result.ok) return apiError(400, result.error);
  return { image: { data: Buffer.from(bytes).toString("base64"), mime: result.mime }, form };
}

/** Serves a stored avatar; nosniff keeps browsers from reinterpreting the bytes. */
export function avatarResponse(row: { avatarData: string | null; avatarMime: string | null }) {
  if (!row.avatarData || !row.avatarMime) return apiError(404, "No avatar.");
  return new Response(Buffer.from(row.avatarData, "base64"), {
    headers: {
      "Content-Type": row.avatarMime,
      "X-Content-Type-Options": "nosniff",
      "Cache-Control": "private, max-age=3600",
      "Content-Security-Policy": "default-src 'none'",
    },
  });
}
