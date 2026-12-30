## 2026-12-28 — architect · spec

Authored TRL-3 spec from TRL-2 design artifacts. Extracted two pure modules (`examples/horizon/workspace-motion.js`, `examples/horizon/settings-json.js`) for machine-testable motion and validation; fixed resize clamp to effective min (`min(352,maxW)×min(288,maxH)`) and max `stage−32`; mandated one live Stage plus inert outgoing layer; specified rename focus sequence, JSON a11y, collapsed workspace aria, and token contract. Summary + state diagram at `docs/issues/TRL-3/summary.md` and `visuals/workspace-slide-state.mmd`.

**Look at:** `docs/issues/TRL-3/summary.md`

## 2026-12-28 — executor · impl

Implemented TRL-3 on main. Added `examples/horizon/workspace-motion.js` (easeOutCirc, slidePlan, slideFrame), `examples/horizon/settings-json.js` (snapshotSettings, applySettingsJson), `examples/horizon/WorkspaceSnapshot.svelte` (inert pane/tab snapshot, no Stage/objectNames/a11y roles), and tests `test/horizon-motion.test.mjs`, `test/horizon-settings-json.test.mjs`, QML coverage in `tst_horizon_stage.qml`. App now uses continuous-strip retarget with immediate active state, inert outgoing snapshot (`aria-hidden`, pointer-events none), App-lifted session `settingsSize`, rename input/button focus sequence, collapsed workspace aria-label, and cancels slides on effective motion change. SettingsDialog restored pointer+keyboard `settings-resize-handle` with clamp, semantic JSON validation/a11y (`aria-label`, `aria-invalid`, `aria-describedby`, `role=alert`), icon picker aria/expanded, and Horizon semantic tint/colors.

**Look at:** `examples/horizon/App.svelte`, `examples/horizon/SettingsDialog.svelte`, `examples/horizon/WorkspaceSnapshot.svelte`
