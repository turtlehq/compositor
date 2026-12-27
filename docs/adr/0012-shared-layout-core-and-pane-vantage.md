# 12. Shared layout core, two renderers, and pane vantage

- Status: Proposed
- Date: 2026-12-27
- Deciders: Trent (Turtle Labs)
- Related: [ADR-0002](./0002-compositor-host.md), [ADR-0009](./0009-rect-solver-and-flat-rendering.md), [ADR-0010](./0010-motion-and-direct-manipulation.md), [ADR-0011](./0011-pin-overlay-and-coalesced-ops.md)
- Builds on: turtlenote ADR-0011, "Pane vantage — the compositor owns room and role" (Accepted, 2026-11-08), at `~/turtle/lab/apps/note/turtlenote/docs/adr/0011-pane-vantage-compositor.md`
- Visual: [adr-0012-shared-core-and-pane-vantage_aid.html](../artifacts/adr-0012-shared-core-and-pane-vantage_aid.html)

## Context

Horizon should also run in `svelte-qml` (Svelte components drawn by Qt, at
`~/turtle/os/turtleos-hq/lab/sandbox/svelte-qml`). The web version is still
changing, so a full port now would mean building everything twice.

ADR-0009 made the solver free of browser code with this in mind. A throwaway
test on 2026-12-27 checked that it holds up in Qt:

| Check | Result in Qt |
| --- | --- |
| `rectSolver.ts` and `motion.ts` output vs Node | Identical across 2,728 numbers |
| Time per solve, 14 panes | About 0.1 ms |
| 7 panes through a root split, then every pane moved | Each mounted once, none unmounted |
| Continuous resize | 27 ms median frame, against 19 ms idle |

The frame times are rough: no real window or GPU, on a busy machine. Pointer
drag, tabs and animation were not tested.

What stops the rest from being shared is small, except for drag:

| File | What ties it to the browser or Svelte |
| --- | --- |
| `rectSolver.ts` | Nothing |
| `motion.ts` | `prefersReducedMotion()` reads `window.matchMedia` |
| `operations.ts` | `focusViewTab()` uses `document` |
| `utils.ts` | `buildNodeParentMap()` returns a `SvelteMap` |
| `HorizonLayout.svelte` | Drop decisions in `computePointerDropHover()` are mixed with DOM measurement |

Panes also need a **vantage**: how much of a view to show in the room it has.
Horizon and svelte-qml only respond to window width today. turtlenote ADR-0011
already decides how pane vantage works and expects a Horizon adapter.

## Decision

### 1. One core, two renderers

```mermaid
flowchart LR
    C[Layout config] --> K
    I[Pointer and key input] --> K
    K["Core: src/lib/core<br/>solve, edit, hit-test, motion math"] --> W[Web renderer<br/>HorizonLayout.svelte]
    K --> Q[Qt renderer<br/>svelte-qml]
    K --> A[Host adapter<br/>settled width + role]
    A --> V["paneVantage()<br/>turtlenote app-sdk"]
    V --> T[View content]
```

- The core lives in `src/lib/core/` and is exported as `@turtle.tech/compositor/core`.
  It stays in this package; a separate one can wait until something needs it.
- It imports nothing from the DOM, CSS, Svelte or a vantage library, and avoids
  what Qt's engine lacks (`.at()`, `.findLast()`, `.flatMap()`, `structuredClone`).
  Qt also can't parse some newer syntax the core uses, such as object spread, so it
  has to go through svelte-qml's build, which targets `es2016`. `dist/core` won't load in Qt directly.
- The current exports from `.` keep working.

| The core decides | Each renderer does |
| --- | --- |
| Pane, resizer and content rectangles | Draws them, keyed by pane id |
| The result of a split, move, close or resize | Captures the pointer and passes on coordinates |
| Where a drag would land, and whether it is allowed | Measures its own tabs and passes their rectangles in |
| Curves, durations, and start and end states | Applies them its own way: `clip-path` on the web, a clipping wrapper in Qt |
| Whether a change animates, given the motion setting | Reads the system's reduced-motion setting |

### 2. New layout behavior goes into the core first

A layout feature is done when its decision is in the core and both renderers
either support it or list it as a known gap. Styling is outside this rule.

Transitions are described as data, such as "pane B is retiring from this
rectangle". Each renderer then draws its own ghost. The TRL-20 spec already
works this way: its ghosts are declarative and `computeTabFlipDeltas()` is pure.

### 3. Horizon supplies room and role, not vantage

This adopts turtlenote ADR-0011. The solver does not output a vantage.

- **Room:** the pane's settled content width, reported on mount, when a resize
  ends, and when the window forces a change. Never on each drag frame, because
  a band change can unmount a section and lose the caret and undo history.
- **Role:** set by the layout, using the table below.
- The host passes both to `paneVantage()`. Neither library imports the other.

| Pane | Role | Does width limit it? |
| --- | --- | --- |
| Only pane in the workspace, or maximized | `primary` | No |
| Pane in a split | `secondary` | Yes |
| Pin overlay as `modal` | `primary` | No |
| Pin overlay as `dock` | `secondary` | Yes |
| Hover or drag preview | `peek` | Yes, and never above `card` |

**Focus does not change role.** Otherwise clicking between two panes would add
and remove content in both. Panes in a nested `Group` follow the same table,
but a pane alone in its group is `primary` only if the group is.

### 4. Colors come from shared tokens

`horizon-layout.css` does not carry over to Qt. Both renderers take surfaces,
radii and durations from the Turtle brand tokens. Moving `--hl-layer-*` onto
them is separate work.

## Alternatives considered

| Option | Why not |
| --- | --- |
| Finish the web version, then port | Browser assumptions keep building up, and the drag code is already the hardest part to separate |
| Replace the web renderer with svelte-qml's own browser target | One renderer in the end, but it would replace a working one with an experimental one. Worth another look once the Qt stage is complete |
| Solver outputs vantage | Ties layout to one app's content rules, and goes against turtlenote ADR-0011 |
| CSS container queries | Not available in Qt, and they react on every drag frame |

## Consequences

**Positive**
- Both versions make the same layout decisions, and those can be tested without a browser.
- Views get the right amount of detail from the pane they are in, on both.

**Costs and risks**
- Layout features take longer: the decision has to be separated from the drawing.
- svelte-qml is experimental. Horizon needs middle-click, wheel over a tab bar,
  and a clipping wrapper for reflow, none of which it has yet.
- `bands.ts` in turtlenote uses `.at()` in `pickBand()`, which Qt lacks.
  `paneVantage()` and `bandForWidth()` don't use it.
- The vantage code lives in turtlenote's `app-sdk`. Using it here needs a
  dependency or a small shared package (see Open questions).

## Rollout

1. **Core.** Move the solver, motion math, operations and config helpers to
   `src/lib/core/`, and separate drop decisions from measurement. No visible change.
2. **Qt stage.** In svelte-qml: panes, resizing, tabs, then drag.
3. **Vantage.** Report settled width and role. Try one real view in both renderers.
4. **Later.** Glass, pin overlay and floating windows, once settled on the web.

Step 1 touches the same files as TRL-20, so it should start after that lands.

## Verification plan

1. A smoke test fails if anything in `src/lib/core/` imports Svelte or uses `document` or `window`.
2. The same fixtures run through the core in Node and in Qt, and must match exactly.
3. In both renderers, a pane keeps its state through split, move and close of its neighbors.
4. Dragging a resizer across 480 px changes the band once, on release.
5. Existing gates pass: `bun run test:unit-smoke`, `pnpm run check`, `pnpm run build`.
6. Resize is measured in a real Qt window on a Mac and on a phone before step 2 is called done.

## Open questions

- **Phone layout.** What does a split become on a phone: one pane at a time, a
  stack, or a pager? It should be a core decision that both renderers draw.
- **Where the vantage package lives.** turtlenote's `app-sdk`, or a small package
  of its own. trellis-ui still uses the older `node | row | card` shells.
- **Thresholds.** 480 and 960 px were picked for turtlenote's side panel and
  need checking against real Horizon panes.
