# Architecture decision records

| ADR | Title | Status | Visual |
| --- | ----- | ------ | ------ |
| [0001](./0001-workspaces-above-layout-engine.md) | Workspaces live above the layout engine | Accepted | — |
| [0002](./0002-compositor-host.md) | Compositor host here; `os/compositor` is the desktop switcher | Proposed | — |
| [0003](./0003-keyboard-pane-navigation.md) | Keyboard pane focus and resize | Accepted | — |
| [0004](./0004-compositor-projections.md) | Compositor projections (desktop arrangement modes) | Proposed | — |
| [0005](./0005-floating-window-projection.md) | Floating (stacked window) compositor projection | Proposed | — |
| [0006](./0006-motion-doctrine.md) | Motion doctrine (transitions and micro-interactions) | Accepted | — |
| [0007](./0007-canvas-projection.md) | Canvas (infinite pan/zoom) compositor projection | Proposed | — |
| [0008](./0008-surface-color-and-inset-hierarchy.md) | Surface color and inset layer hierarchy | Accepted | — |
| [0009](./0009-rect-solver-and-flat-rendering.md) | Pure rect solver and flat keyed rendering | Proposed | [3D aid](../artifacts/adr-0009-flat-rendering_aid.html) · [mock](../artifacts/flat-layout-motion_mockup.html) |
| [0010](./0010-motion-and-direct-manipulation.md) | Motion and direct manipulation | Proposed | [mock](../artifacts/flat-layout-motion_mockup.html) |
| [0011](./0011-pin-overlay-and-coalesced-ops.md) | Persistent pin overlay and coalesced ops | Proposed | [mock](../artifacts/flat-layout-motion_mockup.html) |
| [0012](./0012-shared-layout-core-and-pane-vantage.md) | Shared layout core, two renderers, and pane vantage | Proposed | [aid](../artifacts/adr-0012-shared-core-and-pane-vantage_aid.html) |

Scaffold: `node ~/.cursor/scripts/adr-scaffold.mjs <slug> --title "…"`

ADRs touching layout, state, motion, or UI attach a self-contained HTML visual aid or interactive mock under `docs/artifacts/` linked via `Visual:`.
