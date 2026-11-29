"use client";

import { useId, useState } from "react";
import { Button, buttonClasses } from "@/components/ui/button";
import { DownloadIcon } from "@/components/ui/icons";
import { FieldLabel, Select } from "@/components/ui/input";
import { Modal } from "@/components/ui/modal";
import type { LocaleProgress } from "@/lib/projects/progress";

type Props = {
  projectSlug: string;
  sourceLocale: string;
  locales: LocaleProgress[];
  namespaces: string[];
};

export function ExportModal({
  open,
  onClose,
  ...props
}: Props & {
  open: boolean;
  onClose: () => void;
}) {
  return (
    <Modal
      open={open}
      onClose={onClose}
      title="Exportieren"
      description="Übersetzungen als JSON oder ZIP herunterladen."
    >
      <ExportForm {...props} />
    </Modal>
  );
}

export function ExportModalButton(props: Props) {
  const [open, setOpen] = useState(false);
  return (
    <>
      <Button variant="secondary" size="sm" onClick={() => setOpen(true)}>
        <DownloadIcon className="h-3.5 w-3.5 text-[#52525B]" />
        <span>Exportieren</span>
      </Button>
      <ExportModal open={open} onClose={() => setOpen(false)} {...props} />
    </>
  );
}

function ExportForm({ projectSlug, sourceLocale, locales, namespaces }: Props) {
  const [format, setFormat] = useState("nested");
  const [fallback, setFallback] = useState("source");
  const [namespace, setNamespace] = useState(
    namespaces.includes("default") ? "default" : (namespaces[0] ?? "default"),
  );

  const href = (params: Record<string, string>) =>
    `/api/projects/${projectSlug}/export?${new URLSearchParams({ ...params, format, fallback })}`;

  const languages = [
    { code: sourceLocale, name: "Ausgangssprache" },
    ...locales.map(({ code, name }) => ({ code, name })),
  ];

  return (
    <div className="space-y-4">
      <div className="grid grid-cols-2 gap-3">
        <Segmented
          legend="Format"
          value={format}
          onChange={setFormat}
          options={[
            { value: "nested", label: "Verschachtelt" },
            { value: "flat", label: "Flach" },
          ]}
        />
        <Segmented
          legend="Fallback"
          value={fallback}
          onChange={setFallback}
          options={[
            { value: "source", label: "Quelltext" },
            { value: "empty", label: "Leer" },
          ]}
        />
      </div>

      <div className="space-y-1.5">
        <FieldLabel htmlFor="export-namespace" hint="Für Einzel-Downloads">
          Namespace
        </FieldLabel>
        <Select
          id="export-namespace"
          mono
          value={namespace}
          onChange={(e) => setNamespace(e.target.value)}
        >
          {(namespaces.length ? namespaces : ["default"]).map((ns) => (
            <option key={ns} value={ns}>
              {ns}
            </option>
          ))}
        </Select>
      </div>

      <ul className="max-h-56 divide-y divide-[#ECECF0] overflow-y-auto rounded-xl border border-[#E8E8EC] bg-[#FAFAFC]">
        {languages.map((l) => (
          <li
            key={l.code}
            className="flex items-center justify-between gap-3 px-3.5 py-2.5 text-xs"
          >
            <span className="min-w-0 truncate text-[#52525B]">
              <span className="mr-2 rounded bg-[#ECECF0] px-1.5 py-0.5 font-mono text-[11px] font-medium text-[#141416]">
                {l.code}
              </span>
              {l.name}
            </span>
            <a
              href={href({ locale: l.code, namespace })}
              download
              aria-label={`${l.code} als JSON laden`}
              className={buttonClasses({ size: "xs" })}
            >
              <DownloadIcon className="h-3.5 w-3.5" />
              <span className="font-mono">.json</span>
            </a>
          </li>
        ))}
      </ul>

      <div className="flex justify-end border-t border-[#ECECF0] pt-4">
        <a href={href({ all: "true" })} download className={buttonClasses({ variant: "primary" })}>
          <DownloadIcon className="h-3.5 w-3.5" />
          <span>Alle als .zip laden</span>
        </a>
      </div>
    </div>
  );
}

/** Radio group styled as a segmented control; native radios keep arrow-key support. */
function Segmented({
  legend,
  value,
  onChange,
  options,
}: {
  legend: string;
  value: string;
  onChange: (value: string) => void;
  options: { value: string; label: string }[];
}) {
  const name = useId();

  return (
    <fieldset className="space-y-1.5">
      <legend className="mb-1.5 text-xs font-medium text-[#52525B]">{legend}</legend>
      <div className="flex gap-0.5 rounded-lg bg-[#F0F0F4] p-0.5">
        {options.map((option) => (
          <label
            key={option.value}
            className="flex-1 cursor-pointer rounded-md py-1.5 text-center text-xs font-medium text-[#71717A] transition-colors hover:text-[#141416] has-checked:bg-white has-checked:text-[#141416] has-checked:shadow-[0_1px_2px_rgba(20,20,22,0.1)] has-focus-visible:ring-2 has-focus-visible:ring-[#141416]/20"
          >
            <input
              type="radio"
              name={name}
              value={option.value}
              checked={value === option.value}
              onChange={() => onChange(option.value)}
              className="sr-only"
            />
            {option.label}
          </label>
        ))}
      </div>
    </fieldset>
  );
}
