/**
 * Signature tactile metric visuals:
 * - TickGauge: fine horizontal bar of vertical 1px ticks with a small pointer triangle.
 */

export function TickGauge({
  value,
  ticks = 44,
  height = 14,
  showPointer = true,
  label,
  className = "",
}: {
  /** Percentage value from 0 to 100. */
  value: number;
  ticks?: number;
  height?: number;
  showPointer?: boolean;
  label?: string;
  className?: string;
}) {
  const safeTicks = Math.max(8, Math.round(ticks));
  const clamped = Number.isFinite(value) ? Math.min(100, Math.max(0, value)) : 0;
  const filledCount = Math.round((clamped / 100) * safeTicks);

  return (
    <div
      role="progressbar"
      aria-valuenow={Math.round(clamped)}
      aria-valuemin={0}
      aria-valuemax={100}
      aria-label={label ?? `${Math.round(clamped)}%`}
      className={`w-full select-none ${className}`.trim()}
    >
      {showPointer && (
        <div className="relative mb-1 h-1.5 w-full">
          <svg
            viewBox="0 0 7 5"
            aria-hidden="true"
            className="absolute top-0 h-[5px] w-[7px] -translate-x-1/2 fill-[#18181B] transition-[left] duration-200"
            style={{ left: `clamp(3.5px, ${clamped}%, calc(100% - 3.5px))` }}
          >
            <path d="M0 0h7L3.5 5 0 0Z" />
          </svg>
        </div>
      )}

      <div
        className="flex w-full items-end justify-between"
        style={{ height: `${height}px` }}
        aria-hidden="true"
      >
        {Array.from({ length: safeTicks }, (_, index) => (
          <span
            key={index}
            className={`h-full w-px shrink-0 rounded-[0.5px] transition-colors duration-200 ${
              index < filledCount ? "bg-[#18181B]" : "bg-[#D4D4D8]"
            }`}
          />
        ))}
      </div>
    </div>
  );
}
