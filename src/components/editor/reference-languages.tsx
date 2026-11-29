"use client";

import { useState } from "react";
import { useCopyToClipboard } from "@/components/ui/copy-button";
import { CheckIcon, ChevronDownIcon, ChevronRightIcon, CopyIcon } from "@/components/ui/icons";
import type { EditorReferenceTranslation } from "@/lib/editor/queries";

/** Collapsible minimalist card showing finished translations of the same key in other locales. */
export function ReferenceLanguages({ references }: { references: EditorReferenceTranslation[] }) {
  const [open, setOpen] = useState(false);
  const Chevron = open ? ChevronDownIcon : ChevronRightIcon;

  return (
    <section className="overflow-hidden rounded-xl border border-[#E8E8EC] bg-white">
      <button
        type="button"
        onClick={() => setOpen((prev) => !prev)}
        aria-expanded={open}
        className="flex w-full cursor-pointer items-center justify-between gap-2 px-4 py-3 text-left transition-colors hover:bg-[#FAFAFC]"
      >
        <span className="flex items-center gap-2 text-xs font-medium text-[#141416]">
          <Chevron className="h-3.5 w-3.5 text-[#8E8E98]" />
          <span>Referenz-Sprachen</span>
          <span className="rounded-md bg-[#F0F0F4] px-1.5 py-0.5 font-mono text-[10px] leading-none font-medium text-[#52525B] tabular-nums">
            {references.length}
          </span>
        </span>
        <span className="text-[11px] text-[#8E8E98]">
          {open ? "Ausblenden" : "Andere Sprachen anzeigen"}
        </span>
      </button>

      {open && (
        <div className="border-t border-[#F0F0F4]">
          {references.length === 0 ? (
            <p className="px-4 py-3.5 text-xs text-[#8E8E98]">
              Noch keine fertigen Übersetzungen dieses Keys in anderen Zielsprachen vorhanden.
            </p>
          ) : (
            <div className="divide-y divide-[#F0F0F4]">
              {references.map((ref) => (
                <ReferenceRow key={ref.localeCode} reference={ref} />
              ))}
            </div>
          )}
        </div>
      )}
    </section>
  );
}

function ReferenceRow({ reference }: { reference: EditorReferenceTranslation }) {
  const { copied, copy } = useCopyToClipboard(1600);
  const { localeCode, localeName, value } = reference;

  return (
    <button
      type="button"
      onClick={() => copy(value, `Referenz (${localeCode}) kopiert.`)}
      title="Klicken zum Kopieren"
      className="group flex w-full cursor-pointer items-start justify-between gap-3 px-4 py-3 text-left transition-colors hover:bg-[#FAFAFC]"
    >
      <div className="min-w-0 flex-1 space-y-1">
        <div className="flex items-center gap-2">
          <span className="rounded bg-[#F0F0F4] px-1.5 py-0.5 font-mono text-[11px] leading-none font-medium text-[#141416]">
            {localeCode}
          </span>
          <span className="text-xs text-[#8E8E98]">{localeName}</span>
        </div>
        <p className="text-[13px] leading-relaxed break-words whitespace-pre-wrap text-[#141416]">
          {value}
        </p>
      </div>
      <span className="mt-0.5 inline-flex shrink-0 items-center gap-1 text-[11px] text-[#8E8E98] transition-colors group-hover:text-[#141416]">
        {copied ? (
          <>
            <CheckIcon className="h-3.5 w-3.5 text-[#1B7A43]" />
            <span className="font-medium text-[#1B7A43]">Kopiert</span>
          </>
        ) : (
          <CopyIcon className="h-3.5 w-3.5" />
        )}
      </span>
    </button>
  );
}
