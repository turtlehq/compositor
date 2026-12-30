# Horizon panes darkened instead of lightening where they overlapped

**Status:** fixed in the working tree, uncommitted as of 2026-12-30

## Symptom

With the default Turtle dark palette, glass panes stacked darker where their
translucent surfaces overlapped instead of stepping lighter into the foreground.

## Root cause

- **Confirmed:** `turtlePalette()` built every `HL_GLASS` / `HL_NESTED` layer
  from `glassTint`. The dark branch set `glassTint: '#161616'`, so dark mode
  emitted near-black alpha surfaces (`#161616` + 7.5% alpha) that composited
  toward black over the wallpaper and darkened further on every overlapping
  layer. The light branch already used a white surface tint.
- The brand glass steps are white-alpha in both schemes; the dark scrim is a
  separate layer, not the surface tint.

## Fix

- `svelte-qml/examples/horizon/palette.js`: replace `glassTint` with
  `glassSurface: '#ffffff'` in both `TURTLE_BRAND` branches and generate
  `HL_GLASS` / `HL_NESTED.glass` from it. Dark-mode surface alphas are tuned
  down (2.5 / 4.5 / 7 / 10) so the glass tint stays subtle.
- `svelte-qml/test/horizon-palette.test.mjs`: assert dark and light glass layers
  are white-alpha so stacking lightens.

## Verification

- `node --test test/horizon-palette.test.mjs test/web-classes.test.mjs` — 13 pass.
- `just horizon-check --stage --no-build` — 68 QML stage tests pass.
- Web dark/light token check: both schemes now publish white-alpha glass.

Lesson: a dark-mode glass tint is not the same token as the dark scrim; use a
white surface tint with small alpha steps so overlap raises luminance.
