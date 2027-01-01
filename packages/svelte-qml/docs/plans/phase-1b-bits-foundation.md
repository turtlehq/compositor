# Phase 1B & `bits` Foundation Specification

Implementation-ready contract for the runtime interaction, focus, accessibility, and headless component layer required to run a **`bits-ui` v1-compatible** library identically across **QML V4**, **Web DOM**, and the future **Native QuickJS + Taffy host** with zero `if (isQml)` branches in component code.

Related docs:
- [ADR-0001: Layered Architecture & Layer 0 Primitive Contract](../adr/0001-layered-architecture-and-primitive-contract.md)
- [Architecture Roadmap](architecture-roadmap.md)
- [Tailwind CSS v4 Coverage Matrix](tailwind-coverage.md)

---

## 1. Scope & Phase 1A Handoff

**Phase 1A** (active in the parallel session) lands:
- `src/registry.js` — `registerElement(tag, adapters)` / `getAdapter(tag, backend)`
- `<scroll>` — first-class `Flickable` on QML, `overflow: auto` on Web
- `<portal>` / `src/overlay.js` — root overlay layer above all content
- `<icon>` — Lucide default + `registerIconPack` / `resolveIcon`
- `fromQml(obj, prop)` — Svelte store-compatible QML signal bridge

**Two Phase 1A integration prerequisites for Phase 1B:**
1. **Register the `<portal>` overlay root in `layout.js`.** When `<portal><box class="flex w-full h-full items-center justify-center">` mounts (e.g. a centered `Dialog` backdrop), the layout solver must resolve `w-full`/`h-full` and `Floating` coordinates against stage dimensions.
2. **Optional `fallback` parameter on `fromQml(obj, prop, fallback)`.** Returning a static readable store when `obj` or `obj[prop + 'Changed']` is absent lets OS chrome prototype cleanly in the browser without conditional imports.

---

## 2. DOM-Faithful Event System (`src/events.js`)

Qt Quick consumes pointer events at the deepest active `MouseArea` instead of bubbling like the DOM. Because `svelte-qml` owns the full JS node tree (`node.parent`, `node.children`), Phase 1B normalizes leaf Qt events into a single **DOM-faithful capture + bubble dispatcher**.

### 2.1 `SyntheticEvent` Contract

Every event listener on QML receives (and Web adapts natively to match):

```ts
interface SyntheticEvent {
  type:
    | 'click' | 'dblclick' | 'contextmenu'
    | 'pointerdown' | 'pointermove' | 'pointerup'
    | 'pointerenter' | 'pointerleave'
    | 'keydown' | 'keyup'
    | 'focus' | 'blur' | 'input';
  target: ElementNode;
  currentTarget: ElementNode;
  // Keyboard
  key?: string;         // Normalized: 'Escape', 'Tab', 'Enter', ' ', 'ArrowUp', ...
  code?: string;
  // Pointer (stage-relative coordinates)
  clientX?: number;
  clientY?: number;
  x?: number;           // target-local
  y?: number;           // target-local
  button?: number;      // 0 = left, 1 = middle, 2 = right
  buttons?: number;
  // Modifiers
  shiftKey: boolean;
  ctrlKey: boolean;
  altKey: boolean;
  metaKey: boolean;
  // Control
  defaultPrevented: boolean;
  cancelBubble: boolean;
  preventDefault(): void;
  stopPropagation(): void;
}
```

### 2.2 Capture + Bubble Dispatch Algorithm

When Qt fires a pointer or key event on a leaf `node`:
1. Build `path` by walking `node → node.parent → … → root` (note: portal subtrees walk their **logical Svelte parent** or overlay path consistently so `DismissableLayer` sees whether a click landed inside an open popover).
2. **Capture phase:** iterate `root → target`, invoking listeners registered with `{ capture: true }` (or `on*capture`). Stop immediately if `ev.cancelBubble` is set.
3. **Bubble phase:** iterate `target → root`, invoking standard listeners (except non-bubbling `pointerenter` / `pointerleave` / `focus` / `blur`, which fire on `target` only). Stop immediately if `ev.cancelBubble` is set.
4. Set `qtEvent.accepted = ev.defaultPrevented || ev.cancelBubble` on the originating Qt event object.

### 2.3 Pointer Event Matrix & Capture

| Event | QML Source | Notes |
| --- | --- | --- |
| `click` | `MouseArea.clicked` | Left button only; `cursorShape` synced with `element.twCursor` |
| `dblclick` | `MouseArea.doubleClicked` | — |
| `contextmenu` | `MouseArea.clicked` (`button === Qt.RightButton`) | Lazily enables `acceptedButtons: Qt.LeftButton \| Qt.RightButton` when a `contextmenu` listener is attached |
| `pointerdown` / `pointerup` | `MouseArea.pressed` / `released` | Maps `Qt.LeftButton → 0`, `Qt.MiddleButton → 1`, `Qt.RightButton → 2` |
| `pointermove` | `MouseArea.positionChanged` (`hoverEnabled: true` when listeners present) | Maps coordinates to stage via `mapToItem(stage, mouse.x, mouse.y)` |
| `pointerenter` / `pointerleave` | `HoverHandler.hoveredChanged` | Non-bubbling; drives `Tooltip` & `HoverCard` delays |

**Pointer Capture:**
- `setPointerCapture(node)` records `activeCaptureNode = node` in `src/events.js` (and calls `el.setPointerCapture(pointerId)` on Web).
- While captured, a root-level/active `MouseArea` routes all `pointermove` and `pointerup` events directly to `activeCaptureNode` even after the pointer leaves the element bounds. Essential for `Slider`, `Splitter`, and the future `Canvas` node-drag engine.
- `releasePointerCapture(node)` clears capture (and auto-releases on `pointerup` or node unmount).

---

## 3. Universal Focus, Keyboard & Cross-Platform Runtime (`platform.js`)

Currently `keydown` / `focus` / `blur` only attach to `<input>` and `<textarea>`. Phase 1B enables them on **every element** so `Tabs.Trigger`, `Menu.Item`, `Switch`, `Slider`, `Dialog.Content`, and `Command` work uniformly.

### 3.1 Universal Element Focus (QML)
- Setting `tabindex={0}` sets `item.activeFocusOnTab = true` and `item.focus = true`. Setting `tabindex={-1}` sets `activeFocusOnTab = false` while keeping `forceActiveFocus()` usable programmatically.
- Attaching `keydown` or `keyup` connects `Keys.onPressed` / `Keys.onReleased` via a lazily attached `Keys.forwardTo` / helper item so non-input `Rectangle` elements receive normalized keys (`Escape`, `Tab`, `Enter`, `Space`, `ArrowLeft/Right/Up/Down`, `Home`, `End`, `Backspace`, `Delete`, printable chars).
- Attaching `focus` / `blur` connects `item.activeFocusChanged` and updates a module-level `activeNode` pointer.
- Note: `disabled` sets `item.enabled = false`, `item.activeFocusOnTab = false`, and releases focus if the element currently holds it.

### 3.2 `src/platform.js` (QML) & `src/platform-web.js` (Web) API

All Layer 2 libraries (`bits`, `motion`, `ui`, `editor`, `canvas`) import only these functions:

| Function | Signature | QML Implementation | Web Implementation |
| --- | --- | --- | --- |
| `focus` | `(node, opts?) => void` | `target.forceActiveFocus()` (prefers `node.textInput` if present) | `el.focus(opts)` |
| `blur` | `(node) => void` | `target.focus = false` | `el.blur()` |
| `getActiveNode` | `() => ElementNode \| null` | Tracked via `activeFocusChanged` | `document.activeElement` |
| `getRect` | `(node) => { x, y, width, height }` | `item.mapToItem(stage, 0, 0)` + `item.width/height` | `el.getBoundingClientRect()` minus `#app` origin |
| `getViewport` | `() => { width, height }` | `{ width: stage.width, height: stage.height }` | `{ width: root.clientWidth, height: root.clientHeight }` |
| `contains` | `(parent, child) => boolean` | Walks `child.parent` in JS node tree (respects logical nesting) | `parent.contains(child)` |
| `scrollIntoView` | `(node, opts?) => void` | Finds nearest ancestor with `scrollView`, clamps `contentY` / `contentX` so `node` is visible | `el.scrollIntoView(opts)` |
| `onWindowKeyDown` | `(fn, opts?) => () => void` | Registers listener on root stage key dispatcher; returns cleanup fn | `window.addEventListener('keydown', fn, opts)` |
| `onWindowPointerDown` | `(fn, opts?) => () => void` | Registers listener on root passive pointer handler (`TapHandler` / stage capture); returns cleanup fn | `window.addEventListener('pointerdown', fn, opts)` |
| `setPointerCapture` | `(node, pointerId?) => void` | Sets `activeCaptureNode` in `events.js` | `el.setPointerCapture(pointerId)` |
| `releasePointerCapture` | `(node, pointerId?) => void` | Clears `activeCaptureNode` | `el.releasePointerCapture(pointerId)` |

---

## 4. Accessibility (`role` / `aria-*`) & `data-[attr]` Variants

Layer 0 supports standard ARIA semantics with **zero Trellis coupling**. On Web, attributes pass directly to the DOM; on QML, they map to Qt Quick's built-in `Accessible.*` attached properties (enabling Wayland AT-SPI screen readers and semantic queries in `selftest`, e.g. `findByRole('button', { name: 'Increment' })`).

### 4.1 `role` → Qt `Accessible.Role`

| `role` | Qt `Accessible.Role` |
| --- | --- |
| `button` | `Accessible.Button` |
| `dialog` | `Accessible.Dialog` |
| `alertdialog` | `Accessible.AlertMessage` |
| `menu` | `Accessible.PopupMenu` |
| `menuitem` | `Accessible.MenuItem` |
| `tablist` | `Accessible.PageTabList` |
| `tab` | `Accessible.PageTab` |
| `tabpanel` | `Accessible.Pane` |
| `switch` | `Accessible.CheckBox` |
| `checkbox` | `Accessible.CheckBox` |
| `radio` | `Accessible.RadioButton` |
| `slider` | `Accessible.Slider` |
| `combobox` | `Accessible.ComboBox` |
| `listbox` | `Accessible.List` |
| `option` | `Accessible.ListItem` |
| `tooltip` | `Accessible.ToolTip` |
| `separator` | `Accessible.Separator` |
| `textbox` | `Accessible.EditableText` |
| `region` | `Accessible.Grouping` |

### 4.2 `aria-*` → Qt `Accessible.*`

| Attribute | QML Mapping |
| --- | --- |
| `aria-label` | `Accessible.name = value` |
| `aria-description` | `Accessible.description = value` |
| `aria-checked` | `Accessible.checkable = true; Accessible.checked = value === true \|\| value === 'true'` |
| `aria-expanded` | `Accessible.expanded = value === true \|\| value === 'true'` |
| `aria-selected` | `Accessible.selected = value === true \|\| value === 'true'` |
| `aria-pressed` | `Accessible.pressed = value === true \|\| value === 'true'` |
| `aria-disabled` | `Accessible.ignored = false` (paired with `item.enabled`) |
| `aria-hidden` | `Accessible.ignored = value === true \|\| value === 'true'` |
| `aria-valuenow` / `min` / `max` | Stored on element accessibility metadata; synced to `Accessible.value` where available |

### 4.3 `data-[key]` / `data-[key=val]` Tailwind Variants
Extend `splitVariants` / `matchesVariant` in `src/tw.js`:
- `data-[open]:bg-zinc-800` → matches when `element.attributes['data-open'] !== undefined && element.attributes['data-open'] !== false`.
- `data-[state=open]:opacity-100` → matches when `String(element.attributes['data-state']) === 'open'`.
- `setAttribute` / `removeAttribute` for any `data-*` attribute re-runs `applyClasses(element, assign)` so `bits` and `shadcn-svelte` styling works reactively with zero extra JS.

### 4.4 Trellis & WebMCP Relationship (Layer 3B)
Standalone apps get full standard `role` + `aria-*` from Layer 0. In **TurtleOS Kit (Layer 3B)**, `<Thing uri="turtle://..." />` automatically hydrates `aria-label` / semantic metadata from the Trellis graph **and** attaches WebMCP tool/action declarations onto the same semantic tree — making accessibility and agent affordances two projections of one model.

---

## 5. Svelte 5 & UI CSS Support Contract

### 5.1 Phase 1B Build Requirements
1. **`.svelte.js` / `.svelte.ts` module compilation:** Add an esbuild loader matching `/\.svelte\.(js|ts)$/` calling Svelte's `compileModule(source, { filename, generate: 'client' })` so `bits` state machines (e.g. `DialogState.svelte.ts`) compile identically for QML and Web.
2. **Spread-attribute & event parity:** `bits-ui` v1's `{#snippet child({ props })}` relies on spreading a merged object (`<button {...props}>`, `<box {...props}>`) containing `id`, `role`, `aria-*`, `data-*`, `tabindex`, `class`, `onclick`, `onkeydown`, and `{@attach}`. Both `renderer.js` and `renderer-web.js` must pass an explicit spread-parity test suite. **QML assign safety and mount gates:** [ADR-0002](../adr/0002-spread-attribute-integrity.md), [testing.md](../testing.md), `src/bits/spread-contract.js`.

### 5.2 Svelte 5 Feature Matrix

| Tier | Features |
| --- | --- |
| **Supported / Target** | `.svelte`, `.svelte.js`, `.svelte.ts`, `$state`, `$derived`, `$effect`, `$props`, `$bindable`, `$inspect`, `{#if}`, `{#each}`, `{#key}`, `{#await}`, `{#snippet}`, `{@render}`, `{@const}`, `{@debug}`, `{@attach}`, `use:`, `bind:`, `style:`, `class`, tick-based `transition:`/`in:`/`out:`/`animate:`, Context, Stores, `svelte/reactivity`, `svelte/easing`, `svelte/motion`, `<svelte:boundary>`, `<svelte:element>`, `<svelte:window>`, scoped `<style>` (via Phase 2 Style IR) |
| **Explicitly Out of Scope** | Svelte 4 legacy APIs (`$:`, `export let`, `on:`, `<slot>`, `$$slots`, `$$props`, `<svelte:component>`, `<svelte:self>`, `svelte/legacy`), `{@html}` (use `<prose>` or structured nodes), Custom Elements / `$host`, `<svelte:head>`, `<svelte:body>`, `<svelte:document>`, `svelte/server`, SSR hydration |

### 5.3 UI CSS Scope (Unified Style IR in Phase 2)
All three authoring inputs — **Tailwind utilities**, **scoped Svelte `<style>` blocks**, and **inline `style:` / `style="..."` + `--*` custom properties** — lower into one shared Style IR:
- **In scope:** Flexbox + Grid, `position: relative|absolute`, `inset`/`top`/`right`/`bottom`/`left`, `aspect-ratio`, `z-index`, `overflow`, `order`, spacing/sizing (`px`, `%`, `rem`, `vw`/`vh`, `calc()`), backgrounds/gradients, uniform & per-side borders/radii, `outline`, `box-shadow`, `opacity`, typography/wrapping/clamping, `filter`, `backdrop-filter`, `transform`, `transition`, `@keyframes`/`animation`, `--*` custom properties (`var()` inheritance across `node → parent → root`), `@media` (width, `prefers-color-scheme`, `prefers-reduced-motion`), `@container`, `@font-face`, `cursor`, `pointer-events`, `user-select`, and UI selectors (`.class`, tag, `[data-*]`, `&` nesting, `:hover`, `:active`, `:focus`, `:focus-visible`, `:focus-within`, `:disabled`, `:first-child`, `:last-child`, `:nth-child()`, `:not()`, `:is()`, `:where()`, `::placeholder`, `::selection`).
- **Out of scope:** Document/print flow (`float`, `clear`, `columns`, `widows`/`orphans`, `hyphens`, `ruby-*`, `writing-mode`, `@page`, `counter-*`, `table-layout`, mixed inline reflow), heavy DOM selectors/pseudo-elements (`:has()`, `~`, `+`, `::before`/`::after`, `::first-letter`/`::first-line`), browser-only properties (`-moz-*`/`-webkit-*`, `appearance`, `accent-color`, `forced-color-adjust`, `view-transition` → Motion, `anchor-name` → `Floating`).

---

## 6. Headless `bits` Layer Specification (Layer 2 Prerequisite)

Follows **`bits-ui` v1's exact compound component + `{#snippet child({ props })}` API** so `shadcn-svelte` blocks port with minimal changes.

```svelte
<Dialog.Root bind:open>
  <Dialog.Trigger>
    {#snippet child({ props })}
      <button {...props} class="px-3 py-1.5 rounded-lg bg-zinc-800 hover:bg-zinc-700">
        <text class="text-sm text-white">Open</text>
      </button>
    {/snippet}
  </Dialog.Trigger>
  <Dialog.Portal>
    <Dialog.Overlay class="inset-0 bg-black/50" />
    <Dialog.Content class="w-96 p-5 rounded-xl bg-zinc-900 border border-zinc-800 data-[state=open]:opacity-100">
      <Dialog.Title><text class="text-base font-semibold text-white">Title</text></Dialog.Title>
      <Dialog.Close>...</Dialog.Close>
    </Dialog.Content>
  </Dialog.Portal>
</Dialog.Root>
```

### 6.1 The 5 Reusable Engine Behaviors (`.svelte.ts` + `{@attach}`)

1. **`DismissableLayer`** — maintains a global LIFO stack of open layers. Pressing `Escape` or triggering `onWindowPointerDown` outside `content` (checked via `platform.contains`) dismisses only the **topmost** layer (respecting `escapeKeydownBehavior` / `interactOutsideBehavior`).
2. **`FocusScope`** — captures `previouslyFocused = getActiveNode()` on mount, auto-focuses the first focusable descendant (or `onOpenAutoFocus` target), traps `Tab` / `Shift+Tab` inside the scope, and restores focus to `previouslyFocused` on unmount.
3. **`RovingFocus`** — manages a single `tabindex="0"` active item across a horizontal/vertical group (`loop`, `ArrowLeft/Right/Up/Down`, `Home`, `End`, and character typeahead). Calls `scrollIntoView(item)` on highlight change.
4. **`Floating`** — positions floating content inside `<portal>` relative to an anchor using `platform.getRect()` and `platform.getViewport()`. Supports `side` (`top | right | bottom | left`), `align` (`start | center | end`), `sideOffset`, `alignOffset`, automatic `flip` on overflow, and `shift` clamping within viewport padding.
5. **`Presence`** — defers DOM/QML removal when `present` transitions `true → false` until active exit animations/transitions settle (clean bridge into the future Anime.js-shaped **Motion** engine).

### 6.2 Wave 1 Component Contracts

| Component | Parts | Bindable / Key Props | `data-*` Attributes | Roles & Keyboard |
| --- | --- | --- | --- | --- |
| **`Dialog`** | `Root`, `Trigger`, `Portal`, `Overlay`, `Content`, `Title`, `Description`, `Close` | `open` (`$bindable`), `onOpenChange` | `data-state="open\|closed"` | `dialog`, `Escape` closes, `FocusScope` trap + restore |
| **`Popover`** | `Root`, `Trigger`, `Portal`, `Content`, `Close` | `open`, `side`, `align`, `sideOffset` | `data-state`, `data-side`, `data-align` | `dialog`/`region`, `Floating` + `DismissableLayer` |
| **`Tooltip`** | `Provider`, `Root`, `Trigger`, `Portal`, `Content` | `open`, `delayDuration`, `side`, `sideOffset` | `data-state="delayed-open\|instant-open\|closed"`, `data-side` | `tooltip`, `pointerenter`/`pointerleave`/`focus`/`blur`, `Escape` closes |
| **`DropdownMenu`** | `Root`, `Trigger`, `Portal`, `Content`, `Item`, `Separator`, `Group` | `open`, `side`, `align` | `data-state`, `data-highlighted`, `data-disabled` | `menu` / `menuitem`, `RovingFocus` (`ArrowUp/Down`, `Enter`, `Space`, typeahead, `Escape`) |
| **`ContextMenu`** | `Root`, `Trigger`, `Portal`, `Content`, `Item`, `Separator` | `open` | `data-state`, `data-highlighted`, `data-disabled` | `menu` / `menuitem`, opens at `contextmenu` pointer coordinates via virtual anchor |
| **`Tabs`** | `Root`, `List`, `Trigger`, `Content` | `value` (`$bindable`), `orientation`, `activationMode` | `data-state="active\|inactive"`, `data-orientation`, `data-disabled` | `tablist` / `tab` / `tabpanel`, `RovingFocus` |
| **`Command`** | `Root`, `Input`, `List`, `Empty`, `Group`, `Item`, `Separator`, `Dialog` | `value`, `filter`, `loop` | `data-selected`, `data-disabled` | `combobox` / `listbox` / `option`, `ArrowUp/Down` + `Enter` + `scrollIntoView` (doubles as `turtle-comp` `Launcher`!) |
| **`Switch`** | `Root`, `Thumb` | `checked` (`$bindable`), `disabled` | `data-state="checked\|unchecked"`, `data-disabled` | `switch`, `aria-checked`, `Space`/`Enter` toggle |
| **`Checkbox`** | `Root`, `Indicator` | `checked` (`$bindable`), `indeterminate`, `disabled` | `data-state="checked\|unchecked\|indeterminate"`, `data-disabled` | `checkbox`, `aria-checked`, `Space` toggle |
| **`Slider`** | `Root`, `Track`, `Range`, `Thumb` | `value` (`$bindable`), `min`, `max`, `step`, `orientation`, `disabled` | `data-orientation`, `data-disabled` | `slider`, pointer capture drag + `Arrow` / `Home` / `End` / `PageUp` / `PageDown` |
| **`Splitter`** | `PaneGroup`, `Pane`, `Handle` | `direction`, `defaultSize`, `minSize`, `maxSize` | `data-orientation`, `data-dragging` | `separator`, pointer capture resize + `Arrow` step |

---

## 7. Verification & Acceptance Criteria

1. **Event dispatch unit tests (`node --test`):** capture order, bubble order, `stopPropagation()` halts remaining listeners and sets `qtEvent.accepted = true`, `preventDefault()`, non-bubbling `pointerenter`/`focus`, right-click `contextmenu`, and pointer capture redirecting `pointermove`/`pointerup` outside bounds.
2. **Spread parity tests (QML & Web):** rendering `<button {...props}>` and `<box {...props}>` with mixed `role`, `aria-*`, `data-*`, `tabindex`, `class`, `onclick`, and `onkeydown` behaves identically across `renderer.js` and `renderer-web.js`.
3. **A11y & `data-[attr]` tests:** toggling `data-state="open"` → `"closed"` updates visual classes via `tw.js`; `role` and `aria-*` write the expected Qt `Accessible.*` properties.
4. **`.svelte.ts` module compilation test:** a `DialogState.svelte.ts` class using `$state` / `$derived` compiles cleanly in `build.mjs` for both QML and Web targets.
5. **Interactive `bits` showcase:** add a `Bits` tab exercising `Dialog` (focus trap + Escape + restore), `Popover` (`Floating` collision flip inside `<portal>`), `Command` (keyboard filter + `scrollIntoView`), `Tabs` (`RovingFocus`), `Switch`, `Slider` (pointer capture drag), and `ContextMenu` — passing `just test`, `just selftest`, `just build-web`, and manual check in both Chrome and `qml6`.

