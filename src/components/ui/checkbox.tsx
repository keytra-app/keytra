"use client";

import { type ComponentPropsWithoutRef, useEffect, useRef } from "react";

export type CheckboxProps = Omit<ComponentPropsWithoutRef<"input">, "type"> & {
  indeterminate?: boolean;
  label?: React.ReactNode;
};

export function Checkbox({
  checked = false,
  indeterminate = false,
  disabled = false,
  label,
  className = "",
  ...props
}: CheckboxProps) {
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (inputRef.current) {
      inputRef.current.indeterminate = indeterminate;
    }
  }, [indeterminate]);

  const active = Boolean(checked) || indeterminate;

  const box = (
    <span className="relative inline-flex shrink-0 items-center justify-center">
      <input
        ref={inputRef}
        type="checkbox"
        checked={checked}
        disabled={disabled}
        className="peer sr-only"
        {...props}
      />
      <span
        aria-hidden="true"
        className={`flex h-4 w-4 items-center justify-center rounded-[5px] border transition-colors peer-focus-visible:ring-2 peer-focus-visible:ring-[#141416]/20 peer-focus-visible:ring-offset-1 ${
          active
            ? "border-[#141416] bg-[#141416] text-white"
            : "border-[#D4D4DC] bg-white text-transparent hover:border-[#9E9EA9]"
        } ${disabled ? "opacity-50" : ""}`}
      >
        {indeterminate ? (
          <svg
            viewBox="0 0 12 12"
            fill="none"
            stroke="currentColor"
            strokeWidth={2.2}
            strokeLinecap="round"
            className="h-2.5 w-2.5"
          >
            <path d="M2.5 6h7" />
          </svg>
        ) : (
          <svg
            viewBox="0 0 12 12"
            fill="none"
            stroke="currentColor"
            strokeWidth={2.2}
            strokeLinecap="round"
            strokeLinejoin="round"
            className={`h-2.5 w-2.5 transition-opacity ${checked ? "opacity-100" : "opacity-0"}`}
          >
            <path d="M2.25 6.25 4.75 8.75 9.75 3.25" />
          </svg>
        )}
      </span>
    </span>
  );

  if (!label) {
    return (
      <label
        className={`inline-flex items-center ${disabled ? "cursor-not-allowed" : "cursor-pointer"} ${className}`.trim()}
      >
        {box}
      </label>
    );
  }

  return (
    <label
      className={`inline-flex items-center gap-2 text-xs text-[#52525B] select-none ${
        disabled ? "cursor-not-allowed opacity-60" : "cursor-pointer hover:text-[#141416]"
      } ${className}`.trim()}
    >
      {box}
      <span>{label}</span>
    </label>
  );
}
