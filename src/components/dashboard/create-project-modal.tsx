"use client";

import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { AvatarUploader, sendAvatar } from "@/components/ui/avatar-uploader";
import { Button } from "@/components/ui/button";
import { FormError } from "@/components/ui/form-error";
import { PlusIcon } from "@/components/ui/icons";
import { FieldLabel, Input, Select, Textarea } from "@/components/ui/input";
import { Modal, ModalActions } from "@/components/ui/modal";
import { useToast } from "@/components/ui/toast";
import type { AvatarColor } from "@/lib/avatar-colors";
import { COMMON_LOCALES, slugify } from "@/lib/i18n/locales";
import { createProjectAction } from "@/lib/projects/actions";

const CUSTOM_LOCALE_VALUE = "__custom__";

export function CreateProjectModal({ open, onClose }: { open: boolean; onClose: () => void }) {
  const router = useRouter();
  const { toast } = useToast();
  const [pending, startTransition] = useTransition();

  const [name, setName] = useState("");
  const [slug, setSlug] = useState("");
  const [slugTouched, setSlugTouched] = useState(false);
  const [description, setDescription] = useState("");
  const [selectedLocale, setSelectedLocale] = useState("en");
  const [customLocale, setCustomLocale] = useState("");
  const [error, setError] = useState<string | null>(null);
  // Uploaded after the project exists; the avatar route needs its slug.
  const [image, setImage] = useState<Blob | null>(null);
  const [color, setColor] = useState<AvatarColor>("zinc");

  function reset() {
    setName("");
    setSlug("");
    setSlugTouched(false);
    setDescription("");
    setSelectedLocale("en");
    setCustomLocale("");
    setError(null);
    setImage(null);
    setColor("zinc");
  }

  function handleClose() {
    if (pending) return;
    reset();
    onClose();
  }

  function handleNameChange(value: string) {
    setName(value);
    if (!slugTouched) {
      setSlug(slugify(value));
    }
  }

  function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);

    const sourceLocale =
      selectedLocale === CUSTOM_LOCALE_VALUE ? customLocale.trim() : selectedLocale;

    startTransition(async () => {
      const result = await createProjectAction({
        name,
        slug,
        description,
        sourceLocale,
      });

      if (!result.ok) {
        setError(result.error);
        return;
      }

      const avatarError = await sendAvatar(
        `/api/projects/${encodeURIComponent(result.slug)}/avatar`,
        { image, color },
      );
      if (avatarError) toast(`Project created, but the avatar failed: ${avatarError}`, "error");
      else toast(`Project “${result.slug}” created.`);
      reset();
      onClose();
      router.push(`/projects/${result.slug}`);
      router.refresh();
    });
  }

  return (
    <Modal
      open={open}
      onClose={handleClose}
      title="New project"
      description="Create a translation project with a source language."
    >
      <form onSubmit={handleSubmit} className="space-y-4">
        <AvatarUploader
          src={null}
          name={name}
          color={color}
          disabled={pending}
          onImage={async (next) => {
            setImage(next);
            return null;
          }}
          onRemove={async () => {
            setImage(null);
            return null;
          }}
          onColor={async (next) => {
            setColor(next);
            return null;
          }}
        />

        <div className="space-y-1.5">
          <FieldLabel htmlFor="project-name">Name</FieldLabel>
          <Input
            id="project-name"
            value={name}
            onChange={(e) => handleNameChange(e.target.value)}
            placeholder="e.g. Web App"
            maxLength={100}
            required
            autoFocus
          />
        </div>

        <div className="space-y-1.5">
          <FieldLabel htmlFor="project-slug" hint="URL & API path">
            Slug
          </FieldLabel>
          <Input
            id="project-slug"
            mono
            value={slug}
            onChange={(e) => {
              setSlugTouched(true);
              setSlug(e.target.value.toLowerCase());
            }}
            placeholder="web-app"
            maxLength={64}
            required
          />
        </div>

        <div className="space-y-1.5">
          <FieldLabel htmlFor="project-source-locale">Source language</FieldLabel>
          <Select
            id="project-source-locale"
            mono
            value={selectedLocale}
            onChange={(e) => setSelectedLocale(e.target.value)}
          >
            {COMMON_LOCALES.map((loc) => (
              <option key={loc.code} value={loc.code}>
                {loc.code} — {loc.name}
              </option>
            ))}
            <option value={CUSTOM_LOCALE_VALUE}>Custom ISO code…</option>
          </Select>
          {selectedLocale === CUSTOM_LOCALE_VALUE && (
            <Input
              mono
              value={customLocale}
              onChange={(e) => setCustomLocale(e.target.value)}
              placeholder="e.g. de-CH, en-GB"
              maxLength={20}
              required
              className="mt-2"
            />
          )}
        </div>

        <div className="space-y-1.5">
          <FieldLabel htmlFor="project-description" hint="Optional">
            Description
          </FieldLabel>
          <Textarea
            id="project-description"
            rows={2}
            value={description}
            onChange={(e) => setDescription(e.target.value)}
            placeholder="Short note about the project or repository"
            maxLength={500}
          />
        </div>

        <FormError>{error}</FormError>

        <ModalActions>
          <Button variant="ghost" onClick={handleClose} disabled={pending}>
            Cancel
          </Button>
          <Button type="submit" variant="primary" disabled={pending}>
            {pending ? "Creating…" : "Create project"}
          </Button>
        </ModalActions>
      </form>
    </Modal>
  );
}

export function CreateProjectModalButton() {
  const [open, setOpen] = useState(false);

  return (
    <>
      <Button variant="primary" size="sm" onClick={() => setOpen(true)}>
        <PlusIcon className="h-3.5 w-3.5" />
        <span>New project</span>
      </Button>

      <CreateProjectModal open={open} onClose={() => setOpen(false)} />
    </>
  );
}
