# 4. Compositor projections (desktop arrangement modes)

- Status: Proposed
- Date: 2026-10-10
- Deciders: Trent (Turtle Labs)
- Depends on: ADR-0001 (workspaces above the layout engine), ADR-0002 (compositor host)
- Related: v1 desktop projection chooser in Stage (`CompositorProjectionChooser.svelte`);
  [ADR-0005](./0005-floating-window-projection.md) (floating / window stack)

## Context

A **workspace / desktop** is a named envelope around layout state (ADR-0001). Users
need to pick **how windows are arranged** on that desktop before (or instead of)
the familiar empty-pane picker. That choice is distinct from **Surface
projection** links (`projection:editor`, etc.), which describe what a tab
renders.

The graph host already stores `Space.mode` (default `tiling`) and treats a space
without `root` as **projection pending** until `confirmSpaceProjection` seeds
the tree (`src/routes/compositor/ops.ts`). The Stage demo mirrors this with
`Workspace.compositorMode` and `projectionSetupComplete` in local persistence.

v1 ships the chooser UI with **tiling only** enabled; other modes are visible
placeholders.

## Decision (taxonomy)

| Mode ID | Intent | v1 host |
| ------- | ------ | ------- |
| `tiling` | Split tree + tab groups (HorizonLayout) | **Shipped** |
| `floating` | Stacked overlapping windows | Future |
| `scroll-tiling` | One-axis tiling with scroll (Niri-style) | Future |
| `canvas` | Infinite pan/zoom surface (Drift-style) | Future |
| `filegraph` | Graph canvas product surface | Future |
| `custom` | User-composed projection rules | Future |

**Canonical storage:** graph `Space.mode` + `Space.root` presence (pending when
absent). App workspaces use `compositorMode` + `projectionSetupComplete`.

## Alternatives considered

1. **Encode mode only in layout shape.** Rejected: non-tiling hosts are not
   `LayoutConfig` trees; mode must live on the desktop envelope.
2. **Skip chooser; default tiling.** Rejected: product direction requires an
   explicit projection step for future modes and Filegraph integration.
3. **Implement all modes in v1.** Rejected: prerequisites (focus model, resize
   ops, embed boundaries) differ per host.

## Consequences

Positive:

- One vocabulary for Stage and graph-backed hosts.
- Pending desktops do not allocate pane trees until the user commits.

Negative / costs:

- Each non-tiling mode needs its own host, keyboard/focus contract, and likely
  ADR addenda before enablement.
- Filegraph integration requires a defined embed boundary (webview / iframe /
  shared graph client) under `lab/apps/FILEGRAPH/` when that app is present.

## Implementation prerequisites (per mode)

- **Floating:** see [ADR-0005](./0005-floating-window-projection.md) (`Frame`
  entities, `floatingProject.ts`, seed presets).
- **Scroll-tiling:** viewport over a 1D tile list; input routing distinct from
  split resize.
- **Canvas:** world coordinates, minimap, lazy mount of pane hosts.
- **Filegraph:** stable URL or native embed, graph read path, selection sync
  with shell chrome.
- **Custom:** schema for projection recipes; builder UI deferred.

## Layout presets (tiling only)

Starting trees for a new desktop after the user picks `tiling`:

| Preset ID | Shape |
| --------- | ----- |
| `empty` | Single pane → empty surface picker |
| `zed-like` | 50/50 editor columns, terminal dock at 72% height (Zed reference) |

Stage: `src/routes/compositor/layoutPresets.ts` + chooser “Starting layout” rail.
Graph: `confirmSpaceProjection(..., layoutPreset)`.

## References

- `src/routes/compositorModes.ts` — catalog and enable flags.
- `src/routes/compositor/layoutPresets.ts` — tiling starting layouts.
- `src/routes/CompositorProjectionChooser.svelte` — Stage chooser.
- `src/routes/compositor/projection.smoke.ts` — pending → confirm tiling.
- ADR-0002 — compositor host wedge.
