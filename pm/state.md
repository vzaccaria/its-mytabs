# It's MyTabs — State

Updated: 2026-08-05

## Roadmap

Active (children + detail in bd; run `bd show <id>`):

None.

Parked: none.

## Handoff

Written: 2026-08-05 18:31 CEST · Main

Done: closed `mytabs-mai` and `mytabs-cdm`; modal and form editing now suppresses playback shortcuts, and the library sidebar supports persisted pointer/keyboard resizing, destructive tab removal, and multi-file drag/drop imports onto root or folders. State: working; `deno task check`, all 22 backend tests, production build, backend upload-folder contract, and browser smoke checks pass; real server responds on port 47777. Next: run `bd ready` for new work. Gotchas: sidebar width uses local storage key `library-sidebar-width`; dropped files are parsed with AlphaTab before upload; `/api/new-tab` accepts optional multipart `folderId`; deleting the active tab routes home. Blockers: none.
