import type { ReactNode } from "react";

export type BadgeVariant =
  | "neutral"
  | "solid"
  | "success"
  | "info"
  | "warning"
  | "danger"
  | "translated"
  | "untranslated"
  | "outdated";

const VARIANTS: Record<BadgeVariant, string> = {
  neutral: "bg-[#F0F0F4] text-[#52525B]",
  solid: "bg-[#141416] text-white",
  success: "bg-[#E6F6EC] text-[#1B7A43]",
  translated: "bg-[#E6F6EC] text-[#1B7A43]",
  info: "bg-[#E7F1FE] text-[#1D63D6]",
  untranslated: "bg-[#E7F1FE] text-[#1D63D6]",
  warning: "bg-[#FEF5DC] text-[#9A6300]",
  outdated: "bg-[#FEF5DC] text-[#9A6300]",
  danger: "bg-[#FDECEC] text-[#B91C1C]",
};

export function Badge({
  children,
  variant = "neutral",
  mono = false,
  className = "",
}: {
  children: ReactNode;
  variant?: BadgeVariant;
  mono?: boolean;
  className?: string;
}) {
  return (
    <span
      className={`inline-flex items-center rounded-md px-2 py-0.5 text-xs leading-4 font-medium ${VARIANTS[variant]} ${mono ? "font-mono" : ""} ${className}`.trim()}
    >
      {children}
    </span>
  );
}
