# Spec: Horizon desktop responsive shell, border inset & pin exit motion

**Issue:** TRL-8 (spec) · **Design:** TRL-7 · **Parent proposal:** TRL-6
**Design contract:** [horizon-responsive-shell_design.md](../../artifacts/horizon-responsive-shell_design.md) · [mockup](../../artifacts/horizon-responsive-shell_mockup.html)

## Goal

Implement the TRL-7 design in `svelte-qml/examples/horizon`: responsive shell
breakpoints (desktop/tablet/mobile), unclipped pane/card borders, and restorable
pin-dialog exit motion. Keep QML and web renderer behavior identical.

## Target files / anchors

- `examples/horizon/App.svelte` — root shell, `rootSize` measurement, sidebars,
  telemetry bar, workspace strip, pin chassis mount/close paths.
- `examples/horizon/Stage.svelte` — pane card wrapper border, pane metrics on
  narrow stages, pin overlay stage props.
- `examples/horizon/GroupContent.svelte` — nested pane border box parity.
- `examples/horizon/GlassPlate.svelte` — overlay plate clip (already clipped;
  preserve for mobile sheet/pin).
- `examples/horizon/tokens.js` — `HL`, `HL_GLASS`, `HORIZON_METRICS` tokens only;
  no new palette.
- `test/qml/tst_horizon_stage.qml` — extend existing suite with responsive,
  pin exit, and border assertions.

## Decisions locked by TRL-7

- **D1 Breakpoints** derived from `rootSize`: desktop `>=1024`, tablet
  `640..1023`, mobile `<640`. Sidebars in flow on desktop; overlay drawers on
  tablet/mobile (default closed, toggle opens, scrim/Escape closes, focus returns
  to toggle). Telemetry collapses to title/tabs·panes on mobile.
- **D2 Workspace strip** stays centered bottom with turtle logo bottom-left and
  settings bottom-right; on mobile workspace buttons collapse to compact chips
  with horizontal scroll when overflowing.
- **D3 Border inset**: draw card stroke inset within the card box (e.g. border
  rect at `x=0.5,y=0.5,w=width-1,h=height-1` or equivalent inset helper) so
  right/bottom edges remain visible under clipping at fractional sizes. Apply to
  pane card, workspace card, sidebar card, pin chassis, nested group panes.
- **D4 Pin motion**: enter = opacity 0→1, translateY 8px→0, scale 0.98→1 over
  200ms ease-out (existing rAF handoff). Exit = reverse to opacity 0,
  translateY 4px, scale 0.98 over 160ms ease-in, keeping chassis mounted until
  timer completes. Reopen during exit cancels timer/class and returns to open
  state. `motionTier !== 'full'` or system reduced motion → instant.
- **D5 Close paths** route through a central `closePin()`/exit-aware helper so
  every `pinOpen = false` site (toggle, scrim, Escape, unpin/close tab/drop)
  shares exit animation; direct assignments during unmount/cleanup may remain
  instant only when parent unmounts.
- **D6 Mobile pane behavior**: when stage width `<640`, rect solver min pane
  width shrinks appropriately and horizontal splits stack vertically if they
  cannot fit; single pane layout remains full-width. Pin dialog on mobile uses
  full inset (`6px` margins) rather than 75% centered card.
- **D7 A11y**: icon-only toggles keep `aria-label`; collapsed tabs keep
  `aria-selected` + title; drawer/mobile sheet traps focus and Escape returns
  focus to toggle; touch targets >=32px on mobile while visual tab card can stay
  24px; reduced motion honored.

## State machine

```mermaid
stateDiagram-v2
    [*] --> Closed
    Closed --> Entering: open pin (full motion)
    Closed --> Open: open pin (reduced/none)
    Entering --> Open: 200ms ease-out settle
    Open --> Exiting: close pin (full motion)
    Open --> Closed: close pin (reduced/none)
    Exiting --> Closed: 160ms timer complete + unmount
    Exiting --> Entering: reopen mid-exit cancels timer
```

```mermaid
stateDiagram-v2
    [*] --> Desktop
    Desktop --> Tablet: rootSize.width < 1024
    Tablet --> Mobile: rootSize.width < 640
    Mobile --> Tablet: rootSize.width >= 640
    Tablet --> Desktop: rootSize.width >= 1024
```

## Acceptance criteria

- test:node --test test/horizon-stage.test.mjs
- test:node --test test/portal-overlay.test.mjs
- test:node --test test/horizon-settings-json.test.mjs
- Responsive shell breakpoints: desktop >=1024 in-flow sidebars, tablet 640-1023 overlay drawers, mobile <640 single-column with scrollable workspace chips and full-inset pin dialog; telemetry collapses on mobile.
- Border clipping fix: pane/workspace/sidebar/pin borders fully visible on all four edges at fractional viewport sizes and 2x DPR (inset card stroke helper applied consistently).
- Pin dialog exit motion: closing keeps chassis mounted while animating opacity/translateY/scale out 160ms ease-in then unmounts; reopen mid-exit cancels timer; reduced/none motion skips animation.
- A11y: sidebar drawers trap focus, Escape closes and returns focus to toggle; collapsed tabs keep aria-selected; mobile touch targets >=32px; aria labels retained.
- QML + web parity: same responsive breakpoint behavior and pin transition on QML and web renderers; existing Horizon stage test suite extended for responsive/pin/border invariants.

## Test plan

1. Add QML tests for breakpoint classification at 1200/800/390 widths,
   drawer open/close + focus return, mobile workspace strip, pin enter/exit
   (chassis remains mounted during exit then unmounts; reopen cancels), and
   pane border visibility at fractional size.
2. Keep existing `test/horizon-stage.test.mjs` green (run `qmltestrunner
   -input test/qml/tst_horizon_stage.qml`).
3. Verify web build (`APP=examples/horizon/App.svelte OUT_DIR=dist/horizon node
   build.mjs --web`) and existing unit tests.
