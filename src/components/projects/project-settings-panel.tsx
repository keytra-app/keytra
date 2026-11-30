"use client";

import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { AvatarUploader, sendAvatar } from "@/components/ui/avatar-uploader";
import { Button } from "@/components/ui/button";
import { AlertTriangleIcon } from "@/components/ui/icons";
import { FieldLabel, Input, Textarea } from "@/components/ui/input";
import { useToast } from "@/components/ui/toast";
import { updateProjectSettingsAction } from "@/lib/projects/actions";

export type ProjectSettings = {
  name: string;
  description: string;
  translationContext: string;
  webhookUrl: string;
};

export function ProjectSettingsPanel({
  projectId,
  projectSlug,
  initial,
  avatarUrl,
  avatarColor,
  onDelete,
}: {
  projectId: string;
  projectSlug: string;
  initial: ProjectSettings;
  avatarUrl: string | null;
  avatarColor: string | null;
  onDelete: () => void;
}) {
  const router = useRouter();
  const { toast } = useToast();
  const [values, setValues] = useState(initial);
  const [pending, startTransition] = useTransition();

  const dirty = (Object.keys(initial) as (keyof ProjectSettings)[]).some(
    (k) => values[k].trim() !== initial[k].trim(),
  );
  const set = (key: keyof ProjectSettings) => (e: { target: { value: string } }) =>
    setValues((prev) => ({ ...prev, [key]: e.target.value }));

  async function changeAvatar(change: Parameters<typeof sendAvatar>[1]) {
    const error = await sendAvatar(
      `/api/projects/${encodeURIComponent(projectSlug)}/avatar`,
      change,
    );
    // Updates the sidebar, dashboard and project header.
    if (!error) router.refresh();
    return error;
  }

  function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    startTransition(async () => {
      const result = await updateProjectSettingsAction({ projectId, ...values });
      if (!result.ok) return toast(result.error, "error");
      toast("Settings saved.");
      router.refresh();
    });
  }

  return (
    <div className="max-w-3xl space-y-8">
      <AvatarUploader
        src={avatarUrl}
        name={values.name}
        color={avatarColor}
        onImage={(image) => changeAvatar({ image })}
        onRemove={() => changeAvatar("remove")}
        onColor={(color) => changeAvatar({ color })}
      />

      <form onSubmit={handleSubmit} className="space-y-4">
        <div className="grid gap-4 sm:grid-cols-2">
          <div className="space-y-1.5">
            <FieldLabel htmlFor="project-name">Name</FieldLabel>
            <Input
              id="project-name"
              value={values.name}
              onChange={set("name")}
              maxLength={100}
              required
              disabled={pending}
            />
          </div>
          <div className="space-y-1.5">
            <FieldLabel htmlFor="project-description" hint="Optional">
              Description
            </FieldLabel>
            <Input
              id="project-description"
              value={values.description}
              onChange={set("description")}
              maxLength={500}
              disabled={pending}
            />
          </div>
        </div>

        <div className="space-y-1.5">
          <FieldLabel htmlFor="translation-context" hint="Optional">
            Translation context / tone
          </FieldLabel>
          <Textarea
            id="translation-context"
            rows={3}
            maxLength={2000}
            value={values.translationContext}
            onChange={set("translationContext")}
            placeholder="e.g. SaaS developer tool, informal German 'du', keep product names untranslated"
            disabled={pending}
          />
          <p className="text-xs text-[#71717A]">
            Sent to the provider with every machine translation.
          </p>
        </div>

        <div className="space-y-1.5">
          <FieldLabel htmlFor="webhook-url" hint="Optional">
            Webhook URL
          </FieldLabel>
          <Input
            id="webhook-url"
            type="url"
            mono
            value={values.webhookUrl}
            onChange={set("webhookUrl")}
            placeholder="https://ci.example.com/hooks/keytra"
            disabled={pending}
          />
          <p className="text-xs text-[#71717A]">
            Receives a <code className="font-mono">POST</code> at most every 5 minutes after
            translations change, e.g. to trigger a CI pull.
          </p>
        </div>

        <div className="flex justify-end">
          <Button type="submit" variant="primary" disabled={pending || !dirty}>
            {pending ? "Saving…" : "Save changes"}
          </Button>
        </div>
      </form>

      <section className="space-y-2 rounded-2xl border border-[#F5C2C2] bg-[#FEF8F8] p-4">
        <h2 className="flex items-center gap-1.5 text-sm font-semibold text-[#B91C1C]">
          <AlertTriangleIcon className="h-3.5 w-3.5" />
          Danger zone
        </h2>
        <div className="flex flex-wrap items-center justify-between gap-3">
          <p className="text-xs text-[#71717A]">
            Deletes the project with all keys, translations and API keys. This cannot be undone.
          </p>
          <Button variant="danger" size="sm" onClick={onDelete}>
            Delete project…
          </Button>
        </div>
      </section>
    </div>
  );
}
