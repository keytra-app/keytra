"use client";

import { useState } from "react";
import { CodeBlock } from "@/components/projects/ci-snippets";
import { Button, buttonClasses } from "@/components/ui/button";
import { ArrowUpRightIcon } from "@/components/ui/icons";
import { Modal, ModalActions } from "@/components/ui/modal";
import { formatDate } from "@/lib/format";
import { parseReleaseNotes } from "@/lib/release-notes";
import type { UpdateStatus } from "@/lib/version";

const METHODS = { compose: "Docker Compose", coolify: "Coolify" } as const;
type Method = keyof typeof METHODS;

function summary(update: UpdateStatus | null): string {
  if (!update) return "Suche nach Updates …";
  if (update.status !== "ok") {
    return update.status === "disabled"
      ? "Die Update-Prüfung ist deaktiviert."
      : "Update-Prüfung fehlgeschlagen. Versuche es später erneut.";
  }
  if (update.updateAvailable) return "Eine neue Version ist verfügbar.";
  // Dev and SHA builds cannot be compared, so don't claim they are up to date.
  if (!/^\d/.test(update.currentVersion)) return "Entwicklungs-Build: kein Versionsvergleich.";
  return "Keytra ist auf dem neuesten Stand.";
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
  const [method, setMethod] = useState<Method>("compose");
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
    <Modal open onClose={onClose} title="Keytra-Version" maxWidth="max-w-lg">
      <div className="space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-[#E8E8EC] bg-[#FAFAFC] px-4 py-3">
          <div className="space-y-1">
            <p className="flex flex-wrap items-center gap-2 text-xs text-[#52525B]">
              <span>
                Aktuell{" "}
                <span className="font-mono font-medium text-[#141416]">{currentVersion}</span>
              </span>
              {newVersion && (
                <>
                  <span aria-hidden>→</span>
                  <span className="rounded-md bg-[#E7F1FE] px-2 py-0.5 text-[#1D63D6]">
                    Neu <span className="font-mono font-medium">{newVersion}</span>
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
              {checking ? "Prüfe …" : "Jetzt prüfen"}
            </Button>
          )}
        </div>

        {release && (
          <section className="space-y-2">
            <h3 className="text-xs font-semibold text-[#141416]">
              Release-Notes {release.latestVersion}
              {release.publishedAt && (
                <span className="font-normal text-[#8E8E98]">
                  {" "}
                  · {formatDate(release.publishedAt)}
                </span>
              )}
            </h3>
            <div
              tabIndex={0}
              className="max-h-40 space-y-1 overflow-y-auto rounded-xl border border-[#E8E8EC] px-4 py-3 text-xs break-words text-[#52525B]"
            >
              {parseReleaseNotes(release.releaseNotes).map((line, index) =>
                line.kind === "heading" ? (
                  <p key={index} className="pt-1 font-semibold text-[#141416]">
                    {line.text}
                  </p>
                ) : (
                  <p
                    key={index}
                    className={line.kind === "item" ? "pl-3 -indent-3 before:content-['•_']" : ""}
                  >
                    {line.text}
                  </p>
                ),
              )}
              {!release.releaseNotes.trim() && <p>Keine Release-Notes vorhanden.</p>}
            </div>
          </section>
        )}

        <section className="space-y-2">
          <div
            role="tablist"
            aria-label="Update-Methode"
            className="inline-flex rounded-lg border border-[#E4E4EA] bg-[#F4F4F6] p-0.5"
          >
            {(Object.keys(METHODS) as Method[]).map((key) => (
              <button
                key={key}
                type="button"
                role="tab"
                aria-selected={method === key}
                onClick={() => setMethod(key)}
                className={`rounded-md px-2.5 py-1 text-xs font-medium transition-colors cursor-pointer ${
                  method === key
                    ? "bg-white text-[#141416] shadow-[0_1px_2px_rgba(20,20,22,0.06)]"
                    : "text-[#71717A] hover:text-[#141416]"
                }`}
              >
                {METHODS[key]}
              </button>
            ))}
          </div>

          {method === "compose" ? (
            <CodeBlock
              title="Im Compose-Verzeichnis"
              code="docker compose pull && docker compose up -d"
            />
          ) : (
            <p className="rounded-xl border border-[#E8E8EC] bg-[#FAFAFC] px-4 py-3 text-xs leading-relaxed text-[#52525B]">
              Setze das Image-Tag auf <code className="font-mono text-[#141416]">:latest</code>
              {newVersion && (
                <>
                  {" "}
                  oder <code className="font-mono text-[#141416]">:{newVersion}</code>
                </>
              )}{" "}
              und klicke auf <strong className="font-semibold text-[#141416]">Redeploy</strong>.
              Migrationen laufen automatisch.
            </p>
          )}
        </section>

        <ModalActions>
          {release && (
            <a
              href={release.releaseUrl}
              target="_blank"
              rel="noreferrer"
              className={buttonClasses()}
            >
              Auf GitHub ansehen
              <ArrowUpRightIcon className="h-3.5 w-3.5" />
            </a>
          )}
          <Button variant="primary" onClick={onClose}>
            Schließen
          </Button>
        </ModalActions>
      </div>
    </Modal>
  );
}
