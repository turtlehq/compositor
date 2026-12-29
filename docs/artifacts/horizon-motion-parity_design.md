---
version: 0.1
name: Horizon scroll & group-tab motion parity
description: Ladybird-derived tab strip wheel physics and TurtleOS grouped-window tab motion tokens for Horizon.
colors:
  background: "#0a0909"
  layer1: "#161414"
  layer2: "#242120"
  layer3: "#363331"
  tabActiveBg: "#464341"
  border: "#5e5854"
  text: "#ece7e2"
  muted: "#9a918a"
  accent: "#5ab6f8"
rounded:
  card: 10px
  tab: 4px
spacing:
  inset: 6px
  tabGap: 4px
  tabHeight: 24px
  fade: 28px
components:
  tab-strip:
    wheelNotchPx: 112
    wheelMinMs: 100
    wheelMaxMs: 200
    fadePx: 28
  group-switch:
    ms: 450
    curve: cubic-bezier(0.25, 1, 0.5, 1)
    mode: reveal-underneath
  tab-geometry:
    ms: 300
    curve: cubic-bezier(0.65, 0.05, 0.36, 1)
  hover:
    ms: 140
---

# Horizon scroll & group-tab motion parity — TRL-26

## Overview

TRL-24: bring two findings from TRL-22 (`docs/plans/horizon-research-notes.md`) into Horizon:

1. **Tab strip wheel follows Ladybird**: when a tab strip overflows, vertical or horizontal wheel/trackpad **scrolls the strip** (never accidentally switches tabs). Discrete notches move **112 px** and animate **100–200 ms** with ease-in-out `cubic-bezier(0.42, 0, 0.58, 1)`; continuous touchpad deltas apply **1:1**; wheel ticks accumulate into a pending destination and **reverse from the remaining travel**; reduced/none motion jumps; strip ends show a **28 px** fade (existing gradient/arrow affordance).
2. **Group-tab motion follows TurtleOS**: semantic motion tokens (`tabGeometryMs` 300, `groupSwitchMs` 450 `softEaseOut (0.25,1,0.5,1)`, `hoverMs` 140). Switching the active group/tab surface uses **reveal-underneath**: incoming content is already at rest in the viewport and only the outgoing surface slides out across the group body width. Row-width changes **snap** tab layout instead of animating every tab; pill/strip geometry retargets from current value.

Scope is the Horizon example in `svelte-qml` plus mirrored settings Motion schema. Terminal stays on xterm.js (libghostty spike deferred, TRL-25).

## Motion

### Tab strip wheel (outer `Stage.svelte` + nested `GroupContent.svelte`)

- **Overflow gate**: if `maxScroll <= 0.5`, wheel events pass through unchanged (never hijack vertical wheel for tab switching on a fitting strip; existing vertical-wheel tab switch remains only when the strip fits and the pane wants it).
- **Overflowing strip**: any wheel with vertical or horizontal delta scrolls the strip. Shift+wheel maps vertical delta to horizontal. Horizontal-dominant touchpad deltas apply 1:1 to scroll offset (no rAF).
- **Discrete wheel notch**: map line/angle notch to **112 px** scroll for the strip axis; animate via rAF over `clamp(200 - (distance - 120) / 3600 * 1000, 100, 200) ms` with `cubic-bezier(0.42, 0, 0.58, 1)`.
- **Pending destination**: each tick adds to `pendingDestination` (clamped to `[0, maxScroll]`), not current rendered offset. New ticks while animating retarget from current offset with the new destination; reversal subtracts from remaining travel immediately (velocity-preserving retarget math lives in a pure helper).
- **Fade**: while `leftCount > 0` / `rightCount > 0`, keep the existing 28 px gradient mask + ghost counters; counters/fade update from clamped scroll position.
- **Reduced/none**: `motionTier !== 'full'` or system `prefers-reduced-motion` → destination applied instantly each tick (no rAF).
- **Reveal on activation**: keyboard/click activation still reveals the active tab smoothly with existing 160 ms reveal; wheel never changes active tab.

### Group tab switch (pane/group content + nested group tab content)

- **Reveal-underneath**: switching active tab/group surface places incoming content at `x=0` in the body viewport; only the outgoing content slides by `-dir * bodyWidth` over **450 ms** with `cubic-bezier(0.25, 1, 0.5, 1)`; outgoing draws above incoming. Direction is index-based (`next > current` → slide left, else right).
- **Guards**: no slide when `motionTier !== 'full'`, system reduced motion, `bodyWidth <= 0`, or the outgoing item is missing/exiting; rapid switches cancel the previous slide and reset transforms before starting.
- **Tab geometry / active pill**: tabs and active pill ease `x`/`width` on `tabGeometryMs` (300 ms, `ease-in-out-cubic`); opening/closing tabs uses existing enter/exit; layout **snaps** when strip row width changes by **> 0.5 px** (resize, breakpoint, sidebar toggle) so breakpoints do not animate every tab.
- **Pill/strip retarget**: changing active tab mid-animation retargets from the current sampled x/width (no jump).
- **Hover**: inactive tab hover emphasis (background + action fade) uses **`hoverMs` 140 ms**; title reserve/collapse shrinks on the same envelope.
- **Exit**: existing pane/tab exit timing unchanged (`240 ms`), not part of this wedge.

### Settings Motion section

Expose semantic tokens in the shared settings schema (mirrored QML `SettingsDialog.svelte` + Electrobun `SettingsModal`/panels; JSON key names unchanged for stored fields):

| Key | Default | Range / options | Label |
| --- | --- | --- | --- |
| `tabGeometryMs` | 300 | 0–600, step 10 | Tab geometry duration |
| `groupSwitchMs` | 450 | 0–900, step 10 | Group switch duration |
| `tabCurve` | `softEaseOut` | `softEaseOut`, `easeOutQuint`, `easeInOutCubic`, `quick` | Tab motion curve |
| `hoverMs` | 140 | 0–300, step 10 | Hover emphasis duration |

When `motionTier` is `reduced` or `none` (or system preference), all four are bypassed: snap/jump, hover emphasis instant.

## Interaction matrix

| State | Input | Output / motion |
| --- | --- | --- |
| Strip fits (`maxScroll <= 0.5`) | vertical wheel | Event passes through; no strip scroll, page/tab behavior unchanged |
| Strip overflows | discrete mouse wheel notch | Strip scrolls 112 px per notch animated 100–200 ms ease-in-out cubic-bezier(0.42,0,0.58,1) |
| Strip overflows, animating | second notch same direction | `pendingDestination` adds 112 px; animation retargets from current offset, settles at new destination |
| Strip overflows, animating | notch opposite direction | Destination subtracts from remaining travel; strip reverses immediately without snapping to old start |
| Strip overflows | touchpad two-finger scroll (continuous pixels) | Strip offset tracks finger 1:1, no rAF animation |
| Strip overflows | Shift + vertical wheel | Treated as horizontal wheel notch (112 px) |
| Strip overflows | horizontal wheel / shift-scroll at edge | Clamped to `[0, maxScroll]`; overscroll has no bounce (native scroll chaining avoided) |
| Strip edge scrolled | scroll changes overflow counts | 28 px fade + arrow counters on overflowing sides, fade toggles at 150 ms opacity |
| Active tab off-screen | click/keyboard activation | Existing 160 ms reveal scroll brings tab into padded viewport; active tab changes |
| Group tab switch | click tab to the right | Incoming at x=0; outgoing slides out left by bodyWidth over 450 ms softEaseOut; outgoing above incoming |
| Group tab switch mid-slide | click another tab | Previous slide cancels and resets transforms; new slide starts from clean state |
| Tab open/close/activate | geometry change | Tab x/width and pill x/width ease 300 ms ease-in-out-cubic; retarget from current if changed mid-flight |
| Strip row width changes | resize/breakpoint/sidebar toggle | If width delta > 0.5 px: snap all tab layout and pill (duration 0); no per-tab animation |
| Inactive tab hover | pointer enter/leave | Hover background and action buttons fade over 140 ms; title reserve/collapse settles on same envelope |
| Reduced/none motion | wheel notch, group switch, tab change, hover | Instant destination/placement; no rAF, no slide, hover instant; fade opacity instant |
| Hover settings | change tabGeometryMs / groupSwitchMs / tabCurve / hoverMs | New values apply to subsequent animations and persist in settings JSON/localStorage |

## Accessibility

- Tab strip remains a focusable `tablist`; left/right arrow and Home/End move focus and activate tabs; activation reveals the active tab with the same padded viewport as click (no reliance on wheel).
- Wheel scrolling never changes active tab, so wheel users cannot accidentally change context; strip exposes `aria-label` and tab `aria-selected` unchanged.
- Keyboard/mouse focus rings and 24 px tab height unchanged; fade masks are `pointer-events-none` and never block arrow buttons.
- Reduced motion: `prefers-reduced-motion: reduce` or `motionTier !== 'full'` makes wheel scroll instant, group switch instant, tab geometry instant, hover instant; transitions removed rather than shortened.
- Wrap/scroll state is visually indicated by the 28 px edge fade and arrow counters; screen-reader users keep arrow-key navigation independent of visual overflow.
- Settings controls labeled: slider semantics min/max/step/value with editable badge + double-click reset per existing Settings parity anatomy.

## Components

- **`examples/horizon/scroll-motion.js`** (new pure helper): `wheelNotchScroll({deltaY, deltaX, shiftKey, deltaMode})`, `wheelDurationMs(distance)`, `sampleWheelScroll({from, to, elapsedMs, durationMs})`, `retargetDestination({current, pending, delta, maxScroll})`. Unit-tested via node test.
- **`examples/horizon/group-motion.js`** or `workspace-motion.js` extension (new pure helper): `groupSlidePlan({fromIndex, toIndex, bodyWidth})` → `{dir, outgoingFromX, outgoingToX, incomingX: 0}`, `sampleGroupSlide(plan, elapsedMs, ms)` with softEaseOut. Unit tests.
- **`examples/horizon/Stage.svelte`**: outer strip wheel handler consumes helper; overflow gate skips when `maxScroll <= 0`; continuous vs discrete branch; fade/counters from clamped offset; reveal on activation unchanged; group/tab surface reveal-underneath slide; snap on row width delta > 0.5; hover 140 ms.
- **`examples/horizon/GroupContent.svelte`**: replace `handleNestedTabWheel` vertical-switch logic with same overflow gate + helper; `animateNestedScroll` uses wheel animation/retarget or instant; nested group tab content switch uses reveal-underneath slide.
- **`examples/horizon/tokens.js`**: add motion tokens `MOTION = { tabGeometryMs: 300, groupSwitchMs: 450, hoverMs: 140, tabCurve: 'softEaseOut', curves: { ... } }` (only numbers/bezier points, no new colors).
- **Settings schema** (`examples/horizon/settings-schema.js` + mirrored `horizon-layout/src/lib/settingsSchema.js`; `.d.ts` on Electrobun side): add `tabGeometryMs`, `groupSwitchMs`, `tabCurve`, `hoverMs` with defaults/ranges/options; both settings surfaces consume via shared schema. `settings-extra.js` includes them in defaults/migration.
- **`examples/horizon/SettingsDialog.svelte` + Electrobun `Motion` panel**: render 4 controls with existing SliderField/Select anatomy; invalid/missing values fall back to defaults on load.

## Open for Architect

- Whether wheel helper lives in `scroll-motion.js` reused by outer + nested strips or is inlined into one helper module.
- Whether group switch reveal-underneath belongs on `Stage.svelte` group view wrapper (privileged current code) or in `GroupContent.svelte` nested tabs first; recommend both share one helper and ship outer strip first if split.
- Snapshot testing approach for rAF animations (pure helper unit tests + QML mount/state assertions) without adding flaky timers.
- `tabCurve` settings catalog mapping to existing curve names in `easing.js`; store slug strings and resolve curve points in `tokens.js`.
- Whether `prefers-reduced-motion` is detected in `src/platform.js` (`matchMedia`) and cached per app mount.
