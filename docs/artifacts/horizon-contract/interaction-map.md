# Interaction & hit-testing map — Horizon flat layout

State-machine reference for the mock (`flat-layout-motion_mockup.html`) and the shared core (`src/lib/core`). Each row states whether the datum is **State** (persisted in layout config / settings), **Derived** (pure function of state + geometry), or **Transient** (animation / pointer session only).

## 1 · Pointer capture ownership

| Session | Capture owner | Capture starts | Released | Notes |
| --- | --- | --- | --- | --- |
| Tab drag (single) | `#workspace-card` (`rootStageEl`) | In `beginDrag` **after** 4px threshold (`setPointerCapture(pointerId)`) | `pointerup` / `pointercancel` via `finishDrag` | Pointerdown itself does **not** capture; tree stays intact until drop. |
| Group drag (drag spacer / eligible pane body) | `#workspace-card` | Same, after 4px threshold | same | Captures across desks / Pin overlay. |
| Split resizer | `#workspace-card` | On `pointerdown` (left button) immediately | `pointerup` / `pointercancel` | `activeResizer = { instId, id, pointerId }`. |
| Pin dock resizer | `#workspace-card` | On `pointerdown` immediately (dock mode, left button) | `pointerup` / `pointercancel` | `pinState.resizingDock = { pointerId }`. |
| Pin scrim dismiss | none | — | — | `pointerdown` on scrim itself when modal → close pin. |
| Menus / dialogs / settings | none | — | — | Document-level `pointerdown` closes menu/settings; focus returns to trigger. |

Pointer buttons: left (`button === 0`) for drag / resize; middle (`button === 1`) on a tab closes the tab immediately; right and other buttons are ignored. `touch-action: none` on `.layout-stage` and resizers.

## 2 · Drag start & grab anchor

| Rule | Value | Class |
| --- | --- | --- |
| Drag threshold | Euclidean distance ≥ **4px** from pointerdown before `started = true` | Derived/Transient (`dragState.started`) |
| Tab anchor | `grabOffset = pointer − tabRect.left/top`, `grabWidth = tabRect.width`; chip `translate3d(pointerX − grabOffsetX, pointerY − grabOffsetY)` | Transient |
| Group anchor (spacer) | `grabOffsetX = clamp(14, pointerX − activeTabRect.left, max(40, activeTabRect.width))`, `grabOffsetY = pointerY − tabBarRect.top` | Transient |
| Group anchor (body) | Fixed `grabOffset = (20, 12)` | Transient |
| Eligible whole-pane drag area | `.pane-card` pointerdown where target is **not** inside `button, input, textarea, select, option, a, [contenteditable="true"], .tab, .bar-btn, .bar-drag-spacer, .resizer, .tab-scroll, .pane-menu, .confirm-card, .settings-panel` | Derived (DOM classify) |
| Explicit drag spacer | `.bar-drag-spacer` (right of `+`) always starts a whole-group drag | State/DOM |
| Tab pointerdown | Sets focus, activates tab if inactive (runs tab slide), records `dragState(kind:'tab', viewIds:[viewId], activeViewId)` | Transient |
| Pointermove while hovering a pane | `pointerenter` sets focus unless overlay blocking (`dragState.started || activeResizer || openMenu || pendingConfirm`) | State (`focusedPaneId`) |
| Drag card | Fixed `z: 9999`, no easing (1:1 follow); shows tab icon + title (+ “N tabs” badge for group) | Transient |
| Escape / pointercancel | Cancels drag, skips drop, settles chip back to source tab over **190ms** layout ease (or ~900ms slow-mo), then hides after `dur + 20ms` | Transient |
| Blocked / empty drop | Same settle-back; if hover was blocked → `triggerPaneShake` on target | Transient |
| Edge autoscroll while dragging | Pointer within ±4px vertically of an overflowing tab strip and within 36px of its left/right edge → scroll ±6px per frame | Transient |

## 3 · Drop hit-testing

Evaluated on every pointermove in this priority order:

1. **Candidate instances** — connected, current active desk, open pin overlay if any, visible nested Group hosts only; exclude dragged Group's own descendant instances (cycle prevention); sort by `depth` descending (deepest first).
2. **Pane hit** — pointer inside solved pane rect; first match wins.
3. **Whole group over own pane** → `null` (no target).
4. **Tab bar zone** — `y ≤ pane.y + 1 + 6 + 28 + 6` (inside pane header incl. header gap):
   - Insert `insertIndex` = first tab whose horizontal midpoint is right of pointer (else end).
   - Ghost = **3px × 24px** accent pill at insertion slot (`x = tabEdge ± 2`, `y = pane.y + 8`).
   - Same-pane single-tab drag → live reorder (`toIdx = insertIndex > fromIdx ? insertIndex − 1 : insertIndex`), ghost hidden, `samePaneReorder = true`. Whole-group drag onto own pane → `null`.
5. **Own pane body, single-tab source** → `null` (cannot split onto itself).
6. **Content body** — normalise against `contentRectForPane(pane)`:
   - `nx < 0.25` → `left`; `nx > 0.75` → `right`; `ny < 0.25` → `top`; `ny > 0.75` → `bottom`; else `center`.
   - Ghost rect: side = half of pane (`max(24, (w − gap)/2)` or height equivalent) flush to that edge; center = full pane rect.
   - **Blocked** iff side ≠ center and `!canSplitRect(rect, side)`: horizontal requires `w ≥ 2·minW + gap` (minW 180 outer / 140 group), vertical `h ≥ 2·minH + gap` (120 / 96).
   - Blocked ghost: dashed danger border/background, label `min size`; drop is rejected and shakes target.

| Drop outcome | Effect | Class |
| --- | --- | --- |
| Tab slot (other pane / group) | Remove dragged view(s) from source; insert at `insertIndex`; push to `pendingTabFly` so the new tab flies in from the drag chip release point | State mutation + transient FLIP |
| Split side / center | Insert new pane beside target via split (Fibonacci/split op in core); pointer cause seeds new pane from 72%–28% rect before reflow animation | State mutation + transient spring |
| Whole group onto other pane | All tabs move to target tab strip in order; source pane removed with retiring ghost | State mutation + transient ghost |
| Center on own pane (1 tab pane excluded) | Tab moved into target pane tab strip | State mutation |
| Blocked / no target / cancelled | Tree unchanged, chip returns, optional shake | Transient |

## 4 · Resizers

| Rule | Value | Class |
| --- | --- | --- |
| Hit rect | Solved `ResizerRect`: horizontal splits get `gap + 2·hitPad` wide band centered on gutter (mock **14px**, core default **12px**) × full split height; vertical splits transpose | Derived |
| Visual at rest | Handle invisible (`opacity: 0`), 2×28px accent pill on hover/active | Derived state |
| Drag update | On pointermove: `ratio = (pointer − stageOrigin − splitRect.x/y) / splitRect.w/h`, clamped to `[minRatio, maxRatio]`, rounded to 4 decimals; stored on `splitPoints[index]` | State mutation (`SplitConfig.splitPoints`) |
| Drag layout | `applyInstanceLayout(inst, false)` — pane follows pointer directly, no spring | Derived |
| Min/max clamp | Solver-derived pixel floor (`minSpanForNode`) and ratio floor 0.10; computed per split point | Derived |
| Double-click | Equalize: midpoint between previous and next split point, clamped to `[minRatio, maxRatio]`, stored to 4 decimals; animates via pointer-cause reflow | State |
| Keyboard nudge (core) | `PANE_KEYBOARD_NUDGE_STEP = 0.05`, focus-adjacent pane arrows (ADR-0003) | State |

## 5 · Wheel, overflow, and tab strip

| Rule | Value | Class |
| --- | --- | --- |
| Vertical wheel on tab strip | If `|deltaY| ≥ 4` and `|deltaY| > |deltaX|`: step active tab `±1` (clamped, **no wrap**), `preventDefault` | State mutation |
| Wheel throttle | 95ms per pane (`tabWheelAt`), timestamps via `performance.now()` | Transient |
| Horizontal wheel | Native horizontal scroll of `.tabs-scroller` (no tab switch) | Derived |
| Overflow counters | Shown overlaid (`opacity 0→1`, translate ±12px→0) when tabs extend past viewport by >1px; counts left/right clipped tabs; zero layout shift | Derived |
| Counter click | Scroll by exact pixel delta to bring next partially clipped/off-screen tab fully in view (respecting edge pad = fade size) | Derived → scroll state |
| Overflow fade mask | `mask-image` linear-gradient: 0 → 14% at 24px → 62% at 42px → black at 58px; both edges = 56px inner stops; 58px guide optional | Derived |
| Collapse inactive tabs | Unselected tabs shrink to 28×28 icon-only (`padding-inline 7`, `gap 0`, `max-width 28`, label 0fr/opacity 0, close hidden); active keeps title; pill re-follows until `tabDurMs + 48ms` | State (`collapseInactiveTabs`) |
| Tab reveal on activation | Scroll active tab fully into viewport within left/right edge pad | Derived |

## 6 · Pin overlay & workspace

| Rule | Value | Class |
| --- | --- | --- |
| Pin toggle | Status-bar pin button (`pinCount` badge), `Alt+/` | State (`pinState.open`) |
| Mode toggle | `Alt+P` or pin dock button; toggles `modal ↔ dock`; if closed, `Alt+P` opens as dock | State (`pinState.mode`) |
| Pin active tab | `Alt+Shift+P` / tab pin button; blocked if it would empty the sole desk (shake); moves view id into pin layout pane | State mutation |
| Unpin active tab | `Alt+Shift+P` / pin-off button; inserts into focused desk pane or first pane; closing last pinned tab closes overlay | State mutation |
| Modal geometry | 75% × 75% of workspace, centered; scrim visible only in modal | Derived |
| Modal dismiss | `pointerdown` on scrim (not when editing text via Escape — Escape never dismisses pin) | State |
| Dock geometry | Right edge: `x = W − w − 6`, `y = 6`, `h = H − 12`, `w = clamp(260, floor(0.55W), dockWidth=380)`; workspace solver width shrinks by `w + 6` | Derived |
| Dock resize | Drag left handle: `dockWidth = clamp(260, floor(0.55W), round(cardRight − pointerX − 6))`; chassis/workspace update immediately (no tween) | State + derived |
| Workspace switch | 5 desk buttons; active desk stage visible (`data-ws-active`), others `display: none`; pin overlay persists across desks | State (`activeWsId`) |
| Pin carry across desks | Pinned views stay in `pinInst`; `Alt+Shift+P` unpins into whichever desk is active | State |

## 7 · Focus, hover, keyboard routing

| Rule | Value | Class |
| --- | --- | --- |
| Pane focus | `pointerenter` on pane card (unless overlay blocking), `pointerdown` on pane/tab, or `Alt+Arrow` split sets focus to new pane | State (`focusedInstId`, `focusedPaneId`) |
| Focus visuals | Direct focused pane: `data-focused=true` border frame 75%; ancestor panes containing nested focus: `data-contains-focus=true` frame 62%; ViewHost `data-focused`; unfocused wells brightness 0.88 | Derived |
| Hover | Tab hover bg/border/text 90ms + close opacity 110ms; bar buttons hover plate; pane hover activates focus; suppressed while overlay blocking | Derived |
| Tab close button | Active tab and hovered tab show close (`opacity 1`, pointer-events auto); `pointerdown` stops propagation; click closes tab | Derived + state |
| `ArrowLeft` / `ArrowRight` | Switch active tab in focused pane (wraps); skipped when target is `TEXTAREA`, `INPUT`, `SELECT`, contentEditable, or any modifier held, or menu/dialog/drag open | State mutation |
| `Alt+Arrow` | Split focused pane in that direction, **instant** (`animate=false`) | State mutation |
| `Alt+/`, `Alt+P`, `Alt+Shift+P` | Pin open toggle, mode toggle, pin/unpin active tab; ignored while confirm dialog open | State mutation |
| `Escape` | Priority: cancel confirm dialog → cancel drag → close pane menu → close settings → (never dismiss pin while editing text) | State/transient |
| Tab order / ARIA | Tabs are `role="tab"` with `aria-selected`; tablist per pane; tabs `title` shows full title when collapsed; menus `role="menu"`; confirm `role="alertdialog"` | DOM semantics |
| Focus restore | Closing settings returns focus to gear button; close confirm cancel returns focus | Transient |

## 8 · Touch / stylus assumptions

- All drag/resize interactions are Pointer Events with capture; touch and pen are treated identically to mouse with `button === 0` (contacts report 0). No hover on touch → close buttons are reachable only via the active tab rule (active tab always shows close).
- `touch-action: none` on layout stages and resizer bands prevents scroll/zoom hijack during drag; tab scroller keeps native horizontal touch scroll.
- No long-press, pinch, or double-tap gestures are defined beyond double-click on a resizer (mouse/pen). `dblclick` on touch is not guaranteed.
- Wheel-tab switching assumes a discrete wheel; trackpad momentum can fire multiple events, gated by the 95ms throttle.
- Drag threshold (4px) is tuned for mouse; touch may need a larger slop in QML (recommend 8–10px or platform `dragThreshold`).

## 9 · State classification

| Class | Contents |
| --- | --- |
| **State (persisted)** | `LayoutConfig.root` (split directions, `splitPoints`, tab groups, `tabs`, `activeTabIndex`, pane `id`), `focusedInstId`, `focusedPaneId`, `activeWsId`, `pinState { open, mode, dockWidth }`, `viewsMeta`, `collapseInactiveTabs`, motion settings (`reflowMode`, `easingMode`, `springResponse`, `springDamping`, `tabEasingMode`, `tabDurMs`, `slowMo`), material (`solid/glass`), rim, backdrop, fadeOffsetMode, `skipCloseGroupConfirm` |
| **Derived (pure geometry)** | `computeLayoutRects` panes + resizers, `contentRectForPane`, view host rect, hit zones (`hitTestGlobalDropTarget` / `hitTestLayout`), drop ghost rects, tab FLIP deltas (from DOM snapshots), overflow flags/counts, scroll reveal deltas, pin target rect from workspace size, focus propagation (`focused`/`containsFocus`) |
| **Transient (animation / session)** | `paneSprings` (`from/cur/target/vel/elapsed/layoutSize/active`), `ghostSpring`, `pinChassisSpring`, `paneShakes`, `tabSlideCleanups`, `pendingTabFlips`, `pendingTabFly`, `enteringTabs`, closing tab clone + retiring pane ghost DOM nodes, `dragState` (`started`, `hover`, `samePaneReorder`, `autoscroll`, `grabOffset*`), `activeResizer`, `pinState.resizingDock`, `pillPlaced`, `dragCancelTimer`, `tabWheelAt`, `pillFollow` token, `globalRafId`/`lastFrameTime`, open menu/dialog (`openMenu`, `pendingConfirm`) |
