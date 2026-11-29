"use client";

import { useRef, useState, useTransition } from "react";
import { Button } from "@/components/ui/button";
import { EditIcon } from "@/components/ui/icons";
import { Textarea } from "@/components/ui/input";
import { useToast } from "@/components/ui/toast";
import { updateKeyAction } from "@/lib/editor/actions";
import type { EditorKeyItem } from "@/lib/editor/queries";

/** Translator context of a key, embedded below the source value inside the Source card. */
export function InlineDescription({
  projectId,
  item,
  isAdmin,
  onDescriptionSaved,
  onEditingChange,
}: {
  projectId: string;
  item: EditorKeyItem;
  isAdmin: boolean;
  onDescriptionSaved: (keyId: string, description: string | null) => void;
  onEditingChange: (editing: boolean) => void;
}) {
  const { toast } = useToast();
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState(item.description ?? "");
  const [pending, startTransition] = useTransition();
  const inputRef = useRef<HTMLTextAreaElement>(null);

  function startEditing() {
    setDraft(item.description ?? "");
    setEditing(true);
    onEditingChange(true);
    requestAnimationFrame(() => inputRef.current?.focus());
  }

  function cancelEditing() {
    setEditing(false);
    onEditingChange(false);
  }

  function saveDescription() {
    const nextDesc = draft.trim() || null;
    if (nextDesc === (item.description ?? null)) {
      cancelEditing();
      return;
    }

    startTransition(async () => {
      const res = await updateKeyAction({
        projectId,
        keyId: item.id,
        description: nextDesc,
      });
      if (!res.ok) {
        toast(res.error, "error");
        return;
      }
      onDescriptionSaved(item.id, res.description);
      toast("Beschreibung gespeichert.");
      cancelEditing();
    });
  }

  if (!isAdmin && !item.description) {
    return null;
  }

  if (!isAdmin) {
    return (
      <div className="border-t border-[#F0F0F4] bg-[#FAFAFC]/70 px-4 py-3">
        <p className="text-[11px] font-medium text-[#8E8E98]">Beschreibung</p>
        <p className="mt-1 text-xs leading-relaxed whitespace-pre-wrap text-[#52525B]">
          {item.description}
        </p>
      </div>
    );
  }

  if (editing) {
    return (
      <div className="space-y-2.5 border-t border-[#ECECF0] bg-[#FAFAFC] px-4 py-3">
        <div className="flex items-center justify-between gap-2">
          <span className="text-[11px] font-medium text-[#52525B]">Beschreibung / Kontext</span>
          <span className="text-[10px] text-[#8E8E98]">Esc Abbrechen · ⌘↵ Speichern</span>
        </div>
        <Textarea
          ref={inputRef}
          rows={2}
          value={draft}
          onChange={(e) => setDraft(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === "Escape") {
              e.preventDefault();
              e.stopPropagation();
              cancelEditing();
            } else if ((e.metaKey || e.ctrlKey) && e.key === "Enter") {
              e.preventDefault();
              e.stopPropagation();
              saveDescription();
            }
          }}
          placeholder="Hinweis für Übersetzer hinzufügen …"
          maxLength={1000}
          className="text-xs"
        />
        <div className="flex items-center justify-end gap-1.5">
          <Button variant="ghost" size="xs" onClick={cancelEditing} disabled={pending}>
            Abbrechen
          </Button>
          <Button variant="primary" size="xs" onClick={saveDescription} disabled={pending}>
            {pending ? "Speichere …" : "Speichern"}
          </Button>
        </div>
      </div>
    );
  }

  return (
    <button
      type="button"
      onClick={startEditing}
      className="group flex w-full cursor-pointer items-start justify-between gap-3 border-t border-[#F0F0F4] bg-[#FAFAFC]/60 px-4 py-3 text-left transition-colors hover:bg-[#F4F4F6]/80"
    >
      <div className="min-w-0 flex-1">
        <p className="text-[11px] font-medium text-[#8E8E98]">Beschreibung</p>
        {item.description ? (
          <p className="mt-0.5 text-xs leading-relaxed whitespace-pre-wrap text-[#52525B]">
            {item.description}
          </p>
        ) : (
          <p className="mt-0.5 text-xs text-[#9A9AA6] transition-colors group-hover:text-[#52525B]">
            Entwickler-Beschreibung oder Kontext hinzufügen …
          </p>
        )}
      </div>
      <EditIcon className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[#A1A1AA] transition-colors group-hover:text-[#141416]" />
    </button>
  );
}
