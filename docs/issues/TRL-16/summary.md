# TRL-16 — Spec: floating window geometry measured against the desktop

**Status:** queue (spec ready for Executor)
**Parent:** TRL-14 cohesion audit, finding F3 · Related: ADR-0005, TRL-12
**Labels:** `spec`, `needs-e2e`

## Summary

Floating windows do not follow the pointer. Measured on 2026-12-26 at 1280×720 with
the Editor window preset (903px window on a 1254px desktop):

| Input                                 | Expected           | Actual                 |
| ------------------------------------- | ------------------ | ---------------------- |
| Drag title bar 100px right, 40px down | 100, 40            | 138, 52                |
| Drag right edge 100px left            | −100               | −164                   |
| Arrow key                             | 16                 | 22                     |
| Grow to full width                    | inside the desktop | 8px past its left edge |

**Cause 1.** `FloatingPaneFrame.svelte` reads its "host" as `dragHost.parentElement`.
`dragHost` is `.floating-frame__pane`, so that is the window (`.floating-frame`), not
`.floating-desktop`. Resizing is worse because the reference shrinks as you drag.

**Cause 2.** `clampRect` allows a width or height of 1 and also reserves an 8px margin,
so a full-size window gets a negative position.

Keyboard move (arrows) and resize (Shift+arrows) already exist and are reachable by
Tab. They need correct geometry and tests, not a redesign.

**In scope:** measurement, clamping, extraction of pure geometry, tests.

**Out of scope:** new chords, snapping, keyboard control of the north and west edges,
drag animation, how rects are stored.

## Design

1. **Measure the desktop.** Resolve the desktop element once (from the frame root's
   parent, or passed in by `FloatingDesktopHost`) and use it in both `onPointerMove`
   and `onFrameKeydown`. Do not look it up by a class name shared with the engine.
2. **Extract** `clampRect`, `applyResize` and a new `nudgeRect` into
   `src/routes/compositor/floatingGeometry.ts` as pure functions of
   `(rect, desktopSize, limits)`.
3. **Clamp size before position.** Maximum width is `1 - 2 * margin / desktopWidth`,
   likewise for height; never below the existing minimums.
4. **West and north resize** keep the opposite edge fixed when the minimum size or the
   desktop edge is reached.

## Edge cases

| Case                                            | Expected                                  |
| ----------------------------------------------- | ----------------------------------------- |
| Window maximized on the desktop                 | arrows and drags do nothing (as today)    |
| Focus inside a tab, input or menu               | arrows are not intercepted (as today)     |
| Desktop too small for minimum size plus margins | minimum size wins; position is the margin |
| Saved rect outside the new limits               | corrected on the next move or resize      |
| Desktop has zero size                           | no-op                                     |

## Acceptance criteria

- test:pnpm check
- test:bun run test:unit-smoke (new `src/routes/compositor/floatingGeometry.smoke.ts`)
- test:pnpm exec playwright test e2e/floating-geometry.spec.ts (new), each within 1px:
  title-bar drag and edge resize match the pointer, arrows move 16px, Shift+arrows
  resize 16px, and no input pushes the window outside the desktop's 8px margin
- test:pnpm exec playwright test e2e/floating-desktop.spec.ts e2e/floating-drop-zones.spec.ts
