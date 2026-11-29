import Link from "next/link";
import { buttonClasses } from "@/components/ui/button";

export default function DashboardNotFound() {
  return (
    <div className="mx-auto flex w-full max-w-6xl flex-1 flex-col items-center justify-center gap-3 px-5 py-20 text-center sm:px-8">
      <p className="font-mono text-xs text-[#8E8E98]">404</p>
      <h1 className="text-base font-semibold tracking-tight text-[#141416]">
        Ressource nicht gefunden
      </h1>
      <p className="max-w-xs text-xs text-[#52525B]">
        Das angeforderte Projekt existiert nicht oder wurde gelöscht.
      </p>
      <Link
        href="/"
        className={buttonClasses({ variant: "secondary", size: "sm", className: "mt-2" })}
      >
        Zur Projektübersicht
      </Link>
    </div>
  );
}
