# It's MyTabs — State

Updated: 2026-08-05

## Roadmap

Active (children + detail in bd; run `bd show <id>`):

None.

Parked: none.

## Handoff

Written: 2026-08-06 09:28 CEST · Main

Done: closed `mytabs-0y3`; playback no longer jumps the browser window or makes the page taller at startup. Normal scrolling now uses AlphaTab `OffScreen`, legacy `Continuous` settings migrate at parse time, and the tab route confines score overflow to `.dashboard-content`; the player still brings genuinely off-screen bars into view. State: working; `deno task check` and production build pass; browser measurements held `window.scrollY=0`, document height at 1000px, and score viewport `scrollTop=0` for the first three seconds, then auto-scrolled a distant bar into view without moving the window. Next: run `bd ready` for new work. Gotchas: `Smooth Scroll` intentionally remains continuous; horizontal-tab mode still forces Smooth. Blockers: none.
