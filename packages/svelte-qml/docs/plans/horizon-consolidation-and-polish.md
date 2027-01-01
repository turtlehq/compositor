# Horizon desktop — consolidation + UI polish backlog

Tracking doc (2026-12-28). Target: bring the horizon work into the `svelte-qml` dir as prior art, keep one terminal implementation, and finish the desktop polish backlog.
Orientation for the QML side: [`docs/horizon.md`](../horizon.md). `horizon-layout` is now `~/repos/turtlehq/compositor` on the Linux host.

## Consolidation

- [ ] Bring `horizon-layout` shell work into `svelte-qml/examples/horizon` as prior art.
- [ ] One terminal path for web + Electrobun. Current terminal is **xterm.js** (`@xterm/xterm` + `@xterm/addon-fit`) over a same-origin WebSocket `/api/terminal` backed by a Bun PTY (`Bun.spawn({ terminal })`) in `horizon-layout/scripts/terminal-server.ts` + `src/routes/terminal/terminalSession.ts`.

## Done in this pass

- [x] Terminal: flush (no padding) and transparent canvas / on-brand surface (horizon-layout).
- [x] Settings brand rename: `TurtleOS Desktop v0.0.1` (horizon-layout).
- [x] Dropdown select list padding (horizon-layout default `Select.Content`).
- [x] Slider number label is an editable input; double-click resets to default (horizon-layout).
- [x] Hide tab close `×` on hover when tab is collapsed/inactive (svelte-qml Stage + GroupContent).
- [x] Top bar stats centered (svelte-qml App).
- [x] Grouped tab can be created inside the pin dialog (svelte-qml App pin Stage).
- [x] GlassPlate clipped to panel bounds to remove settings-dialog halo (svelte-qml).
- [x] Workspace tabs share collapsed 24px mini-card styling with pane tabs (svelte-qml).
- [x] Active pane outlined in primary accent (`#5ab6f8`) (svelte-qml).
- [x] Sidebar search uses concentric 10px radius (svelte-qml).
- [x] Context menu glass plate border/tint tuned to mockup; pin enter uses rAF (svelte-qml).
- [x] Default shortcuts updated to the user's set from images 2–4 (horizon-layout, including `mod+ctrl` chord tokens).
- [x] Tab animations: max duration 300ms (exit 240ms) + ease-in-out-cubic `cubic-bezier(0.65, 0, 0.35, 1)` (horizon-layout).

## Open UI fixes

- [ ] ctrl+= to zoom only the pane's content
- [ ] Restore pin dialog exit transition (enter now rAF; verify live).
- [ ] Bottom/right border cutoffs (panes/cards) — investigate rounding/clipping.
- [ ] Drag full groups by the top bar.
- [ ] Responsive shell for mobile / tablet.
- [ ] Settings parity between QML build and Svelte/Electrobun build.
- [ ] Consider replacing xterm.js with libghostty (libghostty-vt stable C ABI; web surface via WASM or native Electrobun shell).
- [ ] Pinned windows smoothly scale/morph into the dialog.
- [ ] Settings general: align remaining controls + labels.

## Research questions

- [ ] Scroll physics/behavior lessons from Ladybird source.
- [ ] Tab animation lessons from Hyprland turtleOS grouped windows.
