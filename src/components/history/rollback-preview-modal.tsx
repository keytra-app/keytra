"use client";

import { useRouter } from "next/navigation";
import { useEffect, useMemo, useState } from "react";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { SpinnerIcon } from "@/components/ui/icons";
import { Modal, ModalActions } from "@/components/ui/modal";
import { useToast } from "@/components/ui/toast";
import type { RollbackChange, RollbackPlan, RollbackResult } from "@/lib/rollback";
import { formatLongStamp, LocalePill, readError, ValueDiff } from "./history-shared";

export type RollbackRequest = {
  scope: "project" | "namespace";
  namespace?: string;
  locale?: string;
  /** ISO 8601. */
  targetTimestamp: string;
};

const PAGE = 200;

/** Mandatory diff preview before a project or namespace rollback. Mount with a `key` per request. */
export function RollbackPreviewModal({
  projectSlug,
  request,
  onClose,
  onApplied,
}: {
  projectSlug: string;
  request: RollbackRequest;
  onClose: () => void;
  onApplied?: () => void;
}) {
  const router = useRouter();
  const { toast } = useToast();
  const [plan, setPlan] = useState<RollbackPlan | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [selected, setSelected] = useState<Set<string>>(new Set());
  const [visible, setVisible] = useState(PAGE);
  const [applying, setApplying] = useState(false);

  useEffect(() => {
    const controller = new AbortController();
    fetch(`/api/projects/${encodeURIComponent(projectSlug)}/rollback/preview`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(request),
      signal: controller.signal,
    })
      .then(async (res) => {
        if (!res.ok) throw new Error(await readError(res));
        const next = (await res.json()) as RollbackPlan;
        setPlan(next);
        setSelected(new Set(next.changes.map((c) => c.id)));
      })
      .catch((e: unknown) => {
        if (!controller.signal.aborted) setError(e instanceof Error ? e.message : String(e));
      });
    return () => controller.abort();
  }, [projectSlug, request]);

  const counts = useMemo(() => {
    const keys = plan?.changes.filter((c) => c.entityType === "key") ?? [];
    return {
      restored: keys.filter((c) => c.changeType === "restore").length,
      removed: keys.filter((c) => c.changeType === "delete").length,
      updated:
        (plan?.changes.length ?? 0) -
        keys.length +
        keys.filter((c) => c.changeType === "update").length,
    };
  }, [plan]);

  const changes = plan?.changes ?? [];
  const allSelected = changes.length > 0 && selected.size === changes.length;

  function toggle(id: string) {
    setSelected((prev) => {
      const next = new Set(prev);
      if (!next.delete(id)) next.add(id);
      return next;
    });
  }

  async function apply() {
    setApplying(true);
    try {
      const res = await fetch(`/api/projects/${encodeURIComponent(projectSlug)}/rollback/execute`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ ...request, selectedChangeIds: [...selected] }),
      });
      if (!res.ok) throw new Error(await readError(res));
      const result = (await res.json()) as RollbackResult;
      const skipped = result.skipped.length;
      toast(
        `Rollback applied: ${result.summary.totalChanges} changes` +
          (skipped > 0 ? `, ${skipped} skipped.` : "."),
      );
      onClose();
      onApplied?.();
      router.refresh();
    } catch (e) {
      toast(e instanceof Error ? e.message : String(e), "error");
      setApplying(false);
    }
  }

  const scopeLabel =
    request.scope === "project" ? "Project" : `Namespace: ${request.namespace ?? ""}`;

  return (
    <Modal
      open
      onClose={applying ? () => {} : onClose}
      title={`Restoring state from ${formatLongStamp(request.targetTimestamp)}`}
      maxWidth="max-w-3xl"
    >
      <div className="space-y-4">
        <div className="flex flex-wrap items-center gap-1.5">
          <span className="inline-flex items-center rounded-md bg-[#141416] px-2 py-0.5 text-xs leading-4 font-medium text-white">
            {scopeLabel}
          </span>
          <span className="inline-flex items-center rounded-md bg-[#F0F0F4] px-2 py-0.5 text-xs leading-4 text-[#52525B]">
            {request.locale ? (
              <>
                Locale: <span className="ml-1 font-mono">{request.locale}</span>
              </>
            ) : (
              "All languages & source"
            )}
          </span>
        </div>

        {error ? (
          <p className="rounded-lg border border-[#F5C2C2] bg-[#FEF2F2] px-3 py-2 text-xs text-[#B91C1C]">
            {error}
          </p>
        ) : !plan ? (
          <div className="flex items-center justify-center gap-2 py-12 text-xs text-[#71717A]">
            <SpinnerIcon className="h-4 w-4" />
            <span>Computing differences …</span>
          </div>
        ) : changes.length === 0 ? (
          <p className="rounded-xl border border-[#E8E8EC] bg-[#FAFAFC] px-4 py-8 text-center text-sm text-[#52525B]">
            No differences found — everything already matches this point in time.
          </p>
        ) : (
          <>
            <div className="flex flex-wrap items-center gap-1.5">
              <SummaryPill className="bg-[#E6F6EC] text-[#1B7A43]">
                +{counts.restored} keys restored
              </SummaryPill>
              <SummaryPill className="bg-[#E7F1FE] text-[#1D63D6]">
                ~{counts.updated} updated
              </SummaryPill>
              <SummaryPill className="bg-[#FDECEC] text-[#B91C1C]">
                -{counts.removed} created keys removed
              </SummaryPill>
            </div>

            <div className="overflow-hidden rounded-xl border border-[#E8E8EC]">
              <div className="flex items-center justify-between gap-2 border-b border-[#ECECF0] bg-[#FAFAFC] px-3.5 py-2">
                <Checkbox
                  checked={allSelected}
                  indeterminate={selected.size > 0 && !allSelected}
                  onChange={() =>
                    setSelected(allSelected ? new Set() : new Set(changes.map((c) => c.id)))
                  }
                  label={allSelected ? "Select none" : "Select all"}
                />
                <span className="text-xs text-[#71717A] tabular-nums">
                  {selected.size} of {changes.length} selected
                </span>
              </div>
              <ul className="max-h-[45dvh] divide-y divide-[#F0F0F4] overflow-y-auto">
                {changes.slice(0, visible).map((c) => (
                  <ChangeRow
                    key={c.id}
                    change={c}
                    checked={selected.has(c.id)}
                    onToggle={() => toggle(c.id)}
                  />
                ))}
              </ul>
              {changes.length > visible && (
                <div className="border-t border-[#ECECF0] px-3.5 py-2 text-center">
                  <Button variant="ghost" size="xs" onClick={() => setVisible((v) => v + PAGE)}>
                    Show {Math.min(PAGE, changes.length - visible)} more
                  </Button>
                </div>
              )}
            </div>
          </>
        )}

        <ModalActions>
          <p className="mr-auto text-[11px] text-[#71717A]">
            Non-destructive: this rollback is saved in history and can be undone.
          </p>
          <Button variant="ghost" onClick={onClose} disabled={applying}>
            Cancel
          </Button>
          <Button variant="primary" onClick={apply} disabled={applying || selected.size === 0}>
            {applying && <SpinnerIcon className="h-3.5 w-3.5" />}
            <span>
              Apply rollback ({selected.size} {selected.size === 1 ? "change" : "changes"})
            </span>
          </Button>
        </ModalActions>
      </div>
    </Modal>
  );
}

function SummaryPill({ className, children }: { className: string; children: React.ReactNode }) {
  return (
    <span
      className={`inline-flex items-center rounded-md px-2 py-0.5 text-xs leading-4 font-medium tabular-nums ${className}`}
    >
      {children}
    </span>
  );
}

const CHANGE_LABEL: Record<RollbackChange["changeType"], string> = {
  restore: "restore",
  update: "update",
  delete: "remove",
};

function ChangeRow({
  change,
  checked,
  onToggle,
}: {
  change: RollbackChange;
  checked: boolean;
  onToggle: () => void;
}) {
  return (
    <li className={`flex gap-3 px-3.5 py-3 ${checked ? "" : "opacity-55"}`}>
      <Checkbox checked={checked} onChange={onToggle} aria-label={`Include ${change.keyName}`} />
      <div className="min-w-0 flex-1 space-y-2">
        <div className="flex flex-wrap items-center gap-1.5">
          <code className="font-mono text-[13px] font-medium break-all text-[#141416]">
            {change.keyName}
          </code>
          <span className="font-mono text-[11px] text-[#8E8E98]">{change.namespace}</span>
          <LocalePill locale={change.locale} />
          <span className="text-[11px] text-[#8E8E98]">{CHANGE_LABEL[change.changeType]}</span>
        </div>
        <ValueDiff
          before={change.currentValue}
          after={change.targetValue}
          beforeLabel="Current"
          afterLabel="Restored"
        />
      </div>
    </li>
  );
}
