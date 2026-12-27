# Architecture decision records

| ADR | Title | Status |
| --- | ----- | ------ |
| [0001](./0001-workspaces-above-layout-engine.md) | Workspaces live above the layout engine | Accepted |
| [0002](./0002-compositor-host.md) | Compositor host here; `os/compositor` is the desktop switcher | Proposed |
| [0003](./0003-keyboard-pane-navigation.md) | Keyboard pane focus and resize | Accepted |
| [0004](./0004-compositor-projections.md) | Compositor projections (desktop arrangement modes) | Proposed |
| [0005](./0005-floating-window-projection.md) | Floating (stacked window) compositor projection | Proposed |
| [0006](./0006-motion-doctrine.md) | Motion doctrine (transitions and micro-interactions) | Accepted |
| [0007](./0007-canvas-projection.md) | Canvas (infinite pan/zoom) compositor projection | Proposed |
| [0008](./0008-surface-color-and-inset-hierarchy.md) | Surface color and inset layer hierarchy | Accepted |
| [0009](./0009-rect-solver-and-flat-rendering.md) | Pure rect solver and flat keyed rendering | Proposed |

Scaffold: `node ~/.cursor/scripts/adr-scaffold.mjs <slug> --title "…"`
