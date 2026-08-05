# It's MyTabs — State

Updated: 2026-08-05

## Roadmap

Active (children + detail in bd; run `bd show <id>`):

None.

Parked: none.

## Handoff

Written: 2026-08-05 17:23 CEST · Main

Done: shipped and closed epic `mytabs-gd9` with children `.1`–`.6`: persistent hierarchical folders, migration, authenticated APIs, left sidebar navigation, management interactions, E2E verification, and collision-safe tab backups. State: working; `deno task test` passes 22/22, `deno task check` passes, production build succeeds, and the real server is running on port 47777. Next: run `bd ready` for new work. Gotchas: root is represented by `folderId: null`; `data/folders.json` is global while tab assignment lives in each tab's `config.json`; folder deletion rejects tabs or children; sidebar actions refresh the shared library store. Blockers: none.
