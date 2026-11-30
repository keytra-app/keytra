"use client";

import { useState, useTransition } from "react";
import { Button } from "@/components/ui/button";
import { FormError } from "@/components/ui/form-error";
import { SpinnerIcon } from "@/components/ui/icons";
import { FieldLabel, Input, Select } from "@/components/ui/input";
import { Modal, ModalActions } from "@/components/ui/modal";
import { useToast } from "@/components/ui/toast";
import type { ActionResult } from "@/lib/action-result";
import { saveProviderAction, testProviderAction } from "@/lib/translation/actions";
import { PROVIDER_PRESETS, PROVIDER_TYPE_LABELS } from "@/lib/translation/presets";
import type { ProviderRow } from "@/lib/translation/providers";
import type { TranslationProviderType } from "@/lib/translation-providers/types";

export type TestOutcome = ActionResult<{ latencyMs: number; sample: string }>;

export function TestResult({
  outcome,
  className = "",
}: {
  outcome: TestOutcome;
  className?: string;
}) {
  return outcome.ok ? (
    <p
      role="status"
      className={`rounded-md bg-[#E6F6EC] px-2 py-1 text-xs break-words text-[#1B7A43] ${className}`}
    >
      <span className="font-mono font-semibold tabular-nums">{outcome.latencyMs} ms</span> ·{" "}
      {outcome.sample}
    </p>
  ) : (
    <div className={className}>
      <FormError>{outcome.error}</FormError>
    </div>
  );
}

/** Mount only while open, so the typed key is dropped on close. */
export function ProviderModal({
  provider,
  initialPreset,
  encryptionConfigured,
  onClose,
  onSaved,
}: {
  /** null adds a new provider. */
  provider: ProviderRow | null;
  /** Preset label a new provider starts from. */
  initialPreset?: string;
  encryptionConfigured: boolean;
  onClose: () => void;
  onSaved: () => void;
}) {
  const { toast } = useToast();
  const first = PROVIDER_PRESETS.find((p) => p.label === initialPreset) ?? PROVIDER_PRESETS[0];
  const [form, setForm] = useState({
    name: provider?.name ?? first.label,
    type: provider?.type ?? first.type,
    baseUrl: provider ? (provider.baseUrl ?? "") : first.baseUrl,
    model: provider ? (provider.model ?? "") : first.model,
    apiKey: "",
  });
  const [test, setTest] = useState<TestOutcome | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [saving, startSave] = useTransition();
  const [testing, startTest] = useTransition();
  const busy = saving || testing;

  function update(patch: Partial<typeof form>) {
    setForm((prev) => ({ ...prev, ...patch }));
    setTest(null);
    setError(null);
  }

  function applyPreset(label: string) {
    const preset = PROVIDER_PRESETS.find((p) => p.label === label);
    if (!preset) return;
    const isUntouchedName =
      !form.name.trim() || PROVIDER_PRESETS.some((p) => p.label === form.name);
    update({
      type: preset.type,
      baseUrl: preset.baseUrl,
      model: preset.model,
      ...(isUntouchedName ? { name: preset.label } : {}),
    });
  }

  function handleTest() {
    startTest(async () => {
      setTest(
        await testProviderAction({ ...form, id: provider?.id }).catch(
          () => ({ ok: false, error: "Test failed." }) as const,
        ),
      );
    });
  }

  function handleSave(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    startSave(async () => {
      const result = await saveProviderAction({ ...form, id: provider?.id });
      if (!result.ok) {
        setError(result.error);
        return;
      }
      toast(`Provider “${form.name.trim()}” saved.`);
      onSaved();
    });
  }

  return (
    <Modal
      open
      onClose={() => !saving && onClose()}
      title={provider ? "Edit Provider" : "Add Provider"}
      description="The API key is stored encrypted and never shown again."
      maxWidth="max-w-lg"
    >
      <form onSubmit={handleSave} className="space-y-4">
        <div className="flex flex-wrap gap-1.5" role="group" aria-label="Presets">
          {PROVIDER_PRESETS.map((preset) => {
            const active = form.type === preset.type && form.baseUrl === preset.baseUrl;
            return (
              <Button
                key={preset.label}
                size="xs"
                variant={active ? "primary" : "secondary"}
                aria-pressed={active}
                onClick={() => applyPreset(preset.label)}
                disabled={busy}
              >
                {preset.label}
              </Button>
            );
          })}
        </div>

        <div className="grid gap-3 sm:grid-cols-2">
          <div className="space-y-1.5">
            <FieldLabel htmlFor="provider-name">Name</FieldLabel>
            <Input
              id="provider-name"
              required
              maxLength={100}
              value={form.name}
              onChange={(e) => update({ name: e.target.value })}
            />
          </div>
          <div className="space-y-1.5">
            <FieldLabel htmlFor="provider-type">Type</FieldLabel>
            <Select
              id="provider-type"
              value={form.type}
              onChange={(e) => update({ type: e.target.value as TranslationProviderType })}
            >
              {Object.entries(PROVIDER_TYPE_LABELS).map(([value, label]) => (
                <option key={value} value={value}>
                  {value === "openai_compatible" ? "OpenAI-compatible" : label}
                </option>
              ))}
            </Select>
          </div>
        </div>

        <div className="space-y-1.5">
          <FieldLabel htmlFor="provider-url" hint="Empty = default">
            Base URL
          </FieldLabel>
          <Input
            id="provider-url"
            mono
            type="url"
            value={form.baseUrl}
            onChange={(e) => update({ baseUrl: e.target.value })}
          />
        </div>

        {form.type !== "deepl" && (
          <div className="space-y-1.5">
            <FieldLabel htmlFor="provider-model" hint="Empty = default">
              Model
            </FieldLabel>
            <Input
              id="provider-model"
              mono
              maxLength={200}
              value={form.model}
              onChange={(e) => update({ model: e.target.value })}
            />
          </div>
        )}

        <div className="space-y-1.5">
          <FieldLabel htmlFor="provider-key">API key</FieldLabel>
          <Input
            id="provider-key"
            mono
            type="password"
            autoComplete="new-password"
            maxLength={500}
            value={form.apiKey}
            onChange={(e) => update({ apiKey: e.target.value })}
            placeholder={
              provider?.keyMask
                ? "Leave empty to keep the saved key"
                : form.type === "openai_compatible"
                  ? "Optional (not needed for Ollama)"
                  : ""
            }
          />
          {!encryptionConfigured && (
            <p className="text-[11px] text-[#9A6300]">No key can be saved without encryption.</p>
          )}
        </div>

        {test && <TestResult outcome={test} />}
        <FormError>{error}</FormError>

        <ModalActions>
          <Button onClick={handleTest} disabled={busy} className="mr-auto">
            {testing && <SpinnerIcon className="h-3.5 w-3.5" />}
            <span>Test connection</span>
          </Button>
          <Button variant="ghost" onClick={onClose} disabled={saving}>
            Cancel
          </Button>
          <Button type="submit" variant="primary" disabled={busy}>
            {saving ? "Saving…" : "Save"}
          </Button>
        </ModalActions>
      </form>
    </Modal>
  );
}
