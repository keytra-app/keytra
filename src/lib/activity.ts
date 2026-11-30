import type { TimelineBatch } from "@/lib/rollback";

const plural = (n: number, noun: string) =>
  `${n.toLocaleString("en-US")} ${noun}${n === 1 ? "" : "s"}`;

/** One sentence per revision batch, e.g. "luca translated 5 keys in de". Client-safe. */
export function describeActivity(
  batch: Pick<
    TimelineBatch,
    "source" | "actorLabel" | "keyCount" | "locale" | "localeCount" | "entry"
  >,
): string {
  const { source, actorLabel, keyCount, locale, localeCount, entry } = batch;
  // No locale at all means only source keys changed.
  const sourceOnly = localeCount === 0;
  const keys = plural(keyCount, sourceOnly ? "source key" : "key");
  const where = locale ? ` in ${locale}` : localeCount > 1 ? ` in ${localeCount} languages` : "";

  switch (source) {
    case "api":
      return `CLI push updated ${keys}${where}`;
    case "import":
      return `${actorLabel} imported ${keys}${where}`;
    case "ai":
      return `${actorLabel} translated ${keys}${where}`;
    case "rollback":
      return `${actorLabel} rolled back ${keys}${where}`;
    default: {
      const verb =
        entry?.action === "delete"
          ? "deleted"
          : sourceOnly
            ? entry?.action === "create"
              ? "added"
              : "updated"
            : "translated";
      return `${actorLabel} ${verb} ${keys}${where}`;
    }
  }
}
