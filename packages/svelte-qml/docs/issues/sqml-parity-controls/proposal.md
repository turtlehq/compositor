# Proposal: svelte-qml parity — slice 4 controls & FX

**Parent epic:** `docs/issues/sqml-parity-epic.md`  
**Depends on:** `sqml-parity-flex` (PASS)  
**Status:** Queued for architect

## Problem (playground audit)

| Symptom | Target |
|--------|--------|
| QML Slider thumb does not drag / value stuck | QML |
| FX tab: `transition-*` / opacity animations missing or wrong | QML |
| FX animate-spin row: styling/layout unlike Web | Web + QML |
| Bits Slider (Controls tab) may share Slider root cause | QML |

## Hypothesis

- Slider: pointer capture / `MouseArea` mapping or `bind:value` sync on QML `Slider` adapter.
- Transitions: `tw.js` or style IR emits duration/easing but QML items lack `Behavior` / number animations on layout paint props.
- animate-spin: `@keyframes` + `animation-*` path differs between Web CSS and QML `RotationAnimation` on detach (gotcha 2026-12-24).

## In scope

- `src/bits/Slider.svelte`, QML slider element in `src/renderer.js` / `src/tw.js`
- `examples/EffectsGrid.svelte`, transition utilities
- `test/renderer-lifecycle.test.mjs` (animate-spin regression)
- New targeted tests where automatable

## Out of scope

- Matter elastic scroll (slice 5)

## Draft success

- Slider drag updates bound value on QML VM
- FX grid shows visible transitions on toggle/hover rows
- `pnpm check` + `pnpm test:e2e` green
- Manual FX + Bits Controls on `just web` / `just dev`