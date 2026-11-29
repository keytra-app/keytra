import { AlertTriangleIcon, CheckIcon } from "@/components/ui/icons";

// Keeps the textarea focused, so the token lands at its cursor.
const keepFocus = (e: React.MouseEvent) => e.preventDefault();

/** Clickable light monospace placeholder pills above the target textarea. */
export function PlaceholderChips({
  placeholders,
  missing,
  onInsert,
}: {
  placeholders: string[];
  missing: Set<string>;
  onInsert: (token: string) => void;
}) {
  if (placeholders.length === 0) return null;

  return (
    <div className="flex flex-wrap items-center gap-1.5">
      <span className="mr-0.5 text-[11px] font-medium text-[#8E8E98]">Platzhalter:</span>
      {placeholders.map((token) => {
        const isMissing = missing.has(token);
        return (
          <button
            key={token}
            type="button"
            onMouseDown={keepFocus}
            onClick={() => onInsert(token)}
            title={`„${token}“ an Cursor-Position einfügen`}
            className="inline-flex cursor-pointer items-center gap-1 rounded-md border border-[#E4E4EA] bg-white px-2 py-0.5 font-mono text-[11px] text-[#141416] shadow-[0_1px_1px_rgba(20,20,22,0.02)] transition-colors hover:border-[#141416] hover:bg-[#FAFAFC]"
          >
            {!isMissing && <CheckIcon className="h-2.5 w-2.5 text-[#1B7A43]" />}
            <span>{token}</span>
          </button>
        );
      })}
    </div>
  );
}

/** Soft pastel yellow inline warning when placeholders from source are missing in target. */
export function MissingPlaceholderWarning({
  missing,
  onInsert,
}: {
  missing: string[];
  onInsert: (token: string) => void;
}) {
  return (
    <div
      role="status"
      className="flex items-start gap-2.5 rounded-xl bg-[#FEF5DC] px-3.5 py-2.5 text-xs text-[#9A6300]"
    >
      <AlertTriangleIcon className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[#9A6300]" />
      <div className="min-w-0 flex-1 leading-relaxed">
        <span>
          {missing.length === 1
            ? "Fehlender Platzhalter in der Übersetzung: "
            : "Fehlende Platzhalter in der Übersetzung: "}
        </span>
        <span className="inline-flex flex-wrap items-center gap-1">
          {missing.map((token) => (
            <button
              key={token}
              type="button"
              onMouseDown={keepFocus}
              onClick={() => onInsert(token)}
              title={`„${token}“ einfügen`}
              className="cursor-pointer rounded border border-[#E7C666] bg-white/75 px-1.5 py-0.5 font-mono text-[11px] font-medium text-[#9A6300] transition-colors hover:border-[#9A6300] hover:bg-white"
            >
              {token}
            </button>
          ))}
        </span>
      </div>
    </div>
  );
}
