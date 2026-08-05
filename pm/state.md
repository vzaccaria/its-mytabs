# It's MyTabs — State

Updated: 2026-08-05

## Roadmap

Active (children + detail in bd; run `bd show <id>`):

None.

Parked: none.

## Handoff

Written: 2026-08-05 18:41 CEST · Main

Done: closed `mytabs-mai`, `mytabs-cdm`, and `mytabs-8ag`; editing suppresses playback shortcuts, the sidebar is resizable, tabs can be deleted or imported by file drop, and one or many selected tabs move between folders/root through drag and drop. The old tab `Move to folder` command and dialog are removed. State: working; `deno task check`, all 22 backend tests, production build, API upload-folder coverage, and browser smoke for multi-select, group move, single move, root move, feedback, and selection cleanup pass. Next: run `bd ready` for new work. Gotchas: checkbox selection is sidebar-local; dragging a selected row carries the selection, while dragging an unselected row selects and moves only it; file and tab drops share targets but use distinct data-transfer types. Blockers: none.
