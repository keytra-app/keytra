import { Badge, type BadgeVariant } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { FormError } from "@/components/ui/form-error";
import { ModalActions } from "@/components/ui/modal";
import type { ImportSummary } from "@/lib/projects/import-actions";

export type ImportMode = "source" | "target";

const MAX_LISTED_KEYS = 500;

type ChangeGroup = { label: string; count: number; keys: string[]; tone: BadgeVariant };

function changeGroups(preview: ImportSummary, mode: ImportMode, prune: boolean): ChangeGroup[] {
  const isSource = mode === "source";
  const groups: ChangeGroup[] = [
    {
      label: isSource ? "neue Keys" : "neue Übersetzungen",
      count: preview.added,
      tone: "translated",
      keys: preview.keys.added,
    },
    {
      label: isSource
        ? "geänderte Keys (Übersetzungen werden als veraltet markiert)"
        : "geänderte Übersetzungen",
      count: preview.updated,
      tone: "outdated",
      keys: preview.keys.updated,
    },
    { label: "unverändert", count: preview.unchanged, keys: [], tone: "neutral" },
  ];
  if (!isSource) {
    groups.push({
      label: "übersprungen (unbekannter Key oder leerer Wert)",
      count: preview.skipped,
      tone: "neutral",
      keys: preview.keys.skipped,
    });
  }
  if (prune) {
    groups.push({
      label: "Keys werden gelöscht",
      count: preview.pruned,
      tone: "danger",
      keys: preview.keys.pruned,
    });
  }
  return groups;
}

/** Dry-run result of an import, with the prune opt-in for source imports. */
export function ImportPreview({
  preview,
  mode,
  localeCode,
  namespace,
  prune,
  onPruneChange,
  pending,
  error,
  onBack,
  onConfirm,
}: {
  preview: ImportSummary;
  mode: ImportMode;
  localeCode: string | undefined;
  namespace: string;
  prune: boolean;
  onPruneChange: (prune: boolean) => void;
  pending: boolean;
  error: string | null;
  onBack: () => void;
  onConfirm: () => void;
}) {
  const changes = preview.added + preview.updated + (prune ? preview.pruned : 0);

  return (
    <div className="space-y-4">
      <p className="text-xs text-[#71717A]">
        Vorschau für <span className="font-mono font-medium text-[#141416]">{localeCode}</span> ·
        Namespace{" "}
        <span className="font-mono font-medium break-all text-[#141416]">{namespace}</span>
      </p>

      <ul className="divide-y divide-[#ECECF0] rounded-xl border border-[#E8E8EC] bg-[#FAFAFC]">
        {changeGroups(preview, mode, prune).map((group) => (
          <li key={group.label} className="px-3.5 py-2.5 text-xs text-[#52525B]">
            {group.keys.length > 0 ? (
              <details>
                <summary className="cursor-pointer select-none">
                  <GroupLabel group={group} />
                </summary>
                <KeyList keys={group.keys} />
              </details>
            ) : (
              <div className="pl-3.5">
                <GroupLabel group={group} />
              </div>
            )}
          </li>
        ))}
      </ul>

      {mode === "source" && (
        <div className="space-y-1">
          <Checkbox
            checked={prune}
            onChange={(e) => onPruneChange(e.target.checked)}
            disabled={pending || preview.pruned === 0}
            label={
              <span>
                Verwaiste Keys in diesem Namespace entfernen (Prune):{" "}
                <span className="font-mono font-medium text-[#141416]">{preview.pruned}</span>
              </span>
            }
          />
          {prune && (
            <p className="pl-6 text-[11px] font-medium text-[#B91C1C]">
              {preview.pruned} Keys samt Übersetzungen werden unwiderruflich gelöscht.
            </p>
          )}
        </div>
      )}

      <FormError>{error}</FormError>

      <ModalActions>
        <Button variant="ghost" onClick={onBack} disabled={pending}>
          Zurück
        </Button>
        <Button
          variant={prune ? "danger-solid" : "primary"}
          onClick={onConfirm}
          disabled={pending || changes === 0}
        >
          {pending ? "Importiere …" : changes === 0 ? "Keine Änderungen" : "Importieren"}
        </Button>
      </ModalActions>
    </div>
  );
}

function GroupLabel({ group }: { group: ChangeGroup }) {
  return (
    <>
      <Badge variant={group.tone} mono className="mr-1 min-w-8 justify-center tabular-nums">
        {group.count}
      </Badge>{" "}
      {group.label}
    </>
  );
}

// shortcut: renders at most 500 names; virtualize if users need to scan more.
function KeyList({ keys }: { keys: string[] }) {
  return (
    <ul className="mt-2 max-h-40 overflow-y-auto rounded-lg border border-[#E8E8EC] bg-white px-2.5 py-2 font-mono text-[11px] break-all text-[#52525B]">
      {keys.slice(0, MAX_LISTED_KEYS).map((key) => (
        <li key={key}>{key}</li>
      ))}
      {keys.length > MAX_LISTED_KEYS && (
        <li className="text-[#8E8E98]">… {keys.length - MAX_LISTED_KEYS} weitere</li>
      )}
    </ul>
  );
}
