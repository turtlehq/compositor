# Flat layout mock → live app parity tracker

Tracks progress from [flat-layout-motion_mockup.html](../artifacts/flat-layout-motion_mockup.html)
to the real engine (`src/lib/`) and Stage host (`src/routes/`).

**Related ADRs:**
- [ADR-0009](../adr/0009-rect-solver-and-flat-rendering.md) — Pure rect solver & flat keyed rendering
- [ADR-0010](../adr/0010-motion-and-direct-manipulation.md) — Motion & direct manipulation
- [ADR-0011](../adr/0011-pin-overlay-and-coalesced-ops.md) — Persistent pin overlay & coalesced ops

Status key: **Done** (implemented & unit-smoke/typecheck verified; live visual QA pending) · **Partial** (core exists, behavior differs from mock) · **Missing** (only in mock).

---

## 1. Layout engine & identity (ADR-0009)

| Feature | Status | Notes / location |
| --- | --- | --- |
| Stable `TabGroupConfig.id` | **Done** | `src/lib/types.ts`, `ensureTabGroupIds()` in `src/lib/utils.ts`, projected from Trellis `Pane.id` in `src/routes/compositor/project.ts` |
| Pure QV4-safe rect solver | **Done** | `src/lib/rectSolver.ts` (`computeLayoutRects`, `minSpanForNode`, `canSplitRect`, `contentRectForPane`, `hitTestLayout`) |
| Flat keyed 3-layer stage | **Done** | `#pane-layer`, `#view-layer`, `#resizer-layer` in `src/lib/HorizonLayout.svelte` |
| Live view survival (`Mount: 1`) | **Done** | Root-level `visitedViews` / `mountedViewIds`; covered by `src/lib/rect-solver.smoke.ts` |
| Nested `Group` zero outer gap + lighter child panes | **Done** | `src/lib/horizon-layout.css` (solid dark/light + glass dark/light overrides) |
| Floating windows migrated off `LayoutNode.svelte` | **Missing** | `src/routes/FloatingPaneFrame.svelte` still imports legacy `LayoutNode.svelte` / `Split.svelte` |
| Cross-boundary drag (into / out of nested `Group`) | **Missing** | Each `GroupPane` mounts its own isolated `HorizonLayout`; pointer drag stays within one layout instance |

## 2. Motion & direct manipulation (ADR-0010)

| Feature | Status | Notes / location |
| --- | --- | --- |
| Two-tier curves (`Out Expo` layout / `Snappy` tab) | **Done** | `src/lib/motion.ts` + `--hl-ease-layout` / `--hl-ease-tab` tokens |
| Translate + clip reflow (no `scale()` on panes) | **Done** | `computeReflowTransform()` in `src/lib/motion.ts` + `startReflowAnimation()` in `src/lib/HorizonLayout.svelte` |
| Keyboard-initiated changes stay instant | **Done** | `shouldAnimateLayout(motion, 'keyboard') === false` |
| Pointer-event drag captured on stage root + grab anchor | **Done** | `handlePointerTabDragStart` in `src/lib/HorizonLayout.svelte` |
| Whole-group drag from tab bar spacer | **Done** | `handleBarPointerDown` in `src/lib/TabGroup.svelte` |
| Single gliding drop ghost | **Done** | `.horizon-layout__drop-ghost` with rAF lerp in `src/lib/HorizonLayout.svelte` |
| Min-size split rejection + red-border shake | **Done** | `canSplitRect()` + `data-hl-shake` in `src/lib/HorizonLayout.svelte` / `horizon-layout.css` |
| Close-group `×` + `alertdialog` ("Don't show again") | **Done** | Wired in `+page.svelte` and `GroupPane.svelte`; `localStorage` key `hl-skip-close-group-confirm` |
| Sliding active-tab pill | **Done** | `.horizon-layout-tabgroup__active-pill` in `src/lib/TabGroup.svelte` (specificity fixed to beat legacy `[data-style]` / `[data-pane-focus-chrome]`) |
| Transparent inactive tabs, borderless active tab, ghost `+`/`⋯`/`×` | **Done** | Scoped under `.horizon-layout__pane-layer` in `src/lib/horizon-layout.css` |
| Constant-width opacity-only hover-reveal `×` | **Done** | `16px` width locked in `src/lib/horizon-layout.css` |
| Middle-click close & vertical wheel tab switch | **Done** | `onauxclick` & `onwheel` in `src/lib/TabGroup.svelte` |
| Tab create / close / reorder animated exit clones | **Missing** | Mock snapshots tab rects (`snapshotPaneTabRects`) and animates closing clones (`spawnClosingTabClone`) and sibling slides; live app mounts/removes directly |
| Retiring pane ghosts on close/collapse | **Missing** | Mock runs `spawnRetiringPaneGhost()` so sibling panes slide cleanly over a fading retiring card |
| Hover-between-tabs delayed `+` inserter | **Missing** | Deliberately deferred (adjacent to close/drag targets) |
| Spring physics option + damping / response / slow-mo controls | **Missing** | Live app ships `Out Expo` + `Snappy` curves only; no spring solver or slow-mo dev toggle |
| `Lit` rim border comparison toggle | **Missing** | Mock-only toggle (`#rim-btn`) for comparing hairline vs lit shadow rim |

## 3. Surfaces, glass & backdrops (ADR-0008 / ADR-0011)

| Feature | Status | Notes / location |
| --- | --- | --- |
| 4-layer inset ladder (`L0–L3`, `back:darker → front:lighter`) | **Done** | `src/lib/horizon-layout.css` + Turtle `brand/system/tokens.css` |
| Solid / Frosted glass mode + blur / saturation / contrast sliders | **Done** | `ThemePanel.svelte` + `horizon-layout.css` |
| Smoky glass scrim (`--hl-glass-scrim`) slider | **Done** | `ThemePanel.svelte` + `demoState.svelte.ts` + `horizon-layout.css` |
| Wallpaper picker: mesh presets + photo presets + local file upload on `L0` | **Done** | `WallpaperPicker.svelte` in `ThemePanel.svelte`; procedural Mountain Dusk / Coastal Aurora wallpapers in `src/routes/wallpapers.ts`; uploads downscale and persist as data URL; URL entry retained |
| Tab overflow fade offset (`max(pill+4, 58px)`) | **Done** | `tabScrollEdgePad()` in `src/lib/TabGroup.svelte` + `--hl-tab-fade-size` |
| Tab overflow 58px guide overlay | **Missing** | Mock-only diagnostic toggle (`#guides-btn`) |

## 4. Pin overlay & Trellis ontology (ADR-0011)

| Feature | Status | Notes / location |
| --- | --- | --- |
| `Overlay` entity + atomic `pinSurface` / `unpinSurface` / `resizeSplit` ops | **Done** | `src/routes/compositor/{graph,project,ops,state.svelte}.ts` + `overlay.smoke.ts` |
| `onResizeCommit` coalesced resize hook | **Done** | `src/lib/HorizonLayout.svelte` (fires once on `pointerup` / equalize) |
| Two-chassis `PinOverlay` (`modal ↔ dock`, `Alt+/` / `Alt+P` / `Alt+Shift+P`) | **Done** | `src/routes/PinOverlay.svelte` + `+page.svelte` (demo host uses `localStorage`) |
| `Ungroup tabs` menu action | **Done** | `src/routes/PaneActionsMenu.svelte` + `ungroupView()` in `+page.svelte` |
| Drag tab directly into / out of `PinOverlay` | **Missing** | Currently via menu / `Alt+P` / `Unpin` button only |
| Pin overlay split panes inside dock/modal chassis | **Missing** | Mock hosts a full `LayoutInstance` inside `#pin-chassis`; live `PinOverlay.svelte` hosts a single tab strip |
| Demo host backed by live `CompositorStore` graph | **Missing** | `+page.svelte` still manages `workspaceState` / `pinOverlay` in `localStorage` rather than reading/writing `src/routes/compositor/state.svelte.ts` |

## 5. Verification & cleanup debt

| Item | Status | Notes |
| --- | --- | --- |
| Unit smokes (`bun run test:unit-smoke`) | **12/12 passing** | Includes `design-taste`, `motion`, `rect-solver`, `overlay` |
| Typecheck (`pnpm run check`) | **0 errors, 0 warnings** | Verified cleanly on commit tree |
| Library build + `publint` (`pnpm run build`) | **Passing** | Client + server Vite builds, `svelte-package`, `publint` `All good!` |
| Playwright E2E (`pnpm run test:e2e`) | **Not run** | Chromium headless shell not installed on this machine |
| Live visual QA in browser (`http://127.0.0.1:7777/` / `jr`) | **Not run by agent** | Chrome DevTools remote debugging not active |
| `WorkspaceBar` close button inside `role="tablist"` (tabs mode) | **Open** | Decide whether close belongs outside `tablist` in tabs mode |
| `desktop/.cottontail-tmp/` untracked Electrobun temp dirs | **Open** | Add to `desktop/.gitignore` so temp dirs don't pollute commits |

---

## Suggested next slices (highest impact first)

1. **Live visual pass & fixes** on `http://127.0.0.1:7777/` (`jr`) — confirm pill glide, transparent tabs, ghost controls, nested group contrast, glass scrim, and pin overlay.
2. **Retiring pane ghosts + tab create/close/reorder transitions** (`spawnRetiringPaneGhost`, `spawnClosingTabClone`, sibling FLIP inside `TabGroup.svelte`).
3. **Cross-boundary drag** (parent ↔ nested `GroupPane`, and workspace ↔ `PinOverlay`).
4. **Full layout instance inside `PinOverlay` + migrate `FloatingPaneFrame.svelte`** off `LayoutNode.svelte` so `LayoutNode.svelte` / `Split.svelte` can be retired.
5. `desktop/.gitignore` cleanup for `desktop/.cottontail-tmp/`.

