# TRL-18 / TRL-20 — Retiring pane ghosts + tab create/close/reorder transitions

- **Epic:** `TRL-17` (Flat-layout mock → live app parity)
- **Proposal:** `TRL-18`
- **Design:** `TRL-19` — [retiring-ghosts-tab-transitions_design.md](../../artifacts/retiring-ghosts-tab-transitions_design.md)
- **Spec:** `TRL-20` (`spec,needs-e2e`)
- **Source mock:** [flat-layout-motion_mockup.html](../../artifacts/flat-layout-motion_mockup.html)
- **ADR:** [ADR-0010](../../adr/0010-motion-and-direct-manipulation.md)

## Scope

Implement the four mock-parity motion transitions inside the flat keyed engine
(`src/lib/motion.ts`, `src/lib/HorizonLayout.svelte`, `src/lib/TabGroup.svelte`,
`src/lib/horizon-layout.css`) while keeping `Mount: 1` live view survival and
strict Translate + Clip reflow on surviving panes:

1. **Retiring pane fade-out ghost** (`.horizon-layout__ghost-layer`, `z-index: 0`)
2. **Closing tab exit clone** (`.horizon-layout-tabgroup__tabs-viewport`, `z-index: 4`)
3. **Entering tab animation** (`hl-tab-card-in`: `opacity: 0; scale(0.88) translateX(-6px)` → rest over `170ms` `--hl-ease-tab`)
4. **Sibling tab FLIP slide** (`translateX(dx) → translateX(0)` for `|dx| >= 1px` on create/close/reorder/cross-pane drop)

## Architectural decisions (resolving Design Open Questions)

1. **Confirm-before-ghost via Svelte `tick()` diff.**
   - Wrap `onCloseTab` passed from `HorizonLayout.svelte` to `<HorizonTabGroup>`
     (currently passed through unwrapped at `src/lib/HorizonLayout.svelte:2086`),
     and extend `executeCloseGroup`.
   - Snapshot pane rects + lightweight header metadata before invoking host
     callback; after `tick()`, spawn retiring ghost + call
     `startReflowAnimation(before, 'pointer')` **only** for panes actually
     removed from `solved.paneList`. If the host cancels/refuses, discard the
     snapshot (zero ghost, zero reflow).
   - Inside `TabGroup.svelte`, snapshot `previousTabLefts` and the clicked
     tab's viewport-relative rect (`getBoundingClientRect()` delta — **never**
     double-subtract `tabsEl.scrollLeft`). Spawn the closing clone only when
     `config.tabs` actually drops that tab ID.
   - Keyboard-triggered closes (`Delete` / shortcuts) pass `'keyboard'` and
     skip both snapshots and reflow completely.
2. **Chrome-only declarative retiring pane ghosts.**
   - Render `{#each retiringGhosts as ghost (ghost.key)}` inside
     `.horizon-layout__ghost-layer` (`pointer-events: none`, `aria-hidden="true"`,
     `inert`, zero `id`/`role`/`tabindex`/`aria-*`).
   - Show the `L2` card, `--hl-border-layer-2`, simplified title-only tab bar
     pills, and empty `L3` backdrop well. **Never** clone `#view-layer` live
     DOM (terminals, iframes, editable inputs, duplicate IDs).
   - Position below `#pane-layer > .horizon-layout-tabgroup` (`z-index: 1`) and
     `#view-layer > .horizon-layout__view-host` (`z-index: 2`) so expanding
     siblings sweep cleanly over the fading ghost.
3. **Scoped `hl-tab-card-in` keyframe for flat-stage tabs.**
   - Keep legacy `hl-tab-in` (`translateY(3px)`) for `LayoutNode.svelte` /
     `FloatingPaneFrame.svelte`.
   - Override `.horizon-layout__pane-layer .horizon-layout-tabgroup__tab[data-hl-enter]`
     to run `@keyframes hl-tab-card-in` (`opacity: 0; transform: scale(0.88) translateX(-6px)` → rest,
     `var(--hl-dur-tab) var(--hl-ease-tab)`).
   - Clear `tabEnterMarks.delete(tabId)` on both `'hl-tab-in'` and
     `'hl-tab-card-in'` in `onTabEnterAnimationEnd`.
   - On initial mount in flat mode (`onPointerTabDragStart` defined), seed
     `knownTabIds` without adding to `tabEnterMarks` so initial page render
     doesn't pop every tab simultaneously.

## Implementation map

| File | Changes |
| --- | --- |
| `src/lib/motion.ts` | Export pure QV4-safe constants `RETIRE_DURATION_MS = 150`, `TAB_EXIT_DURATION_MS = 136`, `TAB_FLIP_THRESHOLD_PX = 1`, `GHOST_CLEANUP_GRACE_MS = 80`, and `computeTabFlipDeltas(prevLefts, nextLefts, thresholdPx?)`. |
| `src/lib/motion.smoke.ts` | Cover the new constants and `computeTabFlipDeltas` (zero/sub-pixel skip, positive/negative shifts, missing IDs). |
| `src/lib/HorizonLayout.svelte` | Add `.horizon-layout__ghost-layer`, `retiringGhosts` state + `transitionend`/timeout cleanup, `handleFlatCloseTab(viewId, cause)` wrapper, and `tick()` diff in both `handleFlatCloseTab` and `executeCloseGroup`. Also snapshot sibling tab lefts before pointer drag drops if cross-pane. |
| `src/lib/TabGroup.svelte` | Add `closingTabs` rendered in `.horizon-layout-tabgroup__tabs-viewport` (`z-index: 4`, explicit `--hl-tab-active-bg` + border when `wasActive`), `previousTabLefts` + FLIP `translateX(dx) → 0` on create/close/reorder, initial-mount seed guard for `tabEnterMarks`, `hl-tab-card-in` animationend cleanup, and `onCloseTab` cause differentiation (pointer `×` / middle-click vs keyboard). |
| `src/lib/horizon-layout.css` | Add `.horizon-layout__ghost-layer`, `.horizon-layout__retiring-ghost`, `.horizon-layout-tabgroup__tab-exit-clone`, `@keyframes hl-tab-card-in`, `--hl-dur-retire: 150ms`, `--hl-dur-tab-exit: 136ms`, and `[data-motion='reduced' | 'none']` + `prefers-reduced-motion` guards (`0ms` / no ghost animation). |
| `e2e/retiring-ghosts-tab-transitions.spec.ts` | Scoped Playwright verification (see AC below). |

## Data & transition flow

```mermaid
sequenceDiagram
    participant U as User (Pointer / Keyboard)
    participant TG as TabGroup.svelte
    participant HL as HorizonLayout.svelte
    participant H as Host (onCloseTab / onCloseGroup)
    participant GL as .horizon-layout__ghost-layer (z:0)
    participant VP as .tabs-viewport (z:4)

    U->>TG: Pointer click × / middle-click
    Note over TG,HL: If cause === keyboard or motion !== 'full': skip snapshots
    TG->>TG: Snapshot tab rects + closing tab metadata (vp-relative)
    TG->>HL: handleFlatCloseTab(viewId, 'pointer')
    HL->>HL: Snapshot solved.paneList rects + chrome-only pane header metadata
    HL->>H: Invoke host onCloseTab / onCloseGroup
    H-->>HL: Mutate config (or cancel / refuse)
    HL->>HL: After Svelte tick(), diff solved.paneList vs snapshot
    alt Pane actually removed
        HL->>GL: Spawn retiring chrome-only ghost (inert, aria-hidden, 150ms scale 1→0.96)
        HL->>HL: startReflowAnimation(before, 'pointer') (Translate+Clip, 280ms Out Expo)
        GL-->>GL: Remove ghost on transitionend or 230ms timeout
    else Pane kept (host refused)
        HL-->>HL: Discard snapshot (zero ghost, zero reflow)
    end
    TG->>TG: Diff config.tabs vs pending snapshot
    alt Tab actually removed (multi-tab pane)
        TG->>VP: Spawn closing tab clone (136ms scale 1→0.86; --hl-tab-active-bg if active)
        TG->>TG: FLIP remaining siblings translateX(dx→0) (|dx|≥1px, 170ms Snappy)
        TG->>TG: schedulePillSync(false) tracks final active offsetLeft/offsetWidth
        VP-->>VP: Remove clone on transitionend or 216ms timeout
    else Tab kept
        TG-->>TG: Discard snapshot
    end
```

## Acceptance criteria

- `test:pnpm run check` — Type check passes (0 errors, 0 warnings).
- `test:bun run test:unit-smoke` — Pure motion helpers (`RETIRE_DURATION_MS`, `TAB_EXIT_DURATION_MS`, `TAB_FLIP_THRESHOLD_PX`, `computeTabFlipDeltas`) covered by `src/lib/motion.smoke.ts`; all unit smokes pass.
- `test:pnpm exec playwright test e2e/retiring-ghosts-tab-transitions.spec.ts` — Verifies retiring pane ghost on pointer close, closing tab exit clone (including active tab fill), tab create enter, sibling FLIP, keyboard-instant (no ghost/clone), and reduced-motion (no ghost/clone).
- Retiring pane ghost renders chrome-only in `.horizon-layout__ghost-layer` (`z-index: 0`, `inert`, `aria-hidden="true"`, zero cloned `#view-layer` nodes or duplicate `id`s) and cleans up within `~230ms`.
- Closing tab exit clone renders in `.horizon-layout-tabgroup__tabs-viewport` (`z-index: 4`, below overflow counters `z-index: 6`), paints `--hl-tab-active-bg` + border on active-tab close, never double-subtracts `scrollLeft`, and cleans up via `transitionend` + `dur+80ms` timeout fallback.

## Out of scope

- Cross-boundary drag between parent and nested `GroupPane` or `PinOverlay` (`TRL-17` slice 2).
- Spring physics solver or slow-mo dev toggle (mock diagnostic controls).
- Hover-between-tabs delayed `+` inserter.
- Live cloning of `#view-layer` contents (explicitly forbidden).

