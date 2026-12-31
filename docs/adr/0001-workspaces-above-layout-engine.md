# 1. Workspaces live above the layout engine

- Status: Accepted
- Date: 2026-10-06
- Deciders: Trent (Turtle Labs)
- Supersedes: none

## Context

`compositor` (HorizonLayout) is a headless, stateless Svelte 5 docking
library. Its entire state is a bound `LayoutConfig` — a split tree of tab
groups plus `maximizedView` and `popouts` (`src/lib/types.ts`). It owns no
registry of layouts and persists nothing.

We want a "workspaces" feature, analogous to macOS desktops: named top-level
surfaces that each hold a full pane arrangement, switchable and renameable from
a top bar.

Two existing things are easy to confuse with this, and must not be:

- **Tabs / tab groups** are content units _within_ a layout.
- **Groups** are nested `LayoutConfig`s _within_ one layout, held by the
  consumer in a `groupLayouts` map and keyed by `group:`-prefixed view ids
  (`GROUP_VIEW_PREFIX`, `src/lib/operations.ts`).

A workspace is neither: it is a layer _above_ the layout engine.

The forward direction shapes the decision: HorizonLayout is intended to become
the layout engine inside TurtleOS, a sub-compositor. There, there is no browser
and no notion of external windows or browser tabs — panes and tabs _are_ the
top-level surfaces. Concepts that only make sense inside a browser (detached
popout windows) do not survive that move.

## Decision

Model a **workspace as a named envelope around exactly one `LayoutConfig`**:

```ts
interface Workspace {
	id: string;
	name: string;
	config: LayoutConfig;
	activeView?: Id;
	groupLayouts: Record<string, LayoutConfig>;
}
```

- **Ownership.** Workspaces are owned by the app/compositor layer, not the
  library. `LayoutConfig` is unchanged. The library continues to see only one
  workspace's layout at a time.
- **Rendering.** All workspaces are mounted simultaneously; only the active one
  is visible. Switching translates a horizontal track (macOS-desktop feel).
  Inactive layers are `inert`, `aria-hidden`, and keyboard-disabled.
- **Popouts are out of scope.** Because the compositor target has no external
  windows, workspaces do not model popouts. `config.popouts` is treated as
  empty while workspaces are in play.
- **Cross-workspace moves are deferred.** Moving a tab/pane between workspaces
  is not in the first cut; a drop-on-workspace-bar seam is left for it.
- **One additive library change.** HorizonLayout gains an optional
  `keyboardEnabled` prop (default `true`) that gates its
  `<svelte:window onkeydown>` handler. With N instances mounted, only the
  active one may react to window-level Escape. This is additive and
  backward-compatible.

## Consequences

Positive:

- The library stays headless; workspaces are opt-in for consumers and the
  public `LayoutConfig` schema does not grow.
- Tabs (content), groups (layouts within a layout), and workspaces (layouts
  above a layout) remain three distinct, composable layers.
- Mounting every workspace makes instant, animatable switching possible.

Negative / costs:

- One mounted layout tree per workspace (memory grows with workspace count).
- Inactive layers require explicit `inert` / `aria-hidden` handling so focus
  cannot land in a hidden desktop.
- Demo/app handlers (`createPane`, `closePane`, the layout handle, add/rename)
  must be scoped to the active workspace rather than a single top-level state.
- Persisted `…:layout:v1` must be migrated into a single seeded workspace.
- View rehydration must scan group layouts as well as `config`, since nested
  group tabs may otherwise lose their descriptors.

## Alternatives considered

1. **Add `workspaces` to `LayoutConfig`.** Rejected: forces the concept on
   every consumer and grows `parseLayoutConfig` / `validateConfig` /
   `cloneConfig` with a new branch. Violates the headless contract.
2. **Workspaces as a root tab group / nested HorizonLayout per tab** (reuse the
   group mechanism). Rejected: conflates a tab (content) with a desktop
   (layout), co-mounts layout trees anyway without the honest abstraction, and
   routes renaming through the `views` map.
3. **Swap-config on a single HorizonLayout instance.** Kept only as a fallback:
   simplest and lowest memory, but remounts panes on switch and cannot animate
   a slide between desktops.
4. **Per-workspace popouts.** Moot: popouts are excluded entirely under the
   compositor direction.

## References

- `src/lib/types.ts` — `LayoutConfig`, `NodeConfig`.
- `src/lib/operations.ts` — `GROUP_VIEW_PREFIX` and group navigation.
- `src/lib/HorizonLayout.svelte` — window keydown handler and popout lifecycle.
- `src/routes/demoState.svelte.ts` — demo persistence keys.
- `src/routes/WorkspaceBar.svelte` — the workspace (desktop) strip and its actions.

## Addenda

### 2026-12-30: pane grouping is not a nested group

[ADR-0020](./0020-pane-grouping-grammar.md) adds grouped versus ungrouped as pane state. A grouped pane shows a tab bar. An ungrouped pane hides it. Nested `group:` layouts in this ADR stay layouts within a layout. The two nouns stay separate.
