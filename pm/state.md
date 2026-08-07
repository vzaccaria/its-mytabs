# It's MyTabs — State

Updated: 2026-08-07

## Roadmap

Active (children + detail in bd; run `bd show <id>`):

None.

Parked: none.

## Handoff

Written: 2026-08-07 14:40 CEST · Main

Done: closed `mytabs-sag.1`; the tab keymap now detects native controls inside Web Awesome shadow DOM via `KeyboardEvent.composedPath()` and stays inactive while a `wa-dialog` is open. State: working; browser reproduction changed Play to Pause when `s` was typed in the rename field, while the fixed build kept Play unchanged and still handled `s` after closing the dialog; `deno task check` passes. Next: run `bd ready` for new work. Gotchas: window-level keyboard events expose `WA-INPUT` as `target`, so editable detection must inspect the composed path; catch-all epic `mytabs-sag` remains open. Blockers: none.
