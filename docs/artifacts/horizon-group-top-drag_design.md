---
version: 0.1
name: Horizon group top-bar drag
description: Dragging a whole pane/group by its top bar spacer, with drop targets and cancel states.
colors:
  background: "#0a0909"
  surface2: "#242120"
  surface3: "#363331"
  active: "#464341"
  popover: "#1f1d1c"
  border: "#5e5854"
  text: "#ece7e2"
  muted: "#9a918a"
  accent: "#5ab6f8"
  danger: "#f06a62"
rounded:
  panel: 10px
  tab: 4px
spacing:
  unit: 6px
  tabGap: 4px
components:
  tabbar-spacer:
    height: 24px
    cursor: grab
    activeCursor: grabbing
  drag-ghost:
    outline: "{colors.accent}"
    fill: "{colors.active}"
    opacity: 0.88
    previewFillAlpha: 0.16
  drop-hint:
    edge: "{colors.accent}"
    fillAlpha: 0.16
  invalid-drop:
    border: "{colors.danger}"
---

# Horizon group top-bar drag — TRL-11

## Overview

Scoped design for TRL-10: let users drag a full group/pane by the empty top-bar
spacer of a pane card (the fill between tabs/add and the pane menu), move it to
another pane edge, nested group, or workspace edge, and reorder whole groups
without splitting tabs individually. Applies to `svelte-qml/examples/horizon`
(`Stage.svelte`, `App.svelte`, `GroupContent.svelte`) and aligns with the
horizon-layout `TabGroup.svelte` `__tab-bar-drag` prior art.

## Layout

- Drag handle: the tab-bar spacer area (`flex-1` fill between add-tab and pane
  actions) plus a dedicated 24px hit zone when the bar is narrow. No visible
  handle line at rest; cursor changes to grab on hover and grabbing while active.
- The whole pane is the dragged object: its tabs, active tab, nested group
  layouts and owners move together. The source pane dims to 55% opacity while
  dragging (no layout reflow during drag).
- Drag chassis: a floating pane-sized chassis (`group-drag-ghost`) lifts from
  the source pane rect, keeps the grabbed pane point anchored to the pointer,
  and follows motion through the shared rect lerp (`GHOST_LERP_SPEED`). While
  free-following, the source pane chrome and active view are hidden and their
  live rendering is mirrored into the chassis (glass backdrop included), so
  the actual pane content floats under the pointer; the source dims to 55%
  only for target-preview/blocked states where the chassis becomes an outline
  hint. Drop targets:
  - Pane edge (left/right/top/bottom): the chassis morphs over 220ms
    (`DRAG_MORPH_DURATION_MS`) into the half-pane drop preview (`hover.ghostRect`)
    with accent border and 16% accent fill; the release commits the split.
  - Pane center: the chassis morphs to the full target pane preview; the release
    merges the dragged tabs into that pane.
  - Tab bar center: the chassis keeps following the pointer at source pane size
    while the tab-slot insertion marker (`drop-ghost`) shows the insert point.
  - Workspace outer edge: move group to root edge; dropping onto itself cancels.
  - Invalid (outer group over a nested pane, or min-size cannot fit): the
    chassis stays over the target in danger colors; release shakes the target
    with no mutation. Dropping onto the source pane has no target and cancels.
- On a valid drop the chassis settles from its current rect into the landing
  pane rect over 220ms and fades after 45% progress. Escape/pointercancel
  settles it back to the source pane rect, then clears; reduced motion snaps
  and clears without easing. Drop commit still uses the existing reflow.

## Interaction matrix

| State | Input | Output / motion |
| --- | --- | --- |
| Idle | hover top-bar spacer | grab cursor, subtle bar highlight |
| Armed | pointerdown + move >4px | source lifts/hides, pane-sized live chassis follows pointer at refined grab point |
| Over valid edge | drag to pane outer 25% | chassis morphs (220ms) to half-pane accent preview |
| Over pane center | drag to pane middle | chassis morphs to full-pane accent preview |
| Over tab bar | drag to target tab strip | live chassis follows pointer; insertion marker between tabs |
| Over workspace edge | drag to root border | root split preview at outer edge |
| Over invalid | drag to nested pane/too small | danger-colored chassis/hint; release shakes target |
| Drop valid | pointerup | commit move; chassis settles into landing pane rect and fades; layout reflows |
| Cancel | Escape / pointercancel / release outside | chassis settles back to source pane, fades, no mutation |
| Reduced motion | motionTier reduced/none | same states minus morph/settle easing; drop instant |

## Accessibility

- Pointer drag is primary; keyboard fallback: pane actions menu gains “Move
  group left/right” (or focus group header + Alt+Arrow to move group) so drag
  has a non-pointer path. Focus returns to the moved group's active tab after
  commit or cancel.
- Spacer is `aria-label="Drag group"` with `role="button"`? Use a button-like
  draggable region only when interactive; avoid trapping Tab. Provide
  `aria-describedby` hint and announce drop result via live region.
- Touch: long-press (300ms) on spacer starts drag on touch pointers; cancel on
  pointercancel. Respect `prefers-reduced-motion` and Horizon `motionTier`.
- Contrast: accent edge hint >=3:1 against L0/L2; invalid danger #f06a62.

## Components

- `Stage.svelte`: tab-bar spacer becomes `bar-drag-handle` with pointerdown/
  move/up/cancel; extends `dragState` with `kind: 'group'`; reuse existing
  `externalDrag` / `dropHover` geometry for target resolution.
- `GroupContent.svelte`: nested pane spacer emits group drag start upward with
  groupId + paneId; nested drop targets.
- `App.svelte`: commits group moves by relocating pane/group node in
  `config.root` or groupLayouts; blocks cycles (dropping ancestor into
  descendant); updates active/focus state.
- `PaneActionsMenu.svelte` / pane menu: keyboard group move actions.

## Do's and Don'ts

- Do reuse existing drop-ghost, edge-hint, shake, and reflow primitives.
- Do preserve view mount identity (`Mount: 1`) across group moves.
- Don't visually reflow panes while dragging; only commit on drop.
- Don't allow dropping a group into its own nested descendant.

## Open for Architect

- Exact pure helper API for relocating a group node in `LayoutConfig` (extract
  to `horizon-core.js` vs local Stage helper) and cycle guard.
- Whether center-tabbar merge is allowed for group drag (design recommends
  merging tabs; alternative is split-only).
- Keyboard chord for move group left/right (Alt+Shift+Arrow vs menu-only).
- Touch long-press threshold and whether mobile breakpoint disables top-drag in
  favor of menu actions.
