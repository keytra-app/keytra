import type { ReactNode } from "react";

/** Centered placeholder for "nothing here yet" and "no matches". */
export function EmptyState({
  icon,
  title,
  description,
  children,
}: {
  icon: ReactNode;
  title: string;
  description: string;
  /** Optional action below the text. */
  children?: ReactNode;
}) {
  return (
    <div className="flex flex-col items-center justify-center gap-3 px-6 py-20 text-center">
      <div className="flex h-10 w-10 items-center justify-center rounded-xl border border-[#E8E8EC] bg-[#FAFAFC] text-[#8E8E98]">
        {icon}
      </div>
      <div className="space-y-1">
        <p className="text-sm font-semibold text-[#141416]">{title}</p>
        <p className="max-w-xs text-xs text-[#71717A]">{description}</p>
      </div>
      {children}
    </div>
  );
}
