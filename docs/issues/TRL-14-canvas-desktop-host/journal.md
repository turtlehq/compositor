# TRL-14 journal

## 2026-10-12 — architect · spec

**Teach:** Canvas is the **third host** under the same workspace envelope as tiling
and floating (ADR-0001). The one structural break from ADR-0005 is units: floating
`Frame` rects are viewport-normalized (`0–1`) and survive a resize by construction;
canvas `CanvasNode` geometry is **world px at zoom 1** and must survive pan/zoom, so
the **viewport lives on the `Space`, not on the node.** Flatten that and every
pan/zoom would rewrite node entities.

**Teach (boundary):** `canvas` and `filegraph` are deliberately split. `canvas` is
engine-native (Svelte, world coords, no reactflow). `filegraph` is an embed of the
React product (`filegraph-desktop`), per ADR-0004's stated consequence. This spec
does not port `HomeCanvas`; it records that decision so no one forks ReactFlow.

**Inputs:** ADR-0004 (taxonomy + per-mode prerequisites), ADR-0005
(`floatingProject`/`floatingOps`/`floatingTypes`/`FloatingDesktopHost.svelte` as the
template), TRL-12 summary, `compositorModes.ts` (`canvas`, `filegraph` disabled),
reference `filegraph-desktop/src/features/home/HomeCanvas.tsx` + `canvasUtils.ts`.

**Output:** `docs/adr/0007-canvas-projection.md` (Proposed) and `summary.md` with
machine AC (`pnpm check` + compositor bun smokes) and a manual Stage checklist.
`needs-e2e` label noted; the Playwright harness now exists, so the deferred spec is
a clone of `e2e/floating-desktop.spec.ts`.

**Open:**

- `screenToWorld`/`worldToScreen` live in one module so the transform has a single
  inversion point. Executor picks `canvasViewport.ts` vs co-locating in `canvasOps`.
- Viewport coalescing cadence (op per pan-end vs rAF-throttled) — default to
  pan-end + zoom-end for v0; revisit if the graph transport lands.
- Does a canvas node ever host a tiling subtree? Deferred; if so, the node body
  mounts a nested `HorizonLayout` (the group pattern), never the top-level engine.

**Not done:** Trellis-VCS issue not yet created — this is a docs-only spec. Next
agent should `trellis issue create` TRL-14 (counter at 13 → 14) and sync the four
`test:*` AC from `summary.md`.
