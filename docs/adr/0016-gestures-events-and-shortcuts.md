# 16. Gestures, events, scrolling, and shortcuts at the primitive layer

- Status: Proposed
- Date: 2026-12-30
- Deciders: Trent (Turtle Labs)
- Related: [ADR-0003](./0003-keyboard-pane-navigation.md), [ADR-0006](./0006-motion-doctrine.md), [ADR-0012](./0012-shared-layout-core-and-pane-vantage.md), [ADR-0013](./0013-entity-projections-and-stage-contract.md), [ADR-0015](./0015-turtleos-apps-ontology-and-projections.md), svelte-qml [ADR-0001](../../svelte-qml/docs/adr/0001-layered-architecture-and-primitive-contract.md)
- Visual: [adr-0016-gestures-events-shortcuts_aid.html](../artifacts/adr-0016-gestures-events-shortcuts_aid.html)

## Context

Apps need rich interaction: canvas pan and zoom, drag to reorder, long-press menus, pinch, rubber-band scrolling, nested scroll regions, keyboard shortcuts, focus scopes, and overlay arbitration. Without shared primitives each app handrolls pointer capture, wheel physics, thresholds, cancellation, and keybindings, as figlib-style apps do today.

svelte-qml already has pieces of the substrate:

- `events.js` and `keys.js`: DOM-like key and pointer dispatch, focus-following keyboard events.
- `scroll-physics.js` and `scroll-view.js`: wheel normalization, rubber-band, momentum.
- `bits/behaviors`: dismissable layers, floating placement, focus scope, roving focus, presence.
- `Splitter.svelte`: pointer capture drag pattern.
- `overlay.js`, `haptics.js`, and `registry.js`: portal layer, haptic ticks, and the custom element seam.

What is missing is a public gesture layer and a shortcut and command layer. This decision places both in svelte-qml, not in the compositor and not in each app.

## Decision

Input is layered. svelte-qml owns normalized events, gesture recognizers, scroll behavior, focus scopes, and the command keymap. The compositor owns stage commands and pane behavior. Apps bind gestures and declare commands and shortcuts.

### 1. Layer table

| Layer | Gives apps | Lives in |
| --- | --- | --- |
| Event normalization | DOM-like pointer, wheel, key, focus, composition, context menu events on Qt and web; pointer capture; modifiers; pointer type | svelte-qml platform and events |
| Gesture recognizers | Headless state machines: drag, pan, pinch, rotate, wheel zoom, long press, double tap, swipe, hover, press | svelte-qml gestures module |
| Built primitives | `ScrollArea`, `Splitter`, `Resizable`, `SortableList`, `CanvasViewport`, `DragSource` and `DropTarget` with entity refs | svelte-qml bits and shared layers |
| Shortcuts and commands | Command registry, scoped keybindings, chords, platform modifiers, user overrides, conflict detection | svelte-qml command and keymap module |
| Stage commands | `open`, `split`, `focus`, `pin`, chrome toggles, workspace edits | compositor `src/lib/core` |

The split: gestures translate local input. Shortcuts invoke commands. A shortcut calls the same app command as a GUI button, CLI verb, and agent tool, not a separate handler.

### 2. Gestures as Svelte attachments

Svelte 5 attachments (`{@attach}`) are the public shape, since svelte-qml already uses them. An attachment receives the node, sets up listeners, captures pointers, and cleans up on unmount. It works on both renderers. A thin `use:` action alias can exist for compatibility.

```svelte
<script>
  import { panZoom, drag } from '#gestures'

  let x = $state(0)
  let y = $state(0)
  let scale = $state(1)

  const canvas = panZoom({
    minScale: 0.25,
    maxScale: 4,
    onPan: ({ dx, dy }) => { x += dx; y += dy },
    onZoom: ({ scale: next }) => { scale = next }
  })

  const dragItem = drag({
    threshold: 4,
    onStart: () => {},
    onMove: ({ dx, dy, velocity }) => {},
    onEnd: ({ droppedOn, cancelled }) => {}
  })
</script>

<box {@attach canvas}>
  <box {@attach dragItem} class="card">...</box>
</box>
```

Recognizer contract:

- `drag`: threshold, axis lock, pointer capture, velocity, cancel, drop target hit-test.
- `panZoom`: drag pan plus wheel and pinch zoom, anchor at pointer, inertia, reduced-motion snap.
- `pinch`, `rotate`, `swipe`, `longPress`, `doubleTap`, `hover`, `press`.
- Every gesture emits `phase: "start" | "move" | "end" | "cancel"`, deltas, velocity, scale, rotation, modifiers, pointer count, and source.
- A `gesture()` combiner handles arbitration: long press versus drag, pinch versus pan, nested scroll versus canvas drag, and cancel on Escape or focus loss.
- Recognizers are headless. Built primitives and app views render from their state.

Apps such as a Figma-like canvas use `panZoom` and `drag`, not raw `pointerdown` and `setPointerCapture`.

### 3. Scrolling

The existing scroll work is promoted to a public primitive:

- `<ScrollArea>` or `use:scrollArea` owns wheel normalization, rubber-band, momentum, scroll chaining, and overlay scrollbars on Qt and web.
- Nested scroll: an inner region consumes until an edge, then chains to the parent unless the app opts out.
- Canvas surfaces use `panZoom`, not native scroll, and declare whether wheel pans or zooms.
- Reduced motion or motion tier snaps momentum and overscroll instead of animating.
- Haptics can tick at detents and bounds through the existing haptic bridge.

### 4. Shortcuts are command bindings

Shortcuts are declared next to commands in the app manifest:

```js
commands: {
  'code.format': {
    label: 'Format document',
    permission: 'free',
    run: formatDocument
  }
},
shortcuts: [
  { command: 'code.format', keys: 'Mod+Shift+F', when: 'pane:code.editor' }
]
```

The keymap module handles:

- Platform modifiers: `Mod` is Cmd on macOS and Ctrl elsewhere.
- Chords and sequences with a timeout when needed.
- Scoped contexts: `global`, `workspace`, `pane`, `view`, and `overlay`.
- Focus and text inputs: an editable field or embedded editor gets keys before pane shortcuts.
- User overrides stored in settings, exposed in the command palette.
- Conflict detection and `aria-keyshortcuts` hints.
- One dispatch path to the command registry, which the GUI, CLI, and agent all call.

Overlay arbitration builds on the dismissable layer stack: popup keyboard handling (arrows, Enter, Escape) runs before pane shortcuts. Focus scopes decide which pane keymap is active.

### 5. Native and web-view surfaces

Embedded widgets such as `monaco-qt` and `prose-qml` own their internal keys and pointer events. The host contract defines the boundary:

- Focus enters the widget. Host shortcuts that should still fire are declared as forwarded commands, not intercepted globally.
- Wheel events chain to the pane scroll only when the widget does not consume them.
- Context menus, mention popups, and command palettes from inside the widget mount in the root overlay host.
- Widget undo and stage undo stay separate. Commands that change stage state route through `StageCommands`.

### 6. Ownership

| Concern | Owner |
| --- | --- |
| Normalized pointer, wheel, key, focus events; pointer capture | svelte-qml platform and events |
| Gesture recognizers and arbitration | svelte-qml gestures |
| Scroll physics and scroll areas | svelte-qml scroll primitives |
| Focus scopes, overlay layer stack | svelte-qml bits behaviors and overlay |
| Command registry, keymap, overrides, conflict detection | svelte-qml command and keymap |
| Stage commands and undo | compositor `src/lib/core` |
| App command handlers and gesture bindings | App core and views |

## Alternatives considered

| Option | Why not |
| --- | --- |
| Leave gestures to each app or figlib | Duplicate pointer capture, thresholds, cancellation, wheel physics, and Qt/web parity work; behavior drifts between apps |
| Put gestures in the compositor | The compositor owns stage layout and commands, not app canvas interaction; web target and nested surfaces would be left out |
| DOM-style only events, no recognizers | Apps still handroll multi-touch, velocity, long press, and arbitration; accessibility and reduced motion vary per app |
| Shortcuts handled as raw keydown listeners | Conflicts, focus order, overlay priority, user overrides, and agent/CLI command parity become impossible to guarantee |
| Separate shortcut and command registries | Two sources of truth; CLI and agent cannot invoke the same action reliably |

## Consequences

**Positive**
- Apps get consistent gestures, scroll feel, focus, and shortcuts on Qt and web.
- Canvas apps use `panZoom`, `drag`, and `ScrollArea` instead of reimplementing input plumbing.
- One command registry serves GUI buttons, keyboard shortcuts, command palette, CLI, and agent tools.
- Accessibility and reduced motion are handled in the primitives once.

**Costs and risks**
- The gesture API needs careful arbitration semantics to avoid surprising nested behavior.
- Qt and web event models differ; normalization and tests must cover pointer capture, wheel phases, and focus loss.
- Existing ad hoc scroll and pointer code in apps and bits should migrate incrementally.
- Native web-view widgets require explicit boundary rules and tests for focus and wheel chaining.

## Rollout

1. **Normalize events.** Audit `events.js` and platform adapters for a complete DOM-like pointer, wheel, key, and focus event shape on both targets.
2. **Gesture recognizers.** Ship `drag`, `panZoom`, `press`, `longPress`, `hover`, and `gesture()` arbitration as attachments with tests.
3. **Scroll primitive.** Promote `scroll-physics.js` and `scroll-view.js` to `<ScrollArea>` and `use:scrollArea`, including nested chaining.
4. **Command registry and keymap.** Move app shortcuts onto command descriptors with scopes, overrides, conflict detection, and platform modifiers.
5. **Stage and app wiring.** Map stage verbs and app commands onto the registry; expose the same commands to the CLI and agent.
6. **Native boundary.** Add forwarded commands, wheel chaining, and overlay rules for `monaco-qt` and `prose-qml` hosts.

## Verification plan

1. Gesture recognizers emit identical event sequences on Qt and web for drag, pan, pinch, wheel, long press, and cancel.
2. Nested scroll and canvas pan/zoom arbitration follow the documented priority and chain rules.
3. A shortcut with the same command id resolves through the focused scope, and overlay shortcuts win while a popup is open.
4. User shortcut overrides persist and conflict detection reports collisions.
5. GUI button, shortcut, command palette, CLI, and agent tool invoke the same command handler and permission gate.
6. Embedded widget focus, forwarded commands, wheel chaining, and overlay popups pass in both targets.
7. Reduced-motion mode disables momentum and inertia while preserving gesture recognition.

## Open questions

- **Gesture package surface.** Does it ship as `svelte-qml/gestures` or inside `bits`? How much tree-shaking matters?
- **Arbitration config.** How much should nested recognizers be configurable per app versus fixed defaults?
- **Shortcut storage.** Do user overrides live in app settings or a shared shell keymap file?
- **Text input and IME.** How do composition and IME events interact with shortcut suppression and gesture cancellation?
- **Mobile and touch.** Are pinch and swipe contracts identical on touch screens and trackpads, or separate profiles?
- **Native widget protocol.** What exact event forwarding API do `monaco-qt` and `prose-qml` expose to the host?
