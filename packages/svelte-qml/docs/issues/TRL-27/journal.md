# TRL-27 journal

## 2026-12-28 — architect · spec

Wrote TRL-27 from TRL-26 design: D1 pure scroll-motion helper, D2 outer+nested tab strip wheel wiring (overflow gate, 112px notch, pending destination, reduced instant), D3 group-motion reveal-underneath helper + wiring/retarget/snap/hover, D4 shared MOTION tokens + 4 settings schema keys mirrored QML/Electrobun, D5 a11y + QML/web parity. 3 machine ACs + 4 behavioral ACs. Handoff to Executor.

**Look at:** `docs/issues/TRL-27/summary.md`

## 2026-12-28 — executor · impl

Implemented D1-D5: pure `scroll-motion.js` / `group-motion.js` helpers + unit tests, overflow-gated wheel scroll (112px notches, 100–200ms bezier, continuous 1:1, pending destination retarget, reduced instant) in Stage and GroupContent, nested reveal-underneath group slide (softEaseOut 450ms, outgoing-only, cancel/reset), snap-on-width-change via shouldSnapLayout, MOTION tokens, 4 shared settings schema keys mirrored to horizon-layout + .d.ts, settings-extra defaults/coercion, QML Motion controls + Electrobun ThemePanel controls/DemoSettings fields, QML stage motion controls test. Refreshed vendored horizon-core.js via sync script. Full pnpm check (284 pass) and horizon-layout check pass. Handoff to Reviewer.

**Look at:** `examples/horizon/scroll-motion.js`, `examples/horizon/group-motion.js`, `examples/horizon/Stage.svelte`, `examples/horizon/GroupContent.svelte`, `examples/horizon/SettingsDialog.svelte`, `horizon-layout/src/routes/settings/panels/ThemePanel.svelte`

## 2026-12-28 — reviewer · impl review

REVIEW: REWORK (attempt 1/3). Re-ran verification independently:
- pnpm check: exit 0 (284 pass, 0 fail)
- pnpm test:e2e: exit 0 (3 passed)
- horizon-layout pnpm run check: exit 0 (0 errors, 0 warnings)
- trellis issue check TRL-27: exit 0 (static 3/7; behavioral ACs skipped by tool)
- node locate: classifyWheel({deltaY:3,deltaMode:0}) => {"axis":"y","kind":"notch","deltaPx":112}

Findings (spec deviations):
1. `re: TRL-27/ac/4` (major) — `examples/horizon/scroll-motion.js:62-68`: `isContinuous()` requires `!Number.isInteger(magnitude)`, so small integer pixel touchpad deltas are treated as notches. Spec D1: continuous = pixel delta with non-integer/small magnitude. Add small-integer pixel test.
2. `re: TRL-27/ac/5` (blocker) — hover runtime not 140 ms: `Stage.svelte:2506` uses `transition duration-150 ease-out`; `GroupContent.svelte:980` nested tab has no hover transition; `MOTION.hoverMs` unused. Runtime never consumes `tabGeometryMs`/`groupSwitchMs`/`tabCurve`/`hoverMs` from settings (only SettingsDialog reads them; Stage/GroupContent hardcode 300/450/softEaseOut/150). Motion controls are inert; D4 reduced/none note about ms values and D3 hover 140ms unmet.
3. `re: TRL-27/ac/5` (major) — `test/horizon-group-motion.test.mjs`: required "retarget/cancel semantics" unit coverage missing (only reverse-direction endpoint sample). Add mid-flight retarget/cancel test (and helper if needed).
4. `re: TRL-27/ac/7` (blocker) — `test/qml/tst_horizon_stage.qml:1467`: `test_motionSettingsControls` only asserts controls mount. Spec D5 requires QML assertions that tab strip wheel/reveal behavior doesn't throw/switch unexpectedly; no wheel test exists.
5. `re: TRL-27/ac/7` (major) — `GroupContent.svelte:975-985`: nested tab has role=tab/aria-selected but no tabindex/onkeydown; Arrow/Home/End navigation required by D5 absent on nested strip.

**Look at:** `examples/horizon/scroll-motion.js`, `examples/horizon/Stage.svelte`, `examples/horizon/GroupContent.svelte`, `test/qml/tst_horizon_stage.qml`, `test/horizon-group-motion.test.mjs`

## 2026-12-28 — executor · impl rework (attempt 1)

Addressed all 5 review findings:
1. `TRL-27/ac/4`: `isContinuous()` now treats pixel deltas with small magnitude (`< 50`) as continuous even when integer (`classifyWheel({deltaY:3,deltaMode:0})` → `{kind:'continuous', deltaPx:3}`); added small integer x/y tests.
2. `TRL-27/ac/5`: wired settings-extra into runtime via App `motionOptions` → Stage + recursive GroupContent. Stage consumes `tabGeometryMs` (`resolveAnimationLeaf` override) and `hoverMs`; GroupContent consumes `groupSwitchMs`, `tabCurve` (`curveByName`), `hoverMs`. Hover transition class now uses `effectiveHoverMs` (settings value; `0` for reduced/none) on outer + nested tabs. SettingsDialog loads saved extras at init and reports normalized changes via `onExtraChange`.
3. `TRL-27/ac/5`: added `retargetGroupSlide()` helper + mid-flight cancel/retarget unit test (fresh plan at 0, direction flip, completed not cancelled, custom duration/curve).
4. `TRL-27/ac/7`: `test_motionSettingsControls` now overflows the strip, verifies active-last reveal scroll, wheel-scrolls left/right, and asserts active tab never changes.
5. `TRL-27/ac/7`: nested `GroupContent` tabs now expose `tabindex` and `onkeydown` ArrowLeft/ArrowRight/Home/End; QML grouped-tabs test exercises nested keyboard navigation.
Verification: `pnpm check` exit 0 (285 pass), `pnpm run check` in horizon-layout 0 errors/0 warnings, `trellis issue check TRL-27` exit 0 (3/7 static). E2E deferred to reviewer. Handoff to Reviewer.

**Look at:** `examples/horizon/scroll-motion.js`, `examples/horizon/group-motion.js`, `examples/horizon/App.svelte`, `examples/horizon/Stage.svelte`, `examples/horizon/GroupContent.svelte`, `test/qml/tst_horizon_stage.qml`, `test/horizon-group-motion.test.mjs`

## 2026-12-28 — executor · context snapshot

Saved the handoff context (decisions, wiring map, verification commands, gotchas) to `docs/issues/TRL-27/context-snapshot.md` before committing, so a future session can resume without re-deriving it.
