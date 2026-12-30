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
