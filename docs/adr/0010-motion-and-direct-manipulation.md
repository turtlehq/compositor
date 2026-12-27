# 10. Motion and direct manipulation

- Status: Proposed
- Date: 2026-12-27
- Deciders: Trent (Turtle Labs)
- Related: [ADR-0006](./0006-motion-doctrine.md), [ADR-0008](./0008-surface-color-and-inset-hierarchy.md), [ADR-0009](./0009-rect-solver-and-flat-rendering.md)
- Visual: [flat-layout-motion_mockup.html](../artifacts/flat-layout-motion_mockup.html)

## Context

[ADR-0009](./0009-rect-solver-and-flat-rendering.md) replaced recursive component
branching with a pure rect solver (`src/lib/rectSolver.ts`) and three flat, keyed
sibling layers (`#pane-layer`, `#view-layer`, `#resizer-layer`). Because panes and
view hosts now survive splits and cross-pane moves, we can implement direct
manipulation and layout motion cleanly without remounting content.

Three gaps remained from ADR-0006 and HTML5 drag-and-drop:

1. **Manipulator rule conflict.** ADR-0006 barred eased position on drag/drop
   hints. Interactive prototyping in `flat-layout-motion_mockup.html` showed
   that a single gliding drop ghost and eased pane reflow make split outcomes
   dramatically easier to read, provided keyboard-initiated changes stay instant.
2. **HTML5 drag limitations.** Native drag splices the dragged tab out of the
   tree on `dragstart` (losing pointer capture and risking unmount), provides no
   exact grab-point anchoring, cannot render a custom gliding target ghost, and
   offers awkward Escape cancellation.
3. **Tab strip polish & visual jitter.** Hover-revealed close buttons shifted
   sibling tabs when transitioning width; opaque inactive tabs and hard top
   stripes competed visually with the active tab and nested group tabs.

## Decision

This ADR **amends** ADR-0006's `Manipulator` class rule for pointer-driven
spatial reflow and local tab pill glide while preserving `data-motion`,
`prefers-reduced-motion`, and instant keyboard navigation.

### 1. Two-tier motion split by locality

Match Turtle brand system motion tokens (`~/turtle/company/brand/system/scale.css`):

| Locality | Curve | Duration | CSS Tokens | Applies to |
| --- | --- | --- | --- | --- |
| **Layout (spatial)** | Out Expo `cubic-bezier(0.16, 1, 0.3, 1)` | `280ms` | `--hl-ease-layout` / `--hl-dur-layout` | Pane reflow, drag settle, gliding drop ghost |
| **Tab (local)** | Snappy `cubic-bezier(0.2, 0, 0, 1)` | `170ms` | `--hl-ease-tab` / `--hl-dur-tab` | Sliding active-tab pill, tab strip chrome |

- **Keyboard stays instant:** `shouldAnimateLayout(motion, 'keyboard')` returns
  `false`. Pointer-driven mutations animate only when effective `motion === 'full'`.
- **Reduced / none:** `reduced` shortens token durations (`80ms` / `60ms`) and
  skips JS reflow loops; `none` disables transitions/animations (`0ms`, busy
  spinner exempt).

### 2. Translate + Clip reflow (never `scale()` on panes)

Scaling panes stretches text and distorts rounded corners during transitions.
Instead, surviving panes and view hosts jump immediately to their solved final
width/height and animate:

```css
transform: translate3d(tx, ty, 0);
clip-path: inset(0px clipRight clipBottom 0px);
```

driven by `computeReflowTransform(from, to, easeOutExpo(t))` in
`src/lib/motion.ts`. On completion, inline `transform` and `clip-path` clear
completely so resting panes carry zero compositing overhead.

### 3. Pointer-event drag captured on stage root

Inside `HorizonLayout.svelte` (keeping HTML5 `DragEvent` props intact for
backward compatibility on `LayoutNode.svelte` / `FloatingPaneFrame.svelte`):

- **Capture root:** Pointer capture runs on `stageEl` (never the tab element)
  after a `4px` movement threshold.
- **Exact grab anchoring:** Snapshot `grabOffsetX`, `grabOffsetY`, `grabWidth`,
  and `grabHeight` on `pointerdown` so the floating drag chip tracks the exact
  spot grabbed under the cursor.
- **Whole-group drag:** Dragging `.horizon-layout-tabgroup__tab-bar-drag`
  drags all tabs in the pane together.
- **Tree intact until drop:** Source tab(s) dim (`data-hl-dragging-source="true"`)
  rather than splicing out of the layout tree; `Escape` cancels cleanly with
  zero mutations or remounts.
- **Single gliding drop ghost:** Driven via `hitTestLayout()` and a lightweight
  rAF exponential lerp (snapping immediately on first target or when
  `motion !== 'full'`), rendering either a vertical insertion slot bar in a tab
  strip or a split/center rectangle in a pane body.
- **Tab-strip edge auto-scroll:** While hovering near the left/right edges
  (`32px`) of an overflowing tab viewport during a drag, scroll smoothly so
  off-screen slots stay reachable.
- **Min-size split rejection:** When `canSplitRect(pane, side, { gap, minPaneW, minPaneH })`
  returns `false`, the drop ghost turns danger-red (`blocked`), and dropping
  aborts with a brief red-border shake (`data-hl-shake="true"`) on the pane.

### 4. Tab strip ergonomics & close-group dialog

- **Sliding active-tab pill:** An absolutely positioned `.horizon-layout-tabgroup__active-pill`
  sits behind tab labels (`z-index: 0`) and glides along `translate3d(x, 0, 0)` +
  `width` using `--hl-ease-tab` / `--hl-dur-tab`.
- **Borderless active tab & transparent inactive tabs:** Remove the legacy top
  accent stripe (`::before`) inside flat-mode tab strips so nested group tabs
  and active leaf tabs read quietly on the sliding pill surface.
- **Constant-width close button:** `.horizon-layout-tabgroup__tab-close` stays
  `16px` wide and reveals via `opacity` only (`@media (hover: hover)`), keeping
  tab widths and pill alignment completely stable on hover.
- **Direct tab gestures:** Middle-click (`auxclick` button `1`) closes a
  closable tab; vertical wheel over `.horizon-layout-tabgroup__tabs` switches
  adjacent tabs.
- **Ghost header controls:** `+`, `⋯`, and optional close-group `×` render as
  borderless ghost buttons with equal `var(--hl-tab-gap)` spacing on overflow.
- **Close-group confirmation:** When `onCloseGroup` is supplied and a pane has
  more than one tab (unless skipped via `"Don't show this again"` persisted in
  `localStorage` under `hl-skip-close-group-confirm`), open an accessible
  `role="alertdialog"` modal before closing.

## Consequences

**Positive**
- Smooth, non-distorting pane reflow and pointer-locked dragging built on
  ADR-0009's flat keyed layers with zero third-party animation library.
- Zero hover jitter on tabs and zero remounts on drag cancel.
- Pure, QV4-safe easing and reflow helpers in `src/lib/motion.ts` remain
  portable to `svelte-qml`.

**Costs & risks**
- **Two drag code paths temporarily:** Legacy `LayoutNode.svelte` /
  `FloatingPaneFrame.svelte` keep HTML5 `DragEvent` props until floating panes
  adopt the flat stage.
- **CSS specificity:** Flat-stage pill/ghost overrides must stay compatible with
  `design-taste.smoke.ts` Check A/B/C and `data-surface='card'`.

## Verification plan

1. Unit smoke (`src/lib/motion.smoke.ts`): `easeOutExpo`, `cubicBezier`
   (`easeLayout`, `easeTab`), `shouldAnimateLayout` pointer vs keyboard gate,
   and `computeReflowTransform` endpoints and non-negative clipping.
2. Full gates: `bun run test:unit-smoke`, `pnpm run check` (0 errors, 0
   warnings), and `pnpm run build` (including `publint`).

