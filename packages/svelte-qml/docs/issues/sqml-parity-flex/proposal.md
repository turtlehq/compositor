# Proposal: svelte-qml parity — slice 3 flex height

**Parent epic:** `docs/issues/sqml-parity-epic.md`  
**Depends on:** `sqml-parity-dropdown` (PASS)  
**Status:** Queued for architect

## Problem (playground audit)

| Symptom | Target |
|--------|--------|
| Tasks tab: composer pinned wrong vs Web (top vs bottom of column) | Web + QML |
| Bits **Menus & Split**: splitter panes not filling height (`fit-content` vs `h-full`) | Web + QML |
| `min-h-0` / `flex-1` chains collapse or overflow unlike browser | QML primary |

## Hypothesis

- Root chain: `App.svelte` tab body `flex-1` + `min-h-0` not propagated on QML measure.
- `measure()` content-height floor differs for nested flex columns (see `test/flex*.test.mjs` gaps).
- Web uses intrinsic height; QML flex roots get stage height incorrectly on partial trees.

## In scope

- `examples/App.svelte`, `examples/Tasks.svelte`, `examples/Bits.svelte`
- `src/layout.js` (`measure`, `layoutFlex`, `autoMinHeight`, scroll + flex-1)
- Extend `test/flex-layout.test.mjs` or `test/tw-layout.test.mjs` with Tasks/Bits fixture trees

## Out of scope

- Slider / FX (slice 4)
- Matter scroll (slice 5)

## Draft success

- Headless: Tasks composer at bottom of flex column within 2px on mock stage 560×460
- Headless: Bits splitter `flex-1` children share parent inner height
- `pnpm check` + extend e2e optional (`e2e/tasks-flex.spec.ts` later)
- Manual: Tasks + Bits Menus/Split on `just web` and `just dev`