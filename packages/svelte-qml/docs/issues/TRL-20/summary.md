# Spec: Horizon pinned window smooth morph into dialog

**Issue:** TRL-20 (spec) · **Design:** TRL-19 · **Parent proposal:** TRL-18
**Design contract:** [horizon-pin-morph_design.md](../../artifacts/horizon-pin-morph_design.md) · [mockup](../../artifacts/horizon-pin-morph_mockup.html)

## Goal

Replace discrete pin mode jumps with one continuous chassis morph in `svelte-qml/examples/horizon`: dock ↔ centered modal ↔ compact pinned window while content stays mounted (`Mount: 1`).

## Contract

- **D1 Pure morph helper**: `examples/horizon/pin-morph.js` with `pinTargetRect(mode, wsRect, mobile)` + `samplePinMorph(fromRect, toRect, fromScrim, toScrim, t)` returning interpolated `{x,y,w,h,scrim,radius,tint}` sampled with `easeLayout` (280ms duration); unit-testable.
- **D2 Chassis animation**: `App.svelte` `animatePinTo` interpolates rect via helper over 280ms `easeLayout`; `pinRect`/`pinScrim`/`pinTint` drive chassis + GlassPlate/props; content `Stage` stays mounted.
- **D3 Interruption**: toggling mid-morph cancels rAF and starts new morph from current sampled state; continuity error ≤1px; reduced/none or system prefers-reduced-motion jumps instantly.
- **D4 Exit/enter**: enter 200ms rAF handoff opacity/translateY/scale; exit 160ms reverse keeps chassis mounted then unmounts; reopen cancels exit timer.
- **D5 A11y**: focus remains trapped in chassis; close/mode buttons labelled/expanded; live region announces docked/modal; scrim interactive only in modal; focus returns to opener on close.
- **D6 Target rects**: dock right edge 55% width; modal centered 75%; compact window bottom-right 320×220; mobile modal full inset 6px (TRL-8 contract).

```mermaid
stateDiagram-v2
    [*] --> Hidden
    Hidden --> Dock: open dock
    Hidden --> Modal: open modal
    Dock --> Morphing: toggle mode
    Modal --> Morphing: toggle mode
    Morphing --> Dock: t>=280ms
    Morphing --> Modal: t>=280ms
    Morphing --> Morphing: retarget from sampled rect
    Dock --> Exiting: close
    Modal --> Exiting: close
    Exiting --> Hidden: 160ms
    Exiting --> Morphing: reopen cancels timer
```

## Acceptance criteria

- test:node --test test/horizon-stage.test.mjs
- test:node --test test/horizon-motion.test.mjs
- test:node --test test/portal-overlay.test.mjs
- Pin chassis morph: dock↔modal and compact window→dialog interpolate rect (x/y/w/h) over 280ms Out Expo, scrim opacity 0→0.5/200ms and tint crossfade; content stays Mount:1; radius constant 10px; no snap/remount.
- Interruption/exit: toggling mid-morph cancels rAF and retargets from current sampled rect with >1px continuity; reduced/none/system prefers-reduced-motion instant; exit 160ms reverse then unmount; reopen mid-exit cancels timer.
- A11y: focus stays trapped in chassis across morph, close/mode buttons keep labels/expanded, live region announces docked/modal, scrim interactive only in modal; focus returns to opener on close.
- QML + web parity: same morph behavior verified in Qt stage suite and web build; pure helper tests for sampled rect/scrim/tint.
