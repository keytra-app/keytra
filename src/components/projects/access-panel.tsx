"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { useToast } from "@/components/ui/toast";
import type { TranslatorAccess } from "@/lib/auth/session";
import { updateProjectAccessAction } from "@/lib/projects/actions";
import type { TranslatorOption } from "@/lib/projects/queries";

export function AccessPanel({
  projectId,
  initialAccess,
  translators,
  initialMemberIds,
}: {
  projectId: string;
  initialAccess: TranslatorAccess;
  translators: TranslatorOption[];
  initialMemberIds: string[];
}) {
  const router = useRouter();
  const { toast } = useToast();
  const [mode, setMode] = useState(initialAccess);
  const [selectedIds, setSelectedIds] = useState<string[]>(initialMemberIds);
  const [pending, startTransition] = useTransition();

  const selectedSet = new Set(selectedIds);
  const initialSet = new Set(initialMemberIds);
  const isDirty =
    mode !== initialAccess ||
    selectedIds.length !== initialMemberIds.length ||
    selectedIds.some((id) => !initialSet.has(id));

  function toggleMember(userId: string) {
    setSelectedIds((prev) =>
      prev.includes(userId) ? prev.filter((id) => id !== userId) : [...prev, userId],
    );
  }

  function handleSave() {
    startTransition(async () => {
      const result = await updateProjectAccessAction({
        projectId,
        translatorAccess: mode,
        memberIds: selectedIds,
      });
      if (!result.ok) {
        toast(result.error, "error");
        return;
      }
      toast("Access settings saved.");
      router.refresh();
    });
  }

  return (
    <section className="max-w-3xl space-y-5">
      <div className="space-y-0.5">
        <h2 className="text-sm font-semibold text-[#141416]">Translator access</h2>
        <p className="text-xs text-[#71717A]">
          Admins always have access to all projects. Choose which translators can see and translate
          this project.
        </p>
      </div>

      <div className="grid gap-3 sm:grid-cols-2">
        <AccessModeCard
          title="All translators"
          active={mode === "all"}
          onSelect={() => setMode("all")}
        >
          Every account with the <span className="font-medium text-[#141416]">Translator</span> role
          has access automatically.
        </AccessModeCard>
        <AccessModeCard
          title="Selected translators only"
          active={mode === "selected"}
          onSelect={() => setMode("selected")}
        >
          Only the translators selected below see this project.
        </AccessModeCard>
      </div>

      {mode === "selected" && (
        <div className="overflow-hidden rounded-xl border border-[#E8E8EC] bg-white">
          <div className="flex items-center justify-between border-b border-[#ECECF0] bg-[#FAFAFC] px-4 py-2.5">
            <span className="text-xs font-medium text-[#52525B]">
              Translators with access ({selectedIds.length}/{translators.length})
            </span>
            {translators.length > 0 && (
              <div className="flex items-center gap-2 text-[11px] font-medium">
                <button
                  type="button"
                  onClick={() => setSelectedIds(translators.map((t) => t.id))}
                  className="text-[#71717A] transition-colors hover:text-[#141416] cursor-pointer"
                >
                  All
                </button>
                <span className="text-[#D4D4DC]">·</span>
                <button
                  type="button"
                  onClick={() => setSelectedIds([])}
                  className="text-[#71717A] transition-colors hover:text-[#141416] cursor-pointer"
                >
                  None
                </button>
              </div>
            )}
          </div>

          {translators.length === 0 ? (
            <div className="px-4 py-6 text-xs text-[#71717A]">
              No translator accounts yet.{" "}
              <Link
                href="/settings/users"
                className="font-medium text-[#141416] underline decoration-[#D4D4DC] underline-offset-4 hover:decoration-[#141416]"
              >
                Manage team
              </Link>
            </div>
          ) : (
            <ul className="divide-y divide-[#EFEFF3]">
              {translators.map((translator) => {
                const checked = selectedSet.has(translator.id);
                return (
                  <li key={translator.id}>
                    <div
                      onClick={() => toggleMember(translator.id)}
                      className="flex cursor-pointer items-center justify-between gap-3 px-4 py-3 transition-colors hover:bg-[#FAFAFC]"
                    >
                      <div className="flex min-w-0 items-center gap-3">
                        <span onClick={(e) => e.stopPropagation()}>
                          <Checkbox
                            checked={checked}
                            onChange={() => toggleMember(translator.id)}
                            aria-label={`Select ${translator.name}`}
                          />
                        </span>
                        <div className="min-w-0">
                          <p className="truncate text-xs font-medium text-[#141416]">
                            {translator.name}
                          </p>
                          <p className="truncate font-mono text-[11px] text-[#8E8E98]">
                            {translator.email}
                          </p>
                        </div>
                      </div>
                    </div>
                  </li>
                );
              })}
            </ul>
          )}
        </div>
      )}

      <div className="flex items-center justify-end">
        <Button variant="primary" size="sm" onClick={handleSave} disabled={pending || !isDirty}>
          {pending ? "Saving…" : "Save access"}
        </Button>
      </div>
    </section>
  );
}

function AccessModeCard({
  title,
  active,
  onSelect,
  children,
}: {
  title: string;
  active: boolean;
  onSelect: () => void;
  children: React.ReactNode;
}) {
  return (
    <button
      type="button"
      onClick={onSelect}
      className={`flex cursor-pointer flex-col gap-1.5 rounded-xl border p-4 text-left transition-colors ${
        active
          ? "border-[#141416] bg-[#FAFAFC] shadow-[0_1px_2px_rgba(20,20,22,0.04)]"
          : "border-[#E8E8EC] bg-white hover:border-[#CFCFD8] hover:bg-[#FAFAFC]/60"
      }`}
    >
      <div className="flex items-center justify-between gap-2">
        <span className="text-[13px] font-semibold text-[#141416]">{title}</span>
        <span
          className={`flex h-4 w-4 items-center justify-center rounded-full border transition-colors ${
            active ? "border-[#141416] bg-[#141416]" : "border-[#D4D4DC] bg-white"
          }`}
        >
          {active && <span className="h-1.5 w-1.5 rounded-full bg-white" />}
        </span>
      </div>
      <p className="text-xs leading-relaxed text-[#71717A]">{children}</p>
    </button>
  );
}
