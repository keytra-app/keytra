import type { AvatarColor } from "@/lib/avatar-colors";

export const AVATAR_COLOR_CLASSES: Record<AvatarColor, string> = {
  zinc: "bg-[#F0F0F4] text-[#52525B]",
  blue: "bg-[#E7F1FE] text-[#1D63D6]",
  emerald: "bg-[#E6F6EC] text-[#1B7A43]",
  amber: "bg-[#FEF5DC] text-[#9A6300]",
  rose: "bg-[#FDECEF] text-[#B4234A]",
  violet: "bg-[#F1ECFE] text-[#6B3FD4]",
};

export function getInitials(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return "K";
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return `${parts[0][0]}${parts[parts.length - 1][0]}`.toUpperCase();
}

/** Uploaded image, else a colored monogram. Size, shape and font size come from `className`. */
export function Avatar({
  src,
  name,
  color,
  className,
}: {
  src: string | null;
  name: string;
  color?: string | null;
  className: string;
}) {
  if (src) {
    // eslint-disable-next-line @next/next/no-img-element -- tiny private avatar, no optimizer needed
    return <img src={src} alt="" className={`shrink-0 object-cover ${className}`} />;
  }
  return (
    <span
      aria-hidden="true"
      className={`inline-flex shrink-0 items-center justify-center font-semibold tracking-tight ${
        AVATAR_COLOR_CLASSES[color as AvatarColor] ?? AVATAR_COLOR_CLASSES.zinc
      } ${className}`}
    >
      {getInitials(name)}
    </span>
  );
}
