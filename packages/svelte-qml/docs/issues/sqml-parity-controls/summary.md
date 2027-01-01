# Spec: svelte-qml parity — slice 4 controls & FX

**Parent epic:** `docs/issues/sqml-parity-epic.md`  
**Depends on:** `sqml-parity-flex` (PASS)  
**Status:** Review PASS (strategist route)

## Problem

| Symptom | Target |
|--------|--------|
| Bits **Volume** slider: drag does not move thumb / update `%` on QML | QML |
| FX toggles (shadow / blur / saturate): no animated crossfade | QML |
| FX cards: `hover:scale-105` / `active:scale-95` inert | QML |
| FX bottom row: `border-l-4`, `ring-2`, `animate-spin` box wrong size or missing chrome | QML (+ Web if broken) |

## Root cause (confirmed in code review)

### Slider (`src/bits/Slider.svelte`)

Custom slider (not native `<input type="range">`). Uses `getRect(trackEl)` and `ev.clientX` against stage coords (`events.js` `mapPointToStage` on pointerdown). Likely failures on QML:

1. **Track width 0** until first layout: `trackW` default 160; `bindTrack` only microtask-measures once.
2. **Thumb is absolutely positioned child** (`x`/`y` attrs): may not receive drags; track handlers must own capture (already do) but **move/up listeners on track only** — verify capture redirects `pointermove` to track (`events.js` active capture).
3. If `getRect` returns 0 width, `updateFromClientX` no-ops.

**Fix direction:** `onLayoutFlush` remeasure (same as Splitter); optional `bindFloatingPosition`-style hook; assert `getRect` non-zero before drag math.

### Transitions (`src/tw.js`)

`transition-*` + `duration-*` populate `trans` and call `animateProp` only when `element.twMounted` is true (`applyClasses` ~2138). Toggles on FX buttons should animate **color/border/opacity** after first paint. Gaps:

- **`scale` / `rotation` in `transition-all`:** `animateProp` must map to `item.scale` / transform stack; verify hover scale is separate issue.
- **`hover:scale-105`:** No bare `scale-*` utility found in `tw.js` (only `scale-down` token table); hover scale on FX cards is currently **unimplemented**, not just unanimated.

### animate-spin row

`animate-spin` attaches `RotationAnimation` in `applyExtras`. Regression covered by `test/renderer-lifecycle.test.mjs`. FX row also needs **`border-l-4`**, **`ring-2`**, fixed **`size-4`** on spinner box — verify parsers emit `border.width` / ring props.

## Decisions

1. **Slider:** QML + Web share one component; fix measurement + pointer path, not a QML-native `Slider` type.
2. **Transitions (MVP):** FX button toggles must animate `color`, `border.color`, `opacity` over `duration-150` when classes change after mount. No full CSS transition parity in this slice.
3. **Hover scale:** Implement minimal `scale-*` + `hover:` variant application (at least `scale-105`, `scale-95` for FX/Bits) OR drop hover scale from FX demo and document; **prefer implement** for parity.
4. **FX chrome:** `border-l-4` and `ring-2` on tier-3 row must render on QML within 1px of Web.
5. **Regression:** Do not break `animate-spin` detach semantics (existing lifecycle test).

## Out of scope

- Matter scroll (slice 5)
- Full `transition-transform` on layout-driven width/height
- All Tailwind scale steps

## Acceptance criteria

| ID | Criterion |
|----|-----------|
| `test:pnpm-check` | `pnpm check` exits 0 |
| `test:renderer-regression` | `node --test test/renderer-lifecycle.test.mjs` — 4/4 |
| `test:slider-qml-mock` | `node --test test/slider-controls.test.mjs` — mocked stage coords + `getRect` → `updateFromClientX` changes value |
| `test:transition-toggle` | Same file — element with `transition-colors duration-150` calls `animateProp` (or behavior) on second `applyClasses` after `twMounted` |
| `test:e2e-regression` | `pnpm test:e2e` — existing `e2e/bits-dropdown.spec.ts` passes |
| `manual:bits-slider` | QML: Bits → Controls → drag Volume slider, `%` updates |
| `manual:fx` | QML + Web: FX toggles animate; tier-3 row shows spin + border-l + ring |

## Implementation notes (Executor)

| File | Notes |
|------|--------|
| `src/bits/Slider.svelte` | `onLayoutFlush` on track; guard `r.width`; consider `pointerdown` on track only |
| `src/tw.js` | `scale-105` / `scale-95` (or arbitrary scale); `hover:` + `active:` apply to `item.scale`; ring/border-l parsers if missing |
| `src/events.js` | Only if capture/move still wrong after Slider fix |
| `test/slider-controls.test.mjs` | New |

## Related

- `docs/issues/sqml-parity-portal` gotcha: animate-spin detach
- `examples/EffectsGrid.svelte`, `examples/Bits.svelte`