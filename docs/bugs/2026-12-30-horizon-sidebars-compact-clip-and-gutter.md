# Horizon sidebars clipped in compact shell and glass gutter on the wrong side

**Status:** fixed in the working tree, uncommitted as of 2026-12-30

## Symptom

- In a window narrower than 1024px, clicking the navigator or inspector toggle
  did not show the sidebar. The button state and Escape/focus handling changed,
  but the drawer remained invisible.
- In the default Glass look on desktop, the inspector sidebar was flush with
  the workspace and left its 6px gutter on the window edge (right side) instead
  of between the workspace and the sidebar (left side). The navigator's gutter
  was correct on the left sidebar.

## Root cause

- **Confirmed:** compact shells (`rootSize.width < 1024`) render slot width 0
  so the workspace stays full width, but both sidebar slots kept
  `overflow-hidden`. The absolutely positioned sidebar inside a zero-width,
  clipped slot existed in the tree (which is why the structural QML test
  passed) yet painted nothing.
- **Confirmed:** the glass `sidebarLook` derived class ended in `relative`,
  appended after `absolute right-0`. In QML (and CSS cascade order) that made
  the sidebar `position: relative`, so it anchored to the slot's left edge and
  left the 6px slack on its right. In compact mode it would also start at the
  zero-width slot and run off-screen.

## Fix

- `svelte-qml/examples/horizon/App.svelte`:
  - Compact sidebar slots use `overflow-visible z-50` so the drawers overlay the
    full-width workspace instead of being clipped; desktop slots keep
    `overflow-hidden` for the resize animation.
  - Removed `relative` from glass `sidebarLook`; sidebars stay absolutely
    positioned (`left-0` for navigator, `right-0` for inspector), placing the
    right gutter on the inspector's left.
  - Compact right resize handle follows the sidebar's new left edge.
  - Top telemetry bar right padding is now 6px to match the shell inset, and
    each status-bar stat has a leading Lucide icon (`activity`, `timer`,
    `layers`, `panels-top-left`, `file`, `columns-2`).
- `svelte-qml/src/icons/lucide.js`: added `activity`, `timer`, `columns-2`.
- `svelte-qml/test/qml/tst_horizon_stage.qml`: assert tablet drawer size,
  on-screen bounds and unclipped slots; assert the left gutter is on the
  sidebar's right and the right gutter is on its left; assert top-bar right
  inset and stat icons.
- `svelte-qml/e2e/horizon-web.spec.ts`: web parity for the gutter sides, top-bar
  inset, stat icons, and visible tablet overlay drawers.

## Verification

- `just horizon-check --stage --visual --js`: 37 JS, 3 visual, 70 QML stage
  tests pass.
- `just test-horizon-web`: 9 Playwright tests pass (including the new tablet
  drawer test and updated sidebar gutter assertions).
- Verified the live Qt app hot-reloaded the 6px top-bar inset and stat icons.

## Lesson

A zero-width slot plus `overflow-hidden` makes an element exist and fail to
paint; structural `find(...) !== null` checks are not enough for drawer tests.
Assert rendered width, position and bounds. Also avoid appending `relative` in a
derived look class after positioning classes — later position tokens override
`absolute` and silently move the anchor edge.
