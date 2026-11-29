/**
 * Signature tactile metric visuals:
 * - TickGauge: fine horizontal bar of vertical 1px ticks with a small pointer triangle.
 * - MiniSparkline: ultra-thin monochrome SVG polyline for small trends/distributions.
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

export function MiniSparkline({
  data,
  width = 84,
  height = 24,
  strokeWidth = 1.5,
  color = "#18181B",
  showEndDot = false,
  label,
  className = "",
}: {
  data: number[];
  width?: number;
  height?: number;
  strokeWidth?: number;
  color?: string;
  showEndDot?: boolean;
  label?: string;
  className?: string;
}) {
  const padX = showEndDot ? 3 : 1.5;
  const padY = Math.max(2.5, strokeWidth + 1);
  const innerW = Math.max(1, width - padX * 2);
  const innerH = Math.max(1, height - padY * 2);

  if (data.length === 0) {
    const midY = height / 2;
    return (
      <svg
        width={width}
        height={height}
        viewBox={`0 0 ${width} ${height}`}
        fill="none"
        role={label ? "img" : undefined}
        aria-label={label}
        aria-hidden={label ? undefined : true}
        className={`shrink-0 ${className}`.trim()}
      >
        <line
          x1={padX}
          y1={midY}
          x2={width - padX}
          y2={midY}
          stroke="#D4D4D8"
          strokeWidth={strokeWidth}
          strokeLinecap="round"
        />
      </svg>
    );
  }

  const finite = data.map((v) => (Number.isFinite(v) ? v : 0));
  const min = Math.min(...finite);
  const max = Math.max(...finite);
  const span = max - min;

  const points =
    finite.length === 1
      ? [
          { x: padX, y: height / 2 },
          { x: width - padX, y: height / 2 },
        ]
      : finite.map((val, i) => {
          const x = padX + (i / (finite.length - 1)) * innerW;
          const normalized = span === 0 ? 0.5 : (val - min) / span;
          const y = padY + (1 - normalized) * innerH;
          return { x, y };
        });

  const polylinePoints = points.map((p) => `${p.x.toFixed(2)},${p.y.toFixed(2)}`).join(" ");
  const last = points[points.length - 1];

  return (
    <svg
      width={width}
      height={height}
      viewBox={`0 0 ${width} ${height}`}
      fill="none"
      role={label ? "img" : undefined}
      aria-label={label}
      aria-hidden={label ? undefined : true}
      className={`shrink-0 overflow-visible ${className}`.trim()}
    >
      <polyline
        points={polylinePoints}
        stroke={color}
        strokeWidth={strokeWidth}
        strokeLinecap="round"
        strokeLinejoin="round"
        vectorEffect="non-scaling-stroke"
      />
      {showEndDot && last && <circle cx={last.x} cy={last.y} r={2} fill={color} />}
    </svg>
  );
}
