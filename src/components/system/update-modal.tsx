"use client";

import { useState } from "react";
import { Button, buttonClasses } from "@/components/ui/button";
import { ArrowUpRightIcon } from "@/components/ui/icons";
import { Modal, ModalActions } from "@/components/ui/modal";
import type { UpdateStatus } from "@/lib/version";

function summary(update: UpdateStatus | null): string {
  if (!update) return "Checking for updates…";
  if (update.status !== "ok") {
    return update.status === "disabled"
      ? "The update check is disabled."
      : "The update check failed. Try again later.";
  }
  if (update.updateAvailable) return "A new version is available.";
  // Dev and SHA builds cannot be compared, so don't claim they are up to date.
  if (!/^\d/.test(update.currentVersion)) return "Development build: no version comparison.";
  return "Keytra is up to date.";
}

export function UpdateModal({
  currentVersion,
  update,
  onChecked,
  onClose,
}: {
  currentVersion: string;
  update: UpdateStatus | null;
  onChecked: (update: UpdateStatus) => void;
  onClose: () => void;
}) {
  const [checking, setChecking] = useState(false);
  const release = update?.status === "ok" ? update : null;
  const newVersion = release?.updateAvailable ? release.latestVersion : null;

  async function checkNow() {
    setChecking(true);
    try {
      const response = await fetch("/api/system/version?refresh=1");
      if (!response.ok) throw new Error(response.statusText);
      onChecked(await response.json());
    } catch {
      onChecked({ status: "error", currentVersion });
    } finally {
      setChecking(false);
    }
  }

  return (
    <Modal open onClose={onClose} title="Keytra version" maxWidth="max-w-lg">
      <div className="space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-[#E8E8EC] bg-[#FAFAFC] px-4 py-3">
          <div className="space-y-1">
            <p className="flex flex-wrap items-center gap-2 text-xs text-[#52525B]">
              <span>
                Current{" "}
                <span className="font-mono font-medium text-[#141416]">{currentVersion}</span>
              </span>
              {newVersion && (
                <>
                  <span aria-hidden>→</span>
                  <span className="rounded-md bg-[#E7F1FE] px-2 py-0.5 text-[#1D63D6]">
                    New <span className="font-mono font-medium">{newVersion}</span>
                  </span>
                </>
              )}
            </p>
            <p aria-live="polite" className="text-[11px] text-[#71717A]">
              {summary(update)}
            </p>
          </div>
          {update?.status !== "disabled" && (
            <Button size="xs" onClick={checkNow} disabled={checking}>
              {checking ? "Checking…" : "Check now"}
            </Button>
          )}
        </div>

        {newVersion && (
          <p className="text-xs leading-relaxed text-[#52525B]">
            Update with{" "}
            <code className="font-mono text-[#141416]">
              docker compose pull &amp;&amp; docker compose up -d
            </code>{" "}
            or with a <strong className="font-semibold text-[#141416]">Redeploy</strong> in Coolify.
            Migrations run automatically. See the release notes on GitHub for what changed.
          </p>
        )}

        <ModalActions>
          {release && (
            <a
              href={release.releaseUrl}
              target="_blank"
              rel="noreferrer"
              className={buttonClasses()}
            >
              Release notes
              <ArrowUpRightIcon className="h-3.5 w-3.5" />
            </a>
          )}
          <Button variant="primary" onClick={onClose}>
            Close
          </Button>
        </ModalActions>
      </div>
    </Modal>
  );
}
