# TRL-30 journal

## 2026-12-30 · strategist · intake

Human picked pathway A. Filed this crash fix as its own issue so the ADR-0020 grouping batch can land without mixing the `keys.js` remount bug. TRL-22 is paused until both dirty slices land.

**Look at:** `docs/bugs/2026-12-30-horizon-qml-reload-alt-forwardto-crash.md`

## 2026-12-30 · executor · impl

Verified the uncommitted `keys.js` remount guard and `test_hotReloadThenModifierKeyDoesNotCrash`. `just horizon-fast test_hotReloadThenModifierKeyDoesNotCrash` passed. All 3 AC passed after marking the two non-command criteria.

The working tree also picked up toolbar-token and shell-rail lens edits while this slice was in flight. Those stay out of the TRL-30 land.

**Trap:** When landing one dirty slice on `main`, snapshot mixed test files first; another agent can add cases to `tst_horizon_stage.qml` while the crash test is being extracted.
**Look at:** `svelte-qml/src/keys.js`
