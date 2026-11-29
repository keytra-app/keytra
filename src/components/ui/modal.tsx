"use client";

import { type ReactNode, useEffect, useId } from "react";
import { XIcon } from "./icons";

export function Modal({
  open,
  onClose,
  title,
  description,
  children,
  maxWidth = "max-w-md",
}: {
  open: boolean;
  onClose: () => void;
  title: string;
  description?: string;
  children: ReactNode;
  maxWidth?: string;
}) {
  const titleId = useId();

  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKeyDown);
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      window.removeEventListener("keydown", onKeyDown);
      document.body.style.overflow = prevOverflow;
    };
  }, [open, onClose]);

  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-[#141416]/30 p-4 backdrop-blur-[2px]"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
        className={`max-h-[calc(100dvh-2rem)] w-full overflow-y-auto ${maxWidth} rounded-2xl border border-[#E8E8EC] bg-white p-6 shadow-[var(--shadow-floating)]`}
      >
        <div className="flex items-start justify-between gap-4 pb-4">
          <div className="space-y-1">
            <h2 id={titleId} className="text-[15px] font-semibold tracking-tight text-[#141416]">
              {title}
            </h2>
            {description && <p className="text-xs text-[#52525B]">{description}</p>}
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Schließen"
            className="rounded-lg p-1.5 text-[#8E8E98] transition-colors hover:bg-[#F4F4F6] hover:text-[#141416] cursor-pointer"
          >
            <XIcon className="h-4 w-4" />
          </button>
        </div>
        {children}
      </div>
    </div>
  );
}

/** Right-aligned button row at the bottom of a modal. */
export function ModalActions({ children }: { children: ReactNode }) {
  return (
    <div className="flex items-center justify-end gap-2 border-t border-[#ECECF0] pt-4">
      {children}
    </div>
  );
}

export { Modal as Dialog, ModalActions as DialogActions };
