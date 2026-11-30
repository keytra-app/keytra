import Link from "next/link";
import { Button, buttonClasses } from "@/components/ui/button";
import { CheckIcon, KeyIcon, PlusIcon } from "@/components/ui/icons";
import type { KeyFilter } from "./key-status";

const FILTER_DONE_TITLE: Partial<Record<KeyFilter, string>> = {
  untranslated: "All keys are translated",
  outdated: "No outdated keys",
};

/** Shown in the editor pane when no key is selected. */
export function EditorEmptyState({
  hasKeys,
  isAdmin,
  filter,
  isFiltered,
  localeDone = false,
  nextLocaleHref,
  nextLocaleName,
  onCreateKey,
  onResetFilters,
}: {
  hasKeys: boolean;
  isAdmin: boolean;
  filter: KeyFilter;
  isFiltered: boolean;
  /** Every key of the active locale is translated. */
  localeDone?: boolean;
  /** Next locale with open keys, if any. */
  nextLocaleHref?: string;
  nextLocaleName?: string;
  onCreateKey: () => void;
  onResetFilters: () => void;
}) {
  const isAllDone = hasKeys && (localeDone || filter === "untranslated" || filter === "outdated");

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
              {localeDone
                ? "All keys are translated"
                : (FILTER_DONE_TITLE[filter] ?? "No key selected")}
            </p>
            <p className="max-w-xs text-xs text-[#71717A]">
              {isFiltered
                ? "Change the filter or clear the search to show more keys."
                : "Select a key from the list."}
            </p>
          </div>
          {nextLocaleHref && (
            <Link
              href={nextLocaleHref}
              className={buttonClasses({ variant: "primary", size: "sm" })}
            >
              Continue to {nextLocaleName}
            </Link>
          )}
          {isFiltered && (
            <Button variant="secondary" size="xs" onClick={onResetFilters}>
              Reset filters
            </Button>
          )}
        </>
      ) : (
        <>
          <div className="space-y-1">
            <p className="text-sm font-semibold text-[#141416]">No keys in this project yet</p>
            <p className="max-w-sm text-xs text-[#71717A]">
              {isAdmin
                ? "Add your first key here or push your source file through the API."
                : "An administrator hasn’t added any translation keys yet."}
            </p>
          </div>
          {isAdmin && (
            <Button variant="primary" size="sm" className="mt-1" onClick={onCreateKey}>
              <PlusIcon className="h-3.5 w-3.5" />
              <span>Add first key</span>
            </Button>
          )}
        </>
      )}
    </div>
  );
}
