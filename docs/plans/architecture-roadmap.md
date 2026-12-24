# svelte-qml Architecture Roadmap & Design Blueprint

Living blueprint capturing the long-term direction for `svelte-qml`, `svelte-qml-rs`, and the TurtleOS authoring layer. For the formal architectural boundary decision, see [ADR-0001](../adr/0001-layered-architecture-and-primitive-contract.md). For live Tailwind v4 parity status, see [tailwind-coverage.md](tailwind-coverage.md).

---

## 1. System Vision & Dual-Framework Split

The goal is a single Svelte 5 authoring surface that serves **three targets** without changing component code:

1. **Zero-build QML/Quickshell widgets** (`svelte-qml` pure-JS bundle running on Qt V4).
2. **Web / Browser** (`renderer-web.js` + Tailwind CSS for instant prototyping, docs, and web apps).
3. **Full Desktop & Compositor Runtime** (C++/Rust native host embedding QuickJS + Taffy + Qt Quick).

Above the shared primitives and ecosystem libraries sit **two sibling frameworks**:

- **Layer 3A — App Kit (SvelteKit-shaped):** Cross-platform app framework aligned with SvelteKit conventions (file-based or declarative routing, nested layouts, data loaders, window lifecycle, dual desktop + web compilation).
- **Layer 3B — TurtleOS Kit:** Tailored to TurtleOS concepts — Trellis graph reactivity, Fractals, Projections, Vantage, `<prose>`, `<surface>`, and polymorphic entity rendering.

### Browser-Prototyped Compositor (`turtle-comp`)
`lab/sandbox/turtle-comp` proved QML can drive the entire nested Wayland compositor (`Frame`, `Group`, `TabBar`, `Rail`, `StatusBar`, `Launcher`, `Projection`). Expressing that chrome in Svelte 5 with a pluggable `<surface>` element unlocks:
- **On Linux (`turtle-comp`):** `<surface>` renders a real Wayland `ShellSurfaceItem`.
- **In the browser:** `<surface>` renders a mock window or `<iframe>`, enabling rapid layout, gesture, and chrome iteration with instant web HMR before deploying to the compositor.

### Polymorphic Entities (`<Thing uri="turtle://..." />`)
In TurtleOS Kit, `<Thing uri="turtle://..." />` resolves an entity URI from the Trellis graph and selects a **projection** appropriate to the surrounding slot/context:
- `pill` / inline chip (e.g. `@reference` inside `<prose>`)
- `card` (feeds, lists, search results)
- `inspector` (sidebars, property panes)
- `canvas-node` (spatial node inside the Canvas/Flow engine)
- `full` (dedicated pane or window view)

---

## 2. Core Primitive Specifications

### 2.1 `<input>` vs `<prose>` (`packages/prose-qml`)
- **Layer 0 `<input>` stays boring:** lightweight single-line `TextInput` on QML and `<input>` on Web with `bind:value`, `placeholder`, selection, `Enter`/`Escape`/`Tab` events, and `focus:` / `disabled:` state parity. Covers search boxes, command palettes, renames, filters, and forms without heavy overhead.
- **Layer 1 / TurtleOS `<prose>`:** registered via `registerElement('prose', { qml, web })` and backed by `packages/prose-qml` for multiline rich editing with `@references`, inline `turtle://` pills, and formatting everywhere rich text is needed.

### 2.2 `<scroll>` & Matter Elastic Scroll Physics
- **Where C++ is needed:** Only the **per-frame wheel/trackpad velocity & rubber-band spring integrator** genuinely benefits from C++. Integrating Matter's elastic scroll physics (`turtlehq/matter`) behind `<scroll>` gives locked 120 Hz macOS/iOS scroll feel across the desktop shell and apps.
- **Where JS is sufficient:** `scroll-snap-*`, programmatic `scrollTo`, sticky headers, scroll indicators, and virtualized windowing for large lists (10k+ rows) all sit cleanly in JS on top of `scrollTop` / `scrollLeft` / `contentHeight` / `contentWidth` signals.
- **Web parity:** On Web, `<scroll>` compiles to native `overflow: auto`, `overscroll-behavior`, and CSS `scroll-snap`.
- **QML V4 fallback:** Without the native Matter scroll item loaded, `<scroll>` uses stock Qt Quick `Flickable`.

### 2.3 `<icon>` (Lucide Default + Pluggable Packs)
- Single semantic primitive: `<icon name="search" class="size-4 text-zinc-400" />` with optional `pack="lucide" | "phosphor" | "turtle"` (defaulting to `lucide`).
- **Build-time tree-shaking:** Scan referenced icon names (with optional runtime fallback map for dynamic `name={...}`) so bundles stay small.
- **Web rendering:** Inline `<svg>` using `currentColor` for crisp scaling and zero extra requests.
- **QML rendering (no `MultiEffect` tax):** Avoid wrapping every small icon in a GPU shader layer. Prefer either:
  1. Interpolating `stroke="${resolvedColor}"` directly into a `data:image/svg+xml` URI on `Image` with explicit `sourceSize` for HiDPI sharpness, or
  2. `QtQuick.Shapes` `PathSvg` for vector paths driven directly by QML color properties.

### 2.4 Host Signal Bridge (`fromQml`)
Expose a small reactive helper so QML singletons and system services (Hyprland workspaces, PipeWire audio, MPRIS media, D-Bus, Trellis subscriptions) flow straight into Svelte 5 runes:

```js
const volume = fromQml(Audio, 'volume');       // reads Audio.volume, subscribes to volumeChanged
const workspaces = fromQml(Hypr, 'workspaces');
```

Unregisters the Qt signal automatically via Svelte's effect cleanup when the component unmounts.

---

## 3. Performance & DX Optimization Plan

### 3.1 Compile-Time Tailwind Extraction
Move static `class="..."` parsing from QML V4 runtime into `build.mjs`:
- Pre-compile static class strings into interned, frozen constant objects (`const S0 = { qml: ..., layout: ..., fx: ..., trans: ... }`) shared across repeated list items.
- Emit build-time warnings for unknown utilities or Web-only classes on the QML target.
- Keep the runtime `tw.js` parser for dynamic `class={[base, cond && '...']}` expressions (hybrid compile-time + runtime).

### 3.2 State-Preserving Hot Reload
- Pass a plain persistent `hotState` object from `main.qml` into `App.start(stage, parking, hotState)` (and `window.__hotState` on Web).
- Provide a tiny `hotState(key, initial)` rune helper to preserve active tabs, search queries, filters, and scroll offsets across live reloads without changing component structure.

### 3.3 Layout-Only `<box>` Lowering
When compile-time analysis proves a `<box>` has no visual paint utilities (`bg-*`, `border*`, `rounded-*`, `shadow-*`, `blur-*`, gradients) and no dynamic `class`, emit a bare QML `Item` instead of `Rectangle` to reduce scene-graph memory and node cost.

### 3.4 Native Layout & JS Engine Convergence (`turtle-comp` C++ Host)
Measured baseline from the `svelte-qml-rs` spike (`rquickjs 0.9` + `taffy 0.7`, release build):
- **Cold mount (native ES2022, zero lowering, zero `WeakMap` hacks):** ~14–16 ms (initial Taffy layout: 133–269 µs).
- **Incremental layout per click:** **14–16 µs**.
- **Full context-drop hot reload:** **11.9–12.9 ms** (Taffy: 22–28 µs).

Because `turtle-comp` already plans a thin C++ host for `wl_data_device_manager` v3 / `wl_seat` v5, embedding **QuickJS + Taffy** into that same host (alongside Matter's elastic scroll and `prose-qml`) consolidates four investments:
1. Proper Wayland v3/v5 protocol support.
2. Full ES2022+ runtime with zero Qt V4 GC bugs or `es2016` lowering.
3. Native 15 µs Flexbox & Grid directly updating `QQuickItem` geometry.
4. Sub-15 ms context-drop hot reload without QML `QQmlTypeLoader` directory-cache workarounds.

*(The pure-JS V4 backend stays intact for zero-build Quickshell/QML widget drops.)*

---

## 4. Ecosystem Libraries Blueprint (Layer 2)

Every library below targets the Layer 0 contract so it runs identically on QML and Web:

| Library | Inspiration | Core Mechanism / Primitive Needs | Relative Effort |
| --- | --- | --- | --- |
| **Motion** | [Anime.js](https://animejs.com) | Unified timeline, stagger, and spring scheduler (sharing Matter's spring parameters) driven by `requestAnimationFrame` on Web and Qt `FrameAnimation` (120 Hz vsync) on QML. Powers gestures (`WorkspaceSwipe`) and UI micro-interactions. | Lowest / highest leverage |
| **UI Blocks** | [shadcn-svelte](https://www.shadcn-svelte.com/docs/components) | Pure Svelte + Tailwind components built on `<input>`, `<scroll>`, `<icon>`, `<portal>`, and focus trapping: `Command`, `Dialog`, `Popover`, `Tabs`, `Switch`, `Slider`, `ContextMenu`, `Toast`, `SplitPane`. | Low once primitives land |
| **Canvas** | [Svelte Flow](https://svelteflow.dev/) | Pan/zoom `<viewport>` (`Translate` + `Scale` transform matrix), draggable `<box>` nodes, and pluggable `<flow-edge>` Bezier paths (`QtQuick.Shapes` `PathCubic` on QML, inline SVG `<path>` on Web). Natural host for spatial Trellis `<Thing />` graphs. | Medium |
| **3D** | [Threlte](https://threlte.xyz) | Isolated `<scene-3d>` host boundary translating declarative scene nodes to Qt Quick 3D (or `wgpu`) on desktop and Three.js on Web. Keeps 3D fully decoupled from 2D primitives. | Medium–high (self-contained) |

---

## 5. Phased Roadmap & Session Coordination

### Phase 0 — Active Parallel Session (`docs/plans/tailwind-coverage.md`)
- Complete Tailwind Tier 2/3 parity (gradients, per-side borders, rings, per-corner radii, keyframed animations, backdrop blur).
- Land `<input>` (`TextInput` + `focus:`/`disabled:`) and `<scroll>` (`Flickable` + `overflow-y-auto`).
- Maintain passing unit (`just test`), web live-reload (`test/web-server.test.mjs`), and Qt 6 `just selftest` suites.

### Phase 1 — Layer 0 Contract, `<icon>`, & Host Bridge
- Formalize `registerElement(tag, adapters)` seam in both `renderer.js` and `renderer-web.js`.
- Add `<icon>` with Lucide default + pack registry and zero-`MultiEffect` QML SVG tinting.
- Add `fromQml(obj, prop)` reactive bridge helper with automatic signal cleanup.
- Add `<portal>` primitive for dialogs, popovers, command palettes, and context menus.

### Phase 2 — Compile-Time Tailwind & State-Preserving HMR
- Pre-compile static `class="..."` strings in `build.mjs` into interned objects with build-time lint warnings.
- Emit bare QML `Item` for layout-only `<box>` nodes.
- Wire `hotState` across QML `Loader` swaps and Web SSE reloads.

### Phase 3 — `turtle-comp` Browser-Prototyped Compositor Slice
- Port one vertical slice of `turtle-comp` chrome (`StatusBar` + `Rail` + `TabBar` + mock `<surface>` windows) to Svelte 5.
- Run the exact same slice in both the browser and `qml6` to validate the OS-prototyping workflow end-to-end.

### Phase 4 — TurtleOS Kit (`<Thing />`, `<prose>`) & Layer 2 Libraries
- Register `<prose>` backed by `packages/prose-qml`.
- Build `<Thing uri="turtle://..." />` projection registry (`pill`, `card`, `inspector`, `canvas-node`, `full`).
- Ship **Motion** (Anime.js-shaped) and initial **UI Blocks** (`Command`, `Dialog`, `Popover`, `Tabs`, `Toast`), followed by **Canvas** (Svelte Flow-shaped) and **3D** (Threlte-shaped `<scene-3d>`).

### Phase 5 — Native Host Convergence (QuickJS + Taffy + Matter Scroll)
- Embed QuickJS + Taffy (building on `lab/sandbox/svelte-qml-rs`) inside `turtle-comp`'s C++ host alongside `wl_data_device_manager` v3 / `wl_seat` v5.
- Plug Matter's C++ elastic scroll physics into `<scroll>`.
- Benchmark end-to-end desktop frame times, startup latency, and context-drop hot reload against the pure-JS V4 backend.

---

## References
- [ADR-0001: Layered Architecture & Layer 0 Primitive Contract](../adr/0001-layered-architecture-and-primitive-contract.md)
- [Tailwind CSS v4 Coverage Matrix](tailwind-coverage.md)
- `lab/sandbox/turtle-comp/README.md`
- `lab/sandbox/svelte-qml-rs/`

