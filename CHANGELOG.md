# Changelog

All notable changes to this project are documented in this file.
The format is based on [Keep a Changelog](https://keepachangelog.com/en/1.1.0/), and this project adheres to [Semantic Versioning](https://semver.org/spec/v2.0.0.html).

## [Unreleased]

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
