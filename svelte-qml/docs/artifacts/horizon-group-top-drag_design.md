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
- Ghost: translucent card outline (accent 1px, `cb-1` fill, radius 10px) tracks
  the pointer at 30px offset, sized to the source pane, with tab label pill.
- Drop targets:
  - Pane edge (left/right/top/bottom): split the target's parent and place the
    dragged group as a sibling on that side using the existing edge-ghost style.
  - Tab bar center: move all dragged tabs into the target pane at the active
    insertion index (same as multi-tab drag commit).
  - Workspace outer edge: move group to root edge; dropping onto itself cancels.
  - Invalid (nested group dropped into its own descendant, or min-size cannot
    fit): red dashed outline + on release, 340ms shake on target, no mutation.
- During drag, disable source clicks/activation; Escape or pointercancel cancels
  with no mutation. Motion follows existing pointer drag (no eased ghost; rAF
  lerp), and drop commit animates via existing reflow.

## Interaction matrix

| State | Input | Output / motion |
| --- | --- | --- |
| Idle | hover top-bar spacer | grab cursor, subtle bar highlight |
| Armed | pointerdown + move >4px | source dims 55%, ghost appears at pointer +30px |
| Over valid edge | drag to pane outer 25% | accent edge hint appears, target rect updates |
| Over tab bar | drag to target tab strip | insertion marker between tabs |
| Over workspace edge | drag to root border | root split hint at outer edge |
| Over invalid | drag to descendant/self/too small | red dashed ghost/hint; release shakes target |
| Drop valid | pointerup | commit group move; source/target reflow; ghost clears |
| Cancel | Escape / pointercancel / release outside | ghost disappears, no config mutation |
| Reduced motion | motionTier reduced/none | same states minus transitions; drop instant |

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
