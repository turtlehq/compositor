# Horizon QML stage suite red after SEased motion and borderless chrome

## Symptom

- `just horizon-fast` (`node scripts/horizon-check.mjs --stage --jobs 1`) failed against `main` in the QML stage suite: ghost and exit clones disappeared before assertions, tab labels failed `=== null` checks, width collapse never matched immediately, and nested group clicks landed on the outgoing leaf view.
- Toggling **All tabs as icons** in settings updated label opacity but left the active tab pill and collapsed tab widths stale (89 px).
- On the web target, clicking the close button of an active tab timed out: the button carried `pointer-events: none`.
- A settings dialog at the 352x288 minimum clamped size had an unreachable close button under the workspace strip.
- QML test cases leaked persisted storage between mounts, so one test's saved snapshot seeded the next.

## Root cause

- **SEased motion (confirmed):** tab, pill, ghost, and clone transitions now animate through one shared clock. Tests asserted mid-flight transforms or immediate removal instead of settling with `tryVerify`.
- **Contract drift (confirmed):** crossfade replaced reveal-underneath for tab content (`test_tabContentCrossfadeAndNewTabUsesIt`), borderless chrome dropped visible tab borders (`6a673239`, DESIGN.md), the navigator selected state is the `nav-active-pill` overlay, and sibling tab FLIP removal (`8093c33f`) is deliberate. Several tests still asserted the old contracts.
- **Nested slide interception (confirmed):** during a nested group slide the outgoing leaf view wrapper stayed hit-testable above the incoming pane, so pointer clicks on the inner pane hit a view that was sliding out. `DBG_NESTED_SLIDES` showed `g-101` sliding `v-102` out while `v-104` arrived.
- **Collapse flags skipped (confirmed):** the Stage pill-tracking `$effect` only read tab layout and collapse signature omitted `collapseInactiveTabs` / `collapseAllTabs`, so toggling the setting never remeasured widths.
- **Portal pointer reset (confirmed):** `renderer-web.js` set `pointer-events: none` when the `pointer-events-none` class appeared but never cleared the inline value when the class was removed. The collapse wrapper toggled the class on active tabs, leaving the close button permanently click-through.
- **Storage leak (confirmed):** `qmltestrunner` shares one JS engine across TestCase functions and falls back to an in-process `memStorage` map. `stop()` did not clear it.

## Fix

- `packages/svelte-qml/test/qml/tst_horizon_stage.qml`: settle SEased assertions with `tryVerify`, assert the crossfade contract, resolve the navigator `nav-active-pill`, treat width collapse and exit clones as animated, update nested group dissolve, borderless chrome, settings close position, and context menu shape.
- `apps/compositor/src/components/Stage.svelte`: add `pointer-events-none` to outgoing Layer 2 wrappers; include collapse flags in the pill track signature; restore entering tab transform; restore pointer-only guard on `spawnTabExitClones`; keep nested slides routed through `tabSlideTrack`.
- `apps/compositor/src/components/GroupContent.svelte`: start nested tab crossfade slides; restore entering tab transform; add `group-slide-${viewId}` objectName on the inner slide box.
- `apps/compositor/src/components/SettingsDialog.svelte`: hoist the `settings-close` button to the `Dialog.Content` root so it sits above the workspace strip at minimum size.
- `packages/svelte-qml/src/renderer-web.js`: restore the base pointer-events value when a portal element drops its `pointer-events-*` class.
- `packages/svelte-qml/src/platform.js` / `main.js`: export `isQmlTestRunner()` and `resetMemoryStorage()`; clear the fallback map in `stop()` under `qmltestrunner`.
- `packages/svelte-qml/e2e/horizon-web.spec.ts`: align the tab motion spec with the crossfade contract, settle the sibling tab shift, and poll borderless checks because Tailwind CDN utilities apply after mount.

## Verification

- `cd packages/svelte-qml && node scripts/horizon-check.mjs --stage --jobs 1`: 84 passed, 0 failed.
- `cd packages/svelte-qml && bun run test:e2e:horizon`: 40 passed.
- Not run: full desktop Electrobun visual capture; behavior is covered by QML and web targets.

## Lesson

When a motion system moves to a shared SEased clock, tests must assert settled end state via `tryVerify`, not instantaneous mid-flight values. Keep one motion contract per surface: if the product chooses crossfade, delete stale reveal-underneath assertions in both targets. On web, any inline style derived from a conditional Tailwind class needs an explicit restore branch; otherwise the style sticks after the class leaves.
