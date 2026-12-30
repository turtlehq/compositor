# Horizon pane wells and sidebars sat 1px down/right inside bordered cards

**Status:** fixed in the working tree, uncommitted as of 2026-12-30

## Symptom

- Deterministic keyframe geometry failed: every `pane-well-*` was 1px right
  and 1px down (`x: expected 13, got 14`, `y: expected 47, got 48`).
- `test_zyWindowToolbarUnderTabs` expected `wellMain.y` to equal
  `toolbarMain.y + toolbarMain.height + gap` (75) but measured 76.
- The visible effect was the content well and sidebars sitting one pixel
  inside the pane's border instead of lining up with the tab bar, toolbar and
  content rects.

## Root cause

- **Confirmed:** the QML layout engine reserves a bordered box's border for
  absolutely positioned children (`layoutAbsoluteChildren` starts children at
  `borders(node)`), matching CSS absolute positioning against the padding box.
- **Confirmed:** `Stage.svelte` positioned the well and the new sidebar cards
  from `contentRectForPane` values, which already include `borderWidth`. The
  outer pane card also has `border` (1px), so dropping the old `- borderWidth`
  compensation counted the border twice. `GroupContent.svelte` had the same
  missing compensation for its well and sidebars.

## Fix

- `svelte-qml/examples/horizon/Stage.svelte`: subtract `borderWidth` from
  well/sidebar x and y inside the bordered pane card.
- `svelte-qml/examples/horizon/GroupContent.svelte`: subtract
  `HORIZON_METRICS.borderWidth` from the nested well/sidebar x and y.

## Verification

- `node --test test/horizon-keyframes.test.mjs`: deterministic QML keyframes
  match again.
- `node scripts/horizon-check.mjs --stage --visual --js`: 47 JS, 3 visual,
  76 QML stage tests pass.
- `pnpm test:e2e:horizon`: 16 Playwright tests pass.

## Lesson

When a CSS-like layout engine adds border offsets to absolute children, a
server-computed content rect that already includes `borderWidth` needs that
value removed before passing it as the child's `x`/`y`. Breaks here show up as
a uniform 1px shift in geometry goldens; check whether the change removed an
existing `- borderWidth` compensation rather than regenerating the goldens.
