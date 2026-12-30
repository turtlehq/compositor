# TRL-22 journal

## 2026-12-30 · executor · phase 1

Routed Horizon easing through `examples/horizon/formula-sheet.js`. The sheet holds source defaults, a live override map, a revision counter, kernel-fn compile-on-apply, structured errors, last-good fallback, and reset.

Qt formula commands register only in `DEVTOOLS=1` builds. Web stores overrides under `horizon-formula-sheet:v1`. Qt overrides stay session-only.

TRL-23 geometry tokens and the TRL-25 animation-tree sweep are out of scope for this spike.

## 2026-12-30 · executor · QML live-edit path

The stage live-edit test now focuses a zero-size `formula-cmd` target and sends L/I/D/R. Probe texts stay mounted at zero size. Covering click targets are gone so QML window hit-testing can reach nested menus.
