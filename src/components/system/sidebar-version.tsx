/** Version label, replaced by an update pill; clickable only when `onOpen` is given (admins). */
export function SidebarVersion({
  version,
  updateAvailable,
  compact,
  onOpen,
}: {
  version: string;
  updateAvailable: boolean;
  compact: boolean;
  onOpen?: () => void;
}) {
  // Plain SemVer (1.0.0) without a v prefix; dev builds show dev or sha-*.
  const label = version;
  const text = `max-w-full truncate font-mono text-[#8E8E98] ${compact ? "text-[10px]" : "text-[11px]"}`;

  if (!onOpen) {
    return (
      <span title={`Keytra ${label}`} className={text}>
        {label}
      </span>
    );
  }

  if (updateAvailable) {
    return (
      <button
        type="button"
        onClick={onOpen}
        title={`Keytra ${label}`}
        aria-label="Update verfügbar"
        className={`inline-flex shrink-0 items-center gap-1 rounded-full bg-[#E7F1FE] text-[11px] leading-4 font-medium text-[#1D63D6] transition-colors hover:bg-[#DAEAFD] cursor-pointer ${
          compact ? "p-1.5" : "px-1.5"
        }`}
      >
        <span className="h-1.5 w-1.5 rounded-full bg-current" />
        {!compact && "Update"}
      </button>
    );
  }

  return (
    <button
      type="button"
      onClick={onOpen}
      title={`Keytra ${label}`}
      className={`rounded transition-colors hover:text-[#141416] cursor-pointer ${text}`}
    >
      {label}
    </button>
  );
}
