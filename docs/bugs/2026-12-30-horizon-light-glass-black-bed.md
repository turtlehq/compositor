# Horizon light glass sat on the dark solid bed

**Status:** fixed in the working tree, uncommitted as of 2026-12-30

## Symptom

Switching the Horizon web preview to a light system scheme left the stage washed out. Pane wells turned pale gray, toolbars and tab strips sat as mid gray, and the gutters stayed black.

## Root cause

- **Confirmed:** Horizon follows `prefers-color-scheme` and applies the Turtle light palette, including white-alpha glass. The default wallpaper stayed `solid-black.png`, so those translucent panes composited over black. Gutters showed the black bed. Toolbar glass at half the `L2` alpha stayed much darker than the stacked well.
- **Confirmed:** solid light mode did not use the wallpaper and kept the Turtle light ladder (`#ebebeb` → `#fafafa`). It was tight, and readable.
- **Confirmed:** `paletteFromSystem('light')` mixed higher layers toward the dark foreground, so `L3` and the active tab were darker than `L0`.

## Fix

- `svelte-qml/examples/horizon/palette.js`: the default solid wallpaper follows the scheme (`solid-black.png` / `solid-light.png`). The system light ladder climbs toward white. Nested light solids step lighter than the parent card. Light glass toolbars use the opaque `#f0f0f0` fill, because a lower white-alpha strip disappears into the near-white well.
- `svelte-qml/examples/horizon/assets/solid-light.png`: 1×1 light `L0` bed (`#ebebeb`).
- `svelte-qml/examples/horizon/App.svelte`: wallpaper refresh passes the active scheme.
- Tests: palette wallpaper + light system ladder, QML default wallpaper label, web light-scheme bed.

## Verification

- `node --test test/horizon-palette.test.mjs`: 8 passed.
- `just horizon-fast test_glassDefaultsAndLookToggles`: JS suite and the QML wallpaper default passed.
- Web: `light scheme paints glass over the light solid bed` and the dark toolbar borderless case passed.
- Live web preview in light glass: bed and gutters `#ebebeb`, toolbar `#f0f0f0`, well near white. Dark web and the live Qt window stayed on the black bed.
- Qt light scheme was not forced: this machine stayed in Dark appearance, and Horizon follows the system scheme.

## Lesson

White-alpha glass needs a bed in the same scheme. A dark default wallpaper makes light mode look like fog over a black frame, even when the light tokens themselves are correct.
