# TRL-8 journal

## 2026-12-28 — architect · spec

Wrote TRL-8 spec from TRL-7 design artifacts: locked breakpoints D1, strip D2, border inset D3, pin enter/exit D4-D5, mobile panes D6, a11y D7. Added state diagrams and machine AC for existing test entrypoints. Handoff to Executor.

**Look at:** `docs/issues/TRL-8/summary.md`, `docs/issues/TRL-8/visuals/responsive-pin-state.mmd`

## 2026-12-28 — executor · impl

Implemented responsive shell breakpoints in App.svelte (overlay drawers with width-0 wrappers, mobile telemetry collapse, full-inset mobile pin), inset pane/group border faces in Stage/GroupContent, centralized pin exit timer with reopen-cancel and Escape close. Extended QML suite with border, responsive, and pin exit tests.

**Look at:** `examples/horizon/App.svelte`, `examples/horizon/Stage.svelte`, `examples/horizon/GroupContent.svelte`, `test/qml/tst_horizon_stage.qml`

## 2026-12-28 — reviewer · impl

REVIEW: REWORK (Attempt 1/3). Automated QML suite passes, static AC pass; pnpm check blocked by pre-existing test/ui-extra SIGSEGV. Spec gaps: mobile pane single-column/stacking + mobile workspace strip horizontal scroll not implemented; drawer focus trap/focus return + 32px mobile touch targets missing; web parity/e2e not verified. Rejected to Executor with re paths.

**Look at:** `examples/horizon/App.svelte`, `examples/horizon/Stage.svelte`, `test/qml/tst_horizon_stage.qml`

## 2026-12-28 — executor · rework 1

Added mobile split stacking (`stackForMobile`), workspace strip horizontal overflow, 32px mobile toggles, drawer focus move/trap/Escape focus return, and QML assertions. QML stage test passes; web build passes. Handoff to reviewer.

**Look at:** `examples/horizon/App.svelte`, `examples/horizon/Stage.svelte`, `test/qml/tst_horizon_stage.qml`

## 2026-12-28 — reviewer · rework 1

REVIEW: PASS. QML stage suite 48 pass; e2e 3 pass; QML mounts 24 pass; web build pass. pnpm check remains blocked only by known pre-existing ui-extra SIGSEGV. Handoff to strategist route.

**Look at:** review child under TRL-8, `test/qml/tst_horizon_stage.qml`
