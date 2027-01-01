# Horizon research notes — Ladybird scroll, Hyprland group tab motion, libghostty

**Issue:** TRL-22 (spike/research) · **Parent:** TRL-5
**Date:** 2026-12-28 · **Repo:** `svelte-qml` (+ local sources below)

Sources examined on this machine (paths are the Mac checkouts as of 2026-12-28;
on the Linux host `horizon-layout` now lives at `~/repos/turtlehq/compositor`,
and `turtleos-hq` is `~/repos/turtlehq/turtleos`):

| Topic | Source |
| --- | --- |
| Ladybird scroll physics | `/Users/trentbrew/turtle/vendor/LadybirdBrowser/ladybird` (Qt frontend + LibCompositing Rust scrolling) |
| Hyprland/TurtleOS grouped-window tab motion | `/Users/trentbrew/turtle/os/turtleos-hq/lab/sandbox/turtle-comp` (QML mirror of `hypr-bottom-groupbar`/`hypr-group-slide`), `notes/explore.md`, `config/hypr/turtle-settings.lua` references |
| libghostty terminal | Ghostty 1.4.0 installed (`/Applications/Ghostty.app`), upstream README + `include/ghostty/vt/*.h`, `example/wasm-vt`, `PACKAGING-LIBGHOSTTY.md`; Zig 0.15.2 at `/opt/homebrew/bin/zig` |
| Horizon current behavior | `examples/horizon/GroupContent.svelte`, `TabStrip`/`Stage.svelte`, `workspace-motion.js`, `tokens.js`; terminal in `horizon-layout` (`src/routes/TerminalPane.svelte`, `src/routes/terminal/terminalSession.ts`, `scripts/terminal-server.ts`) |

---

## 1. Ladybird scroll physics → lessons for Horizon tab/pane/sidebar scroll

### What Ladybird actually does

1. **Four distinct scroll animation kinds** — `SmoothScroll`, `Wheel`, `Momentum`, `Keyboard` (`Libraries/LibCompositing/Types.h:39`, implementation in `Libraries/LibCompositing/Rust/src/scrolling/smooth_scroll_animation.rs`):
   - **Wheel step**: duration scales down with distance, clamped **100–200 ms**; distance ≥ 120 px gets max 200 ms, reduction `1/3600 s per px` (`smooth_scroll_animation.rs:25-28,145-151`). Easing is **ease-in-out `cubic-bezier(0.42, 0, 0.58, 1)`** (`:37-39,160-163`).
   - **Keyboard** (Home/End/PageUp): fixed **150 ms**, same ease-in-out (`:18,151`).
   - **Programmatic smooth scroll** (`scrollTo({behavior:'smooth'})`): duration `sqrt(px along longer axis)/60` capped at **1.5 s**, easing `cubic-bezier(0.4, 0, 0, 1)` (`:21-22,154-158`).
   - **Momentum**: per 16 ms frame each frame moves **92% of the previous frame's distance** (decay 0.92), capped at **5 s** (`:14-15, 104-114, 160-168`).
2. **Retargeting preserves velocity, not curvature** (`:248-290`): on a new destination, sample current offset, preserve only the speed along the new path by recomputing duration and the curve's `y1` (clamped so it can't overshoot); old start is replaced by current sampled offset. This is the exact pattern worth copying for wheel accumulation and strip retargeting.
3. **Elastic overscroll**: rubber-band stiffness **20**, period **1.6 s**, amplitude **0.31**, max bounce **20% of scrollport**, release decay `stiffness/period = 12.5/s` (`Libraries/LibCompositing/Rust/src/scrolling/elastic_overscroll.rs:18-25,56-62`). Stretch = overscroll/stiffness; negative stretch means pulled past top.
4. **Qt frontend input classification** (`UI/Qt/WheelInput.cpp`):
   - `wheel_event_scrolls_continuously()`: any non-`NoScrollPhase` event is continuous (touchpad/trackpad); on Wayland non-synthesized pointer events are mouse; else device type `TouchPad`. **Continuous gestures move the scroller 1:1 with the finger; only discrete mouse-wheel ticks animate.**
   - Wayland touchpad axis units are multiplied by gain **4**; macOS uses native scroll acceleration line count (`:47-59,81-106`). Shift turns vertical wheel sideways; platform axis quirks normalized.
5. **Tab strip wheel behavior** (`UI/Qt/TabBar.cpp:117, 1932-1978`):
   - One wheel notch scrolls horizontal strip **112 px** (`HORIZONTAL_TAB_STRIP_WHEEL_SCROLL_STEP = 112`), derived from `angleDelta * 112 / 120`.
   - **On a horizontal strip both vertical wheel and sideways swipe scroll the tabs — scrolling never switches tabs.** If no overflow (`scroll_limit <= 0`), event is ignored (propagates to page).
   - Discrete wheel animates via the shared `WheelScrollAnimation` (kind `Wheel`); touchpad continuous events set offset directly; `prefers-reduced-motion` disables the animation and jumps.
   - **Pending destination accumulation**: a new tick adds to the animation's current *destination*, not current offset, so reversing mid-scroll subtracts from remaining travel instead of restarting from current pixel. Reversing feels immediate; velocity/retarget handled by `SmoothScrollAnimation::retarget`.
   - While strip scrolls, ends fade over **28 px** (`HORIZONTAL_TAB_STRIP_FADE_WIDTH = 28`).
   - Reduced motion: `SystemAppearance::prefers_reduced_motion()` gates strip/other tab animations (`TabBar.cpp:1951,2114,2250,2364,4278,6254,6418`).

### Horizon gaps / recommendations (scroll)

Current code in `examples/horizon/GroupContent.svelte`:

- `handleNestedTabWheel()` (~L253-284): horizontal wheel (`|deltaX| > |deltaY|`) scrolls strip directly; vertical wheel (shift converted to dx) immediately **switches tabs** with a 95 ms throttle. On an overflowing strip this means vertical wheel can't scroll tabs and stealing it for tab activation diverges from Ladybird's "wheel scrolls, never switches".
- `animateNestedScroll()` (~L510-535): fixed **160 ms** `easeTab` rAF, **cancels and restarts from current offset** on every new call; no accumulated pending destination or velocity preservation; no wheel/trackpad classification; no reduced-motion gate; no 112 px notch scaling; no overscroll bounce.

Recommendations (candidate follow-up wedge, no code in this spike):

1. **Tab strip wheel = scroll when overflowing, switch tabs only when strip fits or with explicit modifier**: adopt Ladybird's rule; keep vertical wheel going to pane content when strip has no overflow. Route shift+wheel to horizontal scroll.
2. **Classify input**: if `ev.deltaMode === WheelEvent.DOM_DELTA_PIXEL` with small fractional deltas / phase indicates trackpad, apply delta 1:1; discrete wheel lines (`DOM_DELTA_LINE` or large notch) map to 112 px per notch. Avoid animating continuous gestures.
3. **Accumulate pending destination + retarget preserving velocity**: port the `SmoothScrollAnimation` retarget math (or a small version: `remainingLength`, prior velocity projected on new path, duration shrink, `y1` clamp) into a pure `examples/horizon/scroll-motion.js` helper so it is unit-testable like `pin-morph.js`/`workspace-motion.js`. Use wheel duration 100–200 ms, ease-in-out `(0.42,0,0.58,1)`.
4. **Reduced motion / none**: jump to destination instantly when `motionTier !== 'full'` or system `prefers-reduced-motion`. (Current `animateNestedScroll` always runs 160 ms.)
5. **End fade**: keep/verify existing fade mask at **28 px** while scrolled/overflowing; fade should not change width during scroll.
6. **Overscroll (optional)**: only if adding wheel rubber-band to panes; use stiffness 20 / period 1.6 / amplitude 0.31 / max 20% scrollport. Probably defer — Horizon webview already has native scroll chaining; avoid double bounce.
7. **Vertical pane/sidebar scroll**: native browser scroll is already continuous and platform-accelerated; don't intercept unless custom scrollbar margins need it. Ladybird's numbers are useful only for custom rAF scrollers (tab strip, workspace strip).

---

## 2. Hyprland/TurtleOS grouped-window tab motion → lessons for Horizon group/workspace tabs

### What TurtleOS's grouped-window implementation does

From `lab/sandbox/turtle-comp` (QML compositor mirror of `hypr-bottom-groupbar` rich "sidebar" style and `hypr-group-slide`), documented in `notes/explore.md` and `easing.js`:

| Constant | Value | Source |
| --- | --- | --- |
| Tab animation duration | **450 ms** (`tab_anim_speed`) | `easing.js` L~54, `compositor.qml:52`; shell config `config/hypr/turtle-settings.lua:32` (per notes) |
| Tab curve | **`softEaseOut` = `cubic-bezier(0.25, 1, 0.5, 1)`** (`tab_anim_easing`) | `easing.js:38`, `compositor.qml:53`, notes §0 |
| Hover duration | **140 ms** | `easing.js` L~55 |
| Window move curve/duration | `easeOutQuint` `(0.23,1,0.32,1)` / **479 ms** | `easing.js:53-56` (hypr "speed 4.79") |
| Motion off | duration **0** (snap) | `compositor.qml:52-54` |

Behavior details:

- **Retarget from current value**: `TabBar.qml` `go()` calls `SwbMotion.animate(...)`; comment: "Everything that moves eases on the tab curve and picks up from where it is when its target changes; **a change of the row's width snaps instead**." `layout()` passes `snap = !laidOut || |width - lastWidth| > 0.5` (`TabBar.qml:55-60, 71-98`). All tab geometry (`x`, `width`), the active `pill` (`x`, `width`), and the `+` button ease on the same `tabMs`/`tabCurve`.
- **Hover title reserve**: inactive tab title shrinks as buttons fade in; `hoverStep/8` reserve scale, 140 ms hover (`notes/explore.md` §"Tab card"/buttons, `TabBar.qml:208`).
- **ListModel reorder preserves delegates/motion** instead of rebuilding: `syncModel()` diffs `nid`s and moves rows in `ListModel` so items keep their animation (`TabBar.qml:33-52`).
- **Reveal-underneath content switch (not paired slide)**: `TabViewport.qml:71-92` `slideTabSwitch(fromNid, toNid)`:
  - Incoming frame stays at `tabSlideX = 0`; only the outgoing frame slides `-dir * bodyW` (full viewport body width) over `host.tabMs` with `host.tabCurve`; outgoing gets `z = incoming.z + 1`.
  - Direction is index-based: switching to a tab to the right slides outgoing left, and vice versa.
  - `slideDone` Timer (same interval as `ms`) calls `endTabSlide()` which cancels motion, resets transforms/scale/opacity, sets `tabSliding=false`, and schedules `fitTabs`. `endTabSlide()` also runs before starting a new slide, so quick tab clicks retarget from clean state (no stacked offsets).
  - When `ms` is 0 (motion off) or body width is 0, no slide is scheduled.
- **Layout leads buffer**: `fitTabs()` configures each tab to the same `bodySize()` as the viewport (clip + chrome insets subtracted once) — `TabViewport.qml:94-103`, TC-11 contract (`docs/issues/TC-11/summary.md`).
- **Tab widths**: pack left with 8 px gaps, equal-share cap 340 px content-fit preferred widths, min 116 browser / 88 other, title 11 px semibold on active, active pill x/width slide; `+` follows last tab when room, else right end (`dictated` in notes §0/§1).

### Horizon gaps / recommendations (group tab motion)

Current Horizon (`App.svelte`/`Stage.svelte`/`GroupContent.svelte`): tab duration was tuned to **300 ms** in/240 ms out with `ease-in-out-cubic`; group drag/pin morph use separate helpers (`group-drag.js`, `pin-morph.js`). Workspace switch uses `easeOutCirc` 400 ms with retarget via `slidePlan` (`workspace-motion.js`) — already interruption-safe.

Recommendations:

1. **Adopt the reveal-underneath model for whole-group tab content switching** if/when Horizon has grouped-tab content views: only outgoing surfaces slides out over the group body width; incoming is already in place; guard by direction/index and cancel + reset before a new slide. This avoids two surfaces cross-sliding and reduces layout paint.
2. **Use `softEaseOut` `(0.25,1,0.5,1)` at 450 ms for group/tab panel transitions**, and **140 ms** for tab hover emphasis, matching TurtleOS desktop muscle memory. Keep existing 300 ms for lightweight tab-strip pill geometry if desired — but consider one shared token set (`tokens.js`) so Horizon settings `Motion` section can expose `tabMs`/`tabCurve`/`hoverMs` like TurtleOS does. Don't hard-code both 300 and 450: define semantic duration (`tabGeometryMs`, `groupSwitchMs`) and curve tokens and document which surface uses which.
3. **Snap tab layout on row width change** (width delta > 0.5 px) rather than animating every tab on resize/breakpoint change — matches `TabBar.layout()` `snap` rule and avoids mobile/tablet breakpoint churn.
4. **Keep retarget-from-current** for tab strip/pill/workspace strip. `workspace-motion.js` `slidePlan` already does retarget; extend the same pattern to tab geometry animations (currently `GroupContent` reveal scroll cancels/restarts from current offset, which is okay for direct scroll but wheel ticks should accumulate destination per Ladybird above).
5. **ListModel/delegate stability**: ensure keyed each-blocks (`(pane.id, tab.id)`) so reorder/open/close preserves DOM nodes and in-flight transitions; current Svelte `{#each}` likely keys by id — verify during implementation.
6. **Hover/press detail**: 140 ms hover fade and active title semibold/11 px are small parity wins already partly present (`hover`/`pressed` styles); check active title weight + pill slide on tab switch.

---

## 3. libghostty terminal feasibility → replace xterm.js?

### What is available on this machine / upstream

- Installed **Ghostty 1.4.0** (`/Applications/Ghostty.app`, Homebrew Caskroom `/opt/homebrew/Caskroom/ghostty/1.4.0`), CLI `/opt/homebrew/bin/ghostty` (or `/Applications/Ghostty.app/Contents/MacOS/ghostty`). App bundle ships **no `libghostty*.dylib`/headers**; it's a standalone app with Sparkle, not a library distribution.
- **Zig 0.15.2** is installed (`/opt/homebrew/bin/zig`) — can build libghostty-vt from source, but would need Ghostty source checkout/pinned `vt-X.Y.Z` tag (not currently vendored; `/Users/trentbrew/turtle/vendor` has no ghostty).
- Two distinct upstream products (README):
  1. **`libghostty-vt`** — virtual terminal emulator library: parses escape sequences, maintains terminal state (styles, cursor, screen, scrollback, selection, search, Kitty graphics, key/mouse encoding, paste, snapshots, render state, dirty tracking, compression). Stable C ABI since 1.0; **macOS, Linux, Windows, and WebAssembly**; separate `vt-X.Y.Z` release tags; C API docs at `https://lib.ghostty.org/vt/`; CMake `FetchContent` support (`dist/cmake/README.md`); build from Ghostty repo with `zig build -Demit-lib-vt -Dtarget=wasm32-freestanding -Doptimize=ReleaseSmall` → `zig-out/bin/ghostty-vt.wasm` (`example/wasm-vt/README.md`).
  2. **Full `libghostty`** — embeddable native terminal emulator (includes app/input/renderer, Metal/OpenGL); C/Zig library; minimal complete example `Ghostling`; README roadmap marks cross-platform embeddable terminals as done. Targets native embedding (C/Zig), not the browser WASM path.
- **`libghostty-vt` is renderer-agnostic**: `include/ghostty/vt.h` includes render state, grid refs, styles, selection, key/mouse/paste, search, snapshot, kitty graphics, and `wasm.h` (with `ghostty_wasm_alloc`, opaque handle helpers, WebAssembly-specific ABI guidance). It **does not rasterize glyphs** — you read dirty rows/cells/styles and draw them yourself (WebGL/Canvas/DOM + font atlas + IME + a11y).
- Upstream status caveat (README): libghostty-vt is "already available and usable today for Zig and C... compatible for macOS, Linux, Windows, and WebAssembly. Functionality is extremely stable... but the API signatures are still in flux." Header says "C ABI is stable from 1.0" — pin to a release tag and expect churn before 1.0/API freeze.
- WASM example is low-level: JS drives `memory`, alloc/free, writes VT bytes via `ghostty_terminal_vt_write`, reads `ghostty_wasm_take_opaque` handles; memory growth invalidates cached typed-array views (must reacquire `memory.buffer`). A higher-level JS wrapper/renderer would be new code in this repo.

### Horizon terminal today

- **Renderer**: `@xterm/xterm` ^6.0.0 + `@xterm/addon-fit` ^0.11.0 (`horizon-layout/package.json:64-65`), mounted in `src/routes/TerminalPane.svelte` (`terminal-pane__host :global(.xterm)`), session logic in `src/routes/terminal/terminalSession.ts`.
- **Transport**: same-origin WebSocket `/api/terminal` JSON protocol (`input`, `resize` → `output`, `exit`, `error`) in `horizon-layout/scripts/terminal-server.ts`; PTY via **Bun native `Bun.spawn({ terminal: { cols, rows, data } })`**, loopback bridge shared with Electrobun main process, `TERM=xterm-256color`, `COLORTERM=truecolor` (`scripts/terminal-server.ts:1-25, 85-115`).
- The recorder/settings surfaces and terminal pane are already cross-surface (web + Electrobun webview + QML shell via WebSocket).

### Integration options and cost

| Option | What changes | Pros | Cons / cost |
| --- | --- | --- | --- |
| **A. Keep xterm.js (status quo)** | nothing | already works in web + Electrobun + QML webview; accessibility/selection/search/clipboard/links/IME largely built in; zero build toolchain | xterm.js perf/fidelity ceiling; no Ghostty-exact sequences unless patched; no Kitty graphics parity |
| **B. libghostty-vt (WASM) as VT core + custom renderer** | add pinned Ghostty source (or prebuilt wasm artifact) + Zig build step; write JS wrapper over C ABI; write cell renderer (WebGL/Canvas), font atlas/metrics, cursor/selection/search/clipboard/keyboard/mouse/paste/Kitty graphics handling, scrollback UI, a11y layer; keep existing PTY/WebSocket bridge unchanged (server still sends raw VT bytes) | true Ghostty VT parsing/perf + modern protocols (Kitty keyboard/graphics, synchronized output, OSC 52, modes, search, snapshots); runs in web, Electrobun, and Qt WebView uniformly; small wasm binary; replaces xterm core incrementally behind a `TerminalRenderer` interface | **medium-high**: rendering + text shaping/font metrics is the hard part (xterm.js gives this free); IME/accessibility/find/selection parity is weeks of work; API pre-1.0 churn; need Zig toolchain in build/CI |
| **C. Full native libghostty surface** | embed native terminal emulator surface in Electrobun/QML desktop build (Metal/OpenGL), not available in browser | highest fidelity/perf on desktop; native IME/IME/accessibility; Ghostty Metal renderer | **high / platform-specific**: native view hosting in Electrobun/QML (Qt) differs macOS/Linux; not available in web build → parity fork; need Ghostty source + Zig/Metal/Cocoa build; larger binary; uncertain embeddability of full library in Electrobun's webview host today |

### Recommendation (libghostty)

1. **Do not replace xterm.js now.** The terminal is not the current bottleneck and parity (web + Electrobun + QML) depends on xterm.js working everywhere with zero native surface work.
2. **If/when terminal fidelity/perf becomes a stated problem**, run a time-boxed spike for **Option B**: vendor pinned `vt-X.Y.Z` (or build artifact) and add `examples/horizon`/`horizon-layout` POC behind a `TerminalRenderer` interface that parses bytes via `libghostty-vt` wasm and renders an 80×24 grid with styles/cursor. Gate success on measurable input latency/throughput + key-encoding/selection/clipboard parity; only then plan full renderer/a11y work. The existing PTY/WebSocket protocol does not change.
3. **Option C only for a native desktop-only terminal surface** if Electrobun/QML later hosts native Metal/Qt views; keep it out of the cross-surface parity path.
4. Build/CI note: if B is pursued, add Zig (0.15.x) to build steps or commit the wasm artifact with a reproducible build script and upstream tag/pin in `docs/plans`/lockfile.

---

## 4. Prioritized follow-ups (proposed)

| Priority | Wedge | Scope sketch |
| --- | --- | --- |
| P2 | **Horizon scroll physics parity** | pure `scroll-motion.js` retarget helper + tests; tab strip wheel scrolls when overflowing (112 px notch, continuous 1:1, pending-destination accumulation, reduced-motion instant, 28 px fade); vertical wheel not hijacked for tab switch on overflow |
| P2 | **Horizon group tab motion parity** | reveal-underneath outgoing-only slide over group body (`softEaseOut` 450 ms), snap on row width change, 140 ms hover, shared semantic motion tokens (`tabGeometryMs`, `groupSwitchMs`, `tabCurve`, `hoverMs`) exposed in settings `Motion` |
| P3 | **libghostty-vt wasm spike (only if needed)** | pinned tag build + POC parser/renderer behind renderer interface; no server/protocol change |
| Backlog | Pin transition polish (TRL-23) | user-noted non-blocker pinning transition issues after TRL-20 morph |
| Follow-ups | TRL-16 parity v2 | shortcut recorder live capture, full Electrobun control parity, explicit a11y focus-return assertions |

**Bottom line:** adopt Ladybird's wheel-classification, 100–200 ms bounded wheel animation, velocity-preserving retarget, and "wheel scrolls strip, never switches tabs" rule; adopt TurtleOS group-tab `softEaseOut` 450 ms / hover 140 ms / reveal-underneath slide / snap-on-resize; keep xterm.js for now and treat libghostty-vt (WASM) as a gated future spike, not an immediate swap.
