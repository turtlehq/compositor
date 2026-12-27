# TRL-12 — Spec: Floating desktop host (Stage v0)

**Status:** queue (spec ready for Executor)  
**Parent:** ADR-0005 · Design: `docs/artifacts/floating-desktop-host_design.md`  
**Labels:** `spec`, `needs-e2e` (deferred — no Playwright in repo; smokes + manual gate)

## Summary

Ship **FloatingDesktopHost** on turtleOS Stage so users can create a **floating**
desktop from the compositor chooser, see overlapping windows with title-bar drag,
click-to-raise focus, and close (button + `mod+w`). Mirror the graph model
(`frameOrder`, normalized rects, `focusedFrame`) in localStorage workspaces.
Enable the **Floating** chooser card only when v0 AC passes.

**In scope:** Stage (`+page.svelte`, `demoState`, chooser rail, new host Svelte).
Graph read/write already partially exists (`floatingOps`, `floatingProject`,
`confirmSpaceProjection`); align Stage state with `FloatingDesktopView` shape.

**Out of scope (v0.1+):** resize handles, minimize, tabs-in-frame, mode
conversion tiling↔floating, mission-control thumbnails, transport-backed graph on
`/`.

## Architecture

```mermaid
stateDiagram-v2
  direction LR
  [*] --> Pending: addWorkspace
  Pending --> Chooser: projectionSetupComplete false
  Chooser --> TilingHost: mode tiling
  Chooser --> FloatingHost: mode floating
  TilingHost --> HorizonLayout
  FloatingHost --> EmptyPane: frameOrder empty
  FloatingHost --> FloatingFrames: frameOrder non-empty
```

| Layer | Tiling | Floating |
| ----- | ------ | -------- |
| `Workspace.compositorMode` | `tiling` | `floating` |
| Layout storage | `config: LayoutConfig` | **no** `config.root`; `frameOrder` + `frames` map |
| Renderer | `HorizonLayout` | `FloatingDesktopHost` |
| Graph | `Space.root` → Split/Pane | `Space.frameOrder` + `Frame` entities |

### Workspace fields (localStorage `workspaces:v1`)

Extend `Workspace` in [`demoState.svelte.ts`](../../../src/routes/demoState.svelte.ts):

```ts
interface FloatingFrameState {
  id: string;
  rect: NormalizedRect; // 0–1, same as floatingTypes.ts
  z: number;
  surfaceViewId: Id; // key into shared `views` map (editor, terminal, new pane, …)
  title?: string;
}

// On Workspace when compositorMode === 'floating':
frameOrder: string[];
focusedFrameId: string | null;
frames: Record<string, FloatingFrameState>;
floatingPreset?: FloatingPresetId; // set on confirm
```

- On confirm **floating** + preset: set `projectionSetupComplete`, **do not**
  allocate tiling `config.root` (use `PENDING_WORKSPACE_CONFIG` placeholder or
  omit validation — same as pending tiling skip).
- **Editor preset:** one frame at `{ x:0.14, y:0.12, w:0.72, h:0.76 }` with a
  new pane/surface wired like `buildDemoLayoutForPreset` content ids.
- **Empty preset:** `frameOrder: []`; host renders embedded `EmptyPane`.

### Chooser

[`CompositorProjectionChooser.svelte`](../../../src/routes/CompositorProjectionChooser.svelte):

- When `focusedId === 'floating'` (once enabled): show **Starting desktop** rail
  from [`FLOATING_PRESET_CATALOG`](../../../src/routes/compositor/floatingPresets.ts).
- `onConfirm(mode, preset)` passes `FloatingPresetId` for floating.
- [`compositorModes.ts`](../../../src/routes/compositorModes.ts): set
  `floating.enabled: true` **only in the same PR** that satisfies AC below.

### FloatingDesktopHost

New [`FloatingDesktopHost.svelte`](../../../src/routes/FloatingDesktopHost.svelte) (route-local):

| Prop / bind | Purpose |
| ----------- | ------- |
| `frameOrder`, `frames`, `focusedFrameId` | Desktop state |
| `views` | Shared view map (snippets) |
| `onFocusFrame`, `onMoveFrame`, `onCloseFrame`, `onOpenSurface` | Intents |
| `highlightFocusedPane` | Dim non-focused frames (settings) |

**Frame chrome:** title bar (grab cursor), close button, optional 28px toolbar
strip (icons optional v0 — may be empty). Content: render `views.get(surfaceViewId).snippet`.

**Interactions (v0):**

1. Pointer down on title bar → drag; pointerup → persist normalized rect (clamp 8px margin from host edges).
2. Pointer down on frame (not title) → raise z, set focus.
3. Close → remove from `frameOrder` + `frames`; focus top remaining or null.
4. EmptyPane actions → `onOpenSurface` creates frame at editor preset rect.

**Keyboard** (register in `+page` action catalog when floating ws active):

| Action id | Chord | Behavior |
| --------- | ----- | -------- |
| `floating.frame.next` | `mod+shift+]` | Focus next in `frameOrder` |
| `floating.frame.prev` | `mod+shift+[` | Focus previous |
| `floating.frame.close` | `mod+w` | Close focused frame |

Tiling layout shortcuts (`split`, pane nav) must **no-op** when active workspace
is floating (guard in handlers or `keyboardEnabled` on HorizonLayout only for tiling layer).

### Graph alignment (no UI required in v0)

- [`confirmSpaceProjection`](../../../src/routes/compositor/ops.ts) already seeds floating presets.
- Optional Executor follow-up: Stage `applyWorkspaceProjection('floating')` calls
  same rect/preset constants as `floatingOps.DEFAULT_EDITOR_FRAME` (export constant).

### Files (expected touch)

| File | Change |
| ---- | ------ |
| `src/routes/FloatingDesktopHost.svelte` | **new** |
| `src/routes/FloatingFrame.svelte` | **new** (optional child) |
| `src/routes/+page.svelte` | branch + shortcuts + confirm floating |
| `src/routes/demoState.svelte.ts` | persist `frameOrder` / `frames` |
| `src/routes/CompositorProjectionChooser.svelte` | floating preset rail |
| `src/routes/compositorModes.ts` | enable floating |
| `src/routes/compositor/floatingTypes.ts` | export `DEFAULT_EDITOR_FRAME` if deduping |
| `docs/adr/0005-floating-window-projection.md` | link TRL-12 when impl lands |

### Manual verification (Executor checklist)

1. `+` → select **Floating** → **Editor window** → Continue → one centered window, draggable, focus accent on top edge.
2. Second window: use EmptyPane or duplicate flow — click back window raises it.
3. `mod+w` closes focused window.
4. New desktop → **Empty desktop** → EmptyPane visible; E opens editor frame.
5. Reload page → floating desktop state restores from localStorage.
6. Tiling desktops unchanged.

## Acceptance criteria

```text
test:pnpm check
test:bun src/routes/compositor/floating.smoke.ts
test:bun src/routes/compositor/projection.smoke.ts
test:bun src/routes/compositor/layoutPresets.smoke.ts
```

Behavioral (manual until Playwright added):

- Floating chooser card enabled only when FloatingDesktopHost v0 is merged.
- No `HorizonLayout` mount for `compositorMode === 'floating'`.
- `highlightFocusedPane` dims non-focused floating frames when setting on.
- `prefers-reduced-motion`: no animated shadow on drag (CSS).

**Deferred (document only, not v0 AC):**

- `test:PW_REUSE=1 pnpm test:e2e e2e/floating-desktop.spec.ts` — add when e2e harness exists.
- Frame resize, minimize, graph transport on `/`.

## References

- [ADR-0005](../../adr/0005-floating-window-projection.md)
- [ADR-0004](../../adr/0004-compositor-projections.md)
- Design: [`docs/artifacts/floating-desktop-host_design.md`](../../artifacts/floating-desktop-host_design.md)
- Mock: [`docs/artifacts/floating-desktop-host_mockup.html`](../../artifacts/floating-desktop-host_mockup.html)
- Visual: [`visuals/floating-host.mmd`](./visuals/floating-host.mmd)
