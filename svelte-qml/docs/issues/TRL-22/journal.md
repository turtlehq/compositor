# TRL-22 journal

## 2026-12-28 — spike · research

Delivered `docs/plans/horizon-research-notes.md` with concrete findings and code refs:
- Ladybird: smooth scroll kinds (Wheel 100–200ms ease-in-out, Keyboard 150ms, programmatic sqrt(d)/60 cap 1.5s bezier(.4,0,0,1), Momentum 0.92/frame cap 5s), velocity-preserving retarget (`smooth_scroll_animation.rs:248-290`), elastic overscroll (stiffness 20/period 1.6/amplitude .31/20% cap), Qt tab strip wheel (112px/notch, continuous direct, pending destination accumulation, never switches tabs, 28px edge fade, reduced-motion).
- Hyprland/TurtleOS group tabs (`turtle-comp`): tabMs 450, softEaseOut (.25,1,.5,1), hoverMs 140, moveCurve easeOutQuint 479; retarget-from-current + snap on row width delta >0.5; reveal-underneath slide outgoing-only over bodyW with timer cleanup; ListModel reorder preserving delegates.
- libghostty: installed Ghostty 1.4.0 app has no library artifacts; Zig 0.15.2 available; libghostty-vt C ABI stable from 1.0, WASM build via `zig build -Demit-lib-vt -Dtarget=wasm32-freestanding -Doptimize=ReleaseSmall`, renderer-agnostic (no text rasterization; renderer/a11y/IME must be written), API signatures still in flux; full libghostty is native embed (Metal/GL), not browser path. Current Horizon xterm.js 6 + addon-fit over WS `/api/terminal` → Bun PTY; protocol unchanged by VT swap.
- Recommendations: keep xterm.js; P2 scroll physics parity + P2 group tab motion parity; P3 libghostty-vt wasm spike only if need is measured.
