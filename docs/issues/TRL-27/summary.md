# Spec: Horizon scroll & group-tab motion parity

**Issue:** TRL-27 (spec) · **Design:** TRL-26 · **Parent proposal:** TRL-24
**Design contract:** [horizon-motion-parity_design.md](../../artifacts/horizon-motion-parity_design.md) · [mockup](../../artifacts/horizon-motion-parity_mockup.html)
**Research source:** [horizon-research-notes.md](../../plans/horizon-research-notes.md) (TRL-22)

## Goal

Make Horizon tab-strip scrolling and group-tab transitions match the behavior derived from Ladybird (wheel physics) and TurtleOS grouped windows (tab motion), behind pure testable helpers, shared motion tokens, and QML/Electrobun settings parity. Terminal remains xterm.js (libghostty spike deferred, TRL-25).

## Contract

### D1 — Pure scroll helper (`examples/horizon/scroll-motion.js`)

Export:

- `WHEEL_NOTCH_PX = 112`, `WHEEL_MIN_MS = 100`, `WHEEL_MAX_MS = 200`, `WHEEL_EASE_POINTS = [0.42, 0, 0.58, 1]`.
- `classifyWheel(eventLike)` → `{ axis: 'x'|'y'|'none', kind: 'continuous'|'notch', deltaPx }`: apply Shift swaps vertical delta to horizontal; continuous = pixel delta with non-integer/small magnitude (touchpad); discrete = line mode or large integer pixel delta mapped to `sign * 112` for a notch.
- `wheelDurationMs(distance)` → `clamp(200 - (abs(distance) - 120) / 3600 * 1000, 100, 200)`.
- `sampleWheelScroll({ from, to, elapsedMs, durationMs })` → eased offset with cubic-bezier `(0.42, 0, 0.58, 1)`; `done` when elapsed ≥ duration.
- `retargetDestination({ current, pending, deltaPx, maxScroll })` → new clamped pending destination (`pending + deltaPx`), so reversal subtracts remaining travel.
- `wheelShouldHandle({ maxScroll })` → `maxScroll > 0.5` (overflow gate).
- Unit tests (`test/horizon-scroll-motion.test.mjs`) cover all helpers, boundaries, reversal, continuous vs notch.

### D2 — Tab strip wiring (`Stage.svelte` + `GroupContent.svelte`)

- Both outer and nested tab strips: if `wheelShouldHandle({maxScroll})` is false, wheel passes through untouched (existing fitting-strip vertical wheel tab switching may remain only when not overflowing). When overflowing, any wheel scrolls the strip and **never switches the active tab**.
- Continuous touchpad deltas apply 1:1 to `scrollX` (no rAF). Discrete notches add `deltaPx` to `pendingDestination` via `retargetDestination` and animate from current `scrollX` to `pendingDestination` with `wheelDurationMs` + `sampleWheelScroll`.
- Shift+wheel maps vertical to horizontal per `classifyWheel`. Horizontal/vertical deltas clamp to `[0, maxScroll]`; no bounce.
- Existing 28 px gradient masks + ghost arrow counters stay, computed from clamped `scrollX` and overflow counts. Existing activation reveal scroll remains, uses the same animation path (or instant when reduced).
- Reduced/none (`motionTier !== 'full'`, system `prefers-reduced-motion`) jumps `scrollX`/`pendingDestination` to destination instantly; no rAF.

### D3 — Group tab motion (`examples/horizon/group-motion.js` + wiring)

- Pure helper exports: `SOFT_EASE_OUT_POINTS = [0.25, 1, 0.5, 1]`, `GROUP_SWITCH_MS = 450`, `TAB_GEOMETRY_MS = 300`, `HOVER_MS = 140`; `softEaseOut(t)` cubic bezier solver; `cubicBezier(x1,y1,x2,y2)` if shared; `groupSlidePlan({fromIndex, toIndex, bodyWidth})` → `{ dir, outgoingFromX: 0, outgoingToX: -dir * bodyWidth, incomingX: 0, bodyWidth }`; `sampleGroupSlide(plan, elapsedMs, durationMs = GROUP_SWITCH_MS)` → `{ outgoingX, incomingX: 0, progress, done }` using `softEaseOut`; `shouldSnapLayout({prevWidth, nextWidth})` → `Math.abs(nextWidth - prevWidth) > 0.5`.
- Unit tests (`test/horizon-group-motion.test.mjs`) cover direction, endpoints, mid-sample, done, snap rule, retarget/cancel semantics.
- Wiring in Horizon group/nested tab content switching (at minimum `GroupContent.svelte` nested group tab switch; outer group view wrapper if present uses same helper): incoming content mounted at `x=0`; only outgoing content slides `outgoingFromX → outgoingToX` over 450 ms `softEaseOut`, rendered above incoming; rapid switches cancel rAF and remove/reset previous outgoing; no slide when motion reduced/none, system reduced motion, `bodyWidth <= 0`, or outgoing missing.
- Tab geometry and active pill keep 300 ms `ease-in-out-cubic` (`easeTab`/curve token), retarget from current sampled value on mid-flight changes. Row-width changes (`width` delta > 0.5 px, resize/breakpoint/sidebar) **snap** tab/pill layout (duration 0). Hover emphasis uses 140 ms.

### D4 — Tokens + shared settings schema

- `examples/horizon/tokens.js` adds `MOTION` export: `{ tabGeometryMs: 300, groupSwitchMs: 450, hoverMs: 140, tabCurve: 'softEaseOut', curves: { softEaseOut: [0.25,1,0.5,1], easeOutQuint: [0.23,1,0.32,1], easeInOutCubic: [0.65,0.05,0.36,1], quick: [0.15,0,0.1,1] } }` (no new color tokens).
- Shared settings schema (`examples/horizon/settings-schema.js`, mirrored `horizon-layout/src/lib/settingsSchema.js` + `.d.ts`): add entries
  - `tabGeometryMs` number default 300 min 0 max 600 step 10
  - `groupSwitchMs` number default 450 min 0 max 900 step 10
  - `tabCurve` select default `softEaseOut` options `['softEaseOut','easeOutQuint','easeInOutCubic','quick']`
  - `hoverMs` number default 140 min 0 max 300 step 10
  Both schemas stay byte-identical (mirror drift test in `horizon-settings-extra.test.mjs` passes).
- `examples/horizon/settings-extra.js` defaults/normalize/load/save/reset include the 4 motion keys with schema defaults; legacy payloads without them normalize to defaults (no data loss).
- Motion settings UI: QML `SettingsDialog.svelte` Motion section renders labeled controls for the 4 keys using existing SliderField (editable badge + double-click reset) / Select anatomy; Electrobun `Motion` panel or settings nav consumes the shared schema keys/options (at minimum labels/defaults/options match schema; controls labeled). Reduced/none tier bypasses motion at runtime regardless of ms values.

### D5 — A11y + parity evidence

- Tab strip keeps `tablist`/`tab` roles and `aria-selected`; ArrowLeft/ArrowRight/Home/End navigate tabs and reveal active tab; wheel never changes active tab.
- Fade masks/arrows are `pointer-events-none`; focus rings and 24 px tab height unchanged.
- `prefers-reduced-motion` detection added where missing (`src/platform.js` / shared helper) and respected alongside `motionTier !== 'full'`.
- QML test (`test/qml/tst_horizon_stage.qml`) adds assertions that Motion settings controls mount (tab duration/group switch/curve/hover labels or objectNames) and tab strip wheel/reveal behavior doesn't throw/switch unexpectedly; existing tests stay green.
- `pnpm check` in `svelte-qml` and `pnpm run check` in `horizon-layout` exit 0; static AC test commands above pass.

```mermaid
flowchart LR
  wheel[wheel event] --> gate{maxScroll > 0.5?}
  gate -- no --> pass[pass through / fit behavior]
  gate -- yes --> kind{continuous?}
  kind -- yes --> direct[scrollX += delta 1:1]
  kind -- no --> accum[pending = clamp(pending + notch 112)]
  accum --> anim[sampleWheelScroll 100-200ms bezier(.42,0,.58,1)]
  click[tab click/keyboard] --> reveal[reveal active; reveal-underneath slide 450ms softEaseOut]
  reveal --> outgoing[outgoing slides -dir*bodyWidth, incoming x=0]
```

## Acceptance criteria

- test:node --test test/horizon-motion.test.mjs
- test:node --test test/horizon-settings-schema.test.mjs
- test:node --test test/horizon-settings-extra.test.mjs
- Scroll motion helper: examples/horizon/scroll-motion.js ships overflow gate, 112px discrete notch, 100-200ms wheel duration, cubic-bezier(.42,0,.58,1) sampling, continuous 1:1 trackpad delta, pending-destination accumulation/clamp/retarget; unit test passes; outer + nested tab strips consume it: overflow wheel scrolls never switches tabs, reverse subtracts remaining travel, 28px fade/arrows from clamped offset, reduced motion instant.
- Group tab motion: examples/horizon/group-motion.js ships softEaseOut (.25,1,.5,1), reveal-underneath plan/sample (incoming at 0, only outgoing slides -dir*bodyWidth over 450ms) with cancel/reset; consumed by group/nested tab switch; tab geometry 300ms ease-in-out-cubic retarget; snap on row width delta >0.5px; hover 140ms; reduced/none/system prefers-reduced-motion bypasses all.
- Motion tokens + settings schema: tokens.js exposes semantic MOTION tokens; shared settings schema adds tabGeometryMs=300 (0-600 step 10), groupSwitchMs=450 (0-900 step 10), tabCurve=softEaseOut options, hoverMs=140 (0-300 step 10) mirrored in horizon-layout schema + d.ts with drift test; settings-extra defaults/migration include keys; QML + Electrobun Motion panels render labeled controls with existing anatomy.
- A11y + parity: tablist Arrow/Home/End navigation and aria-selected preserved; wheel never changes active tab; reduced motion removes transitions; QML stage test proves motion controls mount and wheel/reveal behavior; both svelte-qml pnpm check and horizon-layout pnpm run check pass.
