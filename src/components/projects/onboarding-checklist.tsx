import Link from "next/link";
import type { ReactNode } from "react";
import { CheckIcon } from "@/components/ui/icons";

function Step({
  n,
  done,
  title,
  children,
}: {
  n: number;
  done: boolean;
  title: string;
  children?: ReactNode;
}) {
  return (
    <li className="flex items-start gap-3">
      <span
        className={`mt-0.5 inline-flex h-5 w-5 shrink-0 items-center justify-center rounded-full text-[11px] font-semibold tabular-nums ${
          done ? "bg-[#E6F6EC] text-[#1B7A43]" : "bg-[#F0F0F4] text-[#52525B]"
        }`}
      >
        {done ? <CheckIcon className="h-3 w-3" /> : n}
      </span>
      <div className="min-w-0 space-y-1.5">
        <p
          className={`text-xs font-medium ${done ? "text-[#8E8E98] line-through" : "text-[#141416]"}`}
        >
          {title}
        </p>
        {!done && children && <div className="flex flex-wrap gap-2">{children}</div>}
      </div>
    </li>
  );
}

const ACTION =
  "inline-flex h-7 items-center rounded-lg border border-[#E4E4EA] bg-white px-2.5 text-xs font-medium text-[#141416] transition-colors hover:bg-[#F4F4F6] cursor-pointer";

/** Shown to admins until the project has a target locale and keys. Uses the existing modals. */
export function OnboardingChecklist({
  hasLocales,
  hasKeys,
  hasProvider,
  onAddLocale,
  onImport,
  onCreateKey,
  onOpenApi,
}: {
  hasLocales: boolean;
  hasKeys: boolean;
  hasProvider: boolean;
  onAddLocale: () => void;
  onImport: () => void;
  onCreateKey: () => void;
  onOpenApi: () => void;
}) {
  if (hasLocales && hasKeys) return null;
  return (
    <section
      aria-label="Getting started"
      className="mx-5 mt-5 rounded-2xl border border-[#E8E8EC] bg-white p-4 shadow-[var(--shadow-panel)] sm:mx-7"
    >
      <h2 className="mb-3 text-sm font-semibold text-[#141416]">Getting started</h2>
      <ol className="space-y-3">
        <Step n={1} done={hasLocales} title="Add a target language">
          <button type="button" className={ACTION} onClick={onAddLocale}>
            Add language
          </button>
        </Step>
        <Step n={2} done={hasKeys} title="Add keys: import JSON or push via CLI/CI">
          <button type="button" className={ACTION} onClick={onImport}>
            JSON importieren
          </button>
          <button type="button" className={ACTION} onClick={onOpenApi}>
            API-Key & Snippets
          </button>
          <button type="button" className={ACTION} onClick={onCreateKey}>
            Add a key manually
          </button>
        </Step>
        <Step n={3} done={hasProvider} title="Optional: AI provider for automatic translation">
          <Link href="/settings/translation" className={ACTION}>
            Set up AI provider
          </Link>
        </Step>
      </ol>
    </section>
  );
}
