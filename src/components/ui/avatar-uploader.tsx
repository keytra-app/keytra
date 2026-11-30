"use client";

import { useRef, useState } from "react";
import { Avatar, AVATAR_COLOR_CLASSES } from "@/components/ui/avatar";
import { Button } from "@/components/ui/button";
import { FormError } from "@/components/ui/form-error";
import { AVATAR_COLORS, type AvatarColor } from "@/lib/avatar-colors";

const SIZE = 128;
const TARGET_BYTES = 40 * 1024;

const encode = (canvas: HTMLCanvasElement, type: string, quality?: number) =>
  new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, type, quality));

/** Center-crops to a square, scales to 128 px and encodes as WebP (PNG fallback) under 40 KB. */
async function prepareAvatar(file: File): Promise<Blob> {
  const bitmap = await createImageBitmap(file);
  const side = Math.min(bitmap.width, bitmap.height);
  const canvas = document.createElement("canvas");
  const draw = (size: number) => {
    canvas.width = canvas.height = size;
    const context = canvas.getContext("2d")!;
    context.imageSmoothingQuality = "high";
    context.drawImage(
      bitmap,
      (bitmap.width - side) / 2,
      (bitmap.height - side) / 2,
      side,
      side,
      0,
      0,
      size,
      size,
    );
  };
  draw(SIZE);
  for (const quality of [0.92, 0.8, 0.65, 0.5]) {
    const webp = await encode(canvas, "image/webp", quality);
    // Browsers without a WebP encoder silently return PNG.
    if (webp?.type !== "image/webp") break;
    if (webp.size <= TARGET_BYTES) return webp;
  }
  // PNG has no quality setting, so shrink until it fits.
  for (const size of [SIZE, 96, 64]) {
    draw(size);
    const png = await encode(canvas, "image/png");
    if (png && png.size <= TARGET_BYTES) return png;
  }
  throw new Error("The image could not be compressed.");
}

/** Sends an avatar change to one of the avatar routes. Returns an error message or null. */
export async function sendAvatar(
  url: string,
  change: { image?: Blob | null; color?: AvatarColor } | "remove",
): Promise<string | null> {
  let init: RequestInit = { method: "DELETE" };
  if (change !== "remove") {
    const form = new FormData();
    if (change.image) form.set("file", change.image, "avatar");
    if (change.color) form.set("avatarColor", change.color);
    init = { method: "POST", body: form };
  }
  try {
    const res = await fetch(url, init);
    if (res.ok) return null;
    const body = (await res.json().catch(() => null)) as { error?: string } | null;
    return body?.error ?? `Request failed (${res.status}).`;
  } catch {
    return "Could not reach the server.";
  }
}

const readDataUrl = (blob: Blob) =>
  new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(reader.result as string);
    reader.onerror = () => reject(reader.error);
    reader.readAsDataURL(blob);
  });

/**
 * Preview plus upload/remove, and monogram color dots for projects. The callbacks persist (or
 * hold) the change and return an error message to show, or null.
 */
export function AvatarUploader({
  src,
  name,
  color,
  round = false,
  disabled = false,
  onImage,
  onRemove,
  onColor,
}: {
  src: string | null;
  name: string;
  color?: string | null;
  round?: boolean;
  disabled?: boolean;
  onImage: (image: Blob) => Promise<string | null>;
  onRemove: () => Promise<string | null>;
  /** Shows the color dots while there is no image. */
  onColor?: (color: AvatarColor) => Promise<string | null>;
}) {
  const inputRef = useRef<HTMLInputElement>(null);
  // undefined: show `src`; otherwise the local result of the last upload or removal.
  const [preview, setPreview] = useState<string | null | undefined>(undefined);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const shown = preview === undefined ? src : preview;
  const locked = busy || disabled;

  async function run(task: () => Promise<string | null>) {
    setBusy(true);
    setError(null);
    setError(await task());
    setBusy(false);
  }

  async function handleFile(file: File) {
    await run(async () => {
      let image: Blob;
      try {
        image = await prepareAvatar(file);
      } catch {
        return "This image could not be processed.";
      }
      const failure = await onImage(image);
      if (!failure) setPreview(await readDataUrl(image));
      return failure;
    });
  }

  return (
    <div className="space-y-2">
      <div className="flex items-center gap-4">
        <Avatar
          src={shown}
          name={name}
          color={color}
          className={`h-16 w-16 text-lg ${round ? "rounded-full" : "rounded-2xl"}`}
        />
        <div className="min-w-0 space-y-2">
          <div className="flex flex-wrap gap-2">
            <Button size="sm" disabled={locked} onClick={() => inputRef.current?.click()}>
              {busy ? "Working…" : "Upload image"}
            </Button>
            {shown && (
              <Button
                variant="ghost"
                size="sm"
                disabled={locked}
                onClick={() =>
                  run(async () => {
                    const failure = await onRemove();
                    if (!failure) setPreview(null);
                    return failure;
                  })
                }
              >
                Remove
              </Button>
            )}
          </div>
          {onColor && !shown ? (
            <div role="radiogroup" aria-label="Monogram color" className="flex gap-1.5">
              {AVATAR_COLORS.map((option) => {
                const active = (color ?? "zinc") === option;
                return (
                  <button
                    key={option}
                    type="button"
                    role="radio"
                    aria-checked={active}
                    aria-label={option}
                    title={option}
                    disabled={locked}
                    onClick={() => run(() => onColor(option))}
                    className={`h-5 w-5 cursor-pointer rounded-full border border-current ${
                      AVATAR_COLOR_CLASSES[option]
                    } ${active ? "ring-2 ring-[#141416] ring-offset-1" : ""}`}
                  />
                );
              })}
            </div>
          ) : (
            <p className="text-[11px] text-[#8E8E98]">PNG, JPG or WebP. Cropped to a square.</p>
          )}
        </div>
      </div>
      <input
        ref={inputRef}
        type="file"
        accept="image/png,image/jpeg,image/webp"
        className="sr-only"
        tabIndex={-1}
        aria-label="Avatar image"
        onChange={(e) => {
          const file = e.target.files?.[0];
          e.target.value = "";
          if (file) void handleFile(file);
        }}
      />
      <FormError>{error}</FormError>
    </div>
  );
}
