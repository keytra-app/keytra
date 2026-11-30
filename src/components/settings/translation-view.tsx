"use client";

import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { ConfirmModal } from "@/components/ui/confirm-modal";
import {
  AlertTriangleIcon,
  EditIcon,
  PlusIcon,
  SparklesIcon,
  SpinnerIcon,
  TrashIcon,
} from "@/components/ui/icons";
import { useToast } from "@/components/ui/toast";
import {
  deleteProviderAction,
  setDefaultProviderAction,
  testSavedProviderAction,
} from "@/lib/translation/actions";
import { PROVIDER_TYPE_LABELS } from "@/lib/translation/presets";
import type { ProviderRow } from "@/lib/translation/providers";
import { ProviderModal, type TestOutcome, TestResult } from "./provider-modal";
import { HEAD_ROW, TD, TH } from "./table-styles";

const QUICK_START = [
  { title: "OpenAI", preset: "OpenAI", hint: "GPT models" },
  { title: "Anthropic", preset: "Anthropic", hint: "Claude models" },
  { title: "Google Gemini", preset: "Google Gemini", hint: "Gemini models" },
  { title: "DeepL", preset: "DeepL", hint: "Free and Pro keys" },
  { title: "OpenRouter / DeepSeek", preset: "OpenRouter", hint: "OpenAI-compatible APIs" },
  { title: "Local Ollama", preset: "Ollama (local)", hint: "No API key needed" },
];

function QuickStart({ onSelect }: { onSelect: (preset: string) => void }) {
  return (
    <div className="mx-auto w-full max-w-2xl px-6 py-12 text-center">
      <span className="mx-auto flex h-10 w-10 items-center justify-center rounded-xl bg-[#F0F0F4] text-[#141416]">
        <SparklesIcon className="h-4.5 w-4.5" />
      </span>
      <h2 className="mt-3 text-sm font-semibold text-[#141416]">Connect a translation provider</h2>
      <p className="mx-auto mt-1 max-w-md text-xs leading-relaxed text-[#71717A]">
        Machine translation runs on your own account (BYOK). API keys are encrypted with AES-256-GCM
        before they are stored and are never shown again.
      </p>
      <ul className="mt-6 grid gap-3 text-left sm:grid-cols-3">
        {QUICK_START.map((card) => (
          <li key={card.title}>
            <button
              type="button"
              onClick={() => onSelect(card.preset)}
              className="h-full w-full cursor-pointer rounded-xl border border-[#E8E8EC] bg-white p-4 shadow-[var(--shadow-panel)] transition-colors hover:border-[#141416]"
            >
              <span className="block text-[13px] font-medium text-[#141416]">{card.title}</span>
              <span className="mt-0.5 block text-[11px] text-[#8E8E98]">{card.hint}</span>
            </button>
          </li>
        ))}
      </ul>
    </div>
  );
}

export function TranslationSettingsView({
  providers,
  encryptionConfigured,
}: {
  providers: ProviderRow[];
  encryptionConfigured: boolean;
}) {
  const router = useRouter();
  const { toast } = useToast();
  // null: closed. Without a provider the modal adds one, optionally from a preset.
  const [editing, setEditing] = useState<{ provider?: ProviderRow; preset?: string } | null>(null);
  const [toDelete, setToDelete] = useState<ProviderRow | null>(null);
  const [testingId, setTestingId] = useState<string | null>(null);
  const [tests, setTests] = useState<Record<string, TestOutcome>>({});
  const [pending, startTransition] = useTransition();

  async function handleTest(provider: ProviderRow) {
    setTestingId(provider.id);
    const result = await testSavedProviderAction(provider.id).catch(
      () => ({ ok: false, error: "Test failed." }) as const,
    );
    setTests((prev) => ({ ...prev, [provider.id]: result }));
    setTestingId(null);
  }

  function handleSetDefault(provider: ProviderRow) {
    startTransition(async () => {
      const result = await setDefaultProviderAction(provider.id);
      if (!result.ok) return toast(result.error, "error");
      toast(`“${provider.name}” is now the default.`);
      router.refresh();
    });
  }

  function handleDelete() {
    if (!toDelete) return;
    const target = toDelete;
    startTransition(async () => {
      const result = await deleteProviderAction(target.id);
      if (!result.ok) return toast(result.error, "error");
      toast(`Provider “${target.name}” deleted.`);
      setToDelete(null);
      router.refresh();
    });
  }

  return (
    <div className="flex flex-1 flex-col">
      <header className="flex flex-wrap items-center justify-between gap-3 border-b border-[#ECECF0] px-5 py-2.5 sm:px-7">
        <h1 className="text-[13px] font-medium text-[#141416]">AI &amp; Translators</h1>
        <Button variant="primary" size="sm" onClick={() => setEditing({})}>
          <PlusIcon className="h-3.5 w-3.5" />
          <span>Add provider</span>
        </Button>
      </header>

      {!encryptionConfigured && (
        <div
          role="alert"
          className="flex items-start gap-2.5 border-b border-[#ECECF0] bg-[#FEF5DC] px-5 py-3 text-xs text-[#9A6300] sm:px-7"
        >
          <AlertTriangleIcon className="mt-0.5 h-3.5 w-3.5 shrink-0" />
          <p>
            To store API keys encrypted, set the{" "}
            <code className="font-mono font-semibold">ENCRYPTION_KEY</code> environment variable (at
            least 16 characters). <code className="font-mono font-semibold">AUTH_SECRET</code> is
            the fallback. Until then only providers without a key (e.g. local Ollama) work.
          </p>
        </div>
      )}

      {providers.length === 0 ? (
        <QuickStart onSelect={(preset) => setEditing({ preset })} />
      ) : (
        <div className="overflow-x-auto">
          <table className="w-full border-collapse text-left">
            <thead>
              <tr className={HEAD_ROW}>
                <th className={TH}>Provider</th>
                <th className={TH}>Model / Endpoint</th>
                <th className={TH}>API key</th>
                <th className={`${TH} text-right`}>Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#EFEFF3]">
              {providers.map((provider) => {
                const test = tests[provider.id];
                return (
                  <tr key={provider.id} className="transition-colors hover:bg-[#FAFAFC]">
                    <td className={TD}>
                      <div className="flex flex-wrap items-center gap-1.5">
                        <Badge>{PROVIDER_TYPE_LABELS[provider.type]}</Badge>
                        <span className="text-[13px] font-medium text-[#141416]">
                          {provider.name}
                        </span>
                        {provider.isDefault && <Badge variant="solid">Default</Badge>}
                      </div>
                      {test && <TestResult outcome={test} className="mt-2 max-w-md" />}
                    </td>
                    <td className={`${TD} font-mono text-xs text-[#52525B]`}>
                      <p className="text-[#141416]">{provider.model ?? "—"}</p>
                      <p className="max-w-64 truncate text-[11px] text-[#8E8E98]">
                        {provider.baseUrl ?? "Default endpoint"}
                      </p>
                    </td>
                    <td className={`${TD} font-mono text-xs whitespace-nowrap text-[#52525B]`}>
                      {provider.keyMask ?? "—"}
                    </td>
                    <td className={`${TD} text-right`}>
                      <div className="flex items-center justify-end gap-1.5">
                        <Button
                          size="xs"
                          disabled={testingId !== null}
                          onClick={() => handleTest(provider)}
                        >
                          {testingId === provider.id && <SpinnerIcon className="h-3 w-3" />}
                          <span>Test</span>
                        </Button>
                        {!provider.isDefault && (
                          <Button
                            size="xs"
                            disabled={pending}
                            onClick={() => handleSetDefault(provider)}
                          >
                            Set default
                          </Button>
                        )}
                        <Button size="xs" onClick={() => setEditing({ provider })}>
                          <EditIcon className="h-3 w-3" />
                          <span>Edit</span>
                        </Button>
                        <Button variant="danger" size="xs" onClick={() => setToDelete(provider)}>
                          <TrashIcon className="h-3 w-3" />
                          <span>Delete</span>
                        </Button>
                      </div>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}

      {editing && (
        <ProviderModal
          provider={editing.provider ?? null}
          initialPreset={editing.preset}
          encryptionConfigured={encryptionConfigured}
          onClose={() => setEditing(null)}
          onSaved={() => {
            // Old test results no longer describe the saved settings.
            setTests({});
            setEditing(null);
            router.refresh();
          }}
        />
      )}

      <ConfirmModal
        open={Boolean(toDelete)}
        onClose={() => setToDelete(null)}
        onConfirm={handleDelete}
        title="Delete provider"
        description={
          toDelete
            ? `“${toDelete.name}” and its saved API key will be removed.${
                toDelete.isDefault && providers.length > 1
                  ? " Choose a new default afterwards."
                  : ""
              }`
            : undefined
        }
        confirmLabel="Delete provider"
        pendingLabel="Deleting…"
        pending={pending}
      />
    </div>
  );
}
