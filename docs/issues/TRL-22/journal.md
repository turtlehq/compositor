# TRL-22 journal

## 2026-12-30 · executor · phase 1

Routed Horizon easing through `examples/horizon/formula-sheet.js`. The sheet holds source defaults, a live override map, a revision counter, kernel-fn compile-on-apply, structured errors, last-good fallback, and reset.

Qt formula commands register only in `DEVTOOLS=1` builds. Web stores overrides under `horizon-formula-sheet:v1`. Qt overrides stay session-only.

TRL-23 geometry tokens and the TRL-25 animation-tree sweep are out of scope for this spike.

## 2026-12-30 · executor · QML live-edit path

The stage live-edit test now focuses a zero-size `formula-cmd` target and sends L/I/D/R. Probe texts stay mounted at zero size. Covering click targets are gone so QML window hit-testing can reach nested menus.

## 2026-12-30 · executor · web DEVTOOLS gate

`window.horizonFormulas` is installed only by the web DEVTOOLS hook. The inline App assignment is gone. Horizon web e2e builds `dist/horizon-e2e` with `DEVTOOLS=1` and a default `dist/horizon-e2e-prod` bundle that must leave the global unset.

`test_deeplyNestedGroupsRenderInteractAndCleanUp` and `test_keyboardDeleteSkipsExitClone` fail at `efc940b4` as well. Baseline write-up: `docs/bugs/2026-12-30-horizon-qml-nested-menu-and-keyboard-clone.md`.

## 2026-12-30 · executor · production bundle and live MCP

Rebuilt `dist/horizon` with `DEVTOOLS` unset. `rg -c horizonFormulas dist/horizon/app.mjs` and `web.mjs` return no matches.

Started a `DEVTOOLS=1` Qt hub from `dist/horizon-devtools` and called MCP `sheet`, `setFormula`, and `resetFormulas`. A linear snappy patch raised revision 1. An invalid `$unknown($t)` patch returned `Unknown function: $unknown` and left last-good `$t` active. `resetFormulas` restored `$bezier($t, 0.2, 0, 0, 1)`.

`trellis issue check TRL-22` still fails the QML criterion because that command runs the full `horizon-stage.test.mjs` suite, which includes the two baseline failures above. The named formula stage test itself passed.

## 2026-12-30 · strategist · resume after dirty-tree land

Paused TRL-22, landed TRL-30 and TRL-29, then resumed. Named formula QML test and formula web e2e still pass. MCP schema tests and formula-sheet tests pass (9/9). MCP and curve-registry criteria were marked passed from that unit evidence; they still have no `test:` commands, so a later `issue check` can skip them again.

Full web e2e failed 4 cases: toolbar luma (`tab bars share workspace sizing`), window tab motion (`ERR_CONNECTION_REFUSED` on `:4173`), pane-level app sidebars, and shell-rail/agent sidebar. The two formula web cases passed. A later isolated grep of the toolbar case passed after leftover toolbar files stayed dirty.

Full QML stage suite (`just horizon-check --stage --visual`) failed 13 named cases, including the two documented baseline failures (`test_deeplyNestedGroupsRenderInteractAndCleanUp`, `test_keyboardDeleteSkipsExitClone`). `test_formulaSheetLiveEditInvalidFallbackAndReset` passed. Leftover dirty files are toolbar tokens, agent-lens `App.svelte`/`lenses.js`, light-glass, and `.vscode/settings.json`.

**Trap:** When re-checking TRL-22, run the named formula stage test and the formula web grep; the full suites currently include unrelated dirty-tree and baseline failures.
**Look at:** `docs/issues/TRL-22/summary.md`

## 2027-01-01 · strategist · resume

TRL-68 shipped on `main` (`6dfb2c5a`, closed). TRL-30 and TRL-29 landed earlier; unblocking condition met. Resume TRL-22: executor re-runs the two failing AC commands, isolates whether failures are wedge-specific or the documented baseline/env cases; if wedge-specific formula tests stay green, hand to reviewer with evidence so AC command scope can be revised by architect (full suites still include unrelated baseline failures).

**Look at:** `docs/issues/TRL-22/summary.md`, `docs/bugs/2026-12-30-horizon-qml-nested-menu-and-keyboard-clone.md`

## 2027-01-01 · architect · spec revision

Revised the four test-backed AC commands on the graph to current monorepo paths (`packages/svelte-qml`). Replaced the full-suite gates: QML now runs `just horizon-check --stage test_formulaSheetLiveEditInvalidFallbackAndReset`; web now runs `cd packages/svelte-qml && pnpm test:e2e:horizon -g "formula"`. Criterion intent stays the same: live curve/tree edit without reload, invalid fallback, reset, persistence, and existing curve/motion helper behavior.

Full QML stage suite skips by default without `SVELTE_QML_FULL_STAGE=1` (gate from `8093c33f`), and the full web e2e suite includes an unrelated tab-motion failure. Both targeted gates reran green before the graph edit: QML 3 passed, web 4 passed. The two prose-only criteria (MCP tools and shared curve registry) keep their manual passed marks.

**Look at:** `docs/issues/TRL-22/summary.md`

## 2027-01-01 · strategist · reject route

REVIEW: REJECT on TRL-22 (findings recorded as review child TRL-72). Blocker: test-only probe hooks (`formula-probe-*`, hidden `formula-cmd` + `onFormulaCmdKey`) mount unconditionally in `App.svelte` and ship in default production bundles. Major: Qt overrides persist through `getStorage()` while summary/ADR-0014/MCP/`readSheet()` claim session-only/localStorage. Route back to executor to fix both, rerun targeted gates + `trellis issue check TRL-22`, partial-stage only the formula hunks in the two shared test files, then re-review.

**Look at:** `apps/compositor/src/App.svelte:2762`, `apps/compositor/src/motion/formula-sheet.js:327`, `docs/ADR/0014`

## 2027-01-01 · executor · fix (TRL-72)

Gated the test-only formula probe hooks behind the `#horizon-formula-probes` conditional import. `FormulaProbes.svelte` resolves only for `svelte-qml-devtools-qml`, `svelte-qml-devtools-web` (web e2e), and `svelte-qml-test-probes` (`HORIZON_TEST_PROBES=1`, set by `horizon-check.mjs` and `horizon-stage.test.mjs`). Default production builds resolve `FormulaProbesStub.svelte`. App.svelte no longer defines `formulaProbeSnappy`, `applyFormula*`, or `onFormulaCmdKey`; the handler and hidden `formula-cmd` target live in the probe component.

Rebuilt default bundles (`dist/horizon/app.mjs`, `dist/horizon/web.mjs`, `dist/horizon-e2e-prod/web.mjs`) with `DEVTOOLS` unset. `rg -c "formula-cmd|formula-probe-snappy|formula-probe-duration|onFormulaCmdKey|formulaProbeSnappy|horizonFormulas"` returns no matches in all three (exit 1). The stage-test and devtools web bundles still contain the probe strings.

Made Qt formula overrides session-only in memory: `runtimeStorage()` no longer falls back to `getStorage()`, so only browser `localStorage` persists. `readSheet()` now reports `persistence: 'session'` and `storageKey: null` on Qt, and `localStorage` plus the key on web. Updated MCP `sheet` and `setFormula` descriptions to match. Added a pure test for session-only reporting.

Verification: `node --test test/horizon-formula-sheet.test.mjs test/horizon-devtools.test.mjs` 10 passed; `just horizon-check --stage test_formulaSheetLiveEditInvalidFallbackAndReset` 3 passed; `pnpm test:e2e:horizon -g "formula"` 4 passed; `trellis issue check TRL-22` 6/6 passed.

**Trap:** When adding a test-only hook to `App.svelte`, gate it through a conditional import with a production stub; a direct `{#if}` or handler in App.svelte keeps the string in default bundles even when the branch is false.
**Look at:** `apps/compositor/src/probes/FormulaProbes.svelte`, `apps/compositor/src/motion/formula-sheet.js:327`, `packages/svelte-qml/build.mjs:31`

## 2027-01-01 · strategist · ship

Reviewer revalidation returned **REVIEW: PASS**; recorded on review child **TRL-72** and closed both TRL-72 and **TRL-22**. Wedge committed on `main` at `d3268cc1` after partial-staging only the TRL-22 hunks from the shared dirty files (`App.svelte`, `tst_horizon_stage.qml`, `horizon-web.spec.ts`). Targeted gates green: QML stage 3 pass, web `-g "formula"` 4 pass, pure formula/devtools 10 pass, `trellis issue check TRL-22` 6/6, default prod bundles 0 probe matches. Advisory follow-ups: AC1/AC2 prose-only on graph, duplicated ease strings in formula-motion, no upper clamp on tree duration.
