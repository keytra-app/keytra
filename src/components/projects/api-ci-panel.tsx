"use client";

import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { Button } from "@/components/ui/button";
import { ConfirmModal } from "@/components/ui/confirm-modal";
import { CopyButton } from "@/components/ui/copy-button";
import { FormError } from "@/components/ui/form-error";
import { KeyIcon, PlusIcon, TrashIcon, XIcon } from "@/components/ui/icons";
import { Input } from "@/components/ui/input";
import { useToast } from "@/components/ui/toast";
import { formatDateTime } from "@/lib/format";
import { createApiKeyAction, revokeApiKeyAction } from "@/lib/projects/actions";
import type { ProjectApiKeyRow } from "@/lib/projects/queries";
import { CiSnippets } from "./ci-snippets";

type CreatedKey = { name: string; key: string };

export function ApiCiPanel({
  projectId,
  projectSlug,
  sourceLocale,
  exampleTargetLocale,
  appUrl,
  apiKeys,
}: {
  projectId: string;
  projectSlug: string;
  sourceLocale: string;
  exampleTargetLocale: string;
  appUrl: string;
  apiKeys: ProjectApiKeyRow[];
}) {
  const router = useRouter();
  const { toast } = useToast();

  const [keyName, setKeyName] = useState("");
  const [createdKey, setCreatedKey] = useState<CreatedKey | null>(null);
  const [keyToRevoke, setKeyToRevoke] = useState<ProjectApiKeyRow | null>(null);
  const [createError, setCreateError] = useState<string | null>(null);
  const [pendingCreate, startCreateTransition] = useTransition();
  const [pendingRevoke, startRevokeTransition] = useTransition();

  function handleCreate(e: React.FormEvent) {
    e.preventDefault();
    setCreateError(null);

    startCreateTransition(async () => {
      const result = await createApiKeyAction({ projectId, name: keyName });
      if (!result.ok) {
        setCreateError(result.error);
        return;
      }
      setKeyName("");
      setCreatedKey({ name: result.name, key: result.key });
      toast(`API key “${result.name}” created.`);
      router.refresh();
    });
  }

  function handleConfirmRevoke() {
    if (!keyToRevoke) return;
    const target = keyToRevoke;

    startRevokeTransition(async () => {
      const result = await revokeApiKeyAction({ projectId, apiKeyId: target.id });
      if (!result.ok) {
        toast(result.error, "error");
        return;
      }
      toast(`API key “${target.name}” revoked.`);
      setKeyToRevoke(null);
      router.refresh();
    });
  }

  return (
    <section className="max-w-4xl space-y-8">
      <div className="space-y-4">
        <div className="space-y-0.5">
          <h2 className="text-sm font-semibold text-[#141416]">API-Keys</h2>
          <p className="text-xs text-[#71717A]">
            Project-scoped bearer tokens for CI/CD push, pull and status requests.
          </p>
        </div>

        <form onSubmit={handleCreate} className="flex flex-col gap-2 sm:flex-row sm:items-center">
          <Input
            value={keyName}
            onChange={(e) => setKeyName(e.target.value)}
            placeholder="Name des Keys, z. B. GitHub Actions"
            maxLength={80}
            required
            className="sm:max-w-xs"
          />
          <Button
            type="submit"
            variant="primary"
            size="md"
            disabled={pendingCreate}
            className="shrink-0"
          >
            <PlusIcon className="h-3.5 w-3.5" />
            <span>{pendingCreate ? "Creating…" : "API-Key erstellen"}</span>
          </Button>
        </form>

        <FormError>{createError}</FormError>

        {createdKey && (
          <CreatedKeyNotice createdKey={createdKey} onDismiss={() => setCreatedKey(null)} />
        )}

        <ApiKeyTable apiKeys={apiKeys} onRevoke={setKeyToRevoke} />
      </div>

      <CiSnippets
        appUrl={appUrl}
        projectSlug={projectSlug}
        sourceLocale={sourceLocale}
        exampleTargetLocale={exampleTargetLocale}
        apiKey={createdKey?.key}
      />

      <ConfirmModal
        open={Boolean(keyToRevoke)}
        onClose={() => setKeyToRevoke(null)}
        onConfirm={handleConfirmRevoke}
        title="Revoke API key"
        description={
          keyToRevoke
            ? `The key “${keyToRevoke.name}” (${keyToRevoke.keyPrefix}…) loses API access immediately.`
            : undefined
        }
        confirmLabel="Revoke key"
        pendingLabel="Revoking…"
        pending={pendingRevoke}
      />
    </section>
  );
}

/** The plaintext key is only available right after creation. */
function CreatedKeyNotice({
  createdKey,
  onDismiss,
}: {
  createdKey: CreatedKey;
  onDismiss: () => void;
}) {
  return (
    <div className="space-y-3 rounded-xl border border-[#C6EAD3] bg-[#F1FBF4] p-4">
      <div className="flex items-start justify-between gap-3">
        <div className="space-y-0.5">
          <p className="text-xs font-semibold text-[#1B7A43]">
            API key “{createdKey.name}” created. It is shown only once
          </p>
          <p className="text-[11px] text-[#52525B]">
            Copy the key now and store it safely (e.g. as the GitHub secret{" "}
            <code className="rounded bg-white/80 px-1 py-0.5 font-mono text-[#141416]">
              KEYTRA_API_KEY
            </code>
            ). The snippets below already include it. After closing, the plain text can’t be
            retrieved again.
          </p>
        </div>
        <button
          type="button"
          onClick={onDismiss}
          aria-label="Dismiss notice"
          className="cursor-pointer rounded-md p-1 text-[#52525B] transition-colors hover:bg-white/70 hover:text-[#141416]"
        >
          <XIcon className="h-3.5 w-3.5" />
        </button>
      </div>
      <div className="flex items-center justify-between gap-2 rounded-lg border border-[#D4EEDB] bg-white px-3 py-2">
        <code className="truncate font-mono text-xs text-[#141416] select-all">
          {createdKey.key}
        </code>
        <CopyButton value={createdKey.key} toastMessage="API key copied." />
      </div>
    </div>
  );
}

function ApiKeyTable({
  apiKeys,
  onRevoke,
}: {
  apiKeys: ProjectApiKeyRow[];
  onRevoke: (apiKey: ProjectApiKeyRow) => void;
}) {
  if (apiKeys.length === 0) {
    return (
      <div className="flex items-center gap-3 rounded-xl border border-dashed border-[#DFDFE6] bg-[#FAFAFC] px-4 py-6 text-xs text-[#71717A]">
        <KeyIcon className="h-4 w-4 shrink-0 text-[#8E8E98]" />
        <span>No API keys for this project yet.</span>
      </div>
    );
  }

  return (
    <div className="overflow-x-auto rounded-xl border border-[#E8E8EC] bg-white">
      <table className="w-full border-collapse text-left text-xs">
        <thead>
          <tr className="border-b border-[#ECECF0] bg-[#FAFAFC] text-[11px] font-medium tracking-[0.04em] text-[#8E8E98] uppercase">
            <th className="px-4 py-2.5 font-medium">Name</th>
            <th className="px-4 py-2.5 font-medium">Prefix</th>
            <th className="px-4 py-2.5 font-medium">Last used</th>
            <th className="px-4 py-2.5 text-right font-medium">Action</th>
          </tr>
        </thead>
        <tbody className="divide-y divide-[#EFEFF3]">
          {apiKeys.map((apiKey) => (
            <tr key={apiKey.id} className="transition-colors hover:bg-[#FAFAFC]">
              <td className="px-4 py-3 font-medium text-[#141416]">{apiKey.name}</td>
              <td className="px-4 py-3">
                <span className="inline-flex rounded-md bg-[#F0F0F4] px-2 py-0.5 font-mono text-[11px] text-[#52525B]">
                  {apiKey.keyPrefix}…
                </span>
              </td>
              <td className="px-4 py-3 text-[#71717A] tabular-nums">
                {apiKey.lastUsedAt ? formatDateTime(apiKey.lastUsedAt) : "Never used"}
              </td>
              <td className="px-4 py-3 text-right">
                <Button variant="danger" size="xs" onClick={() => onRevoke(apiKey)}>
                  <TrashIcon className="h-3 w-3" />
                  <span>Revoke</span>
                </Button>
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
