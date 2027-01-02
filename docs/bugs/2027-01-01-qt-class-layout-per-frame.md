# Qt interactions reran class parsing and layout on every frame

## Symptom

After driving Qt `requestAnimationFrame` from `FrameAnimation`, tab switches, sidebar open/close, and pin animations still felt heavier than the same interactions on web. A profile showed 27 to 41 layout passes and 713 to 1066 class applications during a single 900 ms interaction.

The surface was not GPU bound: QSG timings averaged 0 to 2 ms. Main-thread JavaScript was the bottleneck.

## Root cause

**Confirmed:** `packages/svelte-qml/src/renderer.js` re-ran `applyClasses` whenever Svelte's custom renderer wrote a `class` attribute, even when the string was unchanged. A faster render loop writes the same state more often, so this turned into repeated token parsing, property assignment, and layout scheduling.

**Confirmed:** `packages/svelte-qml/src/tw.js` called `scheduleLayout(element)` at the end of every `applyClasses` call, including for transform, opacity, color, border paint, and shadow classes that cannot change box geometry. A class-driven `translate-x-*` or `opacity-*` change still invalidated layout for the whole subtree.

**Confirmed:** `renderer.setAttribute` scheduled layout for every passthrough geometry write even when the new value equaled the stored one.

## Fix

- `packages/svelte-qml/src/renderer.js`:
  - Ignore `setAttribute` writes that repeat the stored `class` string. The same string cannot change the rendered result.
  - Ignore passthrough attribute writes whose value is unchanged.
- `packages/svelte-qml/src/tw.js`:
  - Compute a layout signature from the element name, the parsed `layout` object, text-metric outputs (`font.*`, `wrapMode`, `lineHeight`, `elide`, `maximumLineCount`, `textFormat`), anchor keys, `extra.textLine`, and `extra.leadingPx`.
  - Schedule layout from `applyClasses` only when that signature changes.
  - Keep scheduling layout for width, height, padding, flex, grid, position, visibility, and font-metric classes. Only render-only class changes skip it.
- `packages/svelte-qml/test/class-layout-schedule.test.mjs`: four regression tests covering layout skips for paint and effects, layout scheduling for size and font changes, duplicate class writes, and duplicate geometry writes.
- Web already uses native `requestAnimationFrame` and DOM CSS, so `renderer-web.js` and the web target need no matching change.
- No ADR needed: this is a bug fix that preserves the existing layout contract.

An attempted follow-up skipped layout for changed `x` and `y` writes. That broke popover grow-from-trigger positioning in the motion and pickers tests, because absolute placement and final geometry rely on a layout flush after attribute writes. The skip was reverted; only no-op writes skip now.

## Verification

Instrumented lean Qt profile (`profile_lean.qml` against `dist/prof2/Host.qml`, same profiler before and after):

| Interaction | Layout ms | Class calls | Class ms | Max frame gap |
| --- | --- | --- | --- | --- |
| Tab to notes | 98 to 86 | 910 to 19 | 114 to 3 | 18 to 26 ms |
| Tab back to main | 115 to 62 | 976 to 36 | 136 to 6 | 30 to 29 ms |
| Sidebar left open | 140 to 113 | 1066 to 112 | 144 to 30 | 74 to 30 ms |
| Sidebar left close | 55 to 68 | 541 to 6 | 70 to 1 | 51 to 38 ms |
| Pin open | 34 to 29 | 312 to 0 | 45 to 0 | 21 to 23 ms |
| Pin escape | 15 to 12 | 12 to 0 | 3 to 0 | 27 to 25 ms |

- `node --test test/*.test.mjs` in `packages/svelte-qml`: 482 tests, 481 pass, 1 skipped, 0 fail.
- `just verify-static`: PASS.
- Targeted serial QML stage checks for the eight tests that flaked under a parallel `horizon-fast` run: 10 passed, 0 failed. The remaining failures in that sharded run match the pre-existing clean-baseline set from unrelated dirty-tree work.
- `just test-compositor-web`: 39 passed, 1 failed (`window tab motion follows the reveal-underneath contract on the web target`, from unrelated in-progress `Stage.svelte` work). This change touches the Qt renderer and class parser only; the web bundle does not include `tw.js`.

## Lesson

A `requestAnimationFrame` fix can expose the work each frame was already doing. Treat repeated writes of the same class or attribute as no-ops, and let class parsing drive layout only when the class output can change box size or flow. Do not skip layout for changed absolute geometry: layout owns the final placement plus `onLayoutFlush` consumers.
