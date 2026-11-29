import type { EditorKeyItem, EditorTranslationStatus } from "@/lib/editor/queries";
import { type Drafts, getKeyStatus, hasUnsavedDraft } from "./key-status";

const STATUS_DOT: Record<EditorTranslationStatus, { className: string; title: string }> = {
  translated: { className: "bg-[#1B7A43]", title: "Translated" },
  outdated: { className: "bg-[#D99B26]", title: "Outdated" },
  untranslated: { className: "bg-[#1D63D6]", title: "Missing" },
};

export function KeyListRow({
  item,
  drafts,
  selected,
  showNamespace,
  rowRef,
  onSelect,
}: {
  item: EditorKeyItem;
  drafts: Drafts;
  selected: boolean;
  showNamespace: boolean;
  rowRef: (el: HTMLButtonElement | null) => void;
  onSelect: () => void;
}) {
  const dot = STATUS_DOT[getKeyStatus(item)];
  const draft = drafts[item.id];
  const isDirty = hasUnsavedDraft(item, drafts);
  const previewText = draft ?? item.translation?.value ?? item.sourceValue;
  const showingSourceFallback = draft === undefined && item.translation === null;

  return (
    <button
      ref={rowRef}
      type="button"
      onClick={onSelect}
      className={`group flex w-full cursor-pointer items-start gap-2.5 border-l-2 px-3.5 py-3 text-left transition-colors ${
        selected
          ? "border-l-[#141416] bg-[#F4F4F6]"
          : "border-l-transparent bg-white hover:bg-[#FAFAFC]"
      }`}
    >
      <span
        title={dot.title}
        className={`mt-1.5 h-2 w-2 shrink-0 rounded-full ${dot.className} ${
          isDirty
            ? `ring-2 ring-[#141416]/20 ring-offset-1 ${
                selected ? "ring-offset-[#F4F4F6]" : "ring-offset-white"
              }`
            : ""
        }`}
      />

      <div className="min-w-0 flex-1 space-y-1">
        <div className="flex items-center gap-1.5">
          <span
            className={`truncate font-mono text-xs ${
              selected ? "font-semibold text-[#141416]" : "font-medium text-[#141416]"
            }`}
          >
            {item.key}
          </span>
          {showNamespace && (
            <span className="shrink-0 rounded bg-[#F0F0F4] px-1.5 py-0.5 font-mono text-[10px] leading-none text-[#71717A]">
              {item.namespace}
            </span>
          )}
          {isDirty && (
            <span
              className="shrink-0 rounded bg-[#EFEFF3] px-1 py-0.5 text-[9px] leading-none font-medium text-[#52525B]"
              title="Ungespeicherte Änderung"
            >
              Entwurf
            </span>
          )}
        </div>
        <p
          className={`truncate text-xs leading-snug ${
            showingSourceFallback ? "text-[#8E8E98]" : "text-[#71717A]"
          }`}
        >
          {previewText || <span className="text-[#A1A1AA] italic">(leer)</span>}
        </p>
      </div>
    </button>
  );
}
