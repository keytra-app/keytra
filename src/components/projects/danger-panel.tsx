"use client";

import { useState, useTransition } from "react";
import { Button } from "@/components/ui/button";
import { FormError } from "@/components/ui/form-error";
import { AlertTriangleIcon, TrashIcon } from "@/components/ui/icons";
import { FieldLabel, Input } from "@/components/ui/input";
import { Modal, ModalActions } from "@/components/ui/modal";
import { deleteProjectAction } from "@/lib/projects/actions";

export function DeleteProjectModal({
  open,
  onClose,
  projectId,
  projectName,
  projectSlug,
}: {
  open: boolean;
  onClose: () => void;
  projectId: string;
  projectName: string;
  projectSlug: string;
}) {
  const [confirmSlug, setConfirmSlug] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();

  const matches = confirmSlug.trim() === projectSlug;

  function handleClose() {
    if (pending) return;
    setConfirmSlug("");
    setError(null);
    onClose();
  }

  function handleDelete(e: React.FormEvent) {
    e.preventDefault();
    if (!matches) return;
    setError(null);

    startTransition(async () => {
      const result = await deleteProjectAction({ projectId, confirmSlug });
      if (result && !result.ok) {
        setError(result.error);
      }
    });
  }

  return (
    <Modal
      open={open}
      onClose={handleClose}
      title="Projekt endgültig löschen"
      description="Diese Aktion kann nicht rückgängig gemacht werden."
    >
      <form onSubmit={handleDelete} className="space-y-4">
        <div className="flex items-start gap-2.5 rounded-xl border border-[#F5C2C2] bg-[#FEF2F2] px-3.5 py-3 text-xs text-[#991B1B]">
          <AlertTriangleIcon className="mt-0.5 h-4 w-4 shrink-0 text-[#DC2626]" />
          <span>
            Löscht <strong className="font-semibold">{projectName}</strong> samt aller
            Translation-Keys, Übersetzungen, Zielsprachen und API-Keys dauerhaft.
          </span>
        </div>

        <div className="space-y-1.5">
          <FieldLabel htmlFor="confirm-project-slug">
            Tippe <span className="font-mono text-[#141416]">{projectSlug}</span> zur Bestätigung
            ein
          </FieldLabel>
          <Input
            id="confirm-project-slug"
            mono
            value={confirmSlug}
            onChange={(e) => setConfirmSlug(e.target.value)}
            placeholder={projectSlug}
            autoFocus
          />
        </div>

        <FormError>{error}</FormError>

        <ModalActions>
          <Button variant="ghost" onClick={handleClose} disabled={pending}>
            Abbrechen
          </Button>
          <Button type="submit" variant="danger-solid" disabled={!matches || pending}>
            {pending ? "Lösche …" : "Endgültig löschen"}
          </Button>
        </ModalActions>
      </form>
    </Modal>
  );
}

export function DangerPanel({
  projectId,
  projectName,
  projectSlug,
}: {
  projectId: string;
  projectName: string;
  projectSlug: string;
}) {
  const [open, setOpen] = useState(false);

  return (
    <section className="space-y-4">
      <div className="space-y-0.5">
        <h2 className="text-sm font-semibold text-[#141416]">Gefahrenzone</h2>
        <p className="text-xs text-[#71717A]">
          Destruktive Aktionen wirken sich sofort auf alle Daten und CI-Integrationen dieses
          Projekts aus.
        </p>
      </div>

      <div className="flex flex-col justify-between gap-4 rounded-xl border border-[#F5C2C2] bg-[#FEF2F2]/60 p-5 sm:flex-row sm:items-center">
        <div className="space-y-1">
          <div className="flex items-center gap-2 text-sm font-medium text-[#141416]">
            <AlertTriangleIcon className="h-4 w-4 text-[#DC2626]" />
            <span>Projekt löschen</span>
          </div>
          <p className="max-w-lg text-xs text-[#52525B]">
            Löscht <span className="font-medium text-[#141416]">{projectName}</span> samt aller
            Translation-Keys, Übersetzungen, Zielsprachen und API-Keys dauerhaft.
          </p>
        </div>

        <Button variant="danger" size="sm" onClick={() => setOpen(true)} className="shrink-0">
          <TrashIcon className="h-3.5 w-3.5" />
          <span>Projekt löschen</span>
        </Button>
      </div>

      <DeleteProjectModal
        open={open}
        onClose={() => setOpen(false)}
        projectId={projectId}
        projectName={projectName}
        projectSlug={projectSlug}
      />
    </section>
  );
}
