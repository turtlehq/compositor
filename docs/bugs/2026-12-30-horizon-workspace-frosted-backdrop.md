# Horizon workspace frosted glass lost its blurred backdrop

**Status:** fixed in the working tree, uncommitted as of 2026-12-30

## Symptom

With the default Glass look, the sharp L0 wallpaper showed straight through the
panes; the workspace no longer looked frosted. Sidebars and overlays still used
their frosted plates, so only the main stage was affected.

## Root cause

- **Confirmed:** the flat-stage refactor replaced the L1 `workspace-card` with
  `workspace-area` and dropped the `wallpaper-blur` image, `workspace-glass-tint`
  box, and glass border that lived inside the card. Panes still emit translucent
  `HL_GLASS` surfaces, so they composited directly over the sharp wallpaper.

## Fix

- `svelte-qml/examples/horizon/App.svelte`: inside `workspace-area`, when the
  material is glass and panes exist, mount `wallpaper-blur` (blurred, saturated
  wallpaper aligned 1:1 with the L0 bed via `wsRect`) plus `workspace-glass-tint`
  beneath the workspace deck.
- `svelte-qml/test/qml/tst_horizon_stage.qml`: assert the blurred backdrop is
  mounted in glass mode, removed in solid mode, and removed when the workspace is
  empty.
- `svelte-qml/e2e/horizon-web.spec.ts`: assert the web target renders the
  `wallpaper-blur` image with a CSS `blur(...)` filter.

## Verification

- `just test-horizon-web`: passes (Chromium, dark and light).
- `just horizon-check --stage`: passes.
- `just horizon-check`: pure JS tests pass.

## Lesson

When refactoring the workspace shell, keep the glass backdrop paired with the
translucent glass tokens. A pane's alpha tint only reads as frosted glass when a
blurred copy of the wallpaper sits behind it; replacing the card wrapper must
carry the backdrop over, not only the stage.
