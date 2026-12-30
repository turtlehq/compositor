---
version: 0.1
name: Horizon desktop responsive shell
description: Responsive breakpoints, border clipping fix, and pin dialog exit motion for the Horizon Stage shell.
colors:
  background: "#0a0909"
  surface1: "#161414"
  surface2: "#242120"
  surface3: "#363331"
  active: "#464341"
  popover: "#1f1d1c"
  border: "#4a4542"
  borderStrong: "#5e5854"
  text: "#ece7e2"
  textMuted: "#9a918a"
  accent: "#5ab6f8"
typography:
  ui: { family: system-ui, size: 12px, weight: 500 }
  mono: { family: ui-monospace, size: 10px, weight: 400 }
rounded:
  inner: 4px
  panel: 10px
  shell: 16px
spacing:
  unit: 6px
  tabGap: 4px
  panePad: 6px
components:
  shell:
    background: "{colors.background}"
    radius: "{rounded.shell}"
  pane:
    background: "{colors.surface2}"
    border: "{colors.borderStrong}"
    radius: "{rounded.panel}"
  pin:
    background: "{colors.popover}"
    radius: "{rounded.panel}"
    enterMs: 200
    exitMs: 160
---

# Horizon desktop responsive shell — TRL-7

## Overview

Scoped design for TRL-6: make the Horizon desktop shell usable on mobile/tablet,
fix pane/card borders clipped at the bottom/right, and restore a smooth pin-dialog
exit alongside the existing enter motion. Target is `svelte-qml/examples/horizon`
with the same rules applicable to the horizon-layout web/Electrobun shell.

## Colors

Use existing Horizon tokens only (`tokens.js`): L0 `#0a0909`, L1 `#161414`,
L2 `#242120`, L3 `#363331`, active `#464341`, popover `#1f1d1c`, borders
`#4a4542`/`#5e5854`, text `#ece7e2`, muted `#9a918a`, accent `#5ab6f8`. No new
palette. Glass mode uses existing `HL_GLASS` alpha tokens.

## Typography

Keep tab/status UI at 11–12px medium; monospace only for shortcut hints and
dimensions. On mobile, hide non-essential telemetry (`Leaf views`, pane/tab
counts) rather than shrinking type.

## Layout

### Breakpoints

| Breakpoint | Viewport | Shell behavior |
| --- | --- | --- |
| Desktop | ≥ 1024px | Current layout: navigator left, inspector right, 6px gutters, workspace strip bottom center, turtle mark bottom left, settings bottom right. |
| Tablet | 640–1023px | Sidebars become overlay drawers (default closed), workspace area full width. Bottom strip stays centered; telemetry collapses to `tabs · panes`. Top bar keeps ghost toggles. |
| Mobile | < 640px | Single-column shell: top bar 28px with toggles + truncated title; workspace tabs become horizontally scrollable compact chips centered; turtle logo remains bottom-left, settings bottom-right; sidebars open as full-height sheets over the workspace; pin dialog uses full inset (6px) instead of 75% centered card. |

### Border clipping fix

Root cause: pane/card border boxes sit at fractional positions and the outer
wrapper uses `overflow-hidden` at the exact same size, so the last 1px of the
right/bottom stroke is clipped. Design rule: draw the card border on the same
box as fill with `borderWidth` inset by 0.5px, and let the pane wrapper clip
only content (not the border stroke). Every L1/L2 card must show all four
borders at 1x and 2x DPR; test at 1024×680, 768×1024, 390×844 and fractional
window sizes (e.g. 1024.5×680.5). Nested panes keep the same 1px hairline or lit
rim tokens.

## Elevation & Depth

Keep the L0→L3 ladder. Overlays (context menu, settings, pin dialog) use
`GlassPlate` clipped to their bounds; no halo outside rounded corners.

## Shapes

Concentric radii: shell 16px, sidebar/search inner 10px, pane 10px, tab card
4px, collapsed tab 24×24px. Mobile sheets use 16px top corners.

## Components

### Responsive shell
- Top telemetry bar: left ghost sidebar toggle, centered stats (desktop), right
  ghost inspector toggle. Stats collapse on `<640px` to a single truncated
  status label.
- Workspace strip: 24px mini-card tabs; collapse-inactive applies to inactive
  workspaces just like pane tabs; horizontal overflow scrolls with edge fades.
- Sidebars: desktop in-flow resizable; tablet/mobile overlay sheets with scrim
  and `Escape` close; focus returns to the toggle button.
- Stage: pane layout still uses rect solver; below 640px, horizontal splits
  stack or panes scroll rather than shrinking below `minPaneW`.

### Pin dialog motion
- Enter: opacity 0→1, translateY 8px→0, scale 0.98→1, 200ms ease-out (existing
  rAF handoff).
- Exit: reverse to opacity 0, translateY 4px, scale 0.98, 160ms ease-in; keep
  chassis mounted until the timer completes, then unmount. Reopening mid-exit
  cancels the exit timer and animates from the current state.
- Reduced/none motion: instant mount/unmount.

### Border test anatomy
- Each pane card: fill rectangle + border rectangle at `x=0.5, y=0.5`,
  `width-1, height-1` (or equivalent inset) so bottom/right stroke is fully
  inside the clip; verify workspace card, sidebar card, pane card, pin chassis.

## Interaction matrix

| State | Input | Output / motion |
| --- | --- | --- |
| Desktop shell | viewport ≥1024 | Sidebars in flow; full telemetry; bottom strip centered |
| Tablet shell | resize 640–1023 | Sidebars overlay drawers; compact telemetry; workspace full width |
| Mobile shell | resize <640 | Single-column; scrollable workspace chips; pin full inset |
| Sidebar overlay | click ghost toggle / Escape | Sheet opens 180ms ease-out, closes 140ms; focus returns on close |
| Border render | resize/DPR change | All four borders visible with 0 clipped pixels at 1x/2x |
| Pin enter | open pin / Cmd+/ | 200ms opacity+translateY+scale in |
| Pin exit | close pin / scrim click / Escape | 160ms reverse, then unmount; re-open cancels exit |
| Reduced motion | prefers-reduced-motion / motionTier ≠ full | No transform animation; immediate state change |

## Accessibility

- Focus order: sidebar toggle → workspace tabs → pane tabs → content →
  inspector toggle → settings; mobile sheet traps focus while open and returns
  focus to trigger on close.
- All icon-only buttons keep `aria-label`; collapsed tabs retain `aria-selected`
  and title.
- Motion respects `prefers-reduced-motion` and Horizon `motionTier` (`full`,
  `reduced`, `none`); exit timer is skipped when reduced.
- Minimum touch target 32px on mobile for tabs/toggles (visual 24px card may
  have 32px hit area).

## Do's and Don'ts

- Do reuse `HL`, `HL_GLASS`, `HORIZON_METRICS` tokens.
- Do keep tab cards as rounded mini-cards with gaps.
- Don't add a separate mobile component tree; derive layout from breakpoint
  state and existing Stage props.
- Don't animate on keyboard-initiated layout changes.

## Open for Architect

- Decide whether responsive breakpoints live in App shell state (`rootSize`
  derived) and are passed to Stage as `layoutMode`, or handled by Stage's own
  size checks.
- Specify exact mobile pane behavior (stack vertical vs horizontal scroll) and
  how the rect solver receives mobile metrics.
- Confirm shared border inset helper across `PaneCard`, `GroupContent`, sidebar
  and workspace borders.
- Pin exit: centralize close paths behind a `closePin()` helper so all
  `pinOpen = false` sites share the exit timer.
