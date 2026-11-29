"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { useToast } from "@/components/ui/toast";
import type { EditorKeyItem } from "@/lib/editor/queries";
import type { Drafts } from "./key-status";

/** Fetches a machine draft for one key. It is never saved; only one request runs at a time. */
export function useAutoTranslate({
  projectId,
  localeId,
  providerId,
  drafts,
  setDraft,
}: {
  projectId: string;
  localeId: string;
  /** The default provider, or the first usable one if there is no default. */
  providerId: string | undefined;
  drafts: Drafts;
  setDraft: (keyId: string, value: string) => void;
}) {
  const { toast } = useToast();
  const [translatingId, setTranslatingId] = useState<string | null>(null);
  const busyRef = useRef(false);
  const draftsRef = useRef(drafts);
  useEffect(() => {
    draftsRef.current = drafts;
  }, [drafts]);

  const translate = useCallback(
    async (item: EditorKeyItem) => {
      if (busyRef.current) return;
      busyRef.current = true;
      setTranslatingId(item.id);
      const draftBefore = draftsRef.current[item.id];

      try {
        const res = await fetch("/api/translate/single", {
          method: "POST",
          headers: { "content-type": "application/json" },
          body: JSON.stringify({ projectId, localeId, providerId, keyId: item.id }),
        });
        const data: { value?: string; error?: string } = await res.json();
        if (!res.ok || typeof data.value !== "string") {
          toast(data.error ?? "Übersetzung fehlgeschlagen.", "error");
        } else if (draftsRef.current[item.id] !== draftBefore) {
          toast("Vorschlag verworfen: Der Text wurde inzwischen bearbeitet.", "info");
        } else {
          setDraft(item.id, data.value);
        }
      } catch {
        toast("Übersetzung fehlgeschlagen. Bitte erneut versuchen.", "error");
      } finally {
        busyRef.current = false;
        setTranslatingId(null);
      }
    },
    [projectId, localeId, providerId, setDraft, toast],
  );

  return { translate, translatingId };
}
