import type { ButtonHTMLAttributes } from "react";

export type ButtonVariant = "primary" | "secondary" | "ghost" | "danger" | "danger-solid";
export type ButtonSize = "xs" | "sm" | "md";

const BASE =
  "inline-flex items-center justify-center gap-1.5 rounded-lg font-medium transition-colors outline-none focus-visible:ring-2 focus-visible:ring-[#141416]/15 focus-visible:ring-offset-1 disabled:pointer-events-none disabled:opacity-45 cursor-pointer";

const VARIANTS: Record<ButtonVariant, string> = {
  primary:
    "border border-[#141416] bg-[#141416] text-white shadow-[0_1px_2px_rgba(20,20,22,0.14)] hover:border-[#27272A] hover:bg-[#27272A]",
  secondary:
    "border border-[#E4E4EA] bg-white text-[#141416] shadow-[0_1px_2px_rgba(20,20,22,0.03)] hover:border-[#D4D4DC] hover:bg-[#F9F9FB]",
  ghost:
    "border border-transparent bg-transparent text-[#52525B] hover:bg-[#EAEAEF]/75 hover:text-[#141416]",
  danger:
    "border border-[#E8E8EC] bg-white text-[#B91C1C] hover:border-[#F5C2C2] hover:bg-[#FEF2F2] hover:text-[#991B1B]",
  "danger-solid":
    "border border-[#DC2626] bg-[#DC2626] text-white shadow-[0_1px_2px_rgba(220,38,38,0.16)] hover:border-[#B91C1C] hover:bg-[#B91C1C]",
};

const SIZES: Record<ButtonSize, string> = {
  xs: "h-7 px-2.5 text-xs",
  sm: "h-8 px-3 text-xs",
  md: "h-9 px-3.5 text-sm",
};

export function buttonClasses({
  variant = "secondary",
  size = "sm",
  className = "",
}: {
  variant?: ButtonVariant;
  size?: ButtonSize;
  className?: string;
} = {}) {
  return `${BASE} ${VARIANTS[variant]} ${SIZES[size]} ${className}`.trim();
}

export function Button({
  variant = "secondary",
  size = "sm",
  className = "",
  type = "button",
  ...props
}: ButtonHTMLAttributes<HTMLButtonElement> & {
  variant?: ButtonVariant;
  size?: ButtonSize;
}) {
  return <button type={type} className={buttonClasses({ variant, size, className })} {...props} />;
}
