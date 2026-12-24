# ADR-0001: Layered Architecture & Layer 0 Primitive Contract

- **Status:** Proposed
- **Date:** 2026-12-24
- **Scope:** `svelte-qml`, `svelte-qml-rs`, and future `turtle-comp` / TurtleOS authoring layer

## Context

Three spikes in this workspace proved complementary parts of the same stack:

1. **`svelte-qml` (Svelte 5 custom renderer → Qt Quick V4 & Web DOM)** — demonstrated that a single `.svelte` component tree written with clean semantic primitives (`<box>`, `<text>`, `<button>`, `<divider>`, `<image>`) and Tailwind utility classes compiles to both Qt Quick (with hot reload in `qml6`) and standard Web DOM (`dist/web.mjs` with SSE live reload).
2. **`svelte-qml-rs` (`rquickjs 0.9` + `taffy 0.7`)** — demonstrated that Svelte 5 compiles as native ES2022 inside QuickJS with zero `es2016` lowering and zero `WeakMap`/`WeakSet` GC workarounds (avoiding the Qt 6.12.1 `QV4::Value::sameValueZero` crash), delivering 14–16 µs incremental Flexbox/Grid layout and ~12–13 ms full context-drop hot reload.
3. **`turtle-comp` (nested QtWayland compositor in QML)** — proved that QML can drive the entire compositor chrome (`Frame`, `Group`, `TabBar`, `Rail`, `StatusBar`, `Launcher`, `Projection`), and already identified the need for a thin C++ host to implement `wl_data_device_manager` v3 and `wl_seat` v5 properly.

Without a clear boundary between core primitives, pluggable host widgets, ecosystem libraries, and OS-specific semantics, two risks emerge:
- Layer 0 balloons with OS-specific or rich-editing concerns that hurt Web parity and standalone Quickshell drop-ins.
- Future libraries (motion, UI blocks, canvas, 3D) and frameworks (traditional cross-platform apps vs TurtleOS/Trellis) couple directly to QML V4 quirks instead of a stable primitive contract.

## Decision

Adopt a **4-layer architecture** built on a small, stable **Layer 0 primitive contract** and a **pluggable host element registry** (`registerElement(tag, adapters)`).

### 1. The 4-Layer Architecture

```text
Layer 3A: App Kit (SvelteKit-shaped)      Layer 3B: TurtleOS Kit
          routing, layouts, loaders,                <Thing uri="turtle://..." />,
          windows, desktop + web targets            Trellis runes, Fractals/Projections/
                                                    Vantage, <prose>, <surface>
───────────────────────── pluggable host primitives ──────────────────────────
Layer 2:  Cross-Platform Ecosystem Libraries (identical on QML + Web)
          • Motion   (Anime.js-shaped: timelines, staggers, Matter-aligned springs)
          • Blocks   (shadcn-svelte-shaped composable UI components)
          • Canvas   (Svelte Flow-shaped pan/zoom viewport, nodes, Bezier edges)
          • 3D       (Threlte-shaped <scene-3d> boundary)
──────────────────────────────────────────────────────────────────────────────
Layer 1:  Design, Layout & Reactivity
          • Tailwind compiler/runtime + Theme tokens (Omarchy / ChromeTokens)
          • Layout solver (JS Flexbox+Grid today → Taffy in native host)
          • Host signal bridge (fromQml / Trellis subscriptions → Svelte $state)
──────────────────────────────────────────────────────────────────────────────
Layer 0:  Primitives + Custom Renderers
          <box> <text> <button> <input> <scroll> <icon> <image> <divider> <portal>
          Backends: [QML V4]   [Web DOM]   [Native C++/Rust QuickJS + Taffy + QtQuick]
```

### 2. Layer 0 Primitive Contract

All backends implement the same post-HTML primitive vocabulary:

| Primitive | QML V4 Backend | Web DOM Backend | Native Host (QuickJS + Taffy + QtQuick) |
| --- | --- | --- | --- |
| `<box>` | `Rectangle` (lowered to `Item` when layout-only) | `<div>` | `QQuickRectangle` / `QQuickItem` |
| `<text>` | `Text` | `<span>` | `QQuickText` |
| `<button>` | `Rectangle` + lazy `MouseArea` | `<button type="button">` | `QQuickRectangle` + pointer handler |
| `<input>` | Single-line `TextInput` | `<input>` | Single-line `QQuickTextInput` |
| `<scroll>` | `Flickable` (optional Matter elastic adapter) | `overflow: auto` + `scroll-snap` | Matter elastic scroll item |
| `<icon>` | Crisp tinted SVG `Image` (`sourceSize`) or `PathSvg` | Inline `<svg>` (`currentColor`) | Cached tinted SVG texture / `PathSvg` |
| `<image>` | `Image` (`src` → `source`, `fillMode`) | `<img>` | `QQuickImage` |
| `<divider>` | 1 px `Rectangle` | `<hr>` | 1 px `QQuickRectangle` |
| `<portal>` | Root overlay `Item` / `Popup` | Portal container `<div>` | Root overlay layer item |

### 3. Pluggable Host Element Seam (`registerElement`)

Specialized, OS-specific, or heavy primitives live **outside** Layer 0 and plug in through a shared registration contract:

```js
registerElement('prose', {
  qml: (node, host) => /* packages/prose-qml instance */,
  web: (node) => /* rich editor web adapter */
});
```

Initial registered host extensions:
- **`<prose>`** — backed by `packages/prose-qml` for multiline rich editing with `@references`, `turtle://` pills, and formatting. Layer 0 `<input>` deliberately stays a boring, lightweight single-line `TextInput` for search fields, command palettes, renames, and exact Web parity.
- **`<scroll>` physics adapter** — delegates wheel/trackpad spring integration to Matter's C++ elastic scroll physics (`turtlehq/matter`) on Qt Quick for 120 Hz macOS/iOS feel. Higher-level scroll features (`scroll-snap`, programmatic `scrollTo`, sticky headers, virtualized windowing) remain in JS above the scroll container.
- **`<surface>`** — QtWayland `ShellSurfaceItem` inside `turtle-comp` on Linux, and a mock window or `<iframe>` on Web so the compositor chrome can be prototyped in the browser.
- **`<flow-edge>`** — `QtQuick.Shapes` `PathCubic` on QML, inline SVG `<path>` on Web.
- **`<scene-3d>`** — isolated 3D boundary mapping to Qt Quick 3D (or `wgpu`) on desktop and Three.js on Web.

### 4. Dual Backends Coexist Intentionally

- **QML V4 (`svelte-qml`)** remains supported as the **zero-native-build** path for standalone Quickshell/QML widgets where dropping a single `.mjs` bundle is the key superpower.
- **Native Host (C++/Rust + QuickJS + Taffy + Qt Quick)** is the target runtime for **full desktop apps and `turtle-comp`**, converging with the C++ host `turtle-comp` already needs for Wayland protocol versions (`wl_data_device_manager` v3 / `wl_seat` v5).
- **Web DOM (`renderer-web.js`)** remains a first-class target for browser prototyping, documentation, and web builds from the same Svelte 5 source.

### 5. Dual Layer 3 Frameworks

- **Layer 3A (App Kit):** SvelteKit-shaped cross-platform app framework focused on routing, layouts, loaders, windows, and building one app for desktop and web.
- **Layer 3B (TurtleOS Kit):** TurtleOS-specific layer exposing Trellis graph reactivity, Fractals/Projections/Vantage primitives, `<prose>`, `<surface>`, and `<Thing uri="turtle://..." />` for polymorphic entity rendering.

## Consequences

### Positive
- One authoring language (`<box>`, `<text>`, `<button>`, `<input>`, `<scroll>`, `<icon>` + Tailwind) works across Quickshell widgets, full desktop apps, `turtle-comp`, and the browser.
- Layer 0 stays tiny, predictable, and easy to port to new backends.
- Heavy or OS-specific capabilities (`prose-qml`, Matter scroll physics, Wayland surfaces, 3D) attach cleanly via `registerElement` without forcing every widget to carry them.
- Converging `turtle-comp`'s planned C++ Wayland host with QuickJS + Taffy eliminates Qt V4 GC bugs, removes `es2016` lowering, and delivers native layout speed while preserving sub-15 ms context-drop hot reload.

### Tradeoffs / Risks
- Maintaining three backends (QML V4, Web DOM, Native QuickJS+Taffy) requires disciplined parity tests (see `docs/plans/tailwind-coverage.md` and `test/`).
- Native host introduces a compiled C++/Rust toolchain for full apps and compositor builds, unlike pure-JS V4 `.mjs` drops.
- Compile-time Tailwind optimization must preserve the runtime parser fallback for dynamic `class={[...]}` expressions.

## Related
- [Architecture Roadmap](../plans/architecture-roadmap.md)
- [Tailwind CSS v4 Coverage Matrix](../plans/tailwind-coverage.md)
- `lab/sandbox/turtle-comp/README.md`
- `lab/sandbox/svelte-qml-rs/`

