# Spec: svelte-qml parity — slice 3 flex height

**Parent epic:** `docs/issues/sqml-parity-epic.md`  
**Depends on:** `sqml-parity-dropdown` (PASS)  
**Status:** Review pass (strategist: next slice)

## Problem

Demo tabs **Tasks** and **Bits (Menus & Split)** rely on nested `flex-1`, `min-h-0`, and `overflow-y-auto` to match browser layout. QML layout diverges:

| Symptom | Target |
|--------|--------|
| Task composer row sits mid-column or top instead of below scrollable list | QML (Web reference) |
| Task list does not shrink; whole App scrolls as one column | QML |
| Splitter panes hug content; handle/panes not filling tab height | QML |
| `flex-1` tab body never receives stage remainder below chrome | QML |

## Root cause (confirmed)

1. **`App.svelte`:** Root uses `overflow-y-auto` on the full shell. The active tab (`Tasks`, `Bits`) has `flex-1` but the parent does not establish a **bounded flex column** (`flex-1 min-h-0`), so `flex-1` children measure to content height on QML instead of sharing viewport space.
2. **`layout.js`:** Column `flex-1` + `overflow-y-auto` shrink behavior is covered by unit tests for generic trees, but **stage-sized root → tab → flex-1 → scroll list → footer** chain is not asserted; edge cases in `autoMinHeight` / `justifyContent` may still mis-place the footer row.
3. **`Splitter.svelte`:** Pane sizes depend on `getRect(groupEl)`; without a definite group height, `containerDim` stays at default and panes use intrinsic height only.

## Decisions

1. **App shell (both targets):** Replace page-level scroll with a bounded column:
   - Outer: `flex flex-col h-full min-h-0` (drop `overflow-y-auto` on shell).
   - Wrap `{#if}` tab body in `<box class="flex flex-col flex-1 min-h-0">`.
   - Keep `overflow-y-auto` only on intentional scroll regions (Tasks list, Primitives page, etc.).
2. **Bits:** Menus tab subtree keeps `flex flex-col flex-1 min-h-0` through `Splitter` (`class` already includes `flex-1`; verify parent chain).
3. **Layout engine:** Fix only what fixture tests prove; no broad flex rewrites. Prefer aligning measure/layout with CSS flexbox §9.7 for **column + flex-1 scroll child + shrink-0 footer**.
4. **Splitter:** After (1), `bindGroup` microtask + `onLayoutFlush` optional second measure if group height still 0 (only if tests require).
5. **Web:** Should not regress; `pnpm check` + existing flex suite must stay green.

## Out of scope

- Slider, FX transitions, animate-spin (slice 4)
- Matter scroll (slice 5)
- New Playwright spec (optional follow-up `e2e/tasks-flex.spec.ts`)

## Acceptance criteria

| ID | Criterion |
|----|-----------|
| `test:pnpm-check` | `pnpm check` exits 0 |
| `test:flex-regression` | `node --test test/flex-min-height.test.mjs` — all tests green |
| `test:tasks-composer-layout` | `node --test test/flex-parity-fixtures.test.mjs` — Tasks-shaped tree on 560×460: scroll list `flex-1` height > 100; composer row `item.y` within 2px of `parent.innerBottom - composer.height` |
| `test:bits-splitter-layout` | Same file — Splitter-shaped column on 560×400: group `item.height` ≥ 300; first + second panes each `item.height` ≥ 120 |
| `test:e2e-regression` | `pnpm test:e2e` — `e2e/bits-dropdown.spec.ts` still passes |
| `manual:tasks-bits` | `just web` + `just dev`: Tasks composer at bottom, list scrolls; Bits Menus splitter fills tab height |

## Implementation notes (Executor)

| Area | Action |
|------|--------|
| `examples/App.svelte` | Bounded shell + tab wrapper (`flex-1 min-h-0`) |
| `examples/Tasks.svelte` | Add `min-h-0` on root if needed after App change |
| `examples/Bits.svelte` | Verify menus branch `flex-1 min-h-0` chain |
| `src/layout.js` | Targeted fix from failing fixture tests only |
| `src/bits/Splitter.svelte` | Layout flush remeasure if group height 0 |
| **New** | `test/flex-parity-fixtures.test.mjs` |

**Fixture sketch (Tasks):**

```
stage 560×460
└ col h-full
  └ col flex-1 min-h-0 (tab root)
      ├ header shrink
      ├ col flex-1 min-h-0 overflow-y (list)
      └ composer row shrink
```

## Related

- `test/flex-min-height.test.mjs`
- `docs/issues/sqml-parity-dropdown/summary.md`