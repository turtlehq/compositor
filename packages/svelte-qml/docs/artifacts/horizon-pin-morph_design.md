---
version: 0.1
name: Horizon pin window morph
description: Continuous geometry, clutter, and scrim morph between compact pinned window/dock and centered modal dialog.
colors:
  background: "#0a0909"
  surface2: "#242120"
  popover: "#1f1d1c"
  border: "#5e5854"
  text: "#ece7e2"
  muted: "#9a918a"
  accent: "#5ab6f8"
rounded:
  pin: 10px
spacing:
  inset: 6px
components:
  pin-chassis:
    radius: "{rounded.pin}"
    enterMs: 200
    morphMs: 280
    exitMs: 160
  scrim:
    modalOpacity: 0.5
    dockOpacity: 0
---

# Horizon pin window morph — TRL-19

## Overview

TRL-18: when toggling a pinned overlay between dock/compact and centered modal, animate one continuous chassis: geometry (x,y,w,h), corner radius, frosted plate tint/blur, and scrim opacity all interpolate from current state to target with no jump or remount. Content (Stage) stays mounted (`Mount: 1`) throughout; target rect changes are interruption-safe (retarget from current sampled rect).

## Motion

- **Dock → Modal**: rect interpolates from dock edge rectangle to 75% centered dialog over 280ms Out Expo (`easeLayout`); scrim opacity 0→0.5 over 200ms ease-out; plate radius stays 10px; tint crossfades `#141313/58 → /70`.
- **Modal → Dock**: mirror over 280ms Out Expo; scrim fades 0.5→0 over 160ms ease-in; content reflows with existing solver at each layout tick.
- **Window → Dialog morph**: compact pin window (bottom-right mini card) expands along rect spring to centered dialog; header/controls remain anchored top-left, close button stays pinned top-right with constant 28px box; no content scale warp (text never scales; layout reflows).
- **Interruption**: toggling mid-morph cancels current rAF and retargets from sampled rect; no snap >1px; focus stays inside chassis; Escape/scrim click still closes.
- **Reduced/none motion**: effective motion `reduced`/`none` or system prefers-reduced-motion → instant rect jump (280ms → 0), tint instant, scrim instant fades disabled.
- **Exit**: closing keeps chassis mounted while animating opacity/translateY(4px)/scale(.98) out over 160ms ease-in (existing TRL-8 contract), then unmounts.

## Interaction matrix

| State | Input | Output / motion |
| --- | --- | --- |
| Dock pinned | load / pin active tab in dock mode | chassis at dock rect, scrim hidden |
| Dock → Modal | toggle mode button / shortcut | rect eases to centered 75% over 280ms; scrim 0→.5 |
| Modal → Dock | toggle mode button / shortcut | rect eases to dock rect; scrim .5→0 |
| Mid-morph retarget | toggle again during animation | cancels rAF, promotes current rect as new start, reverses direction |
| Window → Dialog | open compact pin / expand action | continuous rect morph; content reflow; no remount |
| Close | Escape / scrim / X | exit 160ms reverse, then unmount |
| Reduced motion | prefers-reduced-motion / tier != full | instant state change, no transform/scrim animation |

## Accessibility

- Focus remains trapped within chassis across morph; close/mode buttons keep aria-label/expanded; scrim click only active in modal.
- Live region announces "Pinned window docked/modal" on mode change; reduced-motion skips all transforms and scrim transition.
- Close/mode targets 28px minimum; contrast unchanged over frosted plate.

## Components

- `App.svelte`: `pinRect`/`animatePinTo` extended to interpolate radius/tint/scrim; retarget-safe start from current sampled rect; `beginPinEnter`/exit timer unchanged.
- `GlassPlate.svelte`: tint/blur props interpolated across morph or crossfade two plates; clip maintained.
- `PinOverlay.svelte` / pin Stage: keep mounted; `pinMode` drives layout metrics; `Mount: 1` verified.
- `tokens.js`: existing `HL`, `HL_GLASS`, radius tokens only.

## Open for Architect

- Whether tint interpolation uses single plate prop interpolation vs crossfading two GlassPlates.
- Exact compact "pinned window" geometry if distinct from dock target (bottom-right 320x220 vs dock 55% width).
- Scrim pointer-events during morph (recommend active from first frame of modal target).
- Pure motion helper API for sampled rect/tint at t (reuse workspace-motion/easeLayout pattern).
