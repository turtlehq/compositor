# 5. Floating (stacked window) compositor projection

- Status: Proposed
- Date: 2026-10-10
- Deciders: Trent (Turtle Labs)
- Depends on: ADR-0001, ADR-0002, ADR-0004
- Related: ADR-0003 (keyboard / focus), os-sandbox ADR-0037 (layout entities)

## Context

ADR-0004 fixed the **desktop envelope** and chooser flow. **Tiling** desktops
project a `Split` / `Pane` tree into `LayoutConfig` for HorizonLayout. **Floating**
desktops are traditional overlapping windows: each window has geometry, z-order,
and a single primary surface (tabs inside a window are a later concern).

The archived Grid WM prototype (`os/compositor`) explored grid / floating / niri
modes as **mission-control visuals**; this ADR scopes the **compositor host**
projection that owns input and persistence on a live desktop—not the switcher
overview layer (ADR-0002).

## Decision

### 1. Tiling and floating do not share a layout root

| `Space.mode` | Layout storage | Host renderer |
| ------------ | -------------- | ------------- |
| `tiling` | `Space.root` → `Split` / `Pane` tree | HorizonLayout via `projectLayout` |
| `floating` | `Space.frameOrder` + `Frame` entities | **FloatingDesktopHost** (new, route-local) |

When `mode === 'floating'`, `Space.root` MUST be absent. Mixing a split tree and
frames on one space is invalid (v1: no conversion ops).

### 2. `Frame` entity (graph)

New noun **`Frame`** (layout namespace beside `Space`, `Pane`, `Surface`):

| Attribute | Type | Meaning |
| --------- | ---- | ------- |
| `type` | `'Frame'` | |
| `x`, `y`, `w`, `h` | `number` | Normalized rect in desktop viewport (0–1), origin top-left |
| `z` | `number` | Stack order; higher draws on top |
| `minimized` | `boolean` | Optional; default false |

Links:

- `Frame` → `Space` via `belongsTo` (or `Space.frameOrder` lists frame ids; both
  may be used—order array is authoritative for z among equals).
- `Frame` → `Surface` via `shows` (one surface per frame in v0).

`Space` additions when `mode === 'floating'`:

| Attribute | Type | Meaning |
| --------- | ---- | ------- |
| `frameOrder` | `string[]` | Frame entity ids, bottom → top |
| `focusedFrame` | `string \| null` | Keyboard focus target |
| `projectionSeeded` | `boolean` | Chooser complete (may be true with zero frames) |

**Setup complete (pager / chooser):** `projectionSetupComplete` is
`Boolean(space.root)` for tiling and `Boolean(space.projectionSeeded)` for
floating (`projectSpaceTrack`).

### 3. Stage demo (localStorage workspaces)

Mirror the graph fields on `Workspace`:

- `compositorMode: 'floating'`
- `floatingFrames: FloatingFrameState[]` (normalized rects + surface/tab ids)
- `focusedFloatingFrameId?: string`
- No HorizonLayout tree until/unless user converts desktop (out of scope).

Enable the **Floating** chooser card only after `FloatingDesktopHost.svelte`
renders at least one interactive frame (drag + focus). Until then, graph seed +
projector smokes land behind the disabled card.

### 4. Starting presets (floating)

Analogous to tiling `layoutPresets.ts`:

| Preset ID | Result |
| --------- | ------ |
| `empty` | `frameOrder: []`, seeded desktop (shell shows “new window”) |
| `editor` | One ~72% centered frame with `projection:editor` |

Chooser: second rail when **Floating** is focused (same UX pattern as tiling
presets).

### 5. Write path (intents → one op each)

| Intent | Op |
| ------ | -- |
| Open window | create `Surface` + `Frame`, append `frameOrder`, focus |
| Close window | archive frame, remove from order |
| Move / resize | update `x,y,w,h` (coalesce drag streams per ADR-0037 §5) |
| Raise / focus | set `z` + `focusedFrame`, reorder `frameOrder` |
| Minimize / restore | toggle `minimized` (chrome only in v0) |

Split / pane ops MUST reject or no-op when `Space.mode === 'floating'`.

### 6. Focus and keyboard

- Click frame → raise + `focusedFrame`.
- Tab / shortcut cycle: walk `frameOrder` (visible, non-minimized); reuse
  ADR-0003 patterns where possible but scoped to the floating host, not
  HorizonLayout pane ids.
- Window shortcuts (close, maximize) target `focusedFrame` only.

### 7. v0 acceptance (implementation wedge)

Machine-checkable before enabling the chooser card:

1. `confirmSpaceProjection(graph, id, 'floating', preset)` sets `mode`,
   `projectionSeeded`, and preset frames.
2. `projectFloatingDesktop(graph, spaceId)` returns frames sorted by z with
   surface metadata.
3. `bun src/routes/compositor/floating.smoke.ts` passes.
4. **Manual:** `FloatingDesktopHost` drag moves frame; click raises z-order.

Out of v0: cross-mode migration, tabs per frame, snap tiling, external popouts.

## Alternatives considered

1. **Simulate floating with HorizonLayout + absolute CSS on panes.** Rejected:
   couples to split tree, breaks graph model, blocks z-order ops.
2. **Reuse `Pane` as window.** Rejected: Pane implies tab group inside tiling;
   conflates layers (ADR-0001).
3. **Pixel geometry only.** Rejected for persistence: normalized rects survive
   viewport resize; host converts to px at render time.

## Consequences

Positive:

- Clear host boundary; HorizonLayout unchanged.
- Transport and in-memory clients share `floatingProject.ts` read path.

Negative / costs:

- Duplicate “open surface” flows (tiling pane vs floating frame).
- os-sandbox layout adapter must grow Frame CRUD before production graph.
- Mission-control switcher must read `Frame` bounds for thumbnails later.

## References

- `docs/issues/TRL-12-floating-desktop-host/summary.md` — implementation spec (AC).
- `docs/artifacts/floating-desktop-host_design.md` — interaction + visual spec (Stage host).
- `docs/artifacts/floating-desktop-host_mockup.html` — HTML mock (open in browser).
- `src/routes/compositor/floatingTypes.ts` — shared types.
- `src/routes/compositor/floatingPresets.ts` — starting presets.
- `src/routes/compositor/floatingProject.ts` — graph → host view model.
- `src/routes/compositor/floatingOps.ts` — seed + frame CRUD (wedge).
- `src/routes/compositor/floating.smoke.ts`
- ADR-0004 — projection taxonomy.
