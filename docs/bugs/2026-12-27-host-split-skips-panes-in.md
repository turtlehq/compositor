# Host and menu splits skip `panesIn`

**Status:** fixed in the working tree, uncommitted as of 2026-12-27

## Symptom

Pointer splits from the pane actions menu, and other host `setConfig()` mutations, jumped to the new layout with no pane reflow. Tab-drop splits and pointer closes still animated. Keyboard splits were already instant, so the missing motion was easy to miss until a menu split popped.

## Root cause

`HorizonLayout` started `startReflowAnimation` only from the pointer-drop and tab/group-close paths. Host splits go through `setConfig()` on `+page.svelte`, which updates the solved rects without calling the animator.

- **Confirmed:** menu Split Right and host `setConfig()` splits left panes at their final rects with no `transform` / `clip-path` reflow styles. Drop and close still started the animator.
- **Confirmed:** keyboard splits must stay instant (`panes.pointerOnly`). A shared layout-diff watcher therefore has to keep the last input cause, or Ctrl+\ would inherit the previous pointer click and animate.

## Fix

- `src/lib/HorizonLayout.svelte`: capture-phase `keydown` / `pointerdown` listeners record `lastMotionCause`. A `$effect.pre` on solved pane rects starts `startReflowAnimation(before, lastMotionCause)` when pane ids or rects change. Resize, tab drag, and stage-measure changes skip motion. Drop and close no longer start reflow themselves; close still spawns retiring ghosts.
- `src/lib/core/motion.ts`: `layoutPaneRectsChanged` ignores subpixel noise.
- `src/lib/motion.ts` / `src/lib/motion.smoke.ts`: export and cover the helper.

## Verification

- `bun src/lib/motion.smoke.ts`: ok
- `pnpm check`: 0 errors
- Browser demo at `http://127.0.0.1:7777/` in an isolated Playwright context:
  - Pointer menu Split Right: 4 to 5 panes, clip/translate reflow, settled
  - Ctrl+\ split: 4 to 5 panes, no reflow styles (brief `data-hl-enter` fade only)
  - Tab drop split onto a pane edge: 4 to 5 panes, reflow styles present
  - Pointer Close pane on the single-tab Terminal pane: 4 to 3 panes, clip reflow and retiring ghost
  - After a keyboard split, a later pointer Split Right still animates
- Not run: `bun run agent:smoke` (Playwright Chromium cache mismatch: looks for `chromium_headless_shell-1248`, cache has `1260`), full e2e suite, native Electrobun window

## Lesson

- If only some mutation paths call the animator, host `setConfig()` will silently skip motion. Drive reflow from solved-rect diffs, not from each call site.
- Keyboard vs pointer is an input-cause problem, not a layout-diff problem. Record cause in the capture phase so host shortcut handlers still see it, and keep `pointerOnly` on the `panes` leaf.
- When sampling motion, treat inline `transform` / `clip-path` as reflow. New panes also fade via `data-hl-enter`, which is not keyboard spatial motion.
- After a keyboard split, the focused pane can sit near `minPaneW`. A later menu Split Right on that pane may no-op; split a wider neighbor instead of reading it as a motion regression.
