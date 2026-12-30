# TRL-27 context snapshot

Saved at the rework attempt 1 handoff (2026-12-28) so a future session can resume
without re-deriving the state. Live issue state stays in Trellis; this file is a
durable record of decisions, wiring, and gotchas from the implementation pass.

## Objective

Horizon scroll physics + nested group-tab motion parity with the Ladybird and
TurtleOS/Hyprland references, with runtime-consumed motion settings and QML
behavior tests.

- Issue: TRL-27 (epic TRL-5, parent TRL-26)
- Spec: `docs/issues/TRL-27/summary.md`
- Journal: `docs/issues/TRL-27/journal.md`
- Design: `docs/artifacts/horizon-motion-parity_design.md` + `_mockup.html`
- Research: `docs/plans/horizon-research-notes.md` (TRL-22)

## Decisions

- **Scroll physics (Ladybird):** overflow gate (`maxScroll > 0.5`), 112 px
  discrete notch, 100–200 ms ease-in-out `(.42, 0, .58, 1)`, continuous 1:1
  trackpad deltas, pending-destination accumulation/retarget, 28 px edge fade,
  reduced-motion instant. Wheel never switches the active tab on overflow.
- **Group tab motion (TurtleOS/Hyprland `turtle-comp`):** `softEaseOut`
  `(.25, 1, .5, 1)`, `groupSwitchMs 450`, `tabGeometryMs 300`, `hoverMs 140`;
  reveal-underneath outgoing-only slide; snap on row width delta > 0.5 px;
  incoming stays at x=0.
- **Motion settings keys:** `tabGeometryMs`, `groupSwitchMs`, `tabCurve`,
  `hoverMs` added to the shared schema and mirrored QML ↔ Electrobun. Defaults
  and ranges live in `examples/horizon/settings-extra.js` and
  `horizon-layout/src/lib/settingsSchema.js`.
- **Reduced/none:** bypasses motion at runtime regardless of ms values; hover
  transition duration becomes 0.
- **Tabs a11y:** Tab strip keeps roles/aria-selected/keyboard nav; nested
  GroupContent tabs get `tabindex` + Arrow/Home/End handling.
- **Terminal:** stays xterm.js 6 + addon-fit over WebSocket `/api/terminal` →
  Bun PTY. libghostty-vt WASM spike is deferred as TRL-25 (low priority).

## Implementation map

- `examples/horizon/scroll-motion.js` — wheel classifier, overflow gate,
  duration bounds, bezier sampling, pending destination. Small integer pixel
  deltas are continuous (`magnitude < 50 || !Number.isInteger(magnitude)`).
- `examples/horizon/group-motion.js` — constants, `softEaseOut`, `curveByName`,
  `groupSlidePlan`, `sampleGroupSlide(plan, elapsedMs, durationMs, curve)`,
  `retargetGroupSlide`, `shouldSnapLayout`.
- `examples/horizon/Stage.svelte` — wheel wiring, tab geometry/pill override
  (`resolveAnimationLeaf` with `tabGeometryMs`), `effectiveHoverMs`, outer tab
  hover transition class, passes `motionOptions` to nested GroupContent.
- `examples/horizon/GroupContent.svelte` — nested reveal-underneath group slide
  with `groupSwitchMs`/`tabCurve`, hover duration, nested tab keyboard nav,
  recursive `motionOptions`.
- `examples/horizon/SettingsDialog.svelte` — loads extras at init, reports
  normalized changes via `onExtraChange`.
- `examples/horizon/App.svelte` — owns `motionOptions` from boot extras and
  syncs from `SettingsDialog`; passes options to both Stage instances.
- `horizon-layout/src/lib/settingsSchema.js`,
  `src/routes/settings/panels/ThemePanel.svelte`,
  `src/routes/demoState.svelte.ts`, `src/routes/settings/labels.ts` — mirrored
  schema and controls.
- Tests: `test/horizon-scroll-motion.test.mjs`,
  `test/horizon-group-motion.test.mjs`, `test/horizon-settings-extra.test.mjs`,
  `test/horizon-settings-schema.test.mjs`,
  `test/qml/tst_horizon_stage.qml` (`test_motionSettingsControls`, nested
  grouped-tabs keyboard test).

## Review findings addressed (attempt 1)

1. `TRL-27/ac/4` — small integer pixel deltas classify as continuous.
2. `TRL-27/ac/5` — settings wired at runtime; hover 140 ms (0 in reduced/none).
3. `TRL-27/ac/5` — `retargetGroupSlide` + mid-flight cancel/retarget test.
4. `TRL-27/ac/7` — QML wheel/reveal assertions on overflowing strip; active
   tab unchanged before/after wheel.
5. `TRL-27/ac/7` — nested tab `tabindex`/Arrow/Home/End + QML test.

## Verification

- `pnpm check` in `svelte-qml` — exit 0, 285 pass / 0 fail (includes QML stage
  suite via `test/horizon-stage.test.mjs`, ~45 s; keyframes test included).
- `pnpm run check` in `horizon-layout` — 0 errors / 0 warnings.
- `trellis issue check TRL-27` — exit 0 (3/7 static; behavioral ACs skipped by
  tool).
- `pnpm test:e2e` (3 Playwright tests) — reviewer-only gate, deferred at
  handoff. Do not claim it ran from the executor pass.

## Gotchas for future sessions

- Repo layout: `svelte-qml` and `horizon-layout` are separate repos.
  `svelte-qml` lives inside `turtleos-hq` (commit from the parent toplevel,
  staging only `lab/sandbox/svelte-qml/...`); `horizon-layout` is its own repo.
  Always develop/commit on `main`, never create branches. Ignore unrelated
  `node_modules` / `.cottontail-tmp` churn in both repos.
- Golden keyframes are sensitive to tab transition classes: changing
  `transition` → `transition-colors` or altering effective duration shifts
  `motion-reflow-split-t70 active-pill-split-pane x` (521 → 520). Keep
  `transition duration-<ms> ease-out` shape; `tw.js` parses numeric
  `duration-<number>` only — bracketed `duration-[140ms]` becomes NaN/ignored.
- `duration-0` disables animation; reduced/none tiers should drive effective
  hover duration to 0.
- QML `mouseWheel(item, x, y, xDelta, yDelta)` exists in QtTest (see
  `tst_leftovers.qml`). Extract scroll offset via
  `viewport.mapToItem(stage, 0, 0).x - strip.mapToItem(stage, 0, 0).x`.
  QML `init()` resets the host per test, so overflow setup must be
  self-contained inside the test.
- `test/horizon-stage.test.mjs` skips when `qmltestrunner` is missing; on this
  machine it is installed and the test passes. Its output line is
  `horizon Qt stage: input & mounts survive split/move/close and drag clamps`.
- `trellis` CLI runs from `svelte-qml`; avoid running two trellis commands in
  parallel (`.trellis/integration-snapshot.json` rename race).
- Preserve reviewer history in the TRL-27 description when appending executor
  summaries.

## Next move

Reviewer runs `pnpm test:e2e` and `trellis issue check TRL-27`, then records
PASS/REJECT in the journal. If REJECT, fix only the listed `re` paths and keep
the existing verification claims exact.
