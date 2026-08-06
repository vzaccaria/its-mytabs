# It's MyTabs

## Purpose

Self-hosted web application for importing, organizing, viewing, and playing guitar and bass tablatures synchronized with synthesized audio, local audio files, or YouTube videos.

## Architecture

- `frontend/` is a Vue 3 and Vite single-page application. AlphaTab renders and plays supported score formats; on tab routes it scrolls the fixed-height `.dashboard-content` viewport rather than the browser window.
- `backend/` is a Deno and Hono service providing authentication, tab, media, settings, and synchronization APIs.
- `data/tabs/<id>/` is the tab content source of truth: each directory contains `tab.<format>`, metadata in `config.json`, and optional audio files.
- `data/folders.json` stores the global folder hierarchy; each tab metadata object has a nullable `folderId`, with `null` representing the implicit root.
- `data/config.db` stores Better Auth state and Deno KV data such as counters and user settings.
- Frontend routes consume backend HTTP APIs; persisted tab metadata must be changed through the backend domain helpers rather than ad-hoc frontend storage.
- The authenticated dashboard owns the persistent `LibrarySidebar`; `frontend/src/library.ts` is the shared reactive library state for the sidebar and home view. Sidebar width is client-local. Dropped score files are parsed in the browser and uploaded through authenticated `/api/new-tab`; existing tabs use checkbox multi-selection plus the `application/x-its-mytabs-tabs` drag payload to change `folderId`.

## Build & test

```sh
deno task setup
deno task test
deno task check
deno task start  # Foreground; press Ctrl-C to stop
```

The production UI is served at `http://localhost:47777`.

Run exactly one server instance. Keep `deno task start` attached to its terminal so startup failures and runtime errors remain visible; do not combine it with another daemon or supervisor.

## Conventions

- Validate persisted and API data with the existing Zod schemas in `backend/zod.ts`.
- Preserve the per-tab directory layout and use `backend/tab.ts` helpers for metadata updates.
- Folder mutations go through `backend/folder.ts`: sibling names are unique, cycles are invalid, and only empty folders may be deleted.
- Keep authenticated mutations behind the existing login checks.
- Prefer direct migrations and complete caller updates; do not leave legacy metadata paths or compatibility aliases.
