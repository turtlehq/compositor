# QML mapping contract — Horizon flat layout

How the browser reference (mock + `src/lib/core`) maps to a QML renderer. The rule: **port the contract, not the DOM**. Solve geometry with the shared pure core (`computeLayoutRects`, `contentRectForPane`, `computeFixtureGeometry`), then bind explicit pixels in QML. Nothing in this document requires measuring text or layout items to decide pane geometry.

Related: `src/lib/core/contract.ts` (tokens, layers, states, fixture types), `anatomy_aid.html` (numbers + diagrams), `motion-catalog.md` (timelines), `interaction-map.md` (state machine), ADR-0009 / ADR-0012. Existing spike: `~/turtle/os/turtleos-hq/lab/sandbox/svelte-qml/examples/horizon/` (`main.qml`, `Stage.svelte`, `tokens.js`).

## 1 · Coordinate system contract

- The fixture `viewport {w, h}` is the **L1 workspace card border box**.
- Stage origin = card inset by border 1: `{x: 1, y: 1, w: w − 2, h: h − 2}`.
- Solver input: stage size + `outerPadding: 6`, `gap: 6`, `minPaneW: 180`, `minPaneH: 120`, `minWidthRatio: 0.1`; output pane rects are stage-relative, then offset by the stage origin.
- **Pane** = pane-card border box (radius 10, border 1, padding 6, gap 6). **Well** = pane inset by `1 + 6 = 7`; radius 4. **ViewHost** = `x + 7`, `y + 7 + 28 + 6`, `w − 14`, `h − 14 − 28 − 6`.
- Resizer hit bands and drop-zones consume the same solved rects; never use QML Layouts (`RowLayout`, `ColumnLayout`, `GridLayout`) for pane geometry, tab strip geometry, or resizer placement. Explicit `x/y/width/height` bindings only.
- Tab strips are an exception only in that they can use a scroller for overflow, but the geometry contract still expects explicit `x`/`width` per tab (or a verifiable ListView) so `golden/geometry/<fixture>.dump.json` can be diffed.
- All subpixel values come from the solver; round only at the render boundary if a backend needs integer pixels, and record that in the parity log.

## 2 · Mechanism mapping

| Web mechanism (mock / core) | QML replacement / decision | Notes |
| --- | --- | --- |
| CSS `transform: translate3d(x, y, 0)` on pane cards and view hosts | Bind `x: rect.x`, `y: rect.y`; `width: rect.w`, `height: rect.h` on plain `Item`s | QML `x/y` is equivalent for translation. Do not use `Transform.translate` for pane geometry (complicates hit-testing / child coordinates). |
| `clip-path: inset(0 r b 0 round 10px)` reflow clip | Keep the pane's final layout box; animate a clipping parent `Item { clip: true }` with animated `width/height` (or `Rectangle` with `radius` + mask) | Target: reveal from top-left as width/height grows to solved rect. Use final-size child content with a clip rectangle = current `w × h`. Rounded corners: `Rectangle { radius: 10; clip: true }` or `MultiEffect` mask. |
| CSS `overflow: hidden` on view host / pane body | `Item { clip: true }` | View host radius 4 requires rounded clip: `Rectangle { radius: 4; clip: true }` as host container. |
| `backdrop-filter: blur() saturate() contrast()` glass surfaces | Prefer precomputed RGBA tokens (solid mode) or `MultiEffect { blurEnabled: true; blur: ...; saturation: ... }` / `ShaderEffect` backdrop | No native backdrop-filter. Glass is a **layer stack**: semi-transparent fills over scrim + blur effect behind L1/L2/L3 cards. Resolve `color-mix()` tokens offline (see §3). |
| `color-mix(in srgb, …)` tokens | Precompute resolved RGBA tokens per theme/material from the color formulas in `anatomy_aid.html` / `horizon-layout.css`; emit `[R,G,B,A]` arrays | Do not attempt CSS `color-mix` parsing in QML. Ship the resolved palette alongside the fixture (mock `dumpGeometry().tokens.resolved` gives the browser truth). |
| `mask-image: linear-gradient(...)` overflow fade | Horizontal `Rectangle` gradient overlay on each edge (width 58px, opaque→transparent) OR `OpacityMask` with a linear gradient shader | The fade must not alter tab geometry or hit targets. Overlay sits above scroller, below overflow counters. |
| `box-shadow` / `inset` rim / hairline borders | `Rectangle { border.width: 1; border.color: token }` for hairlines; `MultiEffect { shadowEnabled }` only for passing overlays (drop ghost, drag chip, menus); `ShaderEffect` if inset rim needed | Static chrome has no shadows (DESIGN.md). `rim: "lit"` is mockup-only comparison; QML default = hairline. |
| CSS `cubic-bezier(0.16, 1, 0.3, 1)` / `(0.2, 0, 0, 1)` | `QEasingCurve` `Spline` control points `(0.16, 1.0, 0.3, 1.0)` / `(0.2, 0.0, 0.0, 1.0)` via `PropertyAnimation.easing.bezierCurve`, or `NumberAnimation` with those values | For deterministic parity tests, drive animations from the virtual clock (see §4); `NumberAnimation` start/end values must match `motion-catalog.md` exactly. |
| CSS `transition` fallback cleanup timers | `Timer { interval: dur + 80; onTriggered: cleanup() }` plus `onStopped` on the animation | Keep the 80ms cleanup grace from `MOTION_TOKENS.ghostCleanupGraceMs`. |
| Spring easing (`stepSpring1D`, response/damping) | `SpringAnimation { spring: ; damping: ; mass: 1; epsilon: 0.25 }` calibrated to response = `2π/ω`, or integrate the same semi-implicit spring in JS/`.mjs` with `FrameAnimation` | For pixel parity, run the **same** `stepSpring1D` integrator (sub-step ≤ 1/240s) against the fixture clock; QML's `SpringAnimation` is an allowed accepted difference only if it matches within tolerance. |
| DOM text metrics / `text-overflow: ellipsis` | Explicit `Text { elide: Text.ElideRight; font.pixelSize; font.weight; maximumLineCount: 1 }`; fixed/fitted tab widths from a TextMetrics or measured implicit width capped at 168 | Tab max width 168px; padding-x 8; icon 12 (stroke 2), gap 6, close 16. QML font rasterization differs → accepted parity difference. |
| Pointer capture / capture phase (`setPointerCapture`) | `PointerHandler` grab semantics on the stage root: `DragHandler` / `TapHandler` with `grabPermissions`, or a root `MouseArea { preventStealing: true }` that tracks the active pointer id | Capture root is the workspace card (same as mock). Preserve: 4px threshold before drag starts, middle-click close, `Escape` cancel. |
| `pointerenter` focus activation | `HoverHandler` / `MouseArea { hoverEnabled: true; onEntered: focusPane() }` gated by overlay-blocking state | Touch has no hover; active tab must still show close. |
| `dblclick` resizer equalize | `TapHandler { acceptedButtons: Qt.LeftButton; onDoubleTapped: equalize(splitId) }` or `MouseArea.onDoubleClicked` | Same midpoint math, clamped to `[minRatio, maxRatio]`. |
| `wheel` on tab strip | `WheelHandler` on the tab scroller: vertical delta ≥ 4 and `|dy| > |dx|` → step tab ±1; throttle 95ms per pane | Horizontal wheel → scroll strip. Clamp at ends (no wrap). |
| Keyboard shortcuts / focus scopes | `Keys.onPressed` on focused pane/stage + `FocusScope` per pane; route ArrowLeft/Right tab switch, Alt+Arrows instant split, Alt+/ P pin keys; skip when text input has focus | Keyboard-initiated structural mutations are instant (no reflow tween). Tab switch uses tab-local animation. |
| ARIA roles (`role="tab"`, `aria-selected`, `aria-label`) | `Accessible.role: Accessible.PageTab`/`Button`, `Accessible.name`, `Accessible.checkable`, `Accessible.checked`; tablist as `Accessible.Grouping` | Map `aria-pressed` → checkable/checked, `aria-expanded` → `Accessible.expanded`. |
| CSS custom properties / `color-scheme` | `pragma Singleton` tokens object (see `tokens.js` in spike) with explicit dark/light variants; no runtime string interpolation | Brand tokens take precedence (`~/turtle/company/brand/system/NOTES.md`). |
| `canvas` wallpapers / data-URI backgrounds | `Image` / `ShaderEffect` or plain L0 color `#060606` for parity fixtures | Fixtures use solid material with `Bg: Theme L0`; wallpapers are out of contract parity. |
| `requestAnimationFrame` + `performance.now()` virtual clock | **Fixture mode**: drive animations from `frameTime` / injected deterministic clock; disable native timer/RenderLoop, advance one 1/60s frame per `stepFrames(1)` or scrub to `t` | Needed for frame-by-frame golden comparison against `golden/keyframes`. Production QML can run on the normal render loop. |

## 3 · Tokens to precompute (not resolve at runtime in QML)

From `horizon-layout.css` (solid mode, dark default) — formulas are in the rule file; QML ships resolved `#rrggbb`/RGBA values:

| Token | Formula (solid) | QML constant |
| --- | --- | --- |
| `--hl-layer-0` | panel 28% + black 72% | `layer0` |
| `--hl-layer-1` | panel 62% + black 38% | `layer1` |
| `--hl-layer-2` | panel | `layer2` |
| `--hl-layer-3-muted` | panel 95% + fg 5% | `layer3Muted` |
| `--hl-layer-3` | panel 91% + fg 9% | `layer3` |
| `--hl-layer-3-hover` | panel 88% + fg 12% | `layer3Hover` |
| `--hl-tab-active-bg` | panel 83% + fg 17% | `tabActiveBg` |
| `--hl-border-layer-1` | frame 45% alpha | `borderLayer1` |
| `--hl-border-layer-2` | frame 40% alpha | `borderLayer2` |
| `--hl-border-subtle` | frame 35% alpha | `borderSubtle` |
| `--hl-border-hover` | frame 65% alpha | `borderHover` |
| accent / success / warning / danger | `#5ab6f8` / `#56c271` / `#e0ad48` / `#f06a62` (mock defaults) | `accent`, `toneSuccess`, `toneWarning`, `toneDanger` |

Glass mode: resolved from `--hl-glass-base`, `--hl-glass-a*`, plus `--hl-glass-blur`, `--hl-glass-saturate`, `--hl-glass-contrast`; keep as a second token set keyed by material. `dumpGeometry().tokens.resolved` already resolves the active set in Chromium and is captured in `golden/geometry/*.dump.json`.

## 4 · Fixture parity workflow (QML side)

1. Load the same `docs/artifacts/horizon-contract/fixtures/<fixture>.json`.
2. Feed `viewport`, `layout`, `motion` through `computeFixtureGeometry(fixture)` (`src/lib/core/contract.ts`) or the compiled JS core — never re-solve in QML.
3. For rest fixtures: compare QML rendered frame with `golden/rest/<fixture>.png`; compare QML item rects with `golden/geometry/<fixture>.dump.json` `geometry.panes[].solved` and `content[].solved`.
4. For motion fixtures: start at `t=0`, advance the deterministic clock to each `keyframes[i]` (exact ms, not frame count), applying `sequence` events when `t ≥ atMs`; compare with `golden/keyframes/<fixture>-t<ms>.png`.
5. Geometry JSON comparison tolerance: **0.5px** (rects), exact for tokens/states. Pixel comparison: allow AA/font differences listed in `parity-log.md`; any other delta is a bug.
6. Run browser side with `bun scripts/capture-horizon-goldens.mjs --check` before declaring parity.

## 5 · Known 1:1 gaps (accepted decisions)

| Area | Decision |
| --- | --- |
| Font rasterization (system-ui vs Qt) | Accepted difference; never used for geometry decisions. Compare tab/title text bounds with tolerance or mask. |
| Rounded clip AA (`clip-path` vs QML `Rectangle` clip) | Accepted edge AA difference at corners; shape must match (radius 10 pane, 4 host). |
| Backdrop blur / glass | Not bit-exact; parity fixtures use solid material. Glass is reviewed visually, not pixel-diffed. |
| CSS `mask-image` fade | QML overlay gradient approximates; endpoint must be transparent at edge and opaque by 58px. |
| Scrollbar / kinetic scroll in tab strip | QML `Flickable`/`ListView` momentum differs; fixture contract only checks rest positions and counter visibility. |
| Spring vs cubic timing | Mock default `expo` cubic; QML may use `QEasingCurve` spline but must produce the same eased progress at keyframe times within 1%. |
| Shadow/rim | Hairline borders are canonical; lit rim is mockup-only comparison. |
| Drop ghost `GHOST_LERP_SPEED` | QML can use either eased 240ms retarget (mock) or exponential smoother (core constant); not yet in golden captures — record in parity log when first diffed. |

See [parity-log.md](parity-log.md) for the running list of observed divergences and their classification (accepted vs bug).
