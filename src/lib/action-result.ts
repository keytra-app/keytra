/** Shared return type of all object-argument Server Actions. */
export type ActionResult<T = void> = T extends void
  ? { ok: true } | { ok: false; error: string }
  : ({ ok: true } & T) | { ok: false; error: string };

/** Server Action arguments are untrusted at runtime: anything but a string becomes "". */
export const asText = (value: unknown): string => (typeof value === "string" ? value : "");

/** State of a form driven by `useActionState`. */
export type FormState = { error?: string } | undefined;
