# Phase 3 Specification — `turtle-comp` Browser-Prototyped Compositor Slice

Blueprint for proving the **"author & prototype TurtleOS chrome in Chrome with instant HMR, run the exact same Svelte 5 code inside `qml6` / `turtle-comp`"** workflow with one realistic vertical slice.

Grounded in the existing QML compositor at `lab/sandbox/turtle-comp/`:
- `shell/StatusBar.qml`
- `shell/Rail.qml`
- `shell/TabBar.qml` / `Frame.qml`
- `Launcher.qml`
- `ChromeTokens.js`

Related docs:
- [ADR-0001: Layered Architecture & Layer 0 Primitive Contract](../adr/0001-layered-architecture-and-primitive-contract.md)
- [Architecture Roadmap](architecture-roadmap.md)
- [Phase 1B & `bits` Foundation Specification](phase-1b-bits-foundation.md)
- [Phase 2 — Unified Style IR & State-Preserving HMR](phase-2-style-ir-and-hmr.md)

---

## 1. Goal & Success Criterion

Port a single cohesive vertical slice of `turtle-comp` chrome to Svelte 5 + Tailwind + `bits` + `icons` that runs **unchanged** in:
1. **Chrome (`just web`)** — with interactive mock Wayland windows, live Omarchy theme switching, simulated audio/battery state, and instant SSE live reload.
2. **`qml6` (`vm-svelte-qml` & `turtle-comp`)** — binding real Quickshell/PipeWire/UPower services via `fromQml(..., fallback)` and real QtWayland `ShellSurfaceItem` windows via `registerElement('surface', ...)`.

---

## 2. Pluggable `<surface>` Element Contract

Registered through Phase 1A's `registerElement('surface', { qml, web })` seam:

```ts
interface SurfaceProps {
  /** Permanent node id matching turtle-comp's window model. */
  nid: number;
  title: string;
  appId: string; // 'kitty' | 'foot' | 'client' | 'prose' | ...
  focused: boolean;
  minimized: boolean;
  maximized: boolean;
  width: number;
  height: number;
  onFocus?: () => void;
  onClose?: () => void;
}
```

### Backends
- **QML (`turtle-comp`):** mounts or reparents the existing QtWayland `ShellSurfaceItem` mapped to `nid`. Preserves `turtle-comp`'s `moveNode(nid, parent)` invariant — reparenting between desk, frames, and tab groups keeps the live Wayland client rendering and holding focus.
- **Web (browser preview):** renders interactive mock Wayland clients matched by `appId`:
  - `kitty` / `foot` — dark translucent terminal mock (shows frosted backdrop blur through chrome, echoes keystrokes or displays sample output).
  - `client` — sample themed Matter-style app panel reading live `--*` tokens.
  - `prose` — optional `ProseComposer` scratchpad preview.
  - External URL fallback — sandboxed `<iframe>` for testing embedded web content.

---

## 3. `CompositorServices` Abstraction

Injected via Svelte Context (`setCompositorServices(services)`) so every chrome component stays 100% pure and backend-agnostic:

```ts
interface WindowNode {
  nid: number;
  parentNid: number; // 0 = desk
  kind: 'window' | 'group';
  title: string;
  appId: string;
  x: number;
  y: number;
  width: number;
  height: number;
  maximized: boolean;
  minimized: boolean;
  activeTabNid?: number;
}

interface CompositorServices {
  audio: {
    volume: number;        // 0..1
    muted: boolean;
    setVolume(v: number): void;
    toggleMute(): void;
  };
  battery: {
    present: boolean;
    charge: number;        // 0..1
    charging: boolean;
  };
  clock: {
    time: string;          // e.g. '11:48'
  };
  theme: {
    name: string;
    tokens: Record<string, string>; // '--color-primary', '--alpha-selection', ...
    setTheme(name: string): void;
  };
  windows: {
    nodes: WindowNode[];
    focusedNid: number | null;
    spawn(appKey: string, atX: number, atY: number): number;
    focus(nid: number): void;
    close(nid: number): void;
    minimize(nid: number): void;
    toggleMaximize(nid: number): void;
    move(nid: number, x: number, y: number): void;
    resize(nid: number, width: number, height: number): void;
    moveNode(nid: number, newParentNid: number): void;
  };
  supervisor: {
    canRestart: boolean;
    restart(): void;
  };
}
```

### Service Bindings

| Domain | QML / Quickshell (`turtle-comp`) | Web Mock (Browser Preview) |
| --- | --- | --- |
| `audio` | `fromQml(Pipewire.defaultAudioSink?.audio, 'volume', 0.6)` + `'muted'` | Reactive `$state` store (scrubbable from bar + dev drawer) |
| `battery` | `fromQml(UPower.displayDevice, 'percentage', 0.84)` + `'state'` (normalized `0..1`) | Reactive `$state` store (toggle charging / % from dev drawer) |
| `clock` | `SystemClock` (`precision: SystemClock.Minutes`) | `setInterval` formatted `HH:MM` |
| `theme` | `SwbTheme` + `ChromeTokens.js` → `--*` tokens | Preset Omarchy palettes driving live `--*` CSS vars |
| `windows` | Live `turtle-comp` node tree + `out/spawn/` request writer | In-memory `$state` window tree pre-seeded with 2–3 mock clients |
| `supervisor` | `TURTLE_COMP_SUPERVISOR` env → `kill -USR1` | `canRestart: false` (or toast notification on click) |

---

## 4. Vertical Slice Components

All components live in one shared folder and use only Layer 0 primitives, `icons`, `bits`, and `--*` theme tokens (Phase 2).

### 4.1 `StatusBar.svelte` (ports `shell/StatusBar.qml`)
- `+` launcher trigger button (`<icon name="plus" />`) opening `Launcher`
- Active toplevel title (`truncate` / `elide`)
- Restart button (`<icon name="refresh-cw" />`), shown only when `services.supervisor.canRestart`
- Volume button (`volume-2` / `volume-x` icon + percentage text): click toggles mute, scroll wheel adjusts ±5%
- Battery indicator (hidden when `!battery.present`) + formatted clock
- Frosted card surface via `backdrop-blur` + `--color-surface` + `--radius-window`

### 4.2 `Rail.svelte` (ports `shell/Rail.qml`)
- Top logo square card sized identically to `StatusBar` height (`--space-control + 32px`) so corners align visually
- Vertical section icon strip + bottom Settings button
- Active section fill using `--alpha-selection` (`0.14` / `0.22` hovered) and `--color-primary` icon tint
- **`bits` `Tooltip` on every rail icon** — directly resolving the *"No tooltips yet: they need popups on layer surfaces"* gap noted in `shell/Rail.qml`!

### 4.3 `Frame.svelte` & `TabBar.svelte` (ports `Frame.qml` & `TabBar.qml`)
- Draggable title bar powered by Phase 1B **pointer capture** (`setPointerCapture` → `windows.move`)
- 8-way edge/corner resize handles preserving the opposite edge
- Active vs inactive border tint (`--color-border-active` vs `--color-border-inactive`)
- Grouped window tab pills (`--alpha-tab-row` / `--alpha-selection`) with click-to-focus and close
- Minimize / Maximize (also double-click title bar) / Close buttons
- Frosted translucent frame backdrop (`backdrop-blur`) wrapping the `<surface>` slot

### 4.4 `Launcher.svelte` (ports `Launcher.qml`)
- Built directly on **`bits` `Command`** (keyboard filtering, `ArrowUp`/`ArrowDown` roving highlight, `Enter` to pick, `Escape` to dismiss, `scrollIntoView`) inside `<portal>` or draggable frosted card
- Initial entries matching `turtle-comp`:
  - `kitty` — Terminal (`code-xml` icon)
  - `foot` — Foot terminal (`terminal` icon)
  - `client` — Matter client (`app-window` icon)
- Picking an entry calls `services.windows.spawn(app.key, x, y)` and closes the launcher

### 4.5 Browser-Only Dev Drawer (Preview Harness Only)
Mounted outside the compositor slice in the Web entry point so production QML never ships it:
- Omarchy theme preset selector (instantly updates root `--*` CSS vars)
- Sliders/toggles for simulated `volume`, `muted`, `battery.charge`, `battery.charging`, and `supervisor.canRestart`
- Buttons to spawn/group/reset mock windows and inspect the live `WindowNode[]` tree

---

## 5. Dual Verification Plan

1. **Browser Preview (`just web` → Chrome):**
   - Open `Launcher` via `+` (or keyboard shortcut), filter with typing, spawn `kitty` and `client`.
   - Drag frames smoothly (verifying pointer capture past fast cursor movement) and resize from edges/corners.
   - Group two windows into a `TabBar` frame and switch active tabs; verify `moveNode` preserves mock client state.
   - Hover `Rail` icons to verify `bits` `Tooltip` positioning inside `<portal>`.
   - Scrub volume and swap Omarchy themes live in the Dev Drawer; verify instant `--*` updates across bars, borders, and frames.
2. **Headless & Live QML (`vm-svelte-qml`):**
   - Pass `just test` (unit tests for `windows` store, `moveNode`, and `CompositorServices` fallback mocks).
   - Pass `just selftest` and launch live under `qml6` via `just vm-run` with mock `<surface>` items.
3. **Real Wayland Integration (`lab/sandbox/turtle-comp`):**
   - Swap the `surface` adapter to real `ShellSurfaceItem` and wire `fromQml` to live Quickshell services (`Pipewire`, `UPower`, `SystemClock`, `SwbTheme`).
   - Run `turtle-comp`'s existing `just selftest` and verify real `kitty`/`foot` clients spawn, drag, resize, group, and retain focus.

