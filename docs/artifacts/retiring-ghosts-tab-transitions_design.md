---
version: 1
name: retiring-ghosts-tab-transitions
description: >-
  Adopted motion & exit-clone design for TRL-18 (parent TRL-17): retiring pane
  fade-out ghosts on close/collapse, tab create entrance, tab close exit clones,
  and sibling tab FLIP slides for create/close/reorder/cross-pane dock.
source:
  kind: mock-supplied
  url: docs/artifacts/flat-layout-motion_mockup.html
  adr: docs/adr/0010-motion-and-direct-manipulation.md
  parent: TRL-18
  design_issue: TRL-19
colors:
  layer_2: "var(--hl-layer-2)"
  layer_3: "var(--hl-layer-3)"
  tab_active_bg: "var(--hl-tab-active-bg)"
  border_layer_2: "var(--hl-border-layer-2)"
  border_subtle: "var(--hl-border-subtle)"
  frame: "var(--hl-frame)"
  fg: "var(--hl-fg)"
  muted: "var(--hl-muted)"
typography:
  tab_label: "0.75rem / 1.2 system-ui (inherits .horizon-layout-tabgroup__tab)"
rounded:
  tab: "var(--hl-radius)"
  pane: "var(--hl-radius-layer-2)"
spacing:
  tab_gap: "var(--hl-tab-gap)"
  pane_gap: "var(--hl-pad)"
  tab_height: "var(--hl-tab-h)"
motion:
  ease_layout: "cubic-bezier(0.16, 1, 0.3, 1)"      # --hl-ease-layout (Out Expo)
  ease_tab: "cubic-bezier(0.2, 0, 0, 1)"            # --hl-ease-tab (Snappy)
  dur_layout_ms: 280                                # --hl-dur-layout
  dur_retire_ms: 150                                # mock: max(90, 0.30s * 500) ≈ 0.54 × dur_layout
  dur_tab_ms: 170                                   # --hl-dur-tab
  dur_tab_exit_ms: 136                              # mock: round(tabDurMs * 0.8) = 0.8 × dur_tab
  pane_retire_scale: 0.96
  tab_exit_scale: 0.86
  tab_enter_scale: 0.88
  tab_enter_offset_x_px: -6
  tab_flip_threshold_px: 1
  cleanup_grace_ms: 80
components:
  retiring_pane_ghost:
    class: ".horizon-layout__retiring-ghost"
    z_layer: "Below #pane-layer / #view-layer (inside .horizon-layout__ghost-layer)"
    background: "{colors.layer_2}"
    border: "1px solid {colors.border_layer_2}"
    radius: "{rounded.pane}"
    pointer_events: "none"
    aria_hidden: true
    inert: true
  closing_tab_clone:
    class: ".horizon-layout-tabgroup__tab-exit-clone"
    host: ".horizon-layout-tabgroup__tabs-viewport (outside overflow-x: auto scroller)"
    z_index: 4 # above active-pill (0), below overflow counters (6)
    background: "transparent (inactive) | {colors.tab_active_bg} (active tab clone)"
    pointer_events: "none"
    aria_hidden: true
  entering_tab:
    selector: ".horizon-layout-tabgroup__tab"
    from: "opacity: 0; transform: scale(0.88) translateX(-6px)"
    to: "opacity: 1; transform: scale(1) translateX(0)"
    duration: "var(--hl-dur-tab)"
    easing: "var(--hl-ease-tab)"
  sibling_tab_flip:
    selector: ".horizon-layout-tabgroup__tab"
    transform_only: "translateX(dx) → translateX(0)"
    duration: "var(--hl-dur-tab)"
    easing: "var(--hl-ease-tab)"
---

<!-- trellis-design-adopted: slug=retiring-ghosts-tab-transitions source=docs/artifacts/flat-layout-motion_mockup.html -->

## Overview

Adopts the four missing motion transitions from the approved interactive mock
[flat-layout-motion_mockup.html](flat-layout-motion_mockup.html) into the flat
keyed engine (`HorizonLayout.svelte`, `TabGroup.svelte`, `motion.ts`,
`horizon-layout.css`) under
[ADR-0010](../adr/0010-motion-and-direct-manipulation.md) and Turtle brand
system rules (`~/turtle/company/brand/system/NOTES.md`):

1. **Retiring pane ghost** — when a pane is closed or collapsed away by a
   pointer action, a non-interactive snapshot fades out (`opacity: 1 → 0`,
   `scale(1 → 0.96)`) underneath reflowing surviving panes.
2. **Closing tab exit clone** — when a tab is closed inside a multi-tab pane, a
   visual clone anchored in `.horizon-layout-tabgroup__tabs-viewport` fades and
   shrinks (`opacity: 1 → 0`, `scale(1 → 0.86)`) without clipping inside
   `.tabs-scroller` or shifting flex siblings.
3. **Entering tab transition** — newly created tabs enter with
   `opacity: 0; transform: scale(0.88) translateX(-6px)` → rest over
   `var(--hl-dur-tab)` `var(--hl-ease-tab)` (never `scale(0)`).
4. **Sibling tab FLIP slide** — when a tab is created, closed, reordered within
   a pane, or dropped into a pane, remaining sibling tabs slide smoothly via
   `translateX(dx) → translateX(0)` while the sliding active-tab pill tracks the
   final `offsetLeft`/`offsetWidth`.

This is an **adopt pass** (`mock-supplied`). No new HTML mock is drawn;
`docs/artifacts/flat-layout-motion_mockup.html` remains the canonical visual
reference.

## Colors

No new color tokens. Ghosts and clones inherit the active surface mode (`solid`
or `glass`) and theme palette from `--hl-layer-2`, `--hl-layer-3`,
`--hl-tab-active-bg`, `--hl-border-layer-2`, `--hl-border-subtle`, `--hl-fg`,
and `--hl-muted`. Because the retiring pane ghost is non-interactive and fades
out immediately (`150ms`), it never holds focus accents (`--hl-frame` stays
neutral/inactive if cloned).

## Typography

No typography changes. Cloned tab labels preserve the exact rendered font metrics
and icon geometry of the source `.horizon-layout-tabgroup__tab`.

## Layout

### Layering & containment (important divergence from mock DOM)

In `flat-layout-motion_mockup.html`, `spawnRetiringPaneGhost()` appends the
clone into `inst.overlayLayer` at `z-index: 1` (before `dropGhostEl`). In the
live Svelte engine, `#pane-layer` uses `renderContent={false}`, so:

- **Ghost host layer:** `.horizon-layout__ghost-layer` sits inside
  `.horizon-layout__stage` **behind** `.horizon-layout__pane-layer` and
  `.horizon-layout__view-layer` (`z-index: 0`, `pointer-events: none`,
  `aria-hidden="true"`). Growing sibling panes cleanly sweep **over** the
  fading retiring card rather than letting a translucent ghost smear over live
  sibling text.
- **Ghost visual contents:** Clone only the lightweight pane card chrome (tab
  bar + `L2`/`L3` backdrop) by default so live view state (`iframe`, terminal,
  form inputs, duplicate element IDs) is **never** duplicated into the DOM.
  Remove all `id`, `role`, `tabindex`, and `aria-*` attributes from cloned
  subtrees and mark the wrapper `aria-hidden="true"` + `inert`.
- **Closing tab clone host:** Render inside
  `.horizon-layout-tabgroup__tabs-viewport` (verified `position: relative;
  overflow: hidden; height: var(--hl-tab-h); border-radius: var(--hl-radius)`),
  outside the `overflow-x: auto` `.horizon-layout-tabgroup__tabs` scroller.
  Position at `left: tabRect.left - viewportRect.left`,
  `top: tabRect.top - viewportRect.top` — do **not** double-subtract
  `tabsEl.scrollLeft`, because `getBoundingClientRect()` already includes it.
- **Active-tab clone surface:** In flat mode, `.horizon-layout-tabgroup__tab--active`
  is `background: transparent` because the card fill lives on
  `.horizon-layout-tabgroup__active-pill`. When cloning an **active** tab on
  close, explicitly paint `background: var(--hl-tab-active-bg)` and
  `border: 1px solid var(--hl-border-subtle)` (or `--hl-border-hover` if the
  pane was focused) on the exit clone so it fades as a rounded mini-card instead
  of bare floating text.

### Token parity (`DESIGN.md` / mock `:root` ↔ `src/lib/horizon-layout.css`)

| Mock token / literal | Live CSS token | Value |
| --- | --- | --- |
| `--hl-motion-ease` | `--hl-ease-layout` | `cubic-bezier(0.16, 1, 0.3, 1)` (Out Expo) |
| `--hl-tab-ease` | `--hl-ease-tab` | `cubic-bezier(0.2, 0, 0, 1)` (Snappy) |
| `springResponse * 500` (`0.30s`) | `--hl-dur-retire` *(new derived or JS const)* | `150ms` (`max(90, round(durLayout * 0.54))`) |
| `tabDurMs` | `--hl-dur-tab` | `170ms` |
| `tabDurMs * 0.8` | `--hl-dur-tab-exit` *(new derived or JS const)* | `136ms` (`round(durTab * 0.8)`) |

Note: Existing `[data-hl-enter]` rule on `.horizon-layout-tabgroup__tab`
(`translateY(3px)` with `--hl-motion-dur: 150ms`) should align with the mock's
`scale(0.88) translateX(-6px)` + `--hl-dur-tab` / `--hl-ease-tab` for flat-stage
tab strips, or be replaced by the `enteringTabs` path so newly created tabs do
not play two conflicting animations.

## Elevation & Depth

Static chrome keeps zero drop shadows (ADR-0008). Ghosts and exit clones are
passing overlays (`pointer-events: none`) fading immediately to `opacity: 0`:

- Retiring pane ghost: `z-index: 0` inside `.horizon-layout__ghost-layer`
  (below `.horizon-layout__pane-layer > .horizon-layout-tabgroup` at `z-index: 1`
  and `.horizon-layout__view-layer > .horizon-layout__view-host` at `z-index: 2`,
  above `L1` shell). `.horizon-layout__pane-layer` carries no background, so
  surviving panes cleanly sweep over the fading card.
- Closing tab clone: `z-index: 4` inside `.tabs-viewport` (above the sliding
  active pill `z-index: 0` and resting tabs, below `.horizon-layout-tabgroup__tab-scroll`
  overflow counters at `z-index: 6`).

## Shapes

- Retiring pane ghost preserves `border-radius: var(--hl-radius-layer-2)` and
  scales softly from `center center` (`1 → 0.96`). Because it is fading out at
  `150ms` and carries no live editable text, a uniform `scale(0.96)` exit is
  acceptable — **surviving panes** strictly keep Translate + Clip (no `scale()`).
- Closing tab clone preserves `border-radius: var(--hl-radius)` and scales from
  `center center` (`1 → 0.86`).

## Components

| Component / file | Responsibility |
| --- | --- |
| `src/lib/motion.ts` | Export pure QV4-safe constants/helpers: `RETIRE_DURATION_MS = 150`, `TAB_EXIT_DURATION_MS = 136`, `TAB_FLIP_THRESHOLD_PX = 1`, `computeTabFlipDeltas(prevLefts, nextLefts)`. |
| `src/lib/HorizonLayout.svelte` | Trigger `startReflowAnimation(before, 'pointer')` on pointer-driven pane close/collapse paths (not only drag/split); snapshot retiring pane rects + header metadata into keyed `retiringGhosts` rendered inside `.horizon-layout__ghost-layer` and clean up on `transitionend` + `setTimeout(dur + 80ms)`. |
| `src/lib/TabGroup.svelte` | Track `previousTabLefts` (`Map<Id, number>`) before tab mutations; emit closing tab clones into `.horizon-layout-tabgroup__tabs-viewport` (`closingTabs`); mark newly added tab IDs for `scale(0.88) translateX(-6px)` entry; run `translateX(dx) → 0` FLIP on shifted siblings; schedule `syncActivePill(false)` to track the active tab's **final** `offsetLeft`/`offsetWidth`. |
| `src/lib/horizon-layout.css` | Styles for `.horizon-layout__ghost-layer`, `.horizon-layout__retiring-ghost`, `.horizon-layout-tabgroup__tab-exit-clone`, and `[data-motion='reduced' | 'none']` / `@media (prefers-reduced-motion: reduce)` guards. |

## Interaction Matrix

| Trigger | Input / Cause | Visual result | Duration & curve | Surviving pane / view effect | Cleanup / interruption |
| --- | --- | --- | --- | --- | --- |
| Close tab (last tab in pane, multi-pane layout) | Pointer click `×` or middle-click | Retiring pane ghost spawns at old rect (`1 → 0.96`, `opacity 1 → 0`) behind siblings; sibling panes reflow via Translate + Clip | Retire `150ms` `--hl-ease-layout`; reflow `280ms` `--hl-ease-layout` | All surviving views stay mounted (`Mount: 1`), never `scale()`d | `transitionend` + `230ms` timeout cap removes ghost; rapid closes stack keyed ghosts cleanly |
| Close group (`×` header button, confirm accepted) | Pointer click | Same retiring pane ghost + sibling reflow | Retire `150ms` `--hl-ease-layout`; reflow `280ms` `--hl-ease-layout` | Surviving panes reflow smoothly; last-pane close still shakes | Same cleanup |
| Close tab (multi-tab pane) | Pointer click `×` or middle-click | Closing tab clone fades/scales (`1 → 0.86`, `opacity 1 → 0`) in `.tabs-viewport` (with `--hl-tab-active-bg` card fill when closing active tab); remaining siblings slide shut (`translateX`); active pill glides | Exit `136ms` `--hl-ease-tab`; flip + pill `170ms` `--hl-ease-tab` | Pane rect unchanged; view switches cleanly | `transitionend` + `216ms` timeout cap; double-click close spawns independent keyed clones |
| Close last tab inside nested `GroupPane` | Pointer click `×` or middle-click | Mirrors inner `GroupPane` close callback (`onCloseGroup` / parent group tab close); if parent tab closes, parent spawns retiring/exit clone normally | Retire `150ms` `--hl-ease-layout` or exit `136ms` `--hl-ease-tab` | Nested views dispose cleanly without orphan ghost nodes | Cleanup tied to owning stage lifecycle |
| Create tab (`+` button) | Pointer click | New tab enters (`opacity 0`, `scale(0.88) translateX(-6px)` → rest); existing siblings shift (`translateX`) if needed; pill glides to new active tab | `170ms` `--hl-ease-tab` | Pane rect unchanged; view mounts once | Clears inline `transform`/`transition` after end so future reflow/drag sees rest geometry |
| Reorder tab (same-pane drag drop) | Pointer drop | Sibling tabs between old & new slot slide via FLIP (`translateX(dx) → 0`); active pill glides | `170ms` `--hl-ease-tab` | View stays mounted (`Mount: 1`) | Re-reads fresh `getBoundingClientRect().left` on back-to-back drags (retargets cleanly) |
| Cross-pane tab drop (into existing pane) | Pointer drop | Source remaining siblings slide shut (and if source empties, retiring pane ghost spawns); target siblings part smoothly; pill glides | Retire `150ms` `--hl-ease-layout`; flip + pill `170ms` `--hl-ease-tab` | Moved view stays mounted (`Mount: 1`) | Cleanup on both source and target panes |
| Close / create / switch / reorder via keyboard | Keyboard shortcut or Arrow/Delete | **Instant** — no retiring ghost, no exit clone, no FLIP, no enter scale | `0ms` | Focus moves immediately to expected tab/pane | No ghost DOM nodes allocated |
| Reduced motion (`motion="reduced"` or OS PRM) | Any pointer action | **Instant** — `shouldAnimateLayout` and `shouldAnimateTab` return `false`; no ghost/clone nodes spawned | `0ms` | Immediate layout & tab commit | Zero leaked timers or nodes |
| Motion off (`motion="none"`) | Any pointer action | **Instant** — no ghosts, clones, or transitions | `0ms` | Immediate commit | Zero leaked timers or nodes |
| Hovering inactive tab while closing clone animates | Pointer move | Clone has `pointer-events: none`; hover hits live sibling beneath without flicker | — | Normal hover highlight | Clone finishes fading underneath |
| Tab strip scrolled past left/right edge on close | Pointer click `×` | Clone positions relative to `.tabs-viewport` rect; if partially scrolled under fade counter, stays below counter (`z-index: 4`) | `136ms` `--hl-ease-tab` | Scroll offset clamped smoothly; overflow counters update | Cleaned up even if tab scrolled out of view |

## Accessibility

- **Focus order:** Closing clones and retiring pane ghosts are purely visual,
  marked `aria-hidden="true"` and `inert`, and stripped of `id`, `role`,
  `tabindex`, and `aria-*` attributes so screen readers never announce duplicate
  tabs/panels and Tab order is never disrupted.
- **No duplicate IDs:** Active `aria-controls` ↔ `aria-labelledby` pairing in
  `#pane-layer` / `#view-layer` remains strictly unique.
- **Keyboard stays instant:** Any close/create/reorder initiated by keyboard
  skips ghosts, clones, and FLIP completely (`shouldAnimateLayout(motion, 'keyboard') === false`).
- **Reduced motion:** Honors both `data-motion="reduced" | "none"` and
  `@media (prefers-reduced-motion: reduce)` by skipping ghost/clone spawning
  and keeping inline animations off.
- **Never blocks input:** `pointer-events: none` on `.horizon-layout__ghost-layer`,
  `.horizon-layout__retiring-ghost`, and `.horizon-layout-tabgroup__tab-exit-clone`.

## Open for Architect

1. **Snapshot timing for closing tabs & retiring panes:** Because `onCloseTab`
   and `onCloseGroup` are parent callbacks in `HorizonLayout.svelte`, the
   host mutates `config` synchronously or asynchronously. Decide whether
   `TabGroup.svelte` snapshots tab rects and spawns the closing clone inside
   the pointer handler (before calling `onCloseTab`), or exposes a callback /
   diff hook so programmatic parent closes don't leave a stale clone if a host
   *cancels* or refuses the close. **Recommendation:** Only spawn clones on
   confirmed transitions (or roll back cleanly if `config` still contains the
   tab/pane on the next microtask).
2. **Retiring pane visual fidelity:** Default to lightweight chrome-only ghost
   (tab strip + `L2`/`L3` backdrop, no view DOM clone) to guarantee zero ID
   collisions and zero `iframe`/terminal side effects. Confirm whether that
   reads crisp enough or if a static text/title stub inside the ghost helps.
3. **Inline `[data-hl-enter]` reconciliation:** Remove or scope the existing
   `translateY(3px)` `hl-tab-in` keyframe in `src/lib/horizon-layout.css` so
   newly created flat-stage tabs animate solely via the mock's
   `scale(0.88) translateX(-6px)` transition.

## Do's and Don'ts

- **Do** place closing tab clones in `.horizon-layout-tabgroup__tabs-viewport`
  so `overflow-x: auto` never clips them.
- **Do** keep surviving pane reflow strictly Translate + Clip (`computeReflowTransform`);
  only the fading retiring ghost uses `scale(0.96)`.
- **Do** guard every ghost/clone with `transitionend` + `setTimeout(dur + 80)`
  so interrupted or background-tab closes never leak DOM nodes.
- **Do** skip `tab-flip` for deltas `< 1px` so sub-pixel rounding never triggers
  unnecessary transitions.
- **Don't** clone `#view-layer` live subtrees (terminals, iframes, editable
  inputs, duplicate IDs) into the retiring ghost layer.
- **Don't** animate keyboard-initiated closes, creates, or reorders.
- **Don't** start entering tabs from `scale(0)` — use `scale(0.88)`.
- **Don't** transition `all`; name `transform` and `opacity` explicitly.

