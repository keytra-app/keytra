"use client";

import { useEffect, useRef, useState } from "react";
import { Button } from "@/components/ui/button";
import { ChevronDownIcon, SparklesIcon } from "@/components/ui/icons";
import type { TranslateMode } from "@/lib/translation/shared";

const MENU_WIDTH = 224;

export function AutoTranslateMenu({
  missing,
  outdated,
  size = "sm",
  onSelect,
}: {
  missing: number;
  outdated: number;
  size?: "xs" | "sm";
  onSelect: (mode: TranslateMode) => void;
}) {
  // Fixed positioning, so scrollable tables can't clip the menu.
  const [position, setPosition] = useState<{ top: number; left: number } | null>(null);
  const ref = useRef<HTMLDivElement>(null);
  const open = position !== null;

  useEffect(() => {
    if (!open) return;
    const close = () => setPosition(null);
    function onMouseDown(e: MouseEvent) {
      if (!ref.current?.contains(e.target as Node)) close();
    }
    function onKeyDown(e: KeyboardEvent) {
      if (e.key === "Escape") close();
    }
    window.addEventListener("mousedown", onMouseDown);
    window.addEventListener("keydown", onKeyDown);
    window.addEventListener("resize", close);
    window.addEventListener("scroll", close, true);
    return () => {
      window.removeEventListener("mousedown", onMouseDown);
      window.removeEventListener("keydown", onKeyDown);
      window.removeEventListener("resize", close);
      window.removeEventListener("scroll", close, true);
    };
  }, [open]);

  const options = [
    { mode: "missing" as const, label: "Fehlende übersetzen", count: missing },
    { mode: "outdated" as const, label: "Veraltete übersetzen", count: outdated },
  ];

  return (
    <div ref={ref}>
      <Button
        variant="secondary"
        size={size}
        aria-haspopup="menu"
        aria-expanded={open}
        aria-label="Automatisch übersetzen"
        disabled={missing + outdated === 0}
        onClick={(e) => {
          if (open) return setPosition(null);
          const rect = e.currentTarget.getBoundingClientRect();
          setPosition({ top: rect.bottom + 6, left: Math.max(8, rect.right - MENU_WIDTH) });
        }}
      >
        <SparklesIcon className="h-3.5 w-3.5 text-[#52525B]" />
        <span className="hidden whitespace-nowrap lg:inline">Automatisch übersetzen</span>
        <ChevronDownIcon className="h-3 w-3 text-[#8E8E98]" />
      </Button>

      {position && (
        <div
          role="menu"
          style={{ ...position, width: MENU_WIDTH }}
          className="fixed z-40 rounded-xl border border-[#E8E8EC] bg-white p-1 text-left shadow-[var(--shadow-floating)]"
        >
          {options.map((option) => (
            <button
              key={option.mode}
              type="button"
              role="menuitem"
              disabled={option.count === 0}
              onClick={() => {
                setPosition(null);
                onSelect(option.mode);
              }}
              className="flex w-full cursor-pointer items-center justify-between rounded-lg px-2.5 py-2 text-xs font-medium text-[#141416] transition-colors hover:bg-[#F4F4F6] disabled:pointer-events-none disabled:opacity-45"
            >
              <span>{option.label}</span>
              <span className="font-mono text-[#8E8E98] tabular-nums">({option.count})</span>
            </button>
          ))}
        </div>
      )}
    </div>
  );
}
