import type { ReactNode } from "react";

/** Centered card shared by login, setup and invite pages. */
export function AuthCard({
  title,
  description,
  children,
}: {
  title: string;
  description?: string;
  children?: ReactNode;
}) {
  return (
    <main className="flex flex-1 items-center justify-center p-6">
      <div className="w-full max-w-sm space-y-6 rounded-2xl border border-[#E8E8EC] bg-white p-7 shadow-[var(--shadow-panel)]">
        <div className="flex flex-col items-center gap-3 text-center">
          <span
            aria-hidden="true"
            className="inline-flex h-10 w-10 items-center justify-center rounded-xl bg-[#141416] font-mono text-base font-semibold text-white shadow-[0_1px_2px_rgba(20,20,22,0.16)]"
          >
            K
          </span>
          <div className="space-y-1">
            <h1 className="text-lg font-semibold tracking-tight text-[#141416]">{title}</h1>
            {description && <p className="text-xs text-[#52525B]">{description}</p>}
          </div>
        </div>
        {children}
      </div>
    </main>
  );
}
