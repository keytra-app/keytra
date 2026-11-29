import type { ComponentPropsWithRef } from "react";

const FIELD_BASE =
  "w-full rounded-lg border border-[#E4E4EA] bg-white text-sm text-[#141416] placeholder:text-[#8E8E98] outline-none transition-[border-color,box-shadow] focus:border-[#141416] focus:ring-2 focus:ring-[#141416]/8 disabled:cursor-not-allowed disabled:bg-[#F9F9FB] disabled:opacity-60";

export function Input({
  className = "",
  mono = false,
  ...props
}: ComponentPropsWithRef<"input"> & { mono?: boolean }) {
  return (
    <input
      className={`${FIELD_BASE} h-9 px-3 ${mono ? "font-mono text-xs" : ""} ${className}`.trim()}
      {...props}
    />
  );
}

export function Textarea({ className = "", ...props }: ComponentPropsWithRef<"textarea">) {
  return <textarea className={`${FIELD_BASE} px-3 py-2 resize-y ${className}`.trim()} {...props} />;
}

export function Select({
  className = "",
  mono = false,
  ...props
}: ComponentPropsWithRef<"select"> & { mono?: boolean }) {
  return (
    <select
      className={`${FIELD_BASE} h-9 px-2.5 ${mono ? "font-mono text-xs" : ""} ${className}`.trim()}
      {...props}
    />
  );
}

export function FieldLabel({
  htmlFor,
  children,
  hint,
}: {
  htmlFor?: string;
  children: React.ReactNode;
  hint?: string;
}) {
  return (
    <div className="flex items-baseline justify-between gap-2">
      <label htmlFor={htmlFor} className="text-xs font-medium text-[#52525B]">
        {children}
      </label>
      {hint && <span className="text-[11px] text-[#8E8E98]">{hint}</span>}
    </div>
  );
}
