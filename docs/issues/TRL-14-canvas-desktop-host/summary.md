# TRL-14 — Spec: Canvas desktop host (Stage v0)

**Status:** queue (spec ready for Executor)
**Parent:** ADR-0007 · Depends on: ADR-0004, ADR-0005
**Labels:** `spec`, `needs-e2e` (deferred — Playwright harness exists now; add spec)

## Summary

Ship **CanvasDesktopHost** on turtleOS Stage so users can create an **infinite
canvas** desktop from the compositor chooser: a boundless world plane they pan and
zoom, with windows (canvas nodes) at arbitrary world coordinates that drag freely,
raise on click, and close (button + `mod+w`). Mirror the graph model
(`nodeOrder`, world rects, `viewport`, `focusedNode`) in localStorage workspaces.
Enable the **Infinite canvas** chooser card only when v0 AC passes.

This is the native `canvas` projection (ADR-0007). It is **not** a Filegraph clone:
Filegraph (`mode: 'filegraph'`) is an embed and stays disabled (ADR-0004, ADR-0007 §7).

**In scope:** Stage (`+page.svelte`, `demoState`, chooser rail, new host Svelte),
`compositor/canvas{Types,Project,Ops,Presets}.ts`, `screenToWorld`/`worldToScreen`.

**Out of scope (v0.1+):** minimap, node resize handles, edges/links between nodes,
graph transport on `/`, Filegraph embed, dagre/auto-layout, clipboard, mode
conversion canvas↔tiling/floating.

## Architecture

```mermaid
stateDiagram-v2
  direction LR
  [*] --> Pending: addWorkspace
  Pending --> Chooser: projectionSetupComplete false
  Chooser --> TilingHost: mode tiling
  Chooser --> FloatingHost: mode floating
  Chooser --> CanvasHost: mode canvas
  TilingHost --> HorizonLayout
  CanvasHost --> EmptyPane: nodeOrder empty
  CanvasHost --> WorldLayer: nodeOrder non-empty
  WorldLayer --> CanvasNodes: translate + scale(zoom)
```

| Layer | Tiling | Floating | Canvas |
| ----- | ------ | -------- | ------ |
| `Workspace.compositorMode` | `tiling` | `floating` | `canvas` |
| Layout storage | `config: LayoutConfig` | no `config.root`; `frameOrder` + `frames` | no `config.root`; `nodeOrder` + `nodes` + `viewport` |
| Node geometry | split fractions | normalized rect `0–1` | **world px at zoom 1** |
| Renderer | `HorizonLayout` | `FloatingDesktopHost` | `CanvasDesktopHost` |
| Graph | `Space.root` → Split/Pane | `Space.frameOrder` + `Frame` | `Space.nodeOrder` + `CanvasNode` + `Space.viewport` |

### Workspace fields (localStorage `workspaces:v1`)

Extend `Workspace` in [`demoState.svelte.ts`](../../../src/routes/demoState.svelte.ts):

```ts
interface CanvasNodeState {
  id: string;
  x: number; y: number;   // world px at zoom 1
  w: number; h: number;   // px
  z: number;
  surfaceViewId: Id;      // key into shared `views` map (editor, terminal, new pane, …)
  title?: string;
}

interface CanvasViewportState {
  x: number; y: number;   // pan offset (screen px)
  zoom: number;           // scale, clamped [0.1, 8]
}

// On Workspace when compositorMode === 'canvas':
nodeOrder: string[];
nodes: Record<string, CanvasNodeState>;
viewport: CanvasViewportState;
focusedNodeId: string | null;
canvasPreset?: CanvasPresetId;   // set on confirm
```

- On confirm **canvas** + preset: set `projectionSetupComplete`, **do not** allocate
  tiling `config.root` (use the same pending-tiling skip as floating).
- Default viewport: `{ x: 0, y: 0, zoom: 1 }`.
- **Editor preset:** one node at world origin (e.g. `{ x: 0, y: 0, w: 960, h: 640 }`)
  with a new pane/surface wired like `buildDemoLayoutForPreset` content ids.
- **Empty preset:** `nodeOrder: []`; host renders embedded `EmptyPane`.

### Chooser

[`CompositorProjectionChooser.svelte`](../../../src/routes/CompositorProjectionChooser.svelte):

- When `focusedId === 'canvas'` (once enabled): show a **Starting canvas** rail from
  `CANVAS_PRESET_CATALOG` ([`canvasPresets.ts`](../../../src/routes/compositor/canvasPresets.ts)),
  mirroring the floating preset rail.
- `onConfirm(mode, preset)` passes `CanvasPresetId` for canvas.
- [`compositorModes.ts`](../../../src/routes/compositorModes.ts): set
  `canvas.enabled: true` **only in the same PR** that satisfies AC below.
  Leave `filegraph.enabled: false`.

### CanvasDesktopHost

New [`CanvasDesktopHost.svelte`](../../../src/routes/CanvasDesktopHost.svelte) (route-local):

| Prop / bind | Purpose |
| ----------- | ------- |
| `nodeOrder`, `nodes`, `viewport`, `focusedNodeId` | Desktop state |
| `views` | Shared view map (snippets) |
| `onFocusNode`, `onMoveNode`, `onViewportChange`, `onCloseNode`, `onOpenSurface` | Intents |
| `highlightFocusedPane` | Dim non-focused nodes (settings) |

**World layer:** one element with `transform: translate(viewport.x, viewport.y) scale(viewport.zoom)`,
`transform-origin: 0 0`; node wrappers are absolutely positioned at `x,y` px. Stage
ground paints a dot grid.

**Interactions (v0):**

1. Pointer down on **empty ground** (space / middle) → pan; on end → persist viewport
   (coalesced). Wheel → zoom anchored at cursor (clamp 0.1–8).
2. Pointer down on node **title bar** → drag; on end → persist world `x,y`.
3. Pointer down on node (not title) → raise `z`, set focus.
4. Close → remove from `nodeOrder` + `nodes`; focus top remaining or null.
5. EmptyPane actions → `onOpenSurface` creates a node at viewport center (world).

**Keyboard** (register in `+page` action catalog when canvas ws active):

| Action id | Chord | Behavior |
| --------- | ----- | -------- |
| `canvas.node.next` | `mod+shift+]` | Focus next in `nodeOrder` |
| `canvas.node.prev` | `mod+shift+[` | Focus previous |
| `canvas.node.close` | `mod+w` | Close focused node |
| `canvas.resetView` | `mod+0` | Reset viewport to `{0,0,1}` |

Tiling layout shortcuts (`split`, pane nav) must **no-op** when the active workspace
is canvas (same guard as floating).

### Coordinate contract

New module [`compositor/canvasViewport.ts`](../../../src/routes/compositor/canvasViewport.ts)
(or exported from `canvasOps.ts`) — pure, unit-tested:

```ts
screenToWorld(p, viewport, hostRect)   // ((p - pan) / zoom) + hostRect.origin
worldToScreen(p, viewport, hostRect)   // (p * zoom) + pan - hostRect.origin
clampZoom(z)                           // [0.1, 8]
```

Nothing else may invert the transform. The smoke asserts round-trip within epsilon
and cursor-anchored zoom (the world point under the cursor is fixed across a zoom).

### Graph alignment (no UI required in v0)

- [`confirmSpaceProjection`](../../../src/routes/compositor/ops.ts) gains a
  `mode === 'canvas'` branch calling `seedCanvasPreset` (mirrors floating).
- [project.ts](../../../src/routes/compositor/project.ts) `projectSpaceTrack` treats
  canvas like floating: setup-complete = `Boolean(space.projectionSeeded)`.

### Files (expected touch)

| File | Change |
| ---- | ------ |
| `src/routes/CanvasDesktopHost.svelte` | **new** |
| `src/routes/CanvasPaneFrame.svelte` | **new** (node chrome; may clone `FloatingPaneFrame`) |
| `src/routes/compositor/canvasTypes.ts` | **new** |
| `src/routes/compositor/canvasProject.ts` | **new** |
| `src/routes/compositor/canvasOps.ts` | **new** |
| `src/routes/compositor/canvasPresets.ts` | **new** |
| `src/routes/compositor/canvasViewport.ts` | **new** (pure transform helpers) |
| `src/routes/compositor/canvas.smoke.ts` | **new** |
| `src/routes/+page.svelte` | branch + shortcuts + confirm canvas |
| `src/routes/demoState.svelte.ts` | persist `nodeOrder` / `nodes` / `viewport` |
| `src/routes/CompositorProjectionChooser.svelte` | canvas preset rail |
| `src/routes/compositorModes.ts` | enable canvas |
| `src/routes/compositor/ops.ts` | `confirmSpaceProjection` canvas branch |
| `docs/adr/0007-canvas-projection.md` | link TRL-14 when impl lands |

### Manual verification (Executor checklist)

1. `+` → select **Infinite canvas** → **Editor canvas** → Continue → one centered
   window on a dot grid.
2. Drag empty ground → plane pans; scroll → zoom anchors under the cursor.
3. Drag a window by its title bar → it moves; pan/zoom does not move it.
4. Second window → click the back one raises it.
5. `mod+w` closes the focused window; `mod+0` resets the view.
6. New desktop → **Empty canvas** → EmptyPane visible; E opens an editor window.
7. Reload page → canvas state (nodes + viewport) restores from localStorage.
8. Tiling and floating desktops unchanged.

## Acceptance criteria

```text
test:pnpm check
test:bun src/routes/compositor/canvas.smoke.ts
test:bun src/routes/compositor/projection.smoke.ts
test:bun src/routes/compositor/floating.smoke.ts
```

`canvas.smoke.ts` must cover:

- `confirmSpaceProjection(graph, id, 'canvas', preset)` sets `mode`, `projectionSeeded`,
  and preset nodes; `Space.root` is absent.
- `projectCanvasDesktop(graph, id)` returns nodes sorted by `z` with surface metadata
  and the viewport.
- `screenToWorld`/`worldToScreen` round-trip within epsilon; cursor-anchored zoom
  keeps the world point fixed; `clampZoom` bounds hold.
- Canvas ops no-op when `mode !== 'canvas'` (and split ops no-op when canvas).

Behavioral (manual until e2e spec is added):

- Canvas chooser card enabled only when CanvasDesktopHost v0 is merged;
  `filegraph` stays `enabled: false`.
- No `HorizonLayout` mount for `compositorMode === 'canvas'`.
- `prefers-reduced-motion`: no animated shadow on node drag (CSS).

**Deferred (document only, not v0 AC):**

- `test:PW_REUSE=1 pnpm test:e2e e2e/canvas-desktop.spec.ts` — clone the floating spec.
- Minimap, node resize, edges, graph transport on `/`, Filegraph embed.

## References

- [ADR-0007](../../adr/0007-canvas-projection.md)
- [ADR-0004](../../adr/0004-compositor-projections.md)
- [ADR-0005](../../adr/0005-floating-window-projection.md)
- [TRL-12 floating spec](../TRL-12-floating-desktop-host/summary.md) — the pattern this mirrors
