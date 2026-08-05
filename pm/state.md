# It's MyTabs — State

Updated: 2026-08-05

## Roadmap

Active (children + detail in bd; run `bd show <id>`):

1. `mytabs-gd9` — Sidebar gerarchica e organizzazione tab in cartelle. Rende la libreria navigabile e gestibile senza tornare alla home. Open: `mytabs-gd9.1` persistenza e migrazione; `mytabs-gd9.2` API CRUD; `mytabs-gd9.3` sidebar e navigazione; `mytabs-gd9.4` interazioni di gestione; `mytabs-gd9.5` verifica end-to-end.

Parked: none.

## Handoff

Written: 2026-08-05 16:47 CEST · Main

Done: inizializzati PM bare e tracker Beads; registrati epic `mytabs-gd9`, contratto funzionale e cinque figli ordinati da dipendenze. State: applicazione esistente funzionante; feature non ancora implementata. Next: 1) aprire `mytabs-gd9.1` 2) definire persistenza e migrazione idempotente 3) proseguire lungo la catena delle dipendenze. Gotchas: i contenuti tab vivono in `data/tabs/<id>/`; `config.db` contiene auth e KV, non i file tab; una tab deve avere al massimo un `folderId`; la radice è implicita; cancellare una cartella non deve eliminare o spostare implicitamente contenuti. Blockers: none.
