"use client";

import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { ConfirmModal } from "@/components/ui/confirm-modal";
import { EmptyState } from "@/components/ui/empty-state";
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

export function TranslationSettingsView({
  providers,
  encryptionConfigured,
}: {
  providers: ProviderRow[];
  encryptionConfigured: boolean;
}) {
  const router = useRouter();
  const { toast } = useToast();
  // null: closed, "new": add form.
  const [editing, setEditing] = useState<ProviderRow | "new" | null>(null);
  const [toDelete, setToDelete] = useState<ProviderRow | null>(null);
  const [testingId, setTestingId] = useState<string | null>(null);
  const [tests, setTests] = useState<Record<string, TestOutcome>>({});
  const [pending, startTransition] = useTransition();

  async function handleTest(provider: ProviderRow) {
    setTestingId(provider.id);
    const result = await testSavedProviderAction(provider.id).catch(
      () => ({ ok: false, error: "Test fehlgeschlagen." }) as const,
    );
    setTests((prev) => ({ ...prev, [provider.id]: result }));
    setTestingId(null);
  }

  function handleSetDefault(provider: ProviderRow) {
    startTransition(async () => {
      const result = await setDefaultProviderAction(provider.id);
      if (!result.ok) return toast(result.error, "error");
      toast(`„${provider.name}“ ist jetzt Default.`);
      router.refresh();
    });
  }

  function handleDelete() {
    if (!toDelete) return;
    const target = toDelete;
    startTransition(async () => {
      const result = await deleteProviderAction(target.id);
      if (!result.ok) return toast(result.error, "error");
      toast(`Provider „${target.name}“ gelöscht.`);
      setToDelete(null);
      router.refresh();
    });
  }

  return (
    <div className="flex flex-1 flex-col">
      <header className="flex flex-wrap items-center justify-between gap-3 border-b border-[#ECECF0] px-5 py-2.5 sm:px-7">
        <h1 className="text-[13px] font-medium text-[#141416]">KI &amp; Übersetzung</h1>
        <Button variant="primary" size="sm" onClick={() => setEditing("new")}>
          <PlusIcon className="h-3.5 w-3.5" />
          <span>Provider hinzufügen</span>
        </Button>
      </header>

      {!encryptionConfigured && (
        <div
          role="alert"
          className="flex items-start gap-2.5 border-b border-[#ECECF0] bg-[#FEF5DC] px-5 py-3 text-xs text-[#9A6300] sm:px-7"
        >
          <AlertTriangleIcon className="mt-0.5 h-3.5 w-3.5 shrink-0" />
          <p>
            Um API-Keys verschlüsselt zu speichern, muss die Umgebungsvariable{" "}
            <code className="font-mono font-semibold">ENCRYPTION_KEY</code> (mind. 16 Zeichen)
            gesetzt sein. Als Fallback wird{" "}
            <code className="font-mono font-semibold">AUTH_SECRET</code> verwendet. Bis dahin
            funktionieren nur Provider ohne Key (z. B. lokales Ollama).
          </p>
        </div>
      )}

      {providers.length === 0 ? (
        <EmptyState
          icon={<SparklesIcon className="h-4.5 w-4.5" />}
          title="Noch kein Provider"
          description="Verbinde einen eigenen AI- oder DeepL-Zugang, um maschinelle Übersetzungen zu nutzen."
        />
      ) : (
        <div className="overflow-x-auto">
          <table className="w-full border-collapse text-left">
            <thead>
              <tr className={HEAD_ROW}>
                <th className={TH}>Provider</th>
                <th className={TH}>Modell / Endpoint</th>
                <th className={TH}>API-Key</th>
                <th className={`${TH} text-right`}>Aktionen</th>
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
                        {provider.isDefault && <Badge variant="solid">Standard</Badge>}
                      </div>
                      {test && <TestResult outcome={test} className="mt-2 max-w-md" />}
                    </td>
                    <td className={`${TD} font-mono text-xs text-[#52525B]`}>
                      <p className="text-[#141416]">{provider.model ?? "—"}</p>
                      <p className="max-w-64 truncate text-[11px] text-[#8E8E98]">
                        {provider.baseUrl ?? "Standard-Endpoint"}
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
                          <span>Testen</span>
                        </Button>
                        {!provider.isDefault && (
                          <Button
                            size="xs"
                            disabled={pending}
                            onClick={() => handleSetDefault(provider)}
                          >
                            Als Standard
                          </Button>
                        )}
                        <Button size="xs" onClick={() => setEditing(provider)}>
                          <EditIcon className="h-3 w-3" />
                          <span>Bearbeiten</span>
                        </Button>
                        <Button variant="danger" size="xs" onClick={() => setToDelete(provider)}>
                          <TrashIcon className="h-3 w-3" />
                          <span>Löschen</span>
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
          provider={editing === "new" ? null : editing}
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
        title="Provider löschen"
        description={
          toDelete
            ? `„${toDelete.name}“ und der gespeicherte API-Key werden entfernt.${
                toDelete.isDefault && providers.length > 1
                  ? " Danach bitte einen neuen Default wählen."
                  : ""
              }`
            : undefined
        }
        confirmLabel="Provider löschen"
        pendingLabel="Lösche …"
        pending={pending}
      />
    </div>
  );
}
