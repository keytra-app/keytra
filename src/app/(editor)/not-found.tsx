import Link from "next/link";
import { buttonClasses } from "@/components/ui/button";

export default function EditorNotFound() {
  return (
    <div className="flex h-dvh flex-col bg-[#F4F4F6] text-[#141416] lg:p-2.5">
      <div className="flex min-h-0 flex-1 flex-col items-center justify-center gap-3 bg-white px-6 text-center lg:rounded-2xl lg:border lg:border-[#E8E8EC] lg:shadow-[var(--shadow-panel)]">
        <p className="font-mono text-xs text-[#8E8E98]">404</p>
        <h1 className="text-base font-semibold tracking-tight text-[#141416]">Editor not found</h1>
        <p className="max-w-xs text-xs text-[#52525B]">
          This project or target language doesn’t exist.
        </p>
        <Link
          href="/"
          className={buttonClasses({ variant: "secondary", size: "sm", className: "mt-2" })}
        >
          Back to projects
        </Link>
      </div>
    </div>
  );
}
