# 3. Keyboard pane focus and resize

- Status: Accepted
- Date: 2026-10-10
- Deciders: Trent (Turtle Labs)
- Depends on: [0001](./0001-workspaces-above-layout-engine.md) (workspaces above the engine)
- Related: action catalog (`src/lib/actions/catalog.ts`), `LayoutHandle` (`src/lib/operations.ts`)
- Supersedes: none

## Context

HorizonLayout distinguishes **tabs** (documents in a tab row) from **panes** (leaf
cells in the split tree). The demo host tracks **active pane** via `activeView` and
drives the global shortcut catalog through `createLayoutHandle`.

Today:

| Intent | Mechanism |
| ------ | --------- |
| Next / previous **tab** | `tab.next` / `tab.prev` — `mod+,` / `mod+.` → `selectAdjacentTab` (outer tab row, drills into grouped tabs) |
| Tab strip focus | Tab list `role="tablist"`: arrows wrap tabs **in that pane**; `ctrl+arrow` **moves** the tab to a spatial neighbor pane |
| Split resize | Focused **gutter**: arrow keys with stepped modifiers (`HorizonLayout` `splitControls`) |
| Pane focus | No global shortcut; user clicks or hovers a pane |

Users asked whether tab cycling should jump **panes** (VS Code–like). VS Code keeps
these separate: tab shortcuts stay in the editor group; **editor group focus** is
`Cmd+1…9` and focus next/previous group. `Ctrl+Tab` there is MRU among editors,
not “next split cell.”

We also want Omarchy-style resize from the keyboard without focusing the gutter:
`mod+'` / `mod+-` for width, `mod+shift+'` / `mod+shift+-` for height.

## Decision

### 1. Do not overload tab shortcuts for pane focus

`tab.next` / `tab.prev` keep their meaning: activate the next/previous tab in the
**outer tab navigation order** (including drill into tab groups). They do **not**
move focus to another spatial pane.

Pane focus is a separate action family: `pane.focusLeft` | `Right` | `Up` | `Down`.

### 2. Spatial pane focus (primary)

**Default chords:** `mod+alt+arrow` (uses existing `mod+alt` token in the shortcut
system).

**Behavior:**

- Resolve the **layout tree that contains the active tab** (workspace `LayoutConfig`
  or a nested `groupLayouts` entry when the selection is inside a group).
- Walk from the active tab’s `TabGroupConfig` up the split tree, matching the
  algorithm used for `ctrl+arrow` tab moves in `HorizonLayout.svelte` (`moveActiveTabToClosestTabGroup`), but **activation only**: switch `activeView` to the
  target pane’s current active tab. Do not move or reorder tabs.
- **No-op** when `config.maximizedView` is set (framed pane).
- After focus change, call the existing DOM focus helper (`focusView`) so the tab
  strip receives focus for a11y.

**Deferred:** linear pane cycle (`pane.next` / `pane.prev`), `mod+1…9` indexed
focus, and workspace-wide `ctrl+tab` MRU.

### 3. Keyboard resize of the active pane (Omarchy-style)

**Default chords:**

| Action | Chord |
| ------ | ----- |
| Grow / shrink width | `mod+shift+=` (⌘+ on US; alias `mod` numpad `+`) / `mod+-` |
| Grow / shrink height | `mod+alt+=` / `mod+alt+-` |

**Behavior:**

- Same layout scope as pane focus (outer or active group’s inner layout).
- Find the nearest ancestor **split** on the requested axis (`horizontal` for
  width, `vertical` for height).
- Nudge the split boundary adjacent to the active pane: **grow** moves the gutter
  to give the active pane more space; **shrink** reverses. Step **5%** per press
  (`PANE_KEYBOARD_NUDGE_STEP` in `operations.ts`).
- Respect `minWidthRatio` / `minHeightRatio` clamping (same math as `moveSplit` in
  `HorizonLayout.svelte`).
- **No-op** when `maximizedView` is set or `disableResizeSplits` is honored at the
  host (engine API only; host may gate).

### 4. Library surface

Add to `operations.ts` (exported via `$lib`):

- `focusAdjacentPaneInLayout(config, activeTabId, direction) → Id | null`
- `nudgeActivePaneSizeInLayout(config, activeTabId, axis, delta, options?) → LayoutConfig | null`

Extend `LayoutHandle`:

- `focusAdjacentPane(direction)`
- `nudgeActivePaneSize(axis, delta)`

Register catalog actions under category `layout` with `allowInContent: true`.

### 5. Verification

- Smoke: `bun src/lib/pane-keyboard.smoke.ts` (spatial focus + horizontal nudge on a minimal split).
- Manual: two-pane split, `mod+alt+arrows` and `mod+'` / `mod+-`.

## Alternatives considered

| Option | Pros | Cons | Why not |
| ------ | ---- | ---- | ------- |
| **A — spatial pane focus + Omarchy resize (chosen)** | Matches split mental model; reuses existing tree walk | Does not help “cycle all panes” blindly | Best default for arbitrary layouts |
| B — retarget `tab.next` to panes | One less binding | Breaks tab semantics and `selectAdjacentTabDrillingGroups` | Rejected |
| C — `ctrl+tab` MRU across all tabs | Familiar from IDEs | Third navigation model; needs MRU stack | Deferred |
| D — `mod+]` linear pane cycle | Simple | Ignores geometry in nested splits | Optional later |

## Consequences

### Positive

- Clear separation: tabs vs panes vs resize, aligned with VS Code and the existing data model.
- Resize without gutter focus; complements a11y gutter controls.
- Pure functions in `operations.ts` stay testable and host-agnostic.

### Negative / tradeoffs

- `mod+alt+arrow` may overlap other apps; chords remain overridable in the demo settings store.
- Group-inner vs outer scope follows selection, not “always outer workspace” — documented so compositor hosts can extend later.
- Apostrophe/minus chords are US-keyboard-centric; remapping via settings is expected.

### Follow-ups

- [x] ADR index in `docs/adr/README.md`
- [ ] Optional linear pane cycle and `mod+1…9`
- [ ] Optional `ctrl+tab` MRU
- [ ] Compositor graph ops mirror if pane focus becomes a persisted “selection” fact

## Addenda

### 2026-10-10 — Plus key and nudge size

Grow width uses `mod+shift+=` (physical ⌘+ on US layouts), not `mod+'`. Height
resize uses `mod+alt` plus/minus so it does not collide with width grow
(`mod+shift`). Nudge step increased from 1% to 5%.

### 2026-10-10 — Horizontal pane focus chords

Workspace switching now binds `mod+arrow` and `mod+alt+arrow` (see demo
`workspace.prev` / `workspace.next`). **Left/right pane focus** defaults moved
to `mod+shift+arrow` so those chords stay free for desktops. Up/down pane focus
remains `mod+alt+arrow`.

### 2026-12-26 — Omarchy chords, Super → Ctrl

Defaults now follow the turtleOS / Omarchy Hyprland bindings with Super replaced
by Ctrl, superseding the chords above: pane focus is `ctrl+arrow`, width is
`ctrl+=` / `ctrl+-`, height is `ctrl+alt+=` / `ctrl+alt+-`, workspaces are
`ctrl+alt+left/right`, and page zoom is `ctrl+shift+=` / `ctrl+shift+-`. macOS
reserves `ctrl+left/right` for Spaces, so `mod+shift+left/right` stays as an alias
there. Off macOS `ctrl` and `mod` are the same key.

### 2026-12-26 — Super+arrow pane focus

Pane focus defaults move to Super+arrow: `mod+arrow` (⌘ on macOS, Ctrl
elsewhere). macOS keeps `ctrl+arrow` and, for left/right, `mod+shift+arrow` as
aliases. Other Omarchy layout chords stay on Ctrl.
