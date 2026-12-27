# 9. Pure rect solver and flat keyed rendering

- Status: Proposed
- Date: 2026-12-27
- Deciders: Trent (Turtle Labs)
- Related: [ADR-0001](./0001-workspaces-above-layout-engine.md), [ADR-0002](./0002-compositor-host.md), [ADR-0006](./0006-motion-doctrine.md), [ADR-0008](./0008-surface-color-and-inset-hierarchy.md)
- Visual: [adr-0009-flat-rendering_aid.html](../artifacts/adr-0009-flat-rendering_aid.html), [flat-layout-motion_mockup.html](../artifacts/flat-layout-motion_mockup.html)

## Context

`LayoutNode.svelte` currently renders a recursive component tree that branches on
`{#if nodeConfigType(config) === 'split'}`. That structure causes three concrete
problems:

1. **Destructive remounts on split/un-split.** Splitting the root pane or splitting
   across a parent split's axis swaps that branch from `<HorizonTabGroup>` to
   `<HorizonSplit>` (or back), tearing down the surviving pane's component subtree.
   `keepAlive` state lives inside the destroyed `<HorizonTabGroup>`, so terminals,
   editors, scroll offsets, and iframes lose their state whenever a user splits.
2. **No surviving element for layout motion.** Spring-based reflow or FLIP on pane
   splits, drops, and closes cannot run cleanly when the surviving pane DOM node is
   replaced during the mutation.
3. **Host/runtime portability gaps.**
   - `src/routes/compositor/project.ts` already assigns permanent Trellis `Pane`
     entity IDs, yet drops them because `TabGroupConfig` has no `id` field.
   - The planned `svelte-qml` target (`~/turtle/os/turtleos-hq/lab/sandbox/svelte-qml`)
     computes explicit pixel geometry via `getRect` / `onLayoutFlush` (as in
     `Splitter.svelte`) rather than relying on nested fractional flexbox.

An interactive prototype at
`docs/artifacts/flat-layout-motion_mockup.html` validated the flat 3-layer stage,
pure-JS rect solver, cross-pane and cross-group `Mount: 1` survival, and nested
group composition before changing `src/lib/`.

## Decision

### 1. Stable pane identity (`TabGroupConfig.id?: Id`)

- Add optional `id?: Id` to `TabGroupConfig` in `src/lib/types.ts` (backward-compatible
  for existing external consumers).
- Auto-assign stable internal IDs in `createInternalConfig` when omitted, and preserve
  `id` across `cloneConfig`, `parseLayoutConfig`, `validateConfig`,
  `simplifyTabGroup`, and `mirrorActiveTabIndices`.
- In `src/routes/compositor/project.ts`, project `id: node.id as Id` straight from
  Trellis `Pane` entities so graph identity flows directly into flat keyed rendering.

### 2. Pure-TS rect solver (`src/lib/rectSolver.ts`)

- Zero DOM, CSS, or Svelte imports; ES2020 QV4-safe (no `.at()`, `.findLast()`,
  `.flatMap()`, or `structuredClone`) so it runs unchanged in `svelte-qml`.
- Exports:
  - `computeLayoutRects(root, viewport, opts)` → `{ panes: Map<Id, PaneRect>, resizers: ResizerRect[] }`
  - `contentRectForPane(paneRect, opts)` → inner `L3` content box geometry
  - `minSpanForNode(node, isHoriz, opts)` → recursive pixel-aware minimum span for
    resizer `minRatio`/`maxRatio` clamping
  - `canSplitRect(paneRect, side, opts)` → pixel threshold check
    (`w >= minPaneW * 2 + gap` or `h >= minPaneH * 2 + gap`)
  - `hitTestLayout(panes, point, opts)` → pure-coordinate drop-zone hit-testing
    (tab-bar slot, `left`/`right`/`top`/`bottom` 25% bands, or `center`)

### 3. Flat, keyed 3-layer stage in `HorizonLayout.svelte` (zero visual change)

Replace recursive `<HorizonSplit>` / `<HorizonTabGroup>` DOM nesting with three flat,
keyed, absolutely-positioned sibling layers inside one `.horizon-layout__stage`:

| Layer | Key | Role |
| --- | --- | --- |
| `pane-layer` | `pane.id` | Renders each pane's `L2` card chrome, tab bar, and `L3` content backdrop |
| `view-layer` | `viewId` | Renders mounted view contents directly over the active pane's content rect (hidden via `display: none` / `visibility` when inactive under `keepAlive`) |
| `resizer-layer` | `resizer.id` | Renders invisible-at-rest gutter handles (`opacity: 0`), pointer-captured on the stage root, double-click to equalize |

- **Zero visual change:** Existing `L0–L3` tokens, rounded card tabs, uniform
  `--hl-pad` gutters, focus borders, and `design-taste.smoke.ts` invariants remain
  unchanged.
- **Maximize modes:** `maximizeMode: 'pane'` solves the maximized subtree over the
  full viewport rect; `maximizeMode: 'tab'` hides pane chrome and mounts the view
  host over the full frame.
- **Nested groups:** Each `GroupPane` mounts its own flat stage with
  `outerPadding: 0` (no redundant outer perimeter gap per `DESIGN.md`), stepping child
  `L2`/`L3`/active-tab surfaces one luminance notch lighter than the parent `L2` card
  (ADR-0008).

### 4. Three-tier ontology boundary (aligning with Trellis)

Keep `src/lib/` graph-agnostic (ADR-0001 / ADR-0002):

1. **Trellis ontology (host canonical truth):** `Space`, `Split`, `Pane` (carrying
   permanent `id`), `Surface`, `Overlay`, and durable user prefs.
2. **Pure projection (derived):** `projectLayout()` (`Graph → LayoutConfig`) and
   `computeLayoutRects()` (`LayoutConfig + Viewport → Rects`). Zero graph writes.
3. **Ephemeral UI state (renderer-local):** hover focus, `scrollLeft`, overflow
   counts, active drags, menus, dialogs, and animation frames.

### Deferred to follow-up ADRs

- **ADR-0010 (Motion & Direct Manipulation):** Pointer-event drag (captured on stage
  root) + whole-group drag, single gliding ghost, `Out Expo` drag / `Snappy` tab
  motion tiers, translate+clip pane reflow (no `scale()`), min-size red-border shake,
  sliding active-tab pill, hover-reveal close `×`, close-group alert dialog with
  "Don't show this again", and formal amendment of [ADR-0006](./0006-motion-doctrine.md)
  (keeping keyboard-initiated splits/moves instant).
- **ADR-0011 (Persistent Pin Overlay & Coalesced Ops):** Trellis `Overlay` entity
  (`role: 'pin'`, `chassis: 'modal' | 'dock'`, `open`, `dockWidth`) implementing the
  TRL-154 two-chassis carry workflow across spaces, plus coalesced resize/drag ops
  in `src/routes/compositor/`.

## Consequences

**Positive**
- Live views (terminals, editors, iframes, `keepAlive` tabs) survive root splits,
  cross-axis splits, un-splits, and cross-pane tab moves with `mountCount === 1`.
- One pure-TS solver serves DOM rendering, drop-zone hit-testing, ADR-0010 springs,
  and future `svelte-qml` layout without duplicating geometry math.
- Trellis `Pane.id` and `Surface.id` map 1:1 onto flat keyed DOM layers.

**Costs & risks**
- **Focus & reading order:** Separating `pane-layer` (tab bars) and `view-layer`
  (tab panels) decouples visual order from DOM order. Keep explicit `id`,
  `aria-controls`, and `aria-labelledby` wiring between every active tab and its
  panel, and manage keyboard focus routing (`Tab` / arrows / maximize) explicitly.
- **Reflow parity:** Verify `ResizeObserver`, pane focus dimming, and nested group
  `minSpanForNode` clamping match existing behavior before removing `LayoutNode.svelte`
  and `Split.svelte`.
- **Snapshot migration:** Persisted configs without `TabGroupConfig.id` must be
  assigned deterministic/fresh IDs on load without breaking equality checks.

## Verification plan

1. Unit smoke (`src/lib/rect-solver.smoke.ts`): viewport partition totals, exact
   gutter spacing, recursive `minSpanForNode` resizer clamping, `canSplitRect`
   threshold boundaries, and `hitTestLayout` zones.
2. State-survival test: verify a view's mounted instance counter stays `1` across a
   root split, cross-axis split, un-split, and cross-pane drag.
3. Full gates: `bun run test:unit-smoke`, `pnpm run check`, and `pnpm run build`
   (including `publint`). Run `pnpm run test:e2e` once Playwright Chromium is
   installed in the environment.

