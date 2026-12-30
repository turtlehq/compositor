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
    ms: 170
    curve: cubic-bezier(0.2, 0, 0, 1)
    mode: reveal-underneath
  tab-geometry:
    ms: 170
    curve: cubic-bezier(0.2, 0, 0, 1)
  reflow:
    ms: 280
    curve: cubic-bezier(0.16, 1, 0.3, 1)
  hover:
    ms: 140
---

# Horizon scroll & group-tab motion parity — TRL-26

## Overview

TRL-24: bring two findings from TRL-22 (`docs/plans/horizon-research-notes.md`) into Horizon:

1. **Tab strip wheel follows Ladybird**: when a tab strip overflows, vertical or horizontal wheel/trackpad **scrolls the strip** (never accidentally switches tabs). Discrete notches move **112 px** and animate **100–200 ms** with ease-in-out `cubic-bezier(0.42, 0, 0.58, 1)`; continuous touchpad deltas apply **1:1**; wheel ticks accumulate into a pending destination and **reverse from the remaining travel**; reduced/none motion jumps; strip ends show a **28 px** fade (existing gradient/arrow affordance).
2. **Group-tab motion follows TurtleOS**: semantic motion tokens (`tabGeometryMs` 300, `groupSwitchMs` 450 `softEaseOut (0.25,1,0.5,1)`, `hoverMs` 140). Switching the active group/tab surface uses **reveal-underneath**: incoming content is already at rest in the viewport and only the outgoing surface slides out across the group body width. Row-width changes **snap** tab layout instead of animating every tab; pill/strip geometry retargets from current value.

Scope is the Horizon example in `svelte-qml` plus mirrored settings Motion schema. Terminal stays on xterm.js (libghostty spike deferred, TRL-25).

## Update — unified tab motion, reveal-underneath, shell radius/gap

The original TRL-26/27 notes above are kept as the historical record. The current model:

- **One shared tab clock**: `TRANSITION_MS = 170`; `tabGeometryMs` setting defaults to `170` (range `0–900`, step 10). It drives tab geometry, active pill, enter/close/FLIP, Stage + nested `GroupContent` reveal-underneath content slides, workspace tab strip and workspace content switch, tab-bar presence, toolbar presence, and sidebar presence. `groupSwitchMs` is removed from the schema; `GROUP_SWITCH_MS` stays exported as an alias of `TRANSITION_MS` for callers. `resolveTabMotion` in `tab-motion.js` resolves the effective clock in one place (full → configured; reduced → `min(80, configured)`; instant/none or 0 → snap).
- **Curves**: `tabCurve` default `snappy` `(0.2, 0, 0, 1)` drives all tab-row motion and the content slides above. Structural pane reflow uses `outExpo` `(0.16, 1, 0.3, 1)` at 280 ms or the pane spring (`response 0.30`); retiring pane ghosts fade 150 ms (`max(90, springResponse × 500)`) on Out Expo. `slideCurve` remains exposed in settings (default `outExpo`); runtime workspace switches follow the resolved `tabCurve` clock. Accepted names: `snappy`, `outExpo`, `easeOutCirc`, `softEaseOut`, `easeOutQuint`, `easeInOutCubic`, `quick`; aliases `tab`/`easeTab` → `snappy`, `layout`/`easeLayout`/`expo` → `outExpo`.
- **Reveal-underneath (Stage and nested GroupContent)**: switching tabs moves the outgoing view host above the incoming host in the view layer; the incoming host stays at rest at `x=0`. The outgoing host translates `-dir × incomingHostWidth` (`dir = sign(nextIndex − prevIndex)`) over the shared tab clock with cleanup `duration + 40ms`. New tab creation uses the same path (the previous view leaves opposite). In-flight slides finish immediately before a new slide starts; reduced motion clamps to 80 ms; instant/none snaps. Stage and nested panes share one `createTabSlideTrack` state machine. For nested groups, outgoing leaf and nested-group slides are published to Stage (`onNestedSlides`); `nestedSlideGroups`/`raisedHostIds` raise the enclosing top-level group host so outgoing nested groups draw above incoming leaves.
- **Tab create/close/reorder**: entering tabs run `opacity 0 → 1`, `scale 0.88 → 1`, `translateX(-6px) → 0` on the tab clock. Closing tabs spawn an exit clone at the viewport layer (`duration = round(tabDurMs × 0.8)`, default 136 ms; `opacity 1→0`, `scale 1→0.86`; appended outside the scroller at z-4, `pointer-events: none`, cleanup on `transitionend` or `duration + 80ms`). Siblings FLIP by `dx = prevLeft − nextLeft` on the tab clock with a 1 px threshold; reorder updates live and FLIPs on release.
- **Active pill**: `x`/`width` glide on the shared tab clock; opacity is `1` normally and `0.35` while its tab is the drag source (110 ms ease); first placement, pane spring, and instant snap; collapse-inactive follow re-syncs each frame for `tabDurMs + 48ms`.
- **Toolbar / tab-bar / sidebar presence**: each animates on `tabGeometryMs` + `tabCurve` (toolbars ease height 0 ↔ `toolbarHeight` with a 4 px fade/translate; tab bars ease 0 ↔ `tabBarHeight` and unmount below 0.5 px; sidebars ease width, gap, and opacity). Nested groups share the envelope; reduced/none snaps.
- **Workspace tabs**: workspace add/switch/enter/FLIP/pill and the existing workspace content two-card slide (`slidePlan`/`slideFrame` in `workspace-motion.js`) all use the resolved `tabMotion` clock so workspace content matches its tab row. The workspace strip has no close/reorder affordances; those are a separate follow-up.
- **Structural reflow**: pane layout changes translate panes with clipped clip-path over 280 ms Out Expo (or the pane spring). `reflowMode: 'instant'`, reduced, and instant/none snap geometry and skip retiring ghosts/reflow; motion drops clear live slides and snap pills.
- **Radius and gap**: sidebar cards and pane cards share `10px` corners, pane wells/inner cards use `4px`; structural gap is `6px` between sidebars, panes, and the top bar (middle shell row carries `px-[6px]`, stage `outerPadding={0}`).

## Motion

### Tab strip wheel (outer `Stage.svelte` + nested `GroupContent.svelte`)

- **Overflow gate**: if `maxScroll <= 0.5`, wheel events pass through unchanged (never hijack vertical wheel for tab switching on a fitting strip; existing vertical-wheel tab switch remains only when the strip fits and the pane wants it).
- **Overflowing strip**: any wheel with vertical or horizontal delta scrolls the strip. Shift+wheel maps vertical delta to horizontal. Horizontal-dominant touchpad deltas apply 1:1 to scroll offset (no rAF).
- **Discrete wheel notch**: map line/angle notch to **112 px** scroll for the strip axis; animate via rAF over `clamp(200 - (distance - 120) / 3600 * 1000, 100, 200) ms` with `cubic-bezier(0.42, 0, 0.58, 1)`.
- **Pending destination**: each tick adds to `pendingDestination` (clamped to `[0, maxScroll]`), not current rendered offset. New ticks while animating retarget from current offset with the new destination; reversal subtracts from remaining travel immediately (velocity-preserving retarget math lives in a pure helper).
- **Fade**: while `leftCount > 0` / `rightCount > 0`, keep the existing 28 px gradient mask + ghost counters; counters/fade update from clamped scroll position.
- **Reduced/none**: `motionTier !== 'full'` or system `prefers-reduced-motion` → destination applied instantly each tick (no rAF).
- **Reveal on activation**: keyboard/click activation still reveals the active tab smoothly with existing 160 ms reveal; wheel never changes active tab.

### Tab switch content (Stage + nested GroupContent)

- **Reveal-underneath**: incoming view host stays at `x=0` at rest; outgoing host is raised above it and translates by `-dir * incomingHostWidth` over the resolved tab clock (default 170 ms, Snappy `(0.2, 0, 0, 1)`); outgoing draws above incoming. Direction is index-based (`next > current` → outgoing slides left, else right). Cleanup grace `40 ms`; interruption finishes the in-flight slide before starting the next.
- **Guards**: no slide for `instant`/`none` or configured duration 0; reduced clamps the clock to 80 ms and structural reflow/enter/FLIP/close clones are skipped (`reflowMode: 'instant'`). Slides are cleared when motion drops below `full` or the stage/group unmounts.
- **Tab geometry / active pill**: tabs and active pill glide `x`/`width` on the shared tab clock (default 170 ms, Snappy); entering tabs fade/scale/offset in (`opacity 0→1`, `scale 0.88→1`, `translateX(-6px)→0`); closing tabs run an exit clone at `round(tabDurMs × 0.8)` with sibling FLIP (`dx = prevLeft − nextLeft`, 1 px threshold). Layout snaps when strip row width changes by > 0.5 px (resize, breakpoint, sidebar toggle).
- **Pill/strip retarget**: changing active tab mid-animation retargets from the current sampled x/width (no jump); drag-source pill drops to `0.35` opacity (110 ms ease); collapse-inactive follow resyncs every frame for `tabDurMs + 48 ms`.
- **Hover**: inactive tab hover emphasis (background + action fade) uses `hoverMs` (default 140 ms); title reserve/collapse settles on the same envelope.
- **Close reveal / cache counters**: close-button reveal 110 ms ease; overflow counter opacity 150 ms, transform 160 ms Snappy; resizer transitions 110 ms; pin press scale 0.92 over 90 ms Out Expo.

### Settings Motion section

Expose semantic tokens in the shared settings schema (mirrored QML `SettingsDialog.svelte` + Electrobun `SettingsModal`/panels; JSON key names unchanged for stored fields):

| Key | Default | Range / options | Label |
| --- | --- | --- | --- |
| `tabGeometryMs` | `170` | `0–900`, step 10 | Tab geometry duration |
| `tabCurve` | `snappy` | `snappy`, `outExpo`, `easeOutCirc`, `softEaseOut`, `easeOutQuint`, `easeInOutCubic`, `quick` | Tab motion curve |
| `slideCurve` | `outExpo` | same options | Slide curve (schema parity; runtime tab/workspace slides follow `tabCurve`) |
| `hoverMs` | `140` | `0–300`, step 10 | Hover emphasis duration |

`groupSwitchMs` is removed from the schema; `GROUP_SWITCH_MS` remains an exported alias of `TRANSITION_MS`. When `motionTier` is `reduced` (or system reduced with quarter/full preference), structural reflow/enter/FLIP/close clones are disabled and the tab clock clamps to `min(80, configured)`. When `motionTier` is `none`, all durations are 0 and hover emphasis is instant.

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
| Group tab switch | click tab to the right | Incoming at x=0; outgoing slides out left by incoming host width over resolved tab clock (default 170 ms Snappy); outgoing above incoming |
| Group tab switch mid-slide | click another tab | Previous slide finishes immediately; new slide starts from the new state with no stale outgoing |
| Workspace switch | click workspace button | Existing two-card slide on resolved tab clock; outgoing/incoming slide opposite directions; retarget from current x |
| Tab open/close/activate | geometry change | Entering tab fades/scales/offsets in; pill glides x/width on resolved tab clock; close spawns exit clone (`round(tabDurMs × 0.8)`) + sibling FLIP (1 px threshold); retarget from current if changed mid-flight |
| Pane toolbar mount/unmount | tab switch, sidebar-only view, settings toggle | Height eases 0↔`toolbarHeight` and row fades/translates over `tabGeometryMs` + `tabCurve`; content well follows |
| Pane tab bar hide/show | settings toggle | Height eases 0↔`tabBarHeight` over `tabGeometryMs` + `tabCurve`; tab controls scale, anchors and content well follow; strip unmounts below 0.5 px; nested groups share the envelope |
| Pane sidebar open/close | toolbar toggle | Width, gap, and opacity ease 0↔open over `tabGeometryMs` + `tabCurve`; content well narrows/widens with it; nested groups share the envelope |
| Strip row width changes | resize/breakpoint/sidebar toggle | If width delta > 0.5 px: snap all tab layout and pill (duration 0); no per-tab animation |
| Inactive tab hover | pointer enter/leave | Hover background and action buttons fade over 140 ms; title reserve/collapse settles on same envelope |
| Reduced/none motion | wheel notch, group switch, tab change, hover | Reduced: structural reflow/enter/FLIP/clones skipped, tab slide/pill clamped to ≤80 ms. None/instant: all durations 0, snap; hover instant; fade opacity instant |
| Hover settings | change tabGeometryMs / tabCurve / slideCurve / hoverMs | New values apply to subsequent animations and persist in settings JSON/localStorage |

## Accessibility

- Tab strip remains a focusable `tablist`; left/right arrow and Home/End move focus and activate tabs; activation reveals the active tab with the same padded viewport as click (no reliance on wheel).
- Wheel scrolling never changes active tab, so wheel users cannot accidentally change context; strip exposes `aria-label` and tab `aria-selected` unchanged.
- Keyboard/mouse focus rings and 24 px tab height unchanged; fade masks are `pointer-events-none` and never block arrow buttons.
- Reduced motion: `prefers-reduced-motion: reduce` or `motionTier: reduced` disables structural reflow, entering/FLIP/close clones, and retiring ghosts; tab slide/pill clamp to 80 ms. `motionTier: none` (or configured duration 0) snaps all tab/workspace motion and hover; wheel scrolling is instant.
- Wrap/scroll state is visually indicated by the 28 px edge fade and arrow counters; screen-reader users keep arrow-key navigation independent of visual overflow.
- Settings controls labeled: slider semantics min/max/step/value with editable badge + double-click reset per existing Settings parity anatomy.

## Components

- **`examples/horizon/scroll-motion.js`**: `wheelNotchScroll({deltaY, deltaX, shiftKey, deltaMode})`, `wheelDurationMs(distance)`, `sampleWheelScroll({from, to, elapsedMs, durationMs})`, `retargetDestination({current, pending, delta, maxScroll})`. Unit-tested via node test.
- **`examples/horizon/tab-motion.js`**: shared resolver and frames (`resolveTabMotion`, `sampleTabProgress`, `tabEnterFrame`, `tabCloseFrame`, `tabFlipFrame`, `tabSlideFrame`, `retireFrame`, `createTabSlideTrack`) plus motion constants and grace windows. Stage, GroupContent, and App workspace tabs consume the same clock.
- **`examples/horizon/group-motion.js`**, **`workspace-motion.js`**: curves and curve lookup (`snappy`, `outExpo`, aliases), reveal-underneath helpers, workspace two-card `slidePlan`/`slideFrame` with retargeting.
- **`examples/horizon/Stage.svelte`**: outer strip wheel handler; overflow gate; reveal-underneath view slides via `createTabSlideTrack`; nested slide publication/stacking (`nestedSlideGroups`, `raisedHostIds`); tab enter/close/FLIP/pill animations; structural reflow 280 ms Out Expo or pane spring; retiring ghosts 150 ms Out Expo; hover `hoverMs`.
- **`examples/horizon/GroupContent.svelte`**: nested overflow gate + wheel helper; reveal-underneath leaf slides timed by the shared track; nested group outgoing offset and root-overlay exit clones; nested enter/FLIP/pill parity; reduced/instant gating.
- **`examples/horizon/App.svelte`**: workspace tab strip enter/FLIP/pill and workspace content two-card slide on the resolved `tabMotion` clock; workspace close/reorder UI deferred to a follow-up.
- **`examples/horizon/tokens.js`**: motion tokens `MOTION = { tabGeometryMs: 170, hoverMs: 140, tabCurve: 'snappy', slideCurve: 'outExpo', curves: { snappy, outExpo, softEaseOut, easeOutQuint, easeInOutCubic, quick } }` (numbers/bezier points, no new colors).
- **Settings schema** (`examples/horizon/settings-schema.js` + mirrored `horizon-layout/src/lib/settingsSchema.js`; `.d.ts` on Electrobun side): `tabGeometryMs` (default 170, 0–900 step 10), `tabCurve` (default `snappy`), `slideCurve` (default `outExpo`), `hoverMs` (default 140, 0–300 step 10); `groupSwitchMs` removed. `settings-extra.js` includes them in defaults/migration; legacy `tab`/`layout` curve aliases normalize to `snappy`/`outExpo`.
- **`examples/horizon/SettingsDialog.svelte` + Electrobun `Motion` panel**: motion controls (tab geometry duration, tab curve, slide curve, hover duration) use existing SliderField/Select anatomy; invalid/missing values fall back to defaults on load.

## Open for Architect (historical)

These design questions were resolved by `tab-motion.js` and the shared settings schema; kept for design history.

- Whether wheel helper lives in `scroll-motion.js` reused by outer + nested strips or is inlined into one helper module.
- Whether group switch reveal-underneath belongs on `Stage.svelte` group view wrapper (privileged current code) or in `GroupContent.svelte` nested tabs first; recommend both share one helper and ship outer strip first if split.
- Snapshot testing approach for rAF animations (pure helper unit tests + QML mount/state assertions) without adding flaky timers.
- `tabCurve` settings catalog mapping to existing curve names in `easing.js`; store slug strings and resolve curve points in `tokens.js`.
- Whether `prefers-reduced-motion` is detected in `src/platform.js` (`matchMedia`) and cached per app mount.
