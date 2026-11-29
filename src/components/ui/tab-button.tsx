export function TabButton({
  active,
  onClick,
  count,
  children,
}: {
  active: boolean;
  onClick: () => void;
  count: number;
  children: React.ReactNode;
}) {
  return (
    <button
      type="button"
      role="tab"
      aria-selected={active}
      onClick={onClick}
      className={`relative flex items-center gap-2 py-3.5 text-[13px] font-medium transition-colors cursor-pointer ${
        active
          ? "text-[#141416] after:absolute after:right-0 after:bottom-0 after:left-0 after:h-[2px] after:bg-[#141416]"
          : "text-[#71717A] hover:text-[#141416]"
      }`}
    >
      <span>{children}</span>
      <span
        className={`rounded-md px-1.5 py-0.5 text-[11px] leading-none font-medium tabular-nums ${
          active ? "bg-[#EFEFF3] text-[#141416]" : "bg-[#F4F4F6] text-[#8E8E98]"
        }`}
      >
        {count}
      </span>
    </button>
  );
}
