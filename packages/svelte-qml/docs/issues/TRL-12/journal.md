# TRL-12 journal

## 2026-12-28 — architect · spec

Wrote TRL-12 from TRL-11 group-top-drag design: grip handle D1, ghost D2, targets/guards D3, pure relocation helper D4, keyboard/a11y D5, motion/mount D6. Added state diagram and machine AC. Handoff to Executor.

**Look at:** `docs/issues/TRL-12/summary.md`, `docs/issues/TRL-12/visuals/group-drag-state.mmd`

## 2026-12-28 — executor · impl

Implemented group top-bar drag grip in Stage.svelte (whole-pane multi-tab drag through existing drop hover/commit, ghost, dim, cancel, nested invalid guard), pure group-drag.js helpers, pane-menu keyboard move fallback, live announcement, and QML test. QML suite + web build pass. Handoff to reviewer.

**Look at:** `examples/horizon/Stage.svelte`, `examples/horizon/group-drag.js`, `test/qml/tst_horizon_stage.qml`

## 2026-12-28 — executor · impl 2

Fixed SVG ShapePath teardown crash in renderer.js (skip manual destroy for path owned by Shape.data), which unblocked full `pnpm check`. Removed extra border objectNames that broke keyframe parity; border test now locates face border structurally. Full check passes.

**Look at:** `src/renderer.js`, `examples/horizon/Stage.svelte`, `examples/horizon/group-drag.js`

## 2026-12-28 — reviewer · impl

REVIEW: PASS. pnpm check exit 0; e2e 3 pass; QML mounts 24 pass; QML stage 50 pass; static AC pass. Handoff to strategist route.

**Look at:** `test/qml/tst_horizon_stage.qml`, review child under TRL-12
