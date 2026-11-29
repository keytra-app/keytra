export function FormError({ children }: { children: React.ReactNode }) {
  if (!children) return null;
  return (
    <p
      role="alert"
      className="rounded-lg border border-[#F5C2C2] bg-[#FEF2F2] px-3 py-2 text-xs break-words text-[#B91C1C]"
    >
      {children}
    </p>
  );
}
