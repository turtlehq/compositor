# 11. Persistent pin overlay and coalesced ops

- Status: Proposed
- Date: 2026-12-27
- Deciders: Trent (Turtle Labs)
- Related: [ADR-0001](./0001-workspaces-above-layout-engine.md), [ADR-0002](./0002-compositor-host.md), [ADR-0008](./0008-surface-color-and-inset-hierarchy.md), [ADR-0009](./0009-rect-solver-and-flat-rendering.md), [ADR-0010](./0010-motion-and-direct-manipulation.md)
- Visual: [flat-layout-motion_mockup.html](../artifacts/flat-layout-motion_mockup.html)

## Context

Three pieces remained to reach 1:1 parity between the validated prototype
(`docs/artifacts/flat-layout-motion_mockup.html`), the Trellis compositor
ontology (`src/routes/compositor/`), and the live Stage host (`src/routes/`):

1. **Cross-space pinned carry (TRL-154).** Users need to pin a live tab out of
   any workspace, switch desktops, and either view it inside a persistent
   overlay or land it in the destination workspace without losing view state.
   Representing the overlay as a workspace-level pane would tie it to a single
   `Space`; it belongs above `Space` entities as a durable `Overlay` entity.
2. **Coalesced resize/drag graph writes.** Writing split ratios to Trellis on
   every `pointermove` frame floods the op log and pollutes undo history. The
   graph should receive a single atomic op on `pointerup` or double-click
   equalize.
3. **Smoky glass legibility over bright wallpapers.** Pure white alpha layers in
   frosted glass mode lose contrast on bright photography. A theme-derived smoky
   scrim token (`--hl-glass-scrim`) keeps text readable across presets and
   custom wallpaper images.

## Decision

### 1. Trellis `Overlay` entity (`overlay:pin`)

Add a durable `Overlay` entity above individual `Space` entities:

| Attribute | Type | Purpose |
| --- | --- | --- |
| `type` | `'Overlay'` | Entity discriminator |
| `role` | `'pin'` | Identifies the persistent pin overlay |
| `tabs` | `Id[]` | Ordered list of carried `Surface` IDs |
| `activeTab` | `Id \| null` | Active tab inside the overlay |
| `open` | `boolean` | Whether the overlay is visible |
| `chassis` | `'modal' \| 'dock'` | Presentation mode (`modal` float vs right `dock`) |
| `dockWidth` | `number` | Docked width in pixels (clamped `260..720`, default `380`) |

### 2. Two-chassis carry workflow (atomic 1-op transitions)

- **`pinSurface(graph, { spaceId, paneId, surfaceId })`** commits **1 atomic
  `applyDelta`** removing `surfaceId` from `paneId` (reusing `detachDelta` to
  collapse empty panes/splits), appending `surfaceId` to `overlay:pin.tabs`
  (creating the `Overlay` inline if missing), selecting it, and opening the
  overlay.
- **`unpinSurface(graph, { spaceId, targetPaneId?, surfaceId })`** commits **1
  atomic `applyDelta`** removing `surfaceId` from `overlay:pin.tabs` (closing
  the overlay when emptied) and placing it into `targetPaneId` (or creating a
  new root `Pane` on `spaceId` if empty).
- **`toggleOverlayOpen`, `setOverlayChassis`, `setOverlayDockWidth`, and
  `activateOverlayTab`** each commit 1 atomic op.
- **Single mounted view host across chassis swaps:** `PinOverlay.svelte` renders
  one keyed tabpanel list (`{#each tabs as tabId (tabId)}`) inside its card so
  flipping `modal ↔ dock` (`Alt+Shift+P`) never unmounts live views.
- **Shortcuts:** `Alt+/` toggles overlay visibility, `Alt+P` pins the active
  tab, `Alt+Shift+P` toggles `modal ↔ dock`, and `Escape` hides the `modal`
  overlay.

### 3. Coalesced resize ops (`onResizeCommit` + `resizeSplit`)

- `HorizonLayout.svelte` exposes optional
  `onResizeCommit?: (split: SplitConfig, index: number, ratio: number) => void`.
- Fired **once** on `pointerup` (only when the ratio changed) and on
  double-click equalize — never on intermediate `pointermove` frames.
- Paired with `resizeSplit(graph, { splitId, splitPoints })` committing 1 atomic
  `applyDelta` on the `Split` entity.

### 4. Smoky glass scrim (`--hl-glass-scrim`)

- Add `--hl-glass-scrim` (`40%` default) in `horizon-layout.css`, exposed in
  Settings → Theme when `surfaceMaterial === 'glass'`.
- Glass layers blend a theme-derived smoky tint (`--hl-glass-base`) scaled by
  `--hl-glass-scrim` underneath alpha-stepped `L1`–`L3` and active-tab
  surfaces so typography stays legible over any wallpaper photo.

## Consequences

**Positive**
- Pinned tabs carry cleanly across desktops and survive `modal ↔ dock` swaps.
- Resize drags produce zero op-log spam (1 atomic op per gesture).
- Frosted glass mode remains legible over bright wallpapers without hardcoding
  per-image colors.

**Costs & risks**
- Hosts that supply `onCloseTab` must treat `pinOverlay.tabs` as live references
  so pinning never garbage-collects a view descriptor or nested group layout.
- Demo host persists `pinOverlay` separately in `localStorage` until wired to a
  live Trellis graph transport (`?graph=...`).

## Verification plan

1. Unit smoke (`src/routes/compositor/overlay.smoke.ts`): verify `pinSurface`
   (1 op, collapses empty source pane), cross-space survival across
   `switchSpace`, `unpinSurface` (1 op, closes empty overlay), chassis swap,
   `dockWidth` clamping, and `resizeSplit` (1 op).
2. Full gates: `bun run test:unit-smoke` (12/12), `pnpm run check` (0 errors,
   0 warnings), and `pnpm run build` (including `publint`).

