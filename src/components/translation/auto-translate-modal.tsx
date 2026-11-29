"use client";

import { useRouter } from "next/navigation";
import { useCallback, useEffect, useRef, useState } from "react";
import { Button } from "@/components/ui/button";
import { FormError } from "@/components/ui/form-error";
import { SparklesIcon } from "@/components/ui/icons";
import { FieldLabel, Select } from "@/components/ui/input";
import { TickGauge } from "@/components/ui/metric-visuals";
import { Modal, ModalActions } from "@/components/ui/modal";
import { getTranslatableKeyIdsAction } from "@/lib/translation/actions";
import { PROVIDER_TYPE_LABELS } from "@/lib/translation/presets";
import type { ProviderOption } from "@/lib/translation/providers";
import {
  BATCH_SIZE,
  type BatchResponse,
  type SavedMachineTranslation,
  type TranslateMode,
} from "@/lib/translation/shared";
import { runBatches, type RunSummary, toBatches } from "./run-batches";

export type AutoTranslateRequest = {
  mode: TranslateMode;
  /** Fixed target locale; omitted lets the user choose. */
  localeId?: string;
  /** Restricts the run to selected keys. */
  keyIds?: string[];
};

const TITLES: Record<TranslateMode, string> = {
  missing: "Fehlende übersetzen",
  outdated: "Veraltete übersetzen",
  open: "Auswahl automatisch übersetzen",
};

type Targets = { localeId: string; keyIds: string[] } | { localeId: string; error: string };

/** Mount only while open. Shows the cost first, then runs the batches. */
export function AutoTranslateModal({
  projectId,
  providers,
  locales,
  request,
  onSaved,
  onClose,
}: {
  projectId: string;
  providers: ProviderOption[];
  locales: { id: string; code: string; name: string }[];
  request: AutoTranslateRequest;
  onSaved?: (saved: SavedMachineTranslation[]) => void;
  onClose: () => void;
}) {
  const router = useRouter();
  const [localeId, setLocaleId] = useState(request.localeId ?? locales[0]?.id ?? "");
  const [providerId, setProviderId] = useState(
    (providers.find((p) => p.isDefault) ?? providers[0])?.id ?? "",
  );
  const [targets, setTargets] = useState<Targets | null>(null);
  const [progress, setProgress] = useState<{
    batches: number;
    keys: number;
    totalBatches: number;
    totalKeys: number;
  } | null>(null);
  const [summary, setSummary] = useState<RunSummary | null>(null);
  const controllerRef = useRef<AbortController | null>(null);

  const running = progress !== null && summary === null;
  const locale = locales.find((l) => l.id === localeId);
  // Ignore the answer for a previously chosen locale.
  const current = targets?.localeId === localeId ? targets : null;
  const keyIds = current && "keyIds" in current ? current.keyIds : null;

  useEffect(() => {
    let stale = false;
    getTranslatableKeyIdsAction({
      projectId,
      localeId,
      mode: request.mode,
      keyIds: request.keyIds,
    })
      .then((res) => {
        if (stale) return;
        setTargets(res.ok ? { localeId, keyIds: res.keyIds } : { localeId, error: res.error });
      })
      .catch(() => {
        if (!stale) setTargets({ localeId, error: "Keys konnten nicht geladen werden." });
      });
    return () => {
      stale = true;
    };
  }, [projectId, localeId, request]);

  // Leaving the page cancels the run.
  useEffect(() => () => controllerRef.current?.abort(), []);

  async function start() {
    if (!keyIds?.length || running) return;
    const controller = new AbortController();
    controllerRef.current = controller;
    const totals = { totalBatches: toBatches(keyIds).length, totalKeys: keyIds.length };
    setProgress({ batches: 0, keys: 0, ...totals });

    const result = await runBatches(
      keyIds,
      async (batch, signal) => {
        const res = await fetch("/api/translate/batch", {
          method: "POST",
          headers: { "content-type": "application/json" },
          body: JSON.stringify({ projectId, localeId, providerId, keyIds: batch }),
          signal,
        });
        const data = await res.json().catch(() => null);
        if (!res.ok || !data) throw new Error(data?.error ?? `Fehler ${res.status}`);
        onSaved?.((data as BatchResponse).saved);
        return data as BatchResponse;
      },
      controller.signal,
      (batches, keys) => setProgress({ batches, keys, ...totals }),
    );
    setSummary(result);
    router.refresh();
  }

  const close = useCallback(() => {
    if (!running) onClose();
  }, [running, onClose]);

  return (
    <Modal
      open
      onClose={close}
      title={TITLES[request.mode]}
      description="Maschinelle Übersetzungen werden gespeichert und als „AI“ markiert."
    >
      {summary ? (
        <Summary summary={summary} onClose={onClose} />
      ) : progress ? (
        <div className="space-y-4">
          <TickGauge
            value={(progress.keys / progress.totalKeys) * 100}
            ticks={48}
            height={16}
            label="Übersetzungsfortschritt"
          />
          <p role="status" className="text-center text-xs text-[#52525B] tabular-nums">
            Batch {Math.min(progress.batches + 1, progress.totalBatches)} / {progress.totalBatches}{" "}
            · {progress.keys} / {progress.totalKeys} keys
          </p>
          <ModalActions>
            <Button variant="secondary" onClick={() => controllerRef.current?.abort()}>
              Abbrechen
            </Button>
          </ModalActions>
        </div>
      ) : (
        <div className="space-y-4">
          <div className="space-y-1.5">
            <FieldLabel htmlFor="translate-locale">Zielsprache</FieldLabel>
            <Select
              id="translate-locale"
              value={localeId}
              onChange={(e) => setLocaleId(e.target.value)}
              disabled={Boolean(request.localeId)}
            >
              {locales.map((l) => (
                <option key={l.id} value={l.id}>
                  {l.name} ({l.code})
                </option>
              ))}
            </Select>
          </div>
          <div className="space-y-1.5">
            <FieldLabel htmlFor="translate-provider">Provider</FieldLabel>
            <Select
              id="translate-provider"
              value={providerId}
              onChange={(e) => setProviderId(e.target.value)}
            >
              {providers.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.name} · {PROVIDER_TYPE_LABELS[p.type]}
                  {p.isDefault ? " (Default)" : ""}
                </option>
              ))}
            </Select>
          </div>

          <div
            role="status"
            className="rounded-xl border border-[#E8E8EC] bg-[#FAFAFC] px-3.5 py-3 text-xs text-[#52525B] tabular-nums"
          >
            {keyIds ? (
              keyIds.length > 0 ? (
                <>
                  <strong className="font-semibold text-[#141416]">{keyIds.length}</strong>{" "}
                  {keyIds.length === 1 ? "Key" : "Keys"} in{" "}
                  <strong className="font-semibold text-[#141416]">
                    {toBatches(keyIds).length}
                  </strong>{" "}
                  {toBatches(keyIds).length === 1 ? "Batch" : "Batches"} (à {BATCH_SIZE}) nach{" "}
                  <span className="font-mono">{locale?.code}</span>
                </>
              ) : (
                "Keine offenen Keys für diese Zielsprache."
              )
            ) : (
              "Zähle Keys …"
            )}
            {request.keyIds && keyIds && keyIds.length < request.keyIds.length && (
              <p className="mt-1 text-[#8E8E98]">
                {request.keyIds.length - keyIds.length} ausgewählte Keys sind bereits übersetzt und
                bleiben unverändert.
              </p>
            )}
          </div>
          <FormError>{current && "error" in current ? current.error : null}</FormError>

          <ModalActions>
            <Button variant="ghost" onClick={onClose}>
              Abbrechen
            </Button>
            <Button variant="primary" onClick={start} disabled={!keyIds?.length || !providerId}>
              <SparklesIcon className="h-3.5 w-3.5" />
              <span>Übersetzen</span>
            </Button>
          </ModalActions>
        </div>
      )}
    </Modal>
  );
}

function Summary({ summary, onClose }: { summary: RunSummary; onClose: () => void }) {
  const stats = [
    { label: "Übersetzt", value: summary.translated, color: "text-[#1B7A43]" },
    { label: "Übersprungen", value: summary.skipped.length, color: "text-[#9A6300]" },
    { label: "Fehler", value: summary.failed, color: "text-[#B91C1C]" },
  ];

  return (
    <div className="space-y-4">
      <dl className="grid grid-cols-3 gap-2">
        {stats.map((stat) => (
          <div key={stat.label} className="rounded-xl border border-[#E8E8EC] px-3 py-2.5">
            <dt className="text-[11px] text-[#71717A]">{stat.label}</dt>
            <dd className={`text-xl font-semibold tabular-nums ${stat.color}`}>{stat.value}</dd>
          </div>
        ))}
      </dl>

      {(summary.remaining > 0 || summary.unchanged > 0) && (
        <p role="status" className="text-xs text-[#71717A]">
          {summary.remaining > 0 &&
            `${summary.cancelled ? "Abgebrochen" : "Gestoppt"}: ${summary.remaining} Keys nicht bearbeitet. `}
          {summary.unchanged > 0 && `${summary.unchanged} waren bereits übersetzt.`}
        </p>
      )}
      <FormError>{summary.errors.join(" · ")}</FormError>

      {summary.skipped.length > 0 && (
        <div className="space-y-1.5">
          <p className="text-xs text-[#52525B]">
            Übersprungen (Platzhalter verloren, keine Antwort oder Quelltext geändert):
          </p>
          <ul className="max-h-40 overflow-y-auto rounded-xl border border-[#E8E8EC] bg-[#FAFAFC] px-3 py-2 font-mono text-[11px] text-[#141416]">
            {summary.skipped.map((s) => (
              <li key={`${s.namespace}/${s.key}`} className="break-all">
                <span className="text-[#8E8E98]">{s.namespace}:</span>
                {s.key}
              </li>
            ))}
          </ul>
        </div>
      )}

      <ModalActions>
        <Button variant="primary" onClick={onClose}>
          Fertig
        </Button>
      </ModalActions>
    </div>
  );
}
