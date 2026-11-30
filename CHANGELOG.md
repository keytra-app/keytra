# Changelog

All notable changes to this project are documented in this file.
The format is based on [Keep a Changelog](https://keepachangelog.com/en/1.1.0/), and this project adheres to [Semantic Versioning](https://semver.org/spec/v2.0.0.html).

## [Unreleased]

### Added

- Password reset without SMTP: admins create a single-use reset link (24 hours) per user; using it logs the user out everywhere.
- Profile page to change your own name and password.
- Login rate limit: 10 failed attempts per email and IP, 50 per email, within 15 minutes.
- Project settings: edit name and description, optional webhook URL (debounced `POST` after translation changes).
- `POST /push?translate=missing` machine-translates missing keys of the pushed namespace with the default provider (max. 500 per request).
- `GET /pull/:locale?namespace=*` returns all namespaces in one response.
- Editor: "KI" filter for unreviewed machine translations, one-click reuse of translations with identical source text, a link to the next locale with open keys once a locale is done, and a "Provider einrichten" link for admins without a provider.
- "Erste Schritte" checklist in projects without target locales or keys.
- A freshly created API key is filled into the CLI, GitHub and curl snippets.

### Changed

- The project header has one context primary button per tab plus Import/Export; the "+" and "…" menus are gone. Deleting a project moved to the settings tab.
- The update dialog shows version, check and a link to the release notes instead of parsed release notes and update instructions.
- Expired sessions, unused expired invites and reset links are cleaned up on every login.
- `*` is no longer a valid namespace name.

### Removed

- Bulk "Mark Outdated" for keys (translations become outdated automatically when the source changes).
- Client-side JSON export of selected keys (use Export).

## [1.0.0] - 2026-11-29

### Added

- Bring-your-own-key machine translation (OpenAI-compatible, Anthropic, Gemini, DeepL) with AES-256-GCM-encrypted provider keys (`ENCRYPTION_KEY` or `AUTH_SECRET`).
- Project translation context, per-key drafts, bulk translation and a machine-translation marker.
- Version label in the sidebar and an update check for admins (`DISABLE_UPDATE_CHECK=true` turns it off).
- Copy-paste snippets for `@keytra/react`, `keytra-app/keytra-action@1` and `curl` in the API & CI/CD tab.
- Docker `HEALTHCHECK` and a Coolify Compose example.

### Changed

- Releases, Git tags and Docker tags use plain SemVer without a `v` prefix (`1.0.0`, `1.0`, `1`, `latest`).
- Light UI with consistent German labels; percentages are whole numbers, and empty projects show as empty instead of 100 %.

### Fixed

- Malformed Server Action payloads return validation errors instead of server errors.
- Push requests over 10 MB are rejected with `413`.
- `/` no longer opens the quick actions while a dialog is open.

## [0.1.0] - 2026-11-26

### Added

- Projects with source and target locales and namespaced translation keys.
- Web translation editor with status filters, search, reference locales, placeholder checks and keyboard shortcuts.
- Automatic `outdated` status when a source text changes.
- JSON import with preview and JSON/ZIP export.
- Admin and translator roles, invite links and per-project access.
- REST API (`push`, `pull`, `status`) with per-project API keys, and a health endpoint.
- Docker image and Docker Compose setup with automatic database migrations.

[Unreleased]: https://github.com/keytra-app/keytra/compare/1.0.0...HEAD
[1.0.0]: https://github.com/keytra-app/keytra/compare/v0.1.0...1.0.0
[0.1.0]: https://github.com/keytra-app/keytra/releases/tag/v0.1.0
