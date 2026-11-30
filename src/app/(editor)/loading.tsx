import { Skeleton } from "@/components/ui/skeleton";

export default function EditorLoading() {
  return (
    <div role="status" aria-label="Loading…" className="flex h-dvh flex-col bg-[#F4F4F6] lg:p-2.5">
      <div className="flex min-h-0 flex-1 flex-col overflow-hidden bg-white lg:rounded-2xl lg:border lg:border-[#E8E8EC] lg:shadow-[var(--shadow-panel)]">
        <div className="flex items-center justify-between border-b border-[#ECECF0] px-4 py-3">
          <Skeleton className="h-5 w-56" />
          <Skeleton className="h-8 w-28" />
        </div>
        <div className="flex min-h-0 flex-1">
          <div className="hidden w-80 shrink-0 space-y-5 border-r border-[#ECECF0] p-4 md:block">
            {Array.from({ length: 7 }, (_, i) => (
              <div key={i} className="space-y-1.5">
                <Skeleton className="h-3 w-44" />
                <Skeleton className="h-2.5 w-60" />
              </div>
            ))}
          </div>
          <div className="flex-1 space-y-4 p-6">
            <Skeleton className="h-4 w-64" />
            <Skeleton className="h-24 w-full !rounded-xl" />
            <Skeleton className="h-40 w-full !rounded-xl" />
          </div>
        </div>
      </div>
    </div>
  );
}
