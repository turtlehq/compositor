# Motion catalog — Horizon flat layout

Contract: `src/lib/core/contract.ts` (`MOTION_TOKENS`), `src/lib/core/motion.ts`. Reference renderer: `flat-layout-motion_mockup.html`. Keyframe captures: `golden/keyframes/` and [motion-contact-sheet.html](motion-contact-sheet.html).

Conventions below: **T** = trigger, **P** = animated properties, **F→T** = from → to, **D** = duration, **C** = curve, **I** = interruption / settle rule, **QML** = QML equivalent. All values are for the default full-motion fixture (`preset: "full"`, `reflowMode: "clip"`, `easing: "expo"`, `tabEasing: "snappy"`, `tabDurMs: 170`, `springResponse: 0.30`, `springDamping: 1.0`).

## Curve tokens

| Name | CSS / control points | JS | Used by |
| --- | --- | --- | --- |
| Out Expo | `cubic-bezier(0.16, 1, 0.3, 1)` | `easeLayout`, `EASINGS.expo` | layout reflow, pin chassis, drop ghost (mock), retiring ghost |
| Snappy | `cubic-bezier(0.2, 0, 0, 1)` | `easeTab`, `EASINGS.snappy` | tab pill, tab slide/enter/exit/FLIP, overflow counters |
| Out Quint | `cubic-bezier(0.22, 1, 0.36, 1)` | `EASINGS.quint` | fixture comparison only |
| In-Out Cubic | `cubic-bezier(0.65, 0, 0.35, 1)` | `EASINGS.inout` | fixture comparison only |
| Overshoot Back | `cubic-bezier(0.34, 1.38, 0.64, 1)` | `EASINGS.back` | fixture comparison only |
| Spring (layout) | response 0.26s, damping 1.0 | `SPRING_LAYOUT` | drag settle, QML spring option |
| Spring (tab) | response 0.17s, damping 1.0 | `SPRING_TAB` | tab chip / pill |
| Spring (rubber) | response 0.32s, damping 0.78 | `SPRING_RUBBER` | blocked / over-drag |

## 1 · `reflow` — surviving pane geometry change

| Field | Value |
| --- | --- |
| **T** | Pointer-initiated split / close / collapse / dock toggle (`applyInstanceLayout(inst, true)`). |
| **P** | Pane card: `translate3d(x, y, 0)` + `clip-path: inset(0 r b 0 round 10px)`; border ring: `translate` + `width`/`height`; ViewHost: `translate3d(cx, cy, 0)` + `clip-path: inset(0 r b 0 round 4px)`. |
| **F→T** | `cur` → solved `target` rect per pane (x, y, w, h interpolated). `layoutSize` held at `max(from, to)` during clip; `clipRight = layoutW − cur.w`, `clipBottom = layoutH − cur.h`. Never `scale()`. |
| **D** | `springResponse` (default 0.30s) in curve mode, or `LAYOUT_DURATION_MS = 280ms` when layout duration is supplied; pure curve progress = `elapsed / duration`. |
| **C** | Out Expo `cubic-bezier(0.16, 1, 0.3, 1)`; optional spring mode uses `stepSpring1D` sub-stepped at ≤1/240s. |
| **I** | A new layout resets `from = cur`, `elapsed = 0` (latest target wins; curve mode has no velocity carry). At `t = 1` or when axis delta ≤0.25px and |v| ≤2: snap `cur = target`, `active = false`, clear inline `transform`/`clip-path`, hide border ring. |
| **QML** | `Item { x; y; width; height; clip: true }` inside a `Shape`/`Rectangle` with `layer.enabled` + `MultiEffect` or `OpacityMask` for the rounded clip; animate x/y/w/h with `NumberAnimation` (duration 280, `Easing.OutExpo`) or `SpringAnimation` response 0.30 / damping 1.0. Clip rect = `Qt.rect(0, 0, layoutW, layoutH)` for the pane card, `Qt.rect(0,0,wellW,wellH)` for the host. |
| **Keyframes** | `golden/keyframes/motion-reflow-split-t{0,70,140,280}.png` |

## 2 · `tabSwitchSlide` — reveal-underneath tab transition

| Field | Value |
| --- | --- |
| **T** | `switchPaneTab` (tab click, wheel ≥4 with 95ms throttle, ArrowLeft/Right in focused pane). |
| **P** | Outgoing view host: `view-slide-inner` `translate3d(-dir × travel, 0, 0)`. Incoming host stays at rest underneath (z-order: outgoing host moved to top of view-layer). Host geometry copied from incoming host (`width`, `height`, `transform`, `clipPath`). |
| **F→T** | `0 → -dir × travel`; `dir = sign(nextIndex − prevIndex)`; `travel = incoming host width` (pane content width). |
| **D** | `tabDurMs` (170ms); cleanup timer at `dur + 40ms`. |
| **C** | Snappy `cubic-bezier(0.2, 0, 0, 1)` (`--hl-tab-ease`). |
| **I** | `cleanupTabSlide(key, true)` immediately finishes any in-flight slide in that pane before starting the next; on finish restores inline transform and hides the outgoing host if it has no owner. Runs with inactive tabs collapsed. |
| **QML** | Both hosts as siblings in the pane body `Item { clip: true }`; outgoing host `x = -dir * travel` animated by `NumberAnimation { duration: tabDurMs; easing.type: Easing.OutCubic }` — use a `Spline`/`CubicBezier` or a custom `QEasingCurve(0.2, 0, 0, 1)` via `PropertyAnimation`, then reset `x = 0`. |
| **Keyframes** | `golden/keyframes/motion-tab-switch-t{0,57,113,170}.png`; reduced: `reduced-tab-switch-t{0,40,80}.png`; instant: `instant-tab-switch-t{0,1}.png` |

## 3 · `pillGlide` — active-tab pill

| Field | Value |
| --- | --- |
| **T** | Active tab changes, tab create/close/reorder, collapse toggle. |
| **P** | `.tab-active-pill`: `transform: translate3d(x, 0, 0)`, `width`, `opacity`. |
| **F→T** | Previous pill x/width → active tab `offsetLeft`/`offsetWidth`; opacity `0.35` while its tab is the drag source, else `1`. |
| **D** | `tabDurMs` (170ms); opacity `110ms ease`. Snap (no transition) when first placed, during pane spring, or `reflowMode === 'instant'`. |
| **C** | Snappy `cubic-bezier(0.2, 0, 0, 1)`. |
| **I** | Snap mode cancels the running transition; while `collapseInactiveTabs` is on, `followActiveTabPill` re-syncs every frame for `tabDurMs + 48ms`. |
| **QML** | Single `Rectangle` above tab row (`z` between tabs and counters): `x`, `width` with `NumberAnimation { duration: 170; easing: Easing.OutCubic }` or `Behavior on x`; `Behavior on opacity { NumberAnimation { duration: 110 } }`. |
| **Keyframes** | Visible in `motion-tab-switch` and `motion-close-tab` captures (pill target = active tab). |

## 4 · Tab create / close / reorder FLIP

| Sub-transition | One-shot | Timing / curve | Details |
| --- | --- | --- | --- |
| **Create** | New tab | `tabDurMs` 170ms, Snappy | Snapshot old tab lefts first; new tab starts `opacity: 0; transform: scale(0.88) translateX(-6px)` → `opacity: 1; transform: scale(1) translateX(0)` on next rAF. |
| **Sibling FLIP** | Siblings whose left changed | `tabDurMs` 170ms, Snappy | `dx = prevLeft − newLeft`; if `|dx| < 1px` skip (contract `TAB_FLIP_THRESHOLD_PX`); start `translateX(dx)` → `translateX(0)`. Applies to create, close, reorder, cross-pane dock. |
| **Close clone** | Closing tab | `round(tabDurMs × 0.8) = 136ms`, Snappy | Clone appended to `.tabs-viewport` (outside scroller) at tab rect relative to viewport; `z-index: 4` (above pill 0, below counters 6); `pointer-events: none`; `opacity 1→0`, `scale 1→0.86`; removed on `transitionend` or `dur + 80ms`. |
| **Cross-pane fly** | Tab docked from dragged card | `tabDurMs` 170ms, Snappy | Start `translate3d(dx, dy, 0)` from drag chip release point → `translate3d(0,0,0)`; skipped if `hypot(dx,dy) < 1px`. |
| **Reorder** | Same-pane drag | Live reorder on pointermove; FLIP runs on release | Tree mutated during hover (`insertIndex` adjusted for from-index); active pill follows. |
| **QML** | `ListView`/`Repeater` cannot be used for keyed geometry; keep explicit `Item` children keyed by view id and animate `Tab` `x`/`opacity`/`scale` with `NumberAnimation`; clone is a temporary `Rectangle` in a `z: 4` overlay above the tab row. | | |

## 5 · `retiringPaneGhost` — removed pane fade

| Field | Value |
| --- | --- |
| **T** | Pane removed from the solved layout by pointer action (close last tab of a pane, close pane, collapse). Skipped when `reflowMode === 'instant'`. |
| **P** | Clone of `.pane-card` inserted in `overlay-layer` before `dropGhostEl`: `translate3d(x, y, 0)`, `scale`, `opacity`. |
| **F→T** | Start: `sp.cur` rect, `scale(1)`, opacity 1 → `scale(0.96)`, opacity 0 at same x/y. |
| **D** | `max(90, springResponse × 500)` = **150ms** default (`RETIRE_DURATION_MS`); cleanup at `dur + 80ms`. |
| **C** | `--hl-motion-ease` (Out Expo). |
| **I** | Ghost is non-interactive (`pointer-events: none`, `aria-hidden`), sits below drop ghost in overlay-layer; removed on `transitionend` or fallback timer. A new layout does not retarget it. |
| **QML** | Temporary `Item` copy in the overlay layer with `z: 1`, `opacity` and `scale` `NumberAnimation { duration: 150; easing.type: Easing.OutExpo }`; `enabled: false`. |

## 6 · `dropGhost` — drag target hint

| Field | Value |
| --- | --- |
| **T** | Pointer drag over a valid drop pane (after 4px threshold). |
| **P** | `translate3d(x, y, 0)`, `width`, `height`, `opacity`, border/background color. |
| **F→T** | From current ghost rect → `ghostRect`: tab slot = 3px × `TAB_H−4` accent pill at insertion x, y = pane.y + 8; split = half of target pane (left/right/top/bottom) or full pane rect for center. |
| **D** | Appears immediately on first hover; subsequent retargets interpolate via `stepRectMotion(sp, dt, min(0.24, springResponse) = 0.24s, damping 1.0, easingMode)`. |
| **C** | Out Expo 240ms in the mock (`GHOST_LERP_SPEED = 24` exponential smoothing in core equivalent). |
| **I** | Each pointermove sets `from = cur`, `elapsed = 0` (retarget without velocity). Hidden (`ghostVisible = false`) clears instantly. Blocked condition: edge split where `canSplitRect` fails or group-drop cycle; shows dashed danger border + "min size". |
| **QML** | Overlay `Rectangle`; retarget with `NumberAnimation`s (240ms, OutExpo) on x/y/width/height, cancel/restart on each hover change; `z` above pane layer, `visible` toggled. |
| **Keyframes** | Drag states are live-only; see `golden/geometry/*.dump.json` `dropGhosts` schema. |

## 7 · `pinOverlay` open / morph / dock

| Field | Value |
| --- | --- |
| **T** | `Alt+/` or pin button toggles open; `Alt+P` or dock button toggles modal ↔ dock; dock resizer drag. |
| **P** | `PinChassis`: `translate3d(x, y, 0)`, `width`, `height`; workspace panes reflow (see §1) when dock mode reserves width; scrim opacity. |
| **F→T** | Modal target: `w = round(0.75W)`, `h = round(0.75H)`, centered. Dock target: `w = clamp(260, floor(0.55W), dockWidth=380)`, `x = W − w − 6`, `y = 6`, `h = H − 12`. |
| **D** | Opening: chassis snaps immediately to target (no tween). Morph: `stepRectMotion` with `springResponse` (0.30s) or 280ms curve. Workspace dock reflow animates in parallel. Dock resize drags directly (no easing). |
| **C** | Out Expo / spring per settings. |
| **I** | Morph retargets from `cur` (`from = cur`, `elapsed = 0`). `reflowMode === 'instant'` snaps chassis and skips workspace reflow. Closing modal does not animate out in the mock. |
| **QML** | `PinChassis` as a top-level `Item { z: 50 }` with `Behavior on x/y/width/height` (Spring or NumberAnimation 280 OutExpo); `PinScrim` opacity tied to `open && mode === 'modal'`; workspace solver input width reduced by dock width when docked. |
| **Keyframes** | `golden/keyframes/motion-pin-morph-t{0,120,260,400}.png` |

## 8 · `rejectShake` — blocked action

| Field | Value |
| --- | --- |
| **T** | Attempt to close the last tab on a desk, close the last pane, or empty the workspace. |
| **P** | Pane card and border ring `translateX(shakeX)`, `.is-shake-error` border/ring color. |
| **F→T** | `shakeX = sin(t · π · 6) · 6px · (1 − t)`, `t = elapsed / 280ms`; danger ring held 360ms. |
| **D** | Translate 280ms; ring 360ms (core cleanup budget `SHAKE_DURATION_MS = 340ms`). |
| **C** | Damped sine (linear decay × 6-cycle sine). |
| **I** | Fixed schedule from `start` timestamp; not interruptible in the mock; pane removal cancels the entry. |
| **QML** | `SequentialAnimation` of 12 short `NumberAnimation` segments on `x` (or a custom `QEasingCurve` function) 280ms; border `color` change with `Timer` 360ms. |
| **Token** | `MOTION_TOKENS.shakeTranslateMs = 280`, `shakeRingMs = 360`, `shakeAmplitudePx = 6`. |

## 9 · Hover / close reveal / collapse

| Transition | Properties | Timing |
| --- | --- | --- |
| Tab hover | `background`, `border-color`, `color` | 90ms ease |
| Close reveal | `opacity` 0→1, pointer-events auto (active tab always shows close) | 110ms ease; no width change (no sibling shift) |
| Collapse inactive tabs | `padding`, `gap`, `max-width` (tab → 28px, padding-inline 7px, gap 0); label `grid-template-columns` + `opacity` | `var(--hl-tab-dur)` 170ms Snappy; label opacity `0.7 × dur` |
| Overflow counter | `opacity` 0→1, `transform: translateX(±12px)→0`; directional shadow | opacity 150ms, transform 160ms Snappy; hover bg/border 90ms |
| Resizer handle | `opacity` 0→1 | 110ms ease |
| Pin modal entry control press | `.bar-btn:active` scale 0.92 | 90ms `--hl-motion-ease` |

## 10 · Keyboard-initiated mutations

| Trigger | Behavior | QML |
| --- | --- | --- |
| `Alt+Arrow` split focused pane | **Instant** (`splitPaneAction(…, animate=false)`), no reflow tween. | Mutate model; solver flips rectangles with no `Behavior`. |
| `Alt+P` pin modal↔dock | Animates (chassis + workspace) as pointer. | Same as §7. |
| `Alt+Shift+P` pin / unpin active tab | Reflow animates on pointer-free path in mock (`applyInstanceLayout(inst, true)`); QML should treat as pointer-cause per ADR-0010 unless core says keyboard. | Use `shouldAnimateLayout(motion, cause)`. |
| `ArrowLeft/Right` tab switch | Runs `switchPaneTab` → tab-local slide/pill animate at full motion (BR-1 below). | Animate tab-local only. |
| `Escape` cancel drag/menu/dialog | Instant state restore. | Reset transient state, no animation. |
| Reduced motion (`preset: "reduced"`) | Structural reflow off (`reflowMode: instant`), tab token duration clamped to 80ms. | `duration = motion === 'full' ? 170 : 80`; no pane reflow tween. |
| Instant (`preset: "instant"`) | All durations 0; actions apply on next frame. | Snap all bindings. |

### Reference deviations / open notes

- **BR-1** Keyboard tab switching currently animates the tab-local slide in the mock (`switchPaneTab` has no cause parameter). Structural mutations from keyboard (split) stay instant. QML should animate tab-local motion and keep pane geometry instant on keyboard cause.
- **BR-2** Resizer hit band: mock dirty layout gives `gap + 2×4 = 14px`; shared core default `resizerHitSize = 12px`. Pick 12px in QML (core) and update mock if pixel parity matters.
- **BR-3** Content rect: mock previously omitted the 1px pane border in `contentRectForPane`; fixed to match `core/rectSolver.ts` and DOM (inset 7px).
- **BR-4** Drop ghost is an eased 240ms cubic retarget in the mock, not a frame-rate lerp; `GHOST_LERP_SPEED = 24` in core is an approximation for the QML exponential smoother. Golden captures do not freeze drop-ghost frames yet.
- **BR-5** Retiring-ghost timing `max(90, springResponse × 500)` differs from `RETIRE_DURATION_MS = 150` only when `springResponse ≠ 0.30`; fixtures pin 0.30.
