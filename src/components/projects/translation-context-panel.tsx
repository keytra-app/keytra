"use client";

import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { Button } from "@/components/ui/button";
import { FieldLabel, Textarea } from "@/components/ui/input";
import { useToast } from "@/components/ui/toast";
import { updateTranslationContextAction } from "@/lib/projects/actions";

export function TranslationContextPanel({
  projectId,
  initialContext,
}: {
  projectId: string;
  initialContext: string;
}) {
  const router = useRouter();
  const { toast } = useToast();
  const [value, setValue] = useState(initialContext);
  const [pending, startTransition] = useTransition();

  function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    startTransition(async () => {
      const result = await updateTranslationContextAction({
        projectId,
        translationContext: value,
      });
      if (!result.ok) {
        toast(result.error, "error");
        return;
      }
      toast("Übersetzungskontext gespeichert.");
      router.refresh();
    });
  }

  return (
    <form onSubmit={handleSubmit} className="max-w-3xl space-y-2.5">
      <FieldLabel htmlFor="translation-context" hint="Optional">
        Übersetzungskontext / Tonalität
      </FieldLabel>
      <Textarea
        id="translation-context"
        rows={3}
        maxLength={2000}
        value={value}
        onChange={(e) => setValue(e.target.value)}
        placeholder="z. B. „SaaS developer tool, informal German 'du', keep product names untranslated“"
        disabled={pending}
      />
      <div className="flex items-center justify-between gap-3">
        <p className="text-xs text-[#71717A]">
          Wird bei maschinellen Übersetzungen an den Provider gesendet.
        </p>
        <Button
          type="submit"
          variant="primary"
          disabled={pending || value.trim() === initialContext.trim()}
        >
          {pending ? "Speichere …" : "Save"}
        </Button>
      </div>
    </form>
  );
}
