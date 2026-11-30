# Keytra

Minimalist, self-hosted, open-source alternative to Crowdin.
Stack: Next.js (App Router, strict TS, Tailwind, `output: "standalone"`), Drizzle ORM, PostgreSQL 16, pnpm.

@AGENTS.md

## Scope (strict MVP)

- No Git sync, no SMTP/email delivery.
- Machine translation only via BYOK providers (`src/lib/translation-providers/`): native `fetch`, no provider SDKs; API keys only AES-GCM-encrypted via `src/lib/crypto.ts`, never decrypted into responses or logs.
- No feature creep: build only what was explicitly requested. Note ideas, don't implement them.
- No new dependencies for things the platform or existing libraries already do.

## UI

- Light-mode first, crisp tactile minimalism: cool-gray app shell (`#F4F4F6`) framing pure white inset content panels (`#FFFFFF`, `1px solid #E8E8EC`, `rounded-2xl`, subtle shadow).
- Monochrome high-contrast accents (`#141416` primary buttons, active checkboxes, floating bulk bars) paired with borderless pastel status pills (translated `#E6F6EC`/`#1B7A43`, untranslated `#E7F1FE`/`#1D63D6`, outdated `#FEF5DC`/`#9A6300`, neutral `#F0F0F4`/`#52525B`).
- Clean geometric sans (`Geist`, `tabular-nums` for KPIs and counts); monospace (`Geist Mono`) for translation keys, slugs, locale codes, API keys, and other codes.
- UI language is English (short, direct product copy). Format dates, numbers and relative times (`4m ago`) with `@/lib/format` (`en-US`). Version numbers never get a `v` prefix.
- App shell: left sidebar plus a top bar inside the inset panel (breadcrumb left, Quick Actions `/` right). Page headers carry tabs and page actions only; the dashboard header has tabs only.
- Avatars: always `<Avatar>` (`src/components/ui/avatar.tsx`: image, else monogram; project colors in `src/lib/avatar-colors.ts`). Uploads go through `<AvatarUploader>` (128 px square, cropped and compressed in the browser) to the avatar routes; the server accepts PNG/WebP only (`src/lib/avatars.ts`).

## Architecture

- Fetch data in Server Components only.
- Mutate through Server Actions or clearly scoped Route Handlers (`src/app/api/...`).
- Revision history: every change to keys or translations calls `recordRevisions` (`src/lib/revisions.ts`) in the same transaction; reads and rollback live in `src/lib/rollback.ts`.
- All DB queries are type-safe through Drizzle (`@/db`); no raw SQL outside migrations (exception: the health check's `SELECT 1`).
- Change the schema only in `src/db/schema.ts`, then run `pnpm db:generate` (SQL lands in `drizzle/`).

## Layout

- `src/app/` routes · `src/db/` schema, client, migrator · `src/lib/{auth,i18n,api,editor,projects,users}/` · `src/components/`

## Commands

- `pnpm db:up` / `db:down` / `db:reset`: dev Postgres (docker-compose.dev.yml)
- `pnpm db:generate` / `db:migrate` / `db:push` / `db:studio`
- `pnpm dev` / `build` / `start` / `test` / `lint` · Typecheck: `pnpm typecheck` (`next typegen` + `tsc --noEmit`)
