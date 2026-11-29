import { Button } from "@/components/ui/button";
import { CheckIcon, KeyIcon, PlusIcon } from "@/components/ui/icons";
import type { KeyFilter } from "./key-status";

const FILTER_DONE_TITLE: Partial<Record<KeyFilter, string>> = {
  untranslated: "Alle Keys sind übersetzt",
  outdated: "Keine veralteten Keys",
};

/** Shown in the editor pane when no key is selected. */
export function EditorEmptyState({
  hasKeys,
  isAdmin,
  filter,
  isFiltered,
  onCreateKey,
  onResetFilters,
}: {
  hasKeys: boolean;
  isAdmin: boolean;
  filter: KeyFilter;
  isFiltered: boolean;
  onCreateKey: () => void;
  onResetFilters: () => void;
}) {
  const isAllDone = hasKeys && (filter === "untranslated" || filter === "outdated");

  return (
    <div className="flex flex-1 flex-col items-center justify-center gap-3 px-6 text-center">
      <div
        className={`flex h-10 w-10 items-center justify-center rounded-xl border ${
          isAllDone
            ? "border-[#C6EAD3] bg-[#E6F6EC] text-[#1B7A43]"
            : "border-[#E8E8EC] bg-white text-[#8E8E98]"
        }`}
      >
        {isAllDone ? <CheckIcon className="h-4.5 w-4.5" /> : <KeyIcon className="h-4.5 w-4.5" />}
      </div>

      {hasKeys ? (
        <>
          <div className="space-y-1">
            <p className="text-sm font-semibold text-[#141416]">
              {FILTER_DONE_TITLE[filter] ?? "Kein Key ausgewählt"}
            </p>
            <p className="max-w-xs text-xs text-[#71717A]">
              {isFiltered
                ? "Wechsle den Filter oder leere die Suche, um weitere Keys anzuzeigen."
                : "Wähle links einen Key aus der Liste aus."}
            </p>
          </div>
          {isFiltered && (
            <Button variant="secondary" size="xs" onClick={onResetFilters}>
              Filter zurücksetzen
            </Button>
          )}
        </>
      ) : (
        <>
          <div className="space-y-1">
            <p className="text-sm font-semibold text-[#141416]">Noch keine Keys im Projekt</p>
            <p className="max-w-sm text-xs text-[#71717A]">
              {isAdmin
                ? "Lege deinen ersten Key direkt hier an oder pushe deine Source-Datei über die API."
                : "Ein Administrator hat noch keine Übersetzungs-Keys angelegt."}
            </p>
          </div>
          {isAdmin && (
            <Button variant="primary" size="sm" className="mt-1" onClick={onCreateKey}>
              <PlusIcon className="h-3.5 w-3.5" />
              <span>Ersten Key hinzufügen</span>
            </Button>
          )}
        </>
      )}
    </div>
  );
}
