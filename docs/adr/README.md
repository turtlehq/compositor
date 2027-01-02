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
| [0013](./0013-entity-projections-and-stage-contract.md) | Self-similar UI: entities, projections, and one stage contract | Proposed | [aid](../artifacts/adr-0013-self-similar-ui_aid.html) · [chrome aid](../artifacts/adr-0013-pane-chrome_aid.html) |
| [0014](./0014-formula-runtime-tuning-layer.md) | Formula runtime tuning layer for Horizon motion and geometry | Proposed | [aid](../artifacts/adr-0014-formula-runtime-tuning-layer_aid.html) |
| [0015](./0015-turtleos-apps-ontology-and-projections.md) | TurtleOS apps: ontology, CLI and GUI projections | Proposed | [aid](../artifacts/adr-0015-turtleos-apps_aid.html) |
| [0016](./0016-gestures-events-and-shortcuts.md) | Gestures, events, scrolling, and shortcuts at the primitive layer | Proposed | [aid](../artifacts/adr-0016-gestures-events-shortcuts_aid.html) |
| [0017](./0017-app-command-surface-permissions-trust.md) | App command surface, permissions, and trust | Proposed | [aid](../artifacts/adr-0017-command-surface-trust_aid.html) |
| [0018](./0018-app-state-identity-events-undo.md) | App state, identity, events, and undo | Proposed | [aid](../artifacts/adr-0018-state-events-undo_aid.html) |
| [0019](./0019-app-contributions-versioning-conformance.md) | App contributions, versioning, and conformance | Proposed | [aid](../artifacts/adr-0019-contributions-versioning_aid.html) |
| [0020](./0020-pane-grouping-grammar.md) | Pane grouping grammar: grouped by default, ungrouped panes hide the tab bar | Proposed | [aid](../artifacts/adr-0020-pane-grouping-grammar_aid.html) |
| [0021](./0021-sku-split-compositor-and-svelte-qml.md) | Split SKU: compositor host vs publishable `@turtle/svelte-qml` | Proposed | — |
| [0022](./0022-decoupled-sidebar-lens-and-responsive-shell.md) | Decoupled sidebar lens and 3-tier responsive shell | Accepted | — |
| [0023](./0023-embedded-runtime-desktop-first-turtleos-client.md) | Horizon as a TurtleOS client: embedded runtime and desktop-first | Accepted | — |

Scaffold: `node ~/.cursor/scripts/adr-scaffold.mjs <slug> --title "…"`

ADRs touching layout, state, motion, or UI attach a self-contained HTML visual aid or interactive mock under `docs/artifacts/` linked via `Visual:`.
