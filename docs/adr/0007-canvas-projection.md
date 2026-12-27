# 7. Canvas (infinite pan/zoom) compositor projection

- Status: Proposed
- Date: 2026-10-12
- Deciders: Trent (Turtle Labs)
- Depends on: ADR-0001 (workspaces above the layout engine), ADR-0002 (compositor host), ADR-0004 (projection taxonomy)
- Related: ADR-0005 (floating window projection), `docs/issues/TRL-14-canvas-desktop-host/`,
  reference implementation `/Users/trentbrew/turtle/lab/apps/FILEGRAPH/filegraph-desktop`

## Context

ADR-0004 fixed the projection taxonomy and listed two future non-tiling modes that
touch an infinite surface: **`canvas`** ("infinite pan/zoom surface, Drift-style")
and **`filegraph`** ("graph canvas product surface"). Both are visible placeholders
in [`compositorModes.ts`](../../src/routes/compositorModes.ts) with
`enabled: false`. ADR-0004 §prerequisites named the work: *"Canvas: world
coordinates, minimap, lazy mount of pane hosts"* and *"Filegraph: stable URL or
native embed, graph read path, selection sync."*

ADR-0005 proved the pattern for a **non-tiling host**: a dedicated renderer, a
projection read path, one op per write intent, a preset catalog, and a smoke file
(`floatingProject.ts` / `floatingOps.ts` / `floatingTypes.ts` / `FloatingDesktopHost.svelte`).
The canvas projection is the same shape with one structural difference — **geometry
is world-space, not viewport-normalized.**

The reference canvas is **Filegraph** (`filegraph-desktop`): React 19 +
`reactflow` v11, ~14k LOC across `HomeCanvas.tsx` (3.7k), 16 node renderers (7.3k),
store/utils/wrapper (2.7k), plus Tauri filesystem I/O and a Gemini agent that
navigates the surface. It is a **product**, not a rendering primitive. Reproducing
it line-for-line in Svelte 5 would fork a React codebase and drag in a filesystem
transport this host does not own.

This ADR scopes the **native `canvas` host** and fixes the **`filegraph` embed
boundary** so the two do not collapse into one another.

## Decision

### 1. World coordinates, not normalized rects (the key divergence from ADR-0005)

| Mode | Node geometry | Units | Origin |
| ---- | ------------- | ----- | ------ |
| `floating` | `Frame.x,y,w,h` | normalized `0–1` | desktop viewport, top-left |
| `canvas` | `CanvasNode.x,y,w,h` | **world px at zoom 1** | boundless world plane, top-left |

Floating rects survive a viewport resize by construction (ADR-0005 §2). Canvas
nodes must **not** — panning and zooming must not rewrite node geometry. So the
**viewport is desktop-level state**, stored once on the `Space`, and nodes keep
absolute world coordinates.

### 2. `Space.root` absent; `Space.mode === 'canvas'`

Same envelope rule as floating (ADR-0004 §storage): when `mode === 'canvas'`,
`Space.root` MUST be absent. Mixing a split tree and canvas nodes on one space is
invalid; v1 ships no cross-mode conversion.

### 3. Entity: `CanvasNode` (graph)

New noun beside `Space` / `Pane` / `Surface` / `Frame`:

| Attribute | Type | Meaning |
| --------- | ---- | ------- |
| `type` | `'CanvasNode'` | |
| `x`, `y` | `number` | world coordinates, px at zoom 1, top-left |
| `w`, `h` | `number` | size in px |
| `z` | `number` | paint order; higher draws on top |
| `minimized` | `boolean` | reserved; default false |

Links:

- `CanvasNode` → `Surface` via `shows` (one surface per node in v0).
- `CanvasNode` → `Space` via `belongsTo` (the `Space.nodeOrder` array is
  authoritative for z among equals).

`Space` additions when `mode === 'canvas'`:

| Attribute | Type | Meaning |
| --------- | ---- | ------- |
| `nodeOrder` | `string[]` | `CanvasNode` ids, bottom → top |
| `viewport` | `{ x, y, zoom }` | Pan offset + scale for the world layer |
| `focusedNode` | `string \| null` | Keyboard focus target |
| `projectionSeeded` | `boolean` | Chooser complete (may be true with zero nodes) |

**Setup complete (pager / chooser):** `projectionSetupComplete` is
`Boolean(space.projectionSeeded)` for canvas, mirroring floating
(`projectSpaceTrack`).

### 4. Host: `CanvasDesktopHost.svelte` (route-local)

Owns the viewport transform and the world layer:

- World layer is one positioned element: `transform: translate(panX, panY) scale(zoom)`
  with `transform-origin: 0 0`. Children are absolutely positioned at world coords.
- **Pan:** space-drag / middle-drag / trackpad two-finger. Updates `Space.viewport`,
  coalesced (ADR-0037 §5 style).
- **Zoom:** wheel / pinch, anchored at the cursor — `screenToWorld` before and
  after the scale change keeps the point under the cursor fixed. Clamped to
  `[MIN_ZOOM, MAX_ZOOM]` (0.1–8).
- **Node chrome:** mirrors floating — title bar (grab cursor) drags the node;
  click raises z + focus; close button + `mod+w`. Node drag writes `CanvasNode.x/y`
  (world px); it never touches the viewport.
- **Background:** dot grid on the stage ground; optional minimap over the union
  bbox of nodes (ADR-0004 prerequisite).
- **Lazy mount:** node **bodies** mount only when their world rect intersects the
  visible world rect (plus a margin). Chrome stays cheap. This is the perf
  contract for a boundless plane.

### 5. Coordinate contract (the only place the transform is inverted)

Two pure helpers, unit-tested, are the sole authority on screen ↔ world:

```ts
screenToWorld(p, viewport, hostRect)   // inverse: (p - pan) / zoom
worldToScreen(p, viewport, hostRect)   // forward:  p * zoom + pan
```

Pan is unbounded (the plane is infinite); zoom is clamped. Nothing else in the
host may do ad-hoc coordinate math.

### 6. Write path (intents → one op each)

| Intent | Op |
| ------ | -- |
| Open node | create `Surface` + `CanvasNode`, append `nodeOrder`, focus |
| Close node | archive node, remove from `nodeOrder` |
| Move node | update `x,y` (coalesce drag streams, ADR-0037 §5) |
| Raise / focus | set `z` + `focusedNode`, reorder `nodeOrder` |
| Pan / zoom | update `Space.viewport` (one coalesced op; local-first, never per wheel tick) |

Split / pane ops MUST reject or no-op when `Space.mode === 'canvas'`.

### 7. `filegraph` is an embed, not a port

`Space.mode === 'filegraph'` renders the Filegraph app behind a **stable boundary**
— an iframe / webview plus a shared graph client — per ADR-0004's stated
consequence. The compositor **never imports `reactflow`** and does not port
`HomeCanvas` to Svelte. A `filegraphProject` adapter maps graph read traffic and
selection between the embed and the shell chrome. This is out of v0 for the canvas
host; recording the boundary here keeps `canvas` engine-native and prevents the
"canvas === filegraph clone" trap.

### 8. The engine (`src/lib`) is untouched

`HorizonLayout` is NOT in the canvas render path. If a canvas node needs a tiling
subtree, its body mounts a nested `HorizonLayout` with its own `groupLayouts` — the
same nested-layout pattern groups already use (ADR-0002 addendum). The engine stays
stateless and graph-agnostic.

## Alternatives considered

1. **Simulate canvas with floating + per-node CSS transform.** Rejected: floating is
   viewport-bound normalized; zoom/pan would fight the rect semantics and corrupt
   persistence on every viewport change.
2. **Port Filegraph's `HomeCanvas` / `reactflow` to Svelte ("exactly like
   filegraph").** Rejected: ~14k LOC of React-specific rendering plus a Tauri
   filesystem transport and an LLM agent — a product fork, not a projection. Embed
   it (decision 7).
3. **Reuse `Frame` for canvas nodes.** Rejected: normalized and world units are
   incompatible; a shared noun would need mode-conditional units and would break
   ADR-0005's persistence guarantee.
4. **Store viewport per node.** Rejected: the viewport is desktop-level; per-node
   duplication desynchronizes on pan/zoom.
5. **Pixel geometry for nodes.** Rejected for the same reason ADR-0005 chose
   normalized rects: world px at zoom 1 are stable under viewport resize because
   the viewport transform (not the geometry) absorbs the change.

## Consequences

Positive:

- A third projection speaks the host's existing vocabulary (mode + dedicated host +
  projector/ops/presets/smoke); `HorizonLayout` and the npm surface are unchanged.
- The `filegraph` boundary is fixed before anyone attempts a React→Svelte port.
- Coordinate and coalescing rules are pure functions with a testable contract.

Negative / costs:

- Two node-geometry nouns now exist (`Frame`, `CanvasNode`) with different units;
  the divergence must stay documented or a future reader will "unify" them.
- A boundless plane needs lazy mount, hit-testing, and grid/minimap perf discipline
  that floating (bounded, few frames) did not.
- The filegraph embed needs an origin/CSP and a selection-sync story before it can
  be enabled.

## Implementation prerequisites

- **Canvas:** `CanvasNode` entity + `Space.viewport` / `nodeOrder`; `canvasTypes.ts`,
  `canvasProject.ts`, `canvasOps.ts`, `canvasPresets.ts`; `CanvasDesktopHost.svelte`
  + `CanvasPaneFrame.svelte`; `screenToWorld` / `worldToScreen` unit smoke; chooser
  enablement gated on the host (ADR-0005 §3 style).
- **Filegraph (later):** stable embed URL or native view, shared graph client, graph
  read path, selection sync with shell chrome (ADR-0004 §prerequisites).

## References

- `docs/issues/TRL-14-canvas-desktop-host/summary.md` — implementation spec (AC).
- `src/routes/compositorModes.ts` — catalog and enable flags (`canvas`, `filegraph`).
- ADR-0004 — projection taxonomy and per-mode prerequisites.
- ADR-0005 — floating host pattern this ADR mirrors.
- ADR-0002 — compositor host boundary; engine stays graph-agnostic.
- Reference implementation: `/Users/trentbrew/turtle/lab/apps/FILEGRAPH/filegraph-desktop`
  (`src/features/home/HomeCanvas.tsx`, `canvasUtils.ts`, `nodes/`).
