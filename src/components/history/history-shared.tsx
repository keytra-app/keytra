import type { RevisionState } from "@/db/schema";
import type { RevisionSource } from "@/lib/revisions";

/** A revision row as the history routes send it (dates as ISO strings). */
export type RevisionJson = {
  id: number;
  batchId: string;
  entityType: "key" | "translation";
  keyId: string | null;
  namespace: string;
  keyName: string;
  locale: string | null;
  action: "create" | "update" | "delete" | "restore";
  beforeState: RevisionState | null;
  afterState: RevisionState | null;
  source: RevisionSource;
  actorId: string | null;
  actorLabel: string;
  createdAt: string;
};

export const SOURCE_META: Record<
  RevisionSource,
  { label: string; title: string; className: string }
> = {
  editor: { label: "Editor", title: "Manual edit", className: "bg-[#F0F0F4] text-[#52525B]" },
  import: { label: "Import", title: "Import", className: "bg-[#E7F1FE] text-[#1D63D6]" },
  api: { label: "API / CLI", title: "CLI push", className: "bg-[#E6F6EC] text-[#1B7A43]" },
  ai: { label: "AI", title: "AI translation", className: "bg-[#F1ECFE] text-[#6B3FD4]" },
  bulk: { label: "Bulk", title: "Bulk edit", className: "bg-[#F0F0F4] text-[#52525B]" },
  rollback: { label: "Rollback", title: "Rollback", className: "bg-[#FEF5DC] text-[#9A6300]" },
};

export function SourcePill({ source }: { source: RevisionSource }) {
  const meta = SOURCE_META[source];
  return (
    <span
      className={`inline-flex shrink-0 items-center rounded-md px-1.5 py-0.5 text-[11px] leading-4 font-medium ${meta.className}`}
    >
      {meta.label}
    </span>
  );
}

/** `source` for the key itself, else the locale code. */
export function LocalePill({ locale }: { locale: string | null }) {
  return (
    <span className="inline-flex shrink-0 items-center rounded-md bg-[#F0F0F4] px-1.5 py-0.5 font-mono text-[11px] leading-4 text-[#52525B]">
      {locale ?? "source"}
    </span>
  );
}

export const stateText = (state: RevisionState | null) =>
  state === null ? null : "value" in state ? state.value : state.sourceText;

/** `before` struck through in soft red, `after` in soft green. A null side means "absent". */
export function ValueDiff({
  before,
  after,
  beforeLabel = "Before",
  afterLabel = "After",
}: {
  before: string | null;
  after: string | null;
  beforeLabel?: string;
  afterLabel?: string;
}) {
  return (
    <div className="grid gap-1.5 text-[13px] leading-relaxed sm:grid-cols-2">
      <DiffSide label={beforeLabel} value={before} tone="before" />
      <DiffSide label={afterLabel} value={after} tone="after" />
    </div>
  );
}

function DiffSide({
  label,
  value,
  tone,
}: {
  label: string;
  value: string | null;
  tone: "before" | "after";
}) {
  const box = tone === "before" ? "border-[#F8DADA] bg-[#FEF6F6]" : "border-[#CDEBD8] bg-[#F3FBF6]";
  const text =
    tone === "before" ? "text-[#9F1D1D] line-through decoration-[#E8A0A0]" : "text-[#16653A]";
  return (
    <div className={`min-w-0 rounded-lg border px-2.5 py-1.5 ${box}`}>
      <div className="text-[10px] font-medium tracking-[0.04em] text-[#8E8E98] uppercase">
        {label}
      </div>
      {value === null ? (
        <span className="text-xs text-[#A1A1AA] italic">(none)</span>
      ) : value === "" ? (
        <span className="text-xs text-[#A1A1AA] italic">(empty)</span>
      ) : (
        <p className={`break-words whitespace-pre-wrap ${text}`}>{value}</p>
      )}
    </div>
  );
}

const shortStamp = new Intl.DateTimeFormat("en-US", {
  month: "short",
  day: "numeric",
  hour: "2-digit",
  minute: "2-digit",
  hourCycle: "h23",
});
const longDate = new Intl.DateTimeFormat("en-US", { dateStyle: "medium" });
const longTime = new Intl.DateTimeFormat("en-US", { timeStyle: "short", hourCycle: "h23" });

/** "Nov 30, 20:55" */
export const formatStamp = (iso: string) => shortStamp.format(new Date(iso));

/** "Nov 30, 2026 at 20:51" */
export function formatLongStamp(iso: string) {
  const d = new Date(iso);
  return `${longDate.format(d)} at ${longTime.format(d)}`;
}

/** Error text of a failed JSON route call. */
export async function readError(res: Response) {
  const body = (await res.json().catch(() => null)) as { error?: string } | null;
  return body?.error ?? `Request failed (${res.status}).`;
}
