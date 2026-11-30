# Keytra

Minimalist, self-hosted, open-source localization platform. An alternative to Crowdin and Weblate: JSON-first, zero SMTP, BYOK AI and DeepL translation, one Docker stack.

[![License: MIT](https://img.shields.io/badge/license-MIT-blue.svg)](LICENSE)
[![Version](https://img.shields.io/badge/dynamic/json?url=https%3A%2F%2Fraw.githubusercontent.com%2Fkeytra-app%2Fkeytra%2Fmaster%2Fpackage.json&query=%24.version&label=version&color=141416)](https://github.com/keytra-app/keytra/releases)
[![GHCR](https://img.shields.io/badge/ghcr.io-keytra--app%2Fkeytra-2496ED?logo=docker&logoColor=white)](https://github.com/keytra-app/keytra/pkgs/container/keytra)
[![CI](https://github.com/keytra-app/keytra/actions/workflows/ci.yml/badge.svg?branch=master)](https://github.com/keytra-app/keytra/actions/workflows/ci.yml)

<!-- ![Keytra Editor](docs/screenshot.png) -->

## Key features

- **Keyboard-driven UI:** clean light interface; search, save and move between keys without the mouse.
- **JSON-first:** import, export, push and pull nested or flat JSON. Namespaces, placeholder checks (`{name}`, `{{name}}`, `%s`, `$1`, …), and translations marked `outdated` when the source text changes.
- **Zero-SMTP auth:** first admin via `/setup`, everyone else via single-use invite links (valid for 7 days). Forgotten passwords: admins create a single-use reset link (valid for 24 hours). Everyone can change name and password under **Profile**. Login is rate-limited (10 failures per email and IP, 50 per email, per 15 minutes). Roles `admin` and `translator`, per-project translator access.
- **BYOK machine translation:** OpenAI-compatible APIs (OpenAI, OpenRouter, Ollama, …), Anthropic, Gemini and DeepL. Per key, per selection, per locale, or straight from CI on push. Unreviewed machine output has its own editor filter. Provider keys are stored AES-256-GCM-encrypted and never sent back to the browser.
- **Reuse:** if the same source text is already translated in another key, the editor offers it with one click.
- **Webhook:** optional per-project URL that gets a `POST` at most every 5 minutes after translations change, e.g. to start a CI pull.
- **Update checker:** admins see the running version and a hint when a newer release exists. Opt out with `DISABLE_UPDATE_CHECK=true`.
- **Ecosystem:** [`@keytra/react`](https://github.com/keytra-app/keytra-react) SDK and CLI, [`keytra-app/keytra-action@1`](https://github.com/keytra-app/keytra-action) for GitHub Actions, and a REST API.

Editor shortcuts (`Ctrl` instead of `⌘` on Windows and Linux):

| Shortcut | Action |
|---|---|
| `⌘K` | Focus key search |
| `⌘↵` | Save and jump to the next open key |
| `Alt+↑` / `Alt+↓` | Previous / next key |
| `⌘⇧T` | Machine-translate the current key (needs a configured provider) |
| `/` | Quick actions (outside input fields) |

## Quickstart (Docker Compose)

No clone needed. Save this as `docker-compose.yml`:

```yaml
name: keytra-prod

services:
  keytra:
    image: ghcr.io/keytra-app/keytra:latest
    restart: unless-stopped
    ports:
      - "3000:3000"
    environment:
      DATABASE_URL: ${DATABASE_URL:-postgres://keytra:${POSTGRES_PASSWORD:-keytra}@postgres:5432/keytra}
      # Master key for stored provider API keys (min. 16 chars). Without it, BYOK keys can't be saved.
      AUTH_SECRET: ${AUTH_SECRET:-}
      ENCRYPTION_KEY: ${ENCRYPTION_KEY:-}
      APP_URL: ${APP_URL:-http://localhost:3000}
      ADMIN_EMAIL: ${ADMIN_EMAIL:-}
      ADMIN_PASSWORD: ${ADMIN_PASSWORD:-}
      ADMIN_NAME: ${ADMIN_NAME:-}
      DISABLE_UPDATE_CHECK: ${DISABLE_UPDATE_CHECK:-}
    depends_on:
      postgres:
        condition: service_healthy
    healthcheck:
      test: ["CMD", "wget", "-q", "-O", "/dev/null", "http://127.0.0.1:3000/api/health"]
      interval: 10s
      timeout: 6s
      retries: 3
      start_period: 30s

  postgres:
    image: postgres:16-alpine
    restart: unless-stopped
    environment:
      POSTGRES_USER: keytra
      # Only applied when the volume is first created. Use URL-safe characters.
      POSTGRES_PASSWORD: ${POSTGRES_PASSWORD:-keytra}
      POSTGRES_DB: keytra
    volumes:
      - keytra_pg_data:/var/lib/postgresql/data
    healthcheck:
      # -h forces TCP: the temporary server during first-time init only listens on the socket.
      test: ["CMD-SHELL", "pg_isready -h 127.0.0.1 -U keytra -d keytra"]
      interval: 5s
      timeout: 5s
      retries: 20

volumes:
  keytra_pg_data:
```

Create a `.env` with a database password and a secret, then start the stack:

```bash
echo "POSTGRES_PASSWORD=$(openssl rand -hex 24)" >> .env
```

```bash
echo "AUTH_SECRET=$(openssl rand -base64 32)" >> .env
```

```bash
docker compose up -d
```

Open <http://localhost:3000/setup> and create the first admin. Migrations run on every start.

> [!WARNING]
> Until a user exists, anyone who can reach `/setup` can become admin. Finish the setup (or set `ADMIN_EMAIL` and `ADMIN_PASSWORD`) before exposing the instance. On the internet, run Keytra behind an HTTPS reverse proxy and set `APP_URL` to the `https://` URL.

Update:

```bash
docker compose pull && docker compose up -d
```

### Image tags

| Tag | Follows |
|---|---|
| `ghcr.io/keytra-app/keytra:1.0.0` | Exactly this release (reproducible) |
| `ghcr.io/keytra-app/keytra:1.0` | Latest `1.0.x` patch |
| `ghcr.io/keytra-app/keytra:1` | Latest `1.x.y` release |
| `ghcr.io/keytra-app/keytra:latest` | Latest stable release |
| `ghcr.io/keytra-app/keytra:edge` | `master` branch (unstable) |

All tags use plain SemVer without a `v` prefix.

## Deploy on Coolify

1. Create a **Docker Compose** resource and paste the file below. Coolify generates the URL (`SERVICE_URL_KEYTRA_3000`), the secret (`SERVICE_BASE64_AUTH`) and the database password.
2. Deploy, then open `/setup` on the generated URL and create the admin.
3. To update, click **Redeploy** (`:1` pulls the latest `1.x.y`) or change the tag.

```yaml
services:
  keytra:
    image: ghcr.io/keytra-app/keytra:1
    environment:
      - SERVICE_URL_KEYTRA_3000
      - APP_URL=${SERVICE_URL_KEYTRA}
      - DATABASE_URL=postgres://keytra:${SERVICE_PASSWORD_POSTGRES}@postgres:5432/keytra
      - AUTH_SECRET=${SERVICE_BASE64_AUTH}
      - DISABLE_UPDATE_CHECK=${DISABLE_UPDATE_CHECK:-}
    depends_on:
      postgres:
        condition: service_healthy
    healthcheck:
      test: ["CMD", "wget", "-q", "-O", "/dev/null", "http://127.0.0.1:3000/api/health"]
      interval: 10s
      timeout: 6s
      retries: 3
      start_period: 30s

  postgres:
    image: postgres:16-alpine
    environment:
      - POSTGRES_USER=keytra
      - POSTGRES_PASSWORD=${SERVICE_PASSWORD_POSTGRES}
      - POSTGRES_DB=keytra
    volumes:
      - keytra_pg_data:/var/lib/postgresql/data
    healthcheck:
      test: ["CMD-SHELL", "pg_isready -h 127.0.0.1 -U keytra -d keytra"]
      interval: 5s
      timeout: 5s
      retries: 20

volumes:
  keytra_pg_data:
```

## Configuration

Put variables in a `.env` file next to `docker-compose.yml`. For local development, copy [`.env.example`](.env.example) to `.env.local`.

| Variable | Required | Default | Description |
|---|---|---|---|
| `DATABASE_URL` | Yes (preset in Compose) | `postgres://keytra:${POSTGRES_PASSWORD}@postgres:5432/keytra` | PostgreSQL connection string. Override it only for an external database. |
| `AUTH_SECRET` | Recommended | unset | Master secret (min. 16 chars) that encrypts stored provider API keys unless `ENCRYPTION_KEY` is set. Without either, provider keys can't be saved. Generate with `openssl rand -base64 32`. |
| `ENCRYPTION_KEY` | No | falls back to `AUTH_SECRET` | Dedicated master key for provider API keys (min. 16 chars). Changing it makes stored provider keys undecryptable. |
| `APP_URL` | Recommended | `http://localhost:3000` | Public base URL for invite links and snippets. `https://` enables secure cookies. |
| `ADMIN_EMAIL` | No | unset | With `ADMIN_PASSWORD`, creates the first admin on start while no user exists. |
| `ADMIN_PASSWORD` | No | unset | See `ADMIN_EMAIL`. |
| `ADMIN_NAME` | No | unset | Display name of that admin. |
| `DISABLE_UPDATE_CHECK` | No | unset (check on) | `true` stops asking `api.github.com` for new releases (otherwise at most every 6 hours). |
| `POSTGRES_PASSWORD` | Recommended (Compose) | `keytra` | Password of the bundled database. Applied only when the volume is created. |
| `POSTGRES_DEV_PORT` | No (dev only) | `5432` | Host port of the dev database in `docker-compose.dev.yml`. Keep `DATABASE_URL` in sync. |

Translation-provider API keys are not environment variables. Admins add them in the web UI; they are stored encrypted.

## SDK, CLI & CI/CD

Create an API key in the project's **API & CI/CD** tab. That tab also shows ready-to-copy snippets.

**[`@keytra/react`](https://github.com/keytra-app/keytra-react)**: React SDK, server translator and `keytra` CLI.

```bash
pnpm add @keytra/react
```

```bash
pnpm keytra push && pnpm keytra pull
```

**[`keytra-app/keytra-action@1`](https://github.com/keytra-app/keytra-action)**: GitHub Action for push, pull and status checks.

```yaml
- uses: keytra-app/keytra-action@1
  with:
    url: ${{ vars.KEYTRA_URL }}
    api-key: ${{ secrets.KEYTRA_API_KEY }}
    project: my-app
    mode: push
    source-path: locales/en.json
```

### REST API

Send the key as `Authorization: Bearer ktr_…`.

| Endpoint | Description | Query parameters (first value is the default) |
|---|---|---|
| `POST /api/v1/projects/:slug/push` | Sync source texts from a nested or flat JSON body (max. 10 MB) | `namespace=default`, `prune=false\|true`, `translate=none\|missing` |
| `GET /api/v1/projects/:slug/pull/:locale` | Download translations as JSON. `namespace=*` returns every namespace as `{ "<namespace>": {…} }` | `namespace=default`, `format=nested\|flat`, `fallback=source\|empty` |
| `GET /api/v1/projects/:slug/status` | Progress per target locale | none |
| `GET /api/health` | App and database health (no auth) | none |
| `GET /api/system/version` | Running and latest version (admin session, not API key) | `refresh=1` skips the cache |

> [!WARNING]
> `prune=true` deletes keys of the namespace that are missing in the payload, including their translations.

`translate=missing` fills translations of the namespace that are missing in a target locale with the default provider, after the sync and in the same request (max. 500 per request; the rest stays missing for the next run). The response then has `translated: { translated, failed, limited, error? }`. Without a default provider, `error` says so and nothing is translated. `*` is reserved and can't be used as a namespace name.

Webhook payload: `{ "event": "translations.changed", "project": "<slug>" }`. It is sent at most once per 5 minutes per project, after translations change through the editor, import, push or machine translation (not after source-only pushes).

Errors are JSON `{ "error": "…" }` with status `400` (invalid input), `401` (missing or wrong API key), `404` (unknown locale) or `413` (body over 10 MB).

```bash
curl -fsS -X POST "https://keytra.example.com/api/v1/projects/my-app/push?namespace=common" \
  -H "Authorization: Bearer $KEYTRA_API_KEY" \
  -H "Content-Type: application/json" \
  --data-binary @locales/en.json
```

```bash
curl -fsS "https://keytra.example.com/api/v1/projects/my-app/pull/de?namespace=common" \
  -H "Authorization: Bearer $KEYTRA_API_KEY" \
  -o locales/de.json
```

## Local development

Requirements: Node.js 22.18 or newer, pnpm, Docker.

```bash
cp .env.example .env.local
```

```bash
pnpm install
```

```bash
pnpm db:up
```

```bash
pnpm db:migrate
```

```bash
pnpm db:seed
```

```bash
pnpm dev
```

Seed logins (local only): `admin@keytra.local` / `admin1234`, `translator@keytra.local` / `trans1234`.

| Command | Purpose |
|---|---|
| `pnpm db:up` / `db:down` / `db:reset` | Start, stop or wipe the dev database |
| `pnpm db:generate` | Generate a migration after changing `src/db/schema.ts` |
| `pnpm db:migrate` / `db:push` / `db:studio` | Apply migrations, push the schema, open Drizzle Studio |
| `pnpm lint` / `typecheck` / `test` | ESLint, TypeScript, Vitest |
| `pnpm format` / `format:check` | Prettier |
| `pnpm build` / `start` | Production build and server |

Read [CONTRIBUTING.md](CONTRIBUTING.md) before opening a pull request. Report vulnerabilities as described in [SECURITY.md](SECURITY.md).

---

[@keytra/react](https://github.com/keytra-app/keytra-react) · [keytra-action](https://github.com/keytra-app/keytra-action) · [Discussions](https://github.com/keytra-app/keytra/discussions) · [MIT License](LICENSE)
