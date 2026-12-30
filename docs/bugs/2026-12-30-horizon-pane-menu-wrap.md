# Horizon pane action menu wraps labels and clips at stage edges

**Status:** fixed in the working tree, uncommitted as of 2026-12-30

## Symptom

At 1920×1080 the pane action menu (`⋯` in the tab bar) wrapped labels such as
“Move Group Left” onto two lines, clipped shortcut hints, and could extend
past the bottom edge of the stage. The nested group menu had the same issue.

## Root cause

- **Confirmed:** the menu had a 184 px target width and rows with
  `justify-between` but no `whitespace-nowrap`/`shrink-0`, so long labels
  shrank and wrapped while shortcuts were squeezed.
- **Confirmed:** the Y clamp assumed a fixed 128 px menu height, far shorter
  than the real 280–308 px menu, and X was not clamped to the stage.
- **Confirmed:** `GroupContent.svelte` mirrored the old layout for nested
  pane menus.

## Fix

- `Stage.svelte` and `GroupContent.svelte`: `PANE_MENU_WIDTH = 232`, explicit
  menu width, labels `whitespace-nowrap`, shortcuts `shrink-0 whitespace-nowrap`,
  rows `gap-2`, and height-aware X/Y clamping.
- `Stage.svelte` computes menu height from the actual row count including
  optional ungroup/pin/new-group rows and both separators;
  `GroupContent.svelte` uses its 6–7 rows plus one separator, and its portal
  menu now carries `absolute z-[9000]` so `x`/`y` position it on the web too
  instead of landing at the portal origin.
- `test/qml/tst_horizon_visual.qml`: assert the opened pane menu is 232 px
  wide.

## Verification

- Playwright at 1920×1080: menu rect `232×308` at `(680, 81)`, every row is
  28 px high with `scrollWidth <= clientWidth` and no wrapped text. Nested
  group menu measured `232×215` at `(673, 118)` with no row overflow or console
  errors.
- `just horizon-check --visual` (QML visual check including the menu width
  assertion).
- `just horizon-check --stage --no-build`: 57 passed.

## Lesson

Menu geometry should be derived from the row count and content width instead
of a guessed fixed height or width. If labels use `justify-between`, mark both
sides `whitespace-nowrap` and give the trailing shortcut `shrink-0`; clamp the
plate to both stage axes so it cannot fall off-screen.
