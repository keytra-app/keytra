"use client";

import { useState } from "react";
import { CopyButton } from "@/components/ui/copy-button";
import { BoltIcon, GitBranchIcon, TerminalIcon } from "@/components/ui/icons";

type SnippetTab = "react" | "github-action" | "curl";

const TABS = [
  { key: "react", label: "@keytra/react", Icon: BoltIcon },
  { key: "github-action", label: "GitHub Action", Icon: GitBranchIcon },
  { key: "curl", label: "curl", Icon: TerminalIcon },
] as const;

export function CodeBlock({
  title,
  subtitle,
  code,
}: {
  title: string;
  subtitle?: string;
  code: string;
}) {
  return (
    <div className="overflow-hidden rounded-xl border border-[#E8E8EC] bg-white">
      <div className="flex items-center justify-between gap-3 border-b border-[#ECECF0] bg-[#FAFAFC] px-4 py-2.5">
        <div className="min-w-0">
          <p className="truncate text-xs font-medium text-[#141416]">{title}</p>
          {subtitle && <p className="truncate font-mono text-[11px] text-[#8E8E98]">{subtitle}</p>}
        </div>
        <CopyButton value={code} toastMessage={`${title} kopiert.`} />
      </div>
      <pre className="overflow-x-auto bg-[#F8F8FA] p-4 font-mono text-[11.5px] leading-relaxed text-[#141416]">
        <code>{code}</code>
      </pre>
    </div>
  );
}

/** Ready-to-paste @keytra/react setup, GitHub Action workflows (keytra-app/keytra-action@1) and curl. */
export function CiSnippets({
  appUrl,
  projectSlug,
  sourceLocale,
  exampleTargetLocale,
}: {
  appUrl: string;
  projectSlug: string;
  sourceLocale: string;
  exampleTargetLocale: string;
}) {
  const [activeTab, setActiveTab] = useState<SnippetTab>("react");

  const pushUrl = `${appUrl}/api/v1/projects/${projectSlug}/push`;
  const pullUrl = `${appUrl}/api/v1/projects/${projectSlug}/pull/${exampleTargetLocale}`;
  const statusUrl = `${appUrl}/api/v1/projects/${projectSlug}/status`;

  const reactConfig = `// keytra.config.ts
import { defineConfig } from "@keytra/react/config";

export default defineConfig({
  url: "${appUrl}",
  project: "${projectSlug}",
  // The API key is read from KEYTRA_API_KEY (e.g. in .env.local). Do not commit it.
  sourceLocale: "${sourceLocale}",
  paths: {
    source: "locales/{locale}.json",
    output: "locales/{locale}.json",
  },
  types: "keytra.d.ts",
});`;

  const reactCli = `pnpm add @keytra/react
echo "KEYTRA_API_KEY=ktr_…" >> .env.local

pnpm keytra push     # upload locales/${sourceLocale}.json
pnpm keytra pull     # download translations + keytra.d.ts
pnpm keytra status   # progress per locale (--fail-on-incomplete for CI)`;

  const reactUsage = `"use client";

import { KeytraProvider, useT } from "@keytra/react";
import source from "./locales/${sourceLocale}.json";
import messages from "./locales/${exampleTargetLocale}.json";

export function App() {
  return (
    <KeytraProvider locale="${exampleTargetLocale}" messages={messages} fallbackMessages={source}>
      <Greeting />
    </KeytraProvider>
  );
}

function Greeting() {
  const t = useT();
  return <h1>{t("home.title")}</h1>;
}`;

  const githubPushYaml = `name: Keytra Push

on:
  push:
    branches: [main]
    paths: ['locales/${sourceLocale}.json']
  workflow_dispatch:

permissions:
  contents: read

concurrency: keytra-push

jobs:
  push:
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@v7

      - uses: keytra-app/keytra-action@1
        with:
          url: \${{ vars.KEYTRA_URL }}
          api-key: \${{ secrets.KEYTRA_API_KEY }}
          project: ${projectSlug}
          mode: push
          source-path: locales/${sourceLocale}.json`;

  const githubPullPrYaml = `name: Keytra Pull PR

on:
  schedule:
    - cron: '0 6 * * 1-5'
  workflow_dispatch:

permissions:
  contents: write
  pull-requests: write

concurrency: keytra-pull

jobs:
  pull:
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@v7

      - id: keytra
        uses: keytra-app/keytra-action@1
        with:
          url: \${{ vars.KEYTRA_URL }}
          api-key: \${{ secrets.KEYTRA_API_KEY }}
          project: ${projectSlug}
          mode: pull
          path-template: locales/{locale}.json

      - uses: peter-evans/create-pull-request@v7
        with:
          branch: keytra/translations
          add-paths: locales
          commit-message: 'chore(i18n): update translations'
          title: 'chore(i18n): update translations'
          body: |
            Translations pulled from Keytra.

            Changed files: \${{ steps.keytra.outputs.changed-files || 'none' }}`;

  const curlPushSnippet = `curl -fsSL -X POST "${pushUrl}" \\
  -H "Authorization: Bearer $KEYTRA_API_KEY" \\
  -H "Content-Type: application/json" \\
  --data-binary @locales/${sourceLocale}.json`;

  const curlPullSnippet = `curl -fsSL "${pullUrl}" \\
  -H "Authorization: Bearer $KEYTRA_API_KEY" \\
  -o locales/${exampleTargetLocale}.json`;

  const curlStatusSnippet = `curl -fsSL "${statusUrl}" \\
  -H "Authorization: Bearer $KEYTRA_API_KEY"`;

  return (
    <div className="space-y-4 border-t border-[#ECECF0] pt-6">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div className="space-y-0.5">
          <h3 className="text-sm font-semibold text-[#141416]">CI/CD-Snippets</h3>
          <p className="text-xs text-[#71717A]">
            Sofort einsatzbereit für{" "}
            <span className="font-mono font-medium text-[#141416]">{projectSlug}</span> ·{" "}
            <span className="font-mono text-[#52525B]">{appUrl}</span>
          </p>
        </div>

        <div
          role="tablist"
          aria-label="CI/CD-Format"
          className="inline-flex rounded-lg border border-[#E4E4EA] bg-[#F4F4F6] p-0.5"
        >
          {TABS.map(({ key, label, Icon }) => (
            <button
              key={key}
              type="button"
              role="tab"
              aria-selected={activeTab === key}
              onClick={() => setActiveTab(key)}
              className={`inline-flex items-center gap-1.5 rounded-md px-2.5 py-1 text-xs font-medium transition-colors cursor-pointer ${
                activeTab === key
                  ? "bg-white text-[#141416] shadow-[0_1px_2px_rgba(20,20,22,0.06)]"
                  : "text-[#71717A] hover:text-[#141416]"
              }`}
            >
              <Icon className="h-3.5 w-3.5" />
              <span>{label}</span>
            </button>
          ))}
        </div>
      </div>

      {activeTab === "react" ? (
        <div className="space-y-3">
          <CodeBlock title="Konfiguration" subtitle="keytra.config.ts" code={reactConfig} />
          <CodeBlock title="Installieren & synchronisieren" subtitle="CLI" code={reactCli} />
          <CodeBlock title="In React verwenden" subtitle="app.tsx" code={reactUsage} />
        </div>
      ) : activeTab === "github-action" ? (
        <div className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-[#E8E8EC] bg-[#FAFAFC] px-4 py-2.5 text-xs text-[#52525B]">
            <span>
              Setze <code className="font-mono font-medium text-[#141416]">KEYTRA_URL</code>{" "}
              (Repository Variable) auf <code className="font-mono text-[#141416]">{appUrl}</code>{" "}
              und <code className="font-mono font-medium text-[#141416]">KEYTRA_API_KEY</code> als
              Repository Secret.
            </span>
            <CopyButton value={appUrl} label="URL kopieren" toastMessage="KEYTRA_URL kopiert." />
          </div>

          <CodeBlock
            title="Source-Keys pushen"
            subtitle=".github/workflows/keytra-push.yml · keytra-app/keytra-action@1"
            code={githubPushYaml}
          />
          <CodeBlock
            title="Übersetzungen pullen & PR öffnen"
            subtitle=".github/workflows/keytra-pull.yml · keytra-app/keytra-action@1"
            code={githubPullPrYaml}
          />
        </div>
      ) : (
        <div className="space-y-3">
          <CodeBlock
            title={`Source-Keys pushen (${sourceLocale})`}
            subtitle={`POST ${pushUrl}`}
            code={curlPushSnippet}
          />
          <CodeBlock
            title={`Übersetzungen pullen (${exampleTargetLocale})`}
            subtitle={`GET ${pullUrl}`}
            code={curlPullSnippet}
          />
          <CodeBlock
            title="Status abfragen"
            subtitle={`GET ${statusUrl}`}
            code={curlStatusSnippet}
          />
        </div>
      )}
    </div>
  );
}
