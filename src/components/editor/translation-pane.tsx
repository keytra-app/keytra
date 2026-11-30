"use client";

import Link from "next/link";
import { type RefObject, useEffect, useState } from "react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { CopyButton } from "@/components/ui/copy-button";
import {
  ArrowLeftIcon,
  ClockIcon,
  CornerDownLeftIcon,
  EditIcon,
  SparklesIcon,
  SpinnerIcon,
  TrashIcon,
} from "@/components/ui/icons";
import type {
  EditorKeyItem,
  EditorLocaleOption,
  EditorTranslation,
  EditorTranslationStatus,
} from "@/lib/editor/queries";
import { formatDateTime, formatRelativeTime } from "@/lib/format";
import { extractPlaceholders, getMissingPlaceholders } from "@/lib/i18n/placeholders";
import { InlineDescription } from "./inline-description";
import { getKeyStatus } from "./key-status";
import { MissingPlaceholderWarning, PlaceholderChips } from "./placeholder-hints";
import { ReferenceLanguages } from "./reference-languages";

const STATUS_BADGE = {
  translated: <Badge variant="translated">Translated</Badge>,
  outdated: <Badge variant="outdated">Outdated</Badge>,
  untranslated: <Badge variant="untranslated">Missing</Badge>,
} satisfies Record<EditorTranslationStatus, React.ReactNode>;

export function TranslationPane({
  projectId,
  sourceLocale,
  activeLocale,
  item,
  value,
  isDirty,
  isAdmin,
  textareaRef,
  onChangeValue,
  onDiscardDraft,
  onSave,
  onAutoTranslate,
  translating,
  translatingThis,
  onDescriptionSaved,
  onOpenEditKey,
  onOpenDeleteKey,
  historyCount,
  onOpenHistory,
  onBackToListMobile,
  onInlineEditingChange,
}: {
  projectId: string;
  sourceLocale: string;
  activeLocale: EditorLocaleOption;
  item: EditorKeyItem;
  value: string;
  isDirty: boolean;
  isAdmin: boolean;
  textareaRef: RefObject<HTMLTextAreaElement | null>;
  onChangeValue: (next: string) => void;
  onDiscardDraft: () => void;
  onSave: () => void;
  /** Omitted without a configured provider. */
  onAutoTranslate?: () => void;
  /** Any request is running. */
  translating: boolean;
  /** The running request belongs to this key. */
  translatingThis: boolean;
  onDescriptionSaved: (keyId: string, description: string | null) => void;
  onOpenEditKey: (item: EditorKeyItem) => void;
  onOpenDeleteKey: (item: EditorKeyItem) => void;
  historyCount: number;
  onOpenHistory: () => void;
  onBackToListMobile: () => void;
  onInlineEditingChange: (editing: boolean) => void;
}) {
  const status = getKeyStatus(item);
  const placeholders = extractPlaceholders(item.sourceValue);
  const missingPlaceholders = getMissingPlaceholders(item.sourceValue, value);
  const showMissingWarning =
    missingPlaceholders.length > 0 && (value.length > 0 || item.translation !== null);

  const isEmptyForbidden = value.trim() === "" && item.sourceValue.trim() !== "";
  const canSave =
    !isEmptyForbidden &&
    (isDirty || status !== "translated" || Boolean(item.translation?.isMachineTranslated));

  function insertPlaceholder(token: string) {
    const el = textareaRef.current;
    if (!el) {
      onChangeValue(`${value}${token}`);
      return;
    }

    const start = el.selectionStart ?? value.length;
    const end = el.selectionEnd ?? value.length;
    const nextCursor = start + token.length;
    onChangeValue(value.slice(0, start) + token + value.slice(end));
    requestAnimationFrame(() => {
      el.focus();
      el.setSelectionRange(nextCursor, nextCursor);
    });
  }

  return (
    <div className="flex h-full min-h-0 flex-col overflow-y-auto bg-[#FAFAFC]">
      {/* Mobile back bar */}
      <div className="flex items-center border-b border-[#ECECF0] bg-white px-4 py-2.5 md:hidden">
        <button
          type="button"
          onClick={onBackToListMobile}
          className="inline-flex cursor-pointer items-center gap-1.5 text-xs font-medium text-[#52525B] transition-colors hover:text-[#141416]"
        >
          <ArrowLeftIcon className="h-3.5 w-3.5" />
          <span>Back to key list</span>
        </button>
      </div>

      <div className="mx-auto flex w-full max-w-3xl flex-1 flex-col gap-5 px-5 py-6 sm:px-8">
        {/* Header Row: Monospace key path + Copy + Namespace + Status + Admin actions */}
        <KeyHeader
          item={item}
          status={status}
          isDirty={isDirty}
          isAdmin={isAdmin}
          onEdit={() => onOpenEditKey(item)}
          onDelete={() => onOpenDeleteKey(item)}
          historyCount={historyCount}
          onHistory={onOpenHistory}
        />

        {/* Source Card (white, 1px solid #E8E8EC, rounded-xl) with optional inline description */}
        <section className="overflow-hidden rounded-xl border border-[#E8E8EC] bg-white shadow-[0_1px_2px_rgba(20,20,22,0.02)]">
          <div className="flex items-center justify-between gap-2 border-b border-[#F0F0F4] px-4 py-2.5">
            <span className="text-[11px] font-medium tracking-[0.04em] text-[#8E8E98] uppercase">
              Source (<span className="font-mono normal-case">{sourceLocale}</span>)
            </span>
            <CopyButton
              value={item.sourceValue}
              label="Copy"
              copiedLabel="Copied"
              toastMessage="Source text copied."
              variant="ghost"
              size="xs"
              className="h-6 px-2 text-[11px] text-[#71717A] hover:text-[#141416]"
            />
          </div>

          <div className="px-4 py-3.5">
            {item.sourceValue ? (
              <p className="text-[15px] leading-relaxed break-words whitespace-pre-wrap text-[#141416] select-text">
                {item.sourceValue}
              </p>
            ) : (
              <p className="text-xs text-[#A1A1AA] italic">(Empty source text)</p>
            )}
          </div>

          <InlineDescription
            key={item.id}
            projectId={projectId}
            item={item}
            isAdmin={isAdmin}
            onDescriptionSaved={onDescriptionSaved}
            onEditingChange={onInlineEditingChange}
          />
        </section>

        {/* Target Translation Input */}
        <section className="space-y-2.5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <label
                htmlFor="translation-target-input"
                className="text-[11px] font-medium tracking-[0.04em] text-[#8E8E98] uppercase"
              >
                Target (<span className="font-mono normal-case">{activeLocale.code}</span>)
              </label>
              <span className="text-xs text-[#71717A]">{activeLocale.name}</span>
            </div>
            <div className="flex items-center gap-3">
              <span className="font-mono text-[11px] text-[#8E8E98] tabular-nums">
                {value.length} characters
              </span>
              {onAutoTranslate && (
                <Button
                  variant="secondary"
                  size="xs"
                  onClick={onAutoTranslate}
                  disabled={translating || !item.sourceValue.trim()}
                  title="Insert suggestion as draft (⌘⇧T / Ctrl+Shift+T)"
                  aria-keyshortcuts="Meta+Shift+T Control+Shift+T"
                >
                  {translatingThis ? (
                    <SpinnerIcon className="h-3.5 w-3.5" />
                  ) : (
                    <SparklesIcon className="h-3.5 w-3.5" />
                  )}
                  <span>Auto-translate</span>
                  <kbd className="hidden rounded border border-[#E8E8EC] bg-[#F4F4F6] px-1 py-0.5 font-mono text-[10px] leading-none text-[#8E8E98] sm:inline">
                    ⌘⇧T
                  </kbd>
                </Button>
              )}
              {!onAutoTranslate && isAdmin && (
                <Link
                  href="/settings/translation"
                  className="inline-flex items-center gap-1 text-xs font-medium text-[#52525B] transition-colors hover:text-[#141416]"
                >
                  <SparklesIcon className="h-3.5 w-3.5" />
                  <span>Set up AI provider</span>
                </Link>
              )}
            </div>
          </div>

          {item.suggestion !== null && status !== "translated" && value !== item.suggestion && (
            <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-[#CFE0FB] bg-[#F3F8FE] px-3.5 py-2.5">
              <p className="min-w-0 text-xs text-[#52525B]">
                <span className="font-medium text-[#1D63D6]">
                  Same source text already translated:
                </span>{" "}
                <span className="break-words text-[#141416]">{item.suggestion}</span>
              </p>
              <Button variant="secondary" size="xs" onClick={() => onChangeValue(item.suggestion!)}>
                Use
              </Button>
            </div>
          )}

          <PlaceholderChips
            placeholders={placeholders}
            missing={new Set(missingPlaceholders)}
            onInsert={insertPlaceholder}
          />

          {/* Generous white composer box with crisp black focus border */}
          <div className="overflow-hidden rounded-xl border border-[#E4E4EA] bg-white shadow-[0_1px_2px_rgba(20,20,22,0.02)] transition-[border-color,box-shadow] focus-within:border-[#141416] focus-within:ring-2 focus-within:ring-[#141416]/8">
            <textarea
              id="translation-target-input"
              ref={textareaRef}
              rows={5}
              value={value}
              onChange={(e) => onChangeValue(e.target.value)}
              placeholder={`Enter translation for ${activeLocale.name} (${activeLocale.code})…`}
              className="block min-h-36 w-full resize-y bg-transparent px-4 pt-3.5 pb-2.5 text-[15px] leading-relaxed text-[#141416] outline-none placeholder:text-[#A1A1AA]"
            />

            <div className="flex flex-wrap items-center justify-between gap-3 border-t border-[#F0F0F4] bg-white px-3.5 py-2.5">
              <LastEdited translation={item.translation} />
              <div className="flex shrink-0 items-center gap-2">
                {isDirty && (
                  <Button variant="ghost" size="sm" onClick={onDiscardDraft}>
                    Discard
                  </Button>
                )}
                <Button variant="primary" size="sm" onClick={onSave} disabled={!canSave}>
                  <CornerDownLeftIcon className="h-3.5 w-3.5" />
                  <span>Save &amp; next</span>
                  <kbd className="ml-0.5 hidden rounded bg-white/15 px-1.5 py-0.5 font-mono text-[10px] leading-none text-white/90 sm:inline">
                    ⌘↵
                  </kbd>
                </Button>
              </div>
            </div>
          </div>

          {showMissingWarning && (
            <MissingPlaceholderWarning missing={missingPlaceholders} onInsert={insertPlaceholder} />
          )}
        </section>

        {/* Collapsible Reference Languages Peek */}
        <ReferenceLanguages references={item.references} />
      </div>
    </div>
  );
}

function KeyHeader({
  item,
  status,
  isDirty,
  isAdmin,
  onEdit,
  onDelete,
  historyCount,
  onHistory,
}: {
  item: EditorKeyItem;
  status: EditorTranslationStatus;
  isDirty: boolean;
  isAdmin: boolean;
  onEdit: () => void;
  onDelete: () => void;
  historyCount: number;
  onHistory: () => void;
}) {
  return (
    <div className="flex flex-wrap items-start justify-between gap-3">
      <div className="min-w-0 flex-1 space-y-2">
        <div className="flex flex-wrap items-center gap-1.5">
          <code className="font-mono text-[15px] font-semibold tracking-tight break-all text-[#141416]">
            {item.key}
          </code>
          <CopyButton
            value={item.key}
            label="Copy"
            copiedLabel="Copied"
            toastMessage="Key copied."
            variant="ghost"
            size="xs"
            className="h-6 px-1.5 text-[11px] text-[#8E8E98] hover:text-[#141416]"
          />
        </div>

        <div className="flex flex-wrap items-center gap-1.5">
          <Badge variant="neutral" mono>
            {item.namespace}
          </Badge>
          {STATUS_BADGE[status]}
          {item.translation?.isMachineTranslated && (
            <span
              title="Machine translated, not yet saved by a person"
              className="rounded bg-[#EEF2F8] px-1.5 py-0.5 text-[10px] leading-none font-semibold text-[#4A6089]"
            >
              AI
            </span>
          )}
          {isDirty && (
            <span className="text-[11px] font-medium text-[#8E8E98]">· Unsaved changes</span>
          )}
        </div>
      </div>

      <div className="flex shrink-0 items-center gap-1">
        <Button
          variant="ghost"
          size="xs"
          onClick={onHistory}
          title="Show earlier versions of this key"
          className="text-[#71717A] hover:text-[#141416]"
        >
          <ClockIcon className="h-3.5 w-3.5" />
          <span>History</span>
          {historyCount > 0 && (
            <span className="rounded bg-[#F0F0F4] px-1 py-0.5 text-[10px] leading-none font-medium text-[#52525B] tabular-nums">
              {historyCount}
            </span>
          )}
        </Button>
        {isAdmin && (
          <>
            <Button
              variant="ghost"
              size="xs"
              onClick={onEdit}
              title="Edit source text or description"
              className="text-[#71717A] hover:text-[#141416]"
            >
              <EditIcon className="h-3.5 w-3.5" />
              <span>Edit</span>
            </Button>
            <Button
              variant="ghost"
              size="xs"
              aria-label="Delete key"
              title="Delete key"
              onClick={onDelete}
              className="px-1.5 text-[#8E8E98] hover:bg-[#FEF2F2] hover:text-[#B91C1C]"
            >
              <TrashIcon className="h-3.5 w-3.5" />
            </Button>
          </>
        )}
      </div>
    </div>
  );
}

function LastEdited({ translation }: { translation: EditorTranslation | null }) {
  const [nowMs, setNowMs] = useState(() => Date.now());

  useEffect(() => {
    const id = window.setInterval(() => setNowMs(Date.now()), 30_000);
    return () => window.clearInterval(id);
  }, []);

  if (!translation) {
    return <div className="min-w-0 text-[11px] text-[#8E8E98]">Not translated yet</div>;
  }

  return (
    <div className="min-w-0 text-[11px] text-[#8E8E98]">
      Last updated by{" "}
      <span className="font-medium text-[#52525B]">{translation.updatedByName ?? "Import"}</span> ·{" "}
      <time
        dateTime={translation.updatedAt}
        title={formatDateTime(translation.updatedAt)}
        suppressHydrationWarning
      >
        {formatRelativeTime(translation.updatedAt, nowMs)}
      </time>
    </div>
  );
}
