"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { AutoTranslateMenu } from "@/components/translation/auto-translate-menu";
import { Badge, type BadgeVariant } from "@/components/ui/badge";
import { Button, buttonClasses } from "@/components/ui/button";
import { ConfirmModal } from "@/components/ui/confirm-modal";
import { EmptyState } from "@/components/ui/empty-state";
import { ArrowUpRightIcon, GlobeIcon, PlusIcon, TrashIcon } from "@/components/ui/icons";
import { TickGauge } from "@/components/ui/metric-visuals";
import { useToast } from "@/components/ui/toast";
import { formatPercent } from "@/lib/format";
import { removeLocaleAction } from "@/lib/projects/actions";
import type { LocaleProgress } from "@/lib/projects/progress";
import type { TranslateMode } from "@/lib/translation/shared";

function getLocaleStatus(locale: LocaleProgress): { label: string; variant: BadgeVariant } {
  if (locale.total === 0) return { label: "Leer", variant: "neutral" };
  if (locale.outdated > 0) return { label: "Veraltet", variant: "outdated" };
  if (locale.missing > 0) return { label: "In Arbeit", variant: "info" };
  return { label: "Vollständig", variant: "success" };
}

export function LocalesPanel({
  projectId,
  projectSlug,
  sourceLocale,
  totalKeys,
  locales,
  isAdmin,
  onAddLocale,
  onAutoTranslate,
}: {
  projectId: string;
  projectSlug: string;
  sourceLocale: string;
  totalKeys: number;
  locales: LocaleProgress[];
  isAdmin: boolean;
  onAddLocale: () => void;
  /** Omitted without a configured provider. */
  onAutoTranslate?: (localeId: string, mode: TranslateMode) => void;
}) {
  const router = useRouter();
  const { toast } = useToast();
  const [localeToRemove, setLocaleToRemove] = useState<LocaleProgress | null>(null);
  const [pendingRemove, startRemoveTransition] = useTransition();

  function handleConfirmRemove() {
    if (!localeToRemove) return;
    const target = localeToRemove;

    startRemoveTransition(async () => {
      const result = await removeLocaleAction({ projectId, localeId: target.id });
      if (!result.ok) {
        toast(result.error, "error");
        return;
      }
      toast(`Sprache „${target.code}“ entfernt.`);
      setLocaleToRemove(null);
      router.refresh();
    });
  }

  return (
    <section className="flex flex-1 flex-col">
      {locales.length === 0 ? (
        <EmptyState
          icon={<GlobeIcon className="h-4.5 w-4.5" />}
          title="Noch keine Zielsprachen"
          description={
            isAdmin
              ? `Lege mindestens eine Zielsprache für die Ausgangssprache ${sourceLocale} an, um mit dem Übersetzen zu starten.`
              : "Ein Administrator hat für dieses Projekt noch keine Zielsprachen angelegt."
          }
        >
          {isAdmin && (
            <Button variant="primary" size="sm" className="mt-1" onClick={onAddLocale}>
              <PlusIcon className="h-3.5 w-3.5" />
              <span>Sprache hinzufügen</span>
            </Button>
          )}
        </EmptyState>
      ) : (
        <div className="overflow-x-auto">
          <table className="w-full border-collapse text-left">
            <thead>
              <tr className="border-b border-[#ECECF0] bg-[#FAFAFC]/60 text-[11px] font-medium tracking-[0.04em] text-[#8E8E98] uppercase">
                <th className="py-2.5 pr-4 pl-5 font-medium sm:pl-7">Sprache</th>
                <th className="px-4 py-2.5 font-medium">Fortschritt</th>
                <th className="px-3 py-2.5 text-right font-medium">Übersetzt</th>
                <th className="px-3 py-2.5 text-right font-medium">Veraltet</th>
                <th className="px-3 py-2.5 text-right font-medium">Fehlend</th>
                <th className="px-3 py-2.5 text-right font-medium">Status</th>
                <th className="py-2.5 pr-5 pl-4 text-right font-medium sm:pr-7">Aktion</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#EFEFF3]">
              {locales.map((locale) => {
                const status = getLocaleStatus(locale);
                const editorHref = `/projects/${projectSlug}/translate/${encodeURIComponent(locale.code)}`;

                return (
                  <tr key={locale.id} className="group transition-colors hover:bg-[#FAFAFC]">
                    <td className="py-3.5 pr-4 pl-5 sm:pl-7">
                      <Link href={editorHref} className="flex items-center gap-2.5">
                        <span className="inline-flex min-w-10 items-center justify-center rounded-md bg-[#F0F0F4] px-2 py-0.5 font-mono text-xs font-semibold text-[#141416] transition-colors group-hover:bg-[#E4E4EB]">
                          {locale.code}
                        </span>
                        <div className="min-w-0">
                          <p className="truncate text-[13px] font-medium text-[#141416]">
                            {locale.name}
                          </p>
                          <p className="text-[11px] text-[#8E8E98] tabular-nums">
                            {locale.translated} / {totalKeys} Keys
                          </p>
                        </div>
                      </Link>
                    </td>

                    <td className="w-56 px-4 py-3.5">
                      <div className="flex items-center gap-3">
                        <div className="w-32 shrink-0">
                          <TickGauge
                            value={locale.percentage}
                            ticks={28}
                            height={12}
                            showPointer={false}
                            label={`${locale.name}: ${formatPercent(locale.total > 0 ? locale.percentage : null)}`}
                          />
                        </div>
                        <span className="font-mono text-xs font-semibold text-[#141416] tabular-nums">
                          {formatPercent(locale.total > 0 ? locale.percentage : null)}
                        </span>
                      </div>
                    </td>

                    <td className="px-3 py-3.5 text-right font-mono text-xs font-medium text-[#1B7A43] tabular-nums">
                      {locale.translated}
                    </td>

                    <td className="px-3 py-3.5 text-right font-mono text-xs font-medium text-[#9A6300] tabular-nums">
                      {locale.outdated}
                    </td>

                    <td className="px-3 py-3.5 text-right font-mono text-xs text-[#71717A] tabular-nums">
                      {locale.missing}
                    </td>

                    <td className="px-3 py-3.5 text-right">
                      <Badge variant={status.variant}>{status.label}</Badge>
                    </td>

                    <td className="py-3.5 pr-5 pl-4 sm:pr-7">
                      <div className="flex items-center justify-end gap-1.5">
                        {onAutoTranslate && (
                          <AutoTranslateMenu
                            size="xs"
                            missing={locale.missing}
                            outdated={locale.outdated}
                            onSelect={(mode) => onAutoTranslate(locale.id, mode)}
                          />
                        )}
                        <Link
                          href={editorHref}
                          className={buttonClasses({ variant: "secondary", size: "xs" })}
                        >
                          <span>Übersetzen</span>
                          <ArrowUpRightIcon className="h-3 w-3 text-[#71717A]" />
                        </Link>
                        {isAdmin && (
                          <Button
                            variant="ghost"
                            size="xs"
                            aria-label={`Sprache ${locale.code} entfernen`}
                            title="Sprache entfernen"
                            onClick={() => setLocaleToRemove(locale)}
                            className="px-1.5 text-[#8E8E98] hover:bg-[#FEF2F2] hover:text-[#B91C1C]"
                          >
                            <TrashIcon className="h-3.5 w-3.5" />
                          </Button>
                        )}
                      </div>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}

      <ConfirmModal
        open={Boolean(localeToRemove)}
        onClose={() => setLocaleToRemove(null)}
        onConfirm={handleConfirmRemove}
        title="Sprache entfernen"
        description={
          localeToRemove
            ? `Alle gespeicherten Übersetzungen für ${localeToRemove.name} (${localeToRemove.code}) werden unwiderruflich gelöscht.`
            : undefined
        }
        confirmLabel="Unwiderruflich entfernen"
        pendingLabel="Entferne …"
        pending={pendingRemove}
      />
    </section>
  );
}
