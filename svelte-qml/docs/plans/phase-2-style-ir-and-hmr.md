# Phase 2 Specification — Unified Style IR, Compile-Time Tailwind & State-Preserving HMR

Implementation blueprint for moving `svelte-qml` from runtime-only Tailwind string parsing to a **unified compile-time + runtime Style IR** supporting Tailwind utilities, scoped Svelte `<style>` blocks, CSS custom properties (`--*`), layout-only `<box>` → `Item` lowering, and state-preserving hot reload across both QML V4 and Web DOM.

Related docs:
- [ADR-0001: Layered Architecture & Layer 0 Primitive Contract](../adr/0001-layered-architecture-and-primitive-contract.md)
- [Architecture Roadmap](architecture-roadmap.md)
- [Phase 1B & `bits` Foundation Specification](phase-1b-bits-foundation.md)
- [Tailwind CSS v4 Coverage Matrix](tailwind-coverage.md)

---

## 1. Unified Style IR (`StyleIR`)

All three authoring inputs — **Tailwind `class="..."`**, **scoped Svelte `<style>` blocks**, and **inline `style:` / `style="..."` directives** — lower into one normalized JS object shape consumed by `src/tw.js` and `src/layout.js`:

```ts
interface StyleIR {
  /** Direct Qt Quick item / grouped property assignments (e.g. 'color', 'border.width', 'font.pixelSize'). */
  qml: Record<string, string | number | boolean>;
  /** Flexbox, Grid, box-model, and positioning inputs for src/layout.js (or Taffy in native host). */
  layout: Record<string, string | number | boolean | null>;
  /** GPU MultiEffect fields (shadow*, blur*, brightness, contrast, saturation, backdropBlur). */
  fx: Record<string, string | number | boolean>;
  /** Transition config applied on state change. */
  trans?: { props: string[]; duration: number; easing?: string; delay?: number };
  /** Keyframe animation config. */
  anim?: { name: string; duration?: number; iterations?: number; delay?: number };
  /** CSS custom property declarations defined on this element (e.g. { '--accent': '#3b82f6' }). */
  vars?: Record<string, string>;
  /** Conditional overlay StyleIR slices evaluated against live node/viewport state. */
  variants?: Record<string, Partial<StyleIR>>; // 'hover' | 'active' | 'focus' | 'disabled' | 'dark' | 'sm'..'2xl' | 'data-[...]' | 'group-hover'
  /** Static flag: false when no bg/border/radius/fx/gradient/paint variant is present (enables Item lowering). */
  hasPaint: boolean;
}
```

### Cascade Precedence Order (Lowest → Highest)
1. **Scoped `<style>` base rules** (matched by tag, class, `[data-*]`, pseudo-classes, ordered by specificity then source order)
2. **Tailwind utility classes** (`class="..."` / `class={[...]}`)
3. **Inline `style="..."` and `style:prop={val}` directives** (including `style:--token={val}`)
4. **Explicit element attributes** (`width={120}`, `color="..."`)

---

## 2. Compile-Time Tailwind Extraction (`build.mjs` Plugin)

Right now `src/tw.js` splits strings and runs regexes at runtime inside QML's V4 engine. Moving static parsing into `build.mjs` keeps runtime behavior identical while cutting mount overhead and surfacing typos early.

### 2.1 Static Interning
When compiling a `.svelte` file for QML:
1. Extract static `class="..."` string literals from the compiled output / template AST.
2. Parse each unique class string at build time using the shared parser module (exported from `src/tw-parse.js`, zero Qt runtime dependencies).
3. Emit frozen, interned module constants at the top of the compiled component module:
   ```js
   const __TW0 = Object.freeze({ qml: { ... }, layout: { ... }, fx: {}, hasPaint: true });
   ```
4. Pass `__TW0` directly to `setAttribute(el, 'class', __TW0)` — repeated rows in `{#each}` share a single object with zero regexes or string allocations in V4.

### 2.2 Hybrid Dynamic Fallback
Dynamic expressions like `class={[staticBase, active && 'bg-blue-500 border-blue-400']}`:
- Pre-compile any static string literal segments into `__TWn` objects.
- Keep `src/tw.js`'s runtime parser for computed strings, merging layers in array order.
- A Style IR node is simply accepted wherever `applyClasses()` currently accepts a string.

### 2.3 Build-Time Lint Warnings
In `build.mjs` (configurable via `TW_LINT=warn | error | off`, defaulting to `warn`):
- Warn on **unknown utility tokens** (e.g. typos like `justfy-center`).
- Warn on **Web-only utilities** that have no QML equivalent (`float-left`, `columns-2`, `table-fixed`, etc., aligned with `n/a` rows in `tailwind-coverage.md`).

---

## 3. Scoped Svelte `<style>` Lowering

Svelte 5's `compile(source, { css: 'external' })` already produces:
- Scoped hash classes (`.svelte-xxxxxx`) attached to matching template elements in `js.code`.
- Scoped stylesheet text in `css.code`.

### 3.1 Build-Time Rule Table
Parse `css.code` (via `lightningcss` or a compact AST parser targeting the UI CSS subset in [phase-1b-bits-foundation.md](phase-1b-bits-foundation.md#53-ui-css-scope-unified-style-ir-in-phase-2)) into a per-component rule table:

```ts
interface StyleRule {
  selector: string;           // e.g. '.card.svelte-abc123:hover'
  specificity: number;
  media?: { minWidth?: number; maxWidth?: number; prefersColorScheme?: 'dark' | 'light' };
  container?: { minWidth?: number; maxWidth?: number };
  style: Partial<StyleIR>;
}
```

### 3.2 Supported Rule Features
- **Selectors:** `.class`, tag (`box`, `text`, `button`, ...), `[data-*]`, `[data-key="val"]`, `&` nesting, `:hover`, `:active`, `:focus`, `:focus-visible`, `:focus-within`, `:disabled`, `:first-child`, `:last-child`, `:nth-child()`, `:not()`, `:is()`, `:where()`, plus `::placeholder` / `::selection` on `<input>`/`<textarea>`.
- **At-rules:** `@media` (width, `prefers-color-scheme`, `prefers-reduced-motion`), `@container` (resolved from nearest ancestor with container width), `@keyframes` (compiled into reusable animation definitions consumed by `animation-*`).
- **Explicitly ignored (with build-time warning):** document/print flow (`float`, `clear`, `columns`, `ruby-*`, `table-layout`, `@page`), `:has()`, sibling combinators (`+`, `~`), `::before` / `::after`.

### 3.3 Runtime Registration
Each component module registers its compiled rules once (`registerStyles(rules)`), and `applyClasses()` evaluates matching rules alongside Tailwind utilities and inline `style:` properties.

---

## 4. CSS Custom Properties (`--*`) & Live Theme Tokens

### 4.1 Resolution & Inheritance
- Every element node holds `node.cssVars` (populated from `StyleIR.vars` and `style:--name={value}`).
- `resolveVar(node, name, fallback)` walks `node → node.parent → … → root → themeDefaults`.
- Any property value containing `var(--foo)` or `var(--foo, #18181b)` is stored in `node.varBindings` so changes propagate without reparsing the whole stylesheet.

### 4.2 Reactive Live Theme Switching
- Updating a theme token on the root (e.g. `setThemeTokens(omarchyPalette)`) updates `themeDefaults`, finds all elements with `varBindings` referencing changed keys, and re-applies them in **one coalesced microtask** (`scheduleVarFlush()`).
- Zero component unmount/remount — instant live theme switching across both QML and Web!

### 4.3 Canonical TurtleOS / `turtle-comp` Token Map
Derived from `lab/sandbox/turtle-comp/ChromeTokens.js` and `SwbTheme`:

| CSS Variable | Source in `turtle-comp` | Purpose |
| --- | --- | --- |
| `--color-foreground` | `SwbTheme.foreground` | Primary text and icon ink |
| `--color-muted-foreground` | `SwbTheme.mutedForeground` | Secondary labels and inactive rail icons |
| `--color-primary` | `SwbTheme.primary` | Brand / active selection color |
| `--color-accent` | `ChromeTokens.accentColor(...)` | Omarchy accent with `primary` fallback |
| `--color-surface` | `SwbTheme` card / panel fill | Window chrome, bars, cards |
| `--color-border-active` | `SwbTheme.activeBorder` | Focused frame / launcher border |
| `--color-border-inactive` | `SwbTheme.inactiveBorder` | Unfocused frame border |
| `--alpha-selection` | `ChromeTokens.selectionFill` (`0.14` / `0.22` hovered) | Selected rail/tab/row tint |
| `--alpha-hover` | `ChromeTokens.hoverFill` (`0.08`) | Subtle hover surface tint |
| `--alpha-tab-row` | `ChromeTokens.tabRowFill` (`0.04` / `0.08` hovered) | Inactive tab row tint |
| `--alpha-drop-target` | `ChromeTokens.dropTargetFill` / `Border` (`0.14` / `0.78`) | Drag-and-drop highlight |
| `--radius-window` | `SwbTheme.radius` | Frame, launcher, and card corner radius |
| `--border-window` | `SwbTheme.windowBorderWidth` | Frame and launcher border stroke |
| `--space-control` | `SwbTheme.controlHeight` | Base bar/rail/control sizing unit |

---

## 5. Layout-Only `<box>` → QML `Item` Lowering

In Qt Quick, `Rectangle` allocates paint geometry, border, and radius state even when completely transparent. Many flex/grid containers only exist for layout.

- When compile-time analysis proves a `<box>` has:
  - `hasPaint === false` (no `bg-*`, `border*`, `rounded-*`, `shadow-*`, `blur-*`, `backdrop-blur-*`, or gradients)
  - no dynamic `class` or `style`
  - no paint-affecting variants (`hover:bg-*`, `data-[state=open]:border-*`, etc.)
- Emit a compile-time hint (`box-item`, or element flag `layoutOnly: true`) so `src/renderer.js` instantiates `QtQuick.Item` instead of `QtQuick.Rectangle`.
- On Web, `box-item` still renders a plain `<div>`.

---

## 6. State-Preserving Hot Reload (`hotState`)

### 6.1 Host Contract
- **QML (`main.qml`):** declare `property var hotState: ({})` on the root `Window` and pass it as the third argument to `App.start(stage, parking, hotState)`.
- **Web (`src/main-web.js`):** use `window.__hotState ??= {}` and pass it to the app context before calling `mount()`.
- Survives QML `Loader` revision swaps (`just dev`) and Web SSE reloads (`/__reload`).

### 6.2 `src/hot-state.svelte.ts` API

```ts
let store: Record<string, unknown> = {};
export function initHotState(hostStore: Record<string, unknown>) {
  store = hostStore ?? {};
}

export function hotState<T>(key: string, initial: T) {
  let value = $state<T>(key in store ? (store[key] as T) : initial);
  return {
    get value() { return value; },
    set value(next: T) {
      value = next;
      store[key] = next;
    }
  };
}
```

Usage:
```svelte
<script lang="ts">
  import { hotState } from './hot-state.svelte.ts';
  const activeTab = hotState('app.activeTab', 'counter');
  const query = hotState('command.query', '');
</script>
```

Keep keys namespaced (`component.field`) and values JSON-safe (avoid storing live QML `Item` references or closures).

---

## 7. Verification & Benchmarks

1. **Equivalence tests (`node --test`):** compile-time `parseClassString()` and runtime `tw.js` produce byte-identical `{ qml, layout, fx, trans, anim, hasPaint }` objects across the full `tw-layout.test.mjs` fixture matrix.
2. **Scoped `<style>` tests:** verify tag/class/`[data-*]`/`:hover`/`@media` matching and exact cascade order (`<style>` < Tailwind < `style:` < explicit attr).
3. **Custom property tests:** `--*` inheritance across 3 levels, `var(--missing, #fallback)`, and live root theme switch updating descendants in one microtask without remounting.
4. **Layout-only `<box>` test:** assert a flex-only `<box class="flex flex-col gap-2">` compiles to `Item` while `<box class="flex bg-zinc-900">` and `<box class="hover:bg-zinc-800">` remain `Rectangle`.
5. **`hotState` test:** simulate `App.stop()` → `App.start(stage, parking, hotState)` and verify active tab + filter state survive.
6. **VM benchmark (`vm-svelte-qml`):** record cold mount ms and 100-row `{#each}` update ms before and after compile-time extraction + `Item` lowering.

