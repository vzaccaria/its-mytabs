# It's MyTabs

## Purpose

Self-hosted web application for importing, organizing, viewing, and playing guitar and bass tablatures synchronized with synthesized audio, local audio files, or YouTube videos.

## Architecture

- `frontend/` is a Vue 3 and Vite single-page application. AlphaTab renders and plays supported score formats.
- `backend/` is a Deno and Hono service providing authentication, tab, media, settings, and synchronization APIs.
- `data/tabs/<id>/` is the tab content source of truth: each directory contains `tab.<format>`, metadata in `config.json`, and optional audio files.
- `data/config.db` stores Better Auth state and Deno KV data such as counters and user settings.
- Frontend routes consume backend HTTP APIs; persisted tab metadata must be changed through the backend domain helpers rather than ad-hoc frontend storage.

## Build & test

```sh
deno task setup
make start
make stop
deno task test
deno task check
```

The production UI is served at `http://localhost:47777`.

## Conventions

- Validate persisted and API data with the existing Zod schemas in `backend/zod.ts`.
- Preserve the per-tab directory layout and use `backend/tab.ts` helpers for metadata updates.
- Keep authenticated mutations behind the existing login checks.
- Prefer direct migrations and complete caller updates; do not leave legacy metadata paths or compatibility aliases.
