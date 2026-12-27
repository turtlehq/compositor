---
version: alpha
name: Floating desktop host (Stage)
description: Interaction + visual design for compositor mode floating — FloatingDesktopHost, chooser extension, empty desktop
source:
  tool: greenfield
  mock: docs/artifacts/floating-desktop-host_mockup.html
colors:
  background: "#25292e"
  surface: "#2f353b"
  surface-raised: "#292f34"
  text: "#e6e9ec"
  text-muted: "#8b949e"
  primary: "#3db8ff"
  border: "#5a6570"
  frame-inactive: "#484f58"
typography:
  body:
    fontFamily: system-ui, -apple-system, Segoe UI, sans-serif
    fontSize: 13px
    fontWeight: 400
    lineHeight: 1.45
  label:
    fontFamily: system-ui
    fontSize: 11px
    fontWeight: 600
    letterSpacing: 0.02em
rounded:
  sm: 3px
  md: 6px
spacing:
  xs: 4px
  sm: 6px
  md: 12px
  lg: 20px
components:
  floatingFrame:
    borderColor: "{colors.border}"
    backgroundColor: "{colors.surface-raised}"
    titleBarHeight: 28px
    toolbarHeight: 28px
    shadow: "0 8px 24px color-mix(in srgb, black 45%, transparent)"
  emptyDesktop:
    backgroundColor: "{colors.background}"
    actionBorder: "{colors.border}"
---

# Design: Floating desktop host (turtleOS Stage)

**Status:** Design complete (handoff to Architect)  
**Parent:** ADR-0005 (no Trellis proposal id yet)  
**Mock:** [floating-desktop-host_mockup.html](./floating-desktop-host_mockup.html)

---

## Overview

Floating desktops show **overlapping windows** on a full-stage canvas beneath the
existing workspace chrome (title bar, workspace strip). Each window is a
**frame**: title strip, optional toolbar, and a content well that hosts the same
surface snippets as tiling tabs (editor, terminal, etc.). v0 is deliberately
smaller than tiling: one surface per frame, drag-to-move, click-to-raise, close
— no in-frame tabs, split, or snap.

Visual posture matches Stage today: dark flush shell, **card-like** frames
(border + light shadow), accent on the **focused** frame’s title top edge
(`--hl-local-accent`). Empty desktops reuse the **EmptyPane** vocabulary
(centered actions, letter shortcuts) without implying a tiling tab exists.

## Colors

| Role | Token / CSS | Usage |
| ---- | ----------- | ----- |
| Desktop well | `--hl-bg` | Full viewport behind all frames |
| Frame body | `--hl-active-bg` / surface-raised | Content well |
| Frame chrome | `--hl-panel`, `--hl-frame` | Title bar, borders |
| Focus accent | `--hl-local-accent` | 2px top edge on focused frame |
| Unfocused | `--hl-pane-inactive-*` mix | Slight dim on non-focused frames (match tiling focus chrome setting) |
| Empty actions | Same as `EmptyPane` | Border `color-mix(frame 60%)`, panel fill |

## Typography

- Frame title: 12–13px regular, single line ellipsis, `var(--hl-fg)` at 90%.
- Toolbar icons: 14px Lucide-style strokes, muted until hover.
- Empty desktop headline: 13px semibold; hints 12px muted.

## Layout

```
┌─ demo-bar (existing) ─────────────────────────────────────┐
├─ workspace strip (existing) ────────────────────────────┤
│  ┌─ .floating-desktop (100% × remaining) ─────────────┐ │
│  │  [Frame B — unfocused, offset]                      │ │
│  │     ┌─ Frame A (focused) ─────────────────────┐    │ │
│  │     │ title │ close                            │    │ │
│  │     │ toolbar (optional, v0: split icons off) │    │ │
│  │     │ surface content                         │    │ │
│  │     └─────────────────────────────────────────┘    │ │
│  │  OR: empty state (no frames) → action grid           │ │
│  └────────────────────────────────────────────────────┘ │
└─ status dock (optional / existing) ─────────────────────┘
```

- Frames positioned with **normalized rect** → `%` + `transform` or `left/top/width/height` on host.
- **8px min margin** from desktop edges when clamping drag (host logic; not stored in graph).
- Resize handles: **8px** edges + **12px** corners (`FloatingPaneFrame.svelte`); static HTML mock shows move-only schematic.

## Elevation & Depth

- Focused frame: `z-index` from `frameOrder`; shadow slightly stronger than unfocused.
- Unfocused: `filter: brightness(var(--hl-pane-inactive-brightness, 0.86))` when `highlightFocusedPane` is on.
- No mission-control overview in v0.

## Shapes

- Frame radius: `var(--hl-radius)` (3px default).
- Title bar: square bottom corners flush with body; top corners rounded with frame.
- Resize hit targets: 8px edges / 12px corners (`FloatingPaneFrame.svelte`).

## Components

| Component | Anatomy | States | Maps to codebase |
| --------- | ------- | ------ | ---------------- |
| `FloatingDesktopHost` | Root `role="application"`; child frames or `EmptyPane` | empty, seeded, dragging | `src/routes/FloatingDesktopHost.svelte` |
| `FloatingPaneFrame` | `role="group"` (`aria-label="{title} window"`); 8 resize handles + embedded `LayoutNode` | default, focused, dimmed, dragging, resizing, host-maximized | `src/routes/FloatingPaneFrame.svelte` |
| Chooser preset rail | Clone tiling “Starting layout” for `FLOATING_PRESET_CATALOG` | visible when Floating card focused | `src/routes/CompositorProjectionChooser.svelte` |
| Empty floating shell | Same actions as `EmptyPane` (Editor, Terminal, Note, **Group**) | `frameOrder.length === 0` | `src/routes/EmptyPane.svelte` (uses `src/routes/ui/*` primitives) |

## Interaction matrix

| User intent | Input | System response | Output / state |
| ----------- | ----- | --------------- | -------------- |
| Create floating desktop | Chooser: Floating + preset + Continue | `applyWorkspaceProjection('floating', preset)` | `compositorMode: 'floating'`, `floatingFrames[]`, `projectionSetupComplete: true` |
| Focus frame | Click frame body/title or `focusin` | Raise z, set `focusedFrameId`, accent top edge | Updated `frameOrder` z-order + `focusedFrameId` |
| Move frame | Drag tab chrome past 4px threshold (primary pointer) | Live px preview; on pointerup write normalized rect | `Frame.rect.x/y` updated |
| Clamp dragged frame | Drag toward desktop edge | Clamp rect within 8px desktop margin (`clampRect`) | Frame stays reachable inside host bounds |
| Resize frame | Drag 8px edge or 12px corner handle | Live preview clamped to `minWidthRatio`/`minHeightRatio` + 8px margin; commit on pointerup | `Frame.rect.x/y/w/h` updated |
| Host maximize / restore | Click window maximize/restore control | Toggle `hostMaximized`; fill desktop (`inset: 8px`) and hide resize handles | `Frame.hostMaximized` toggled |
| Close frame | Close last tab in frame | Remove frame; focus next top frame | `frameOrder` & `focusedFrameId` updated |
| Close last frame | Close final remaining frame | Transition to `EmptyPane`; move focus to empty desktop action region | `frameOrder: []`, `focusedFrameId: null`, empty state focused |
| New window (empty desktop) | EmptyPane “Editor” / shortcut `E` | Open new frame at **editor preset** rect (`x:0.14, y:0.12, w:0.72, h:0.76`) | +1 frame focused |
| New window (has frames) | Status / command palette | Add new frame and raise focus | +1 frame focused |
| Cancel desktop setup | Chooser Cancel / `Esc` | Dismiss chooser; discard pending workspace setup | Returns to previous active workspace |
| Cycle frames | `mod+shift+]` / `mod+shift+[` | Focus next/prev in `frameOrder` (skip minimized) | `focusedFrameId` cycles |
| Close focused frame | `mod+w` (when frame focused) | Close active tab / remove frame; focus next top | Mirrors tab-close muscle memory |
| Keyboard escape | `Esc` on empty or surface | No-op on empty; exits maximized view or delegates to surface | Surface / maximize state updated |

## Accessibility

**Focus order (empty desktop):** chooser (if pending) → empty action region (`EmptyPane`) → first action button.

**Focus order (with frames):** workspace strip → focused `FloatingPaneFrame` (`tabindex="0"`, `role="group"`, `aria-label="{title} window"`; arrow keys move, Shift+arrows resize) → embedded `TabGroup` (`role="tablist"` / active `role="tab"`) → pane controls → `role="tabpanel"` content well. Unfocused frames carry `tabindex="-1"` until focused/cycled. Focus ring is on the frame only when the frame itself is `:focus-visible`.

**Note on mock vs Stage:** [floating-desktop-host_mockup.html](./floating-desktop-host_mockup.html) is a simplified static schematic with a standalone title bar; Stage embeds `LayoutNode`/`TabGroup` directly inside `FloatingPaneFrame.svelte`.

**Roles:** host `application`; each frame `group` + `aria-label="{title} window"`; close `aria-label="Close tab: {title}"`. Projection chooser is `role="dialog"` with `aria-modal="true"`.

**Motion:** respect `prefers-reduced-motion: reduce` — disable drag lift shadow transition; instant z-order change.

**Contrast:** title and icons meet 4.5:1 on `--hl-panel`; focus ring `outline: 2px solid var(--hl-local-accent)`.

## Chooser extension (floating preset rail)

When **Floating** mode card is focused (and enabled), show **Starting desktop** rail —
same layout as tiling `projection-chooser__presets`:

| Preset | Label | Result |
| ------ | ----- | ------ |
| `empty` | Empty desktop | `frameOrder: []`, `projectionSeeded: true` |
| `editor` | Editor window | One frame at `DEFAULT_EDITOR_FRAME` (0.72×0.76) |

- Preset row is a horizontal `listbox`; `Enter` on Continue confirms mode + preset.
- Floating card stays **disabled** in catalog until host v0 AC passes.

## Open for Architect

1. **AC:** `test:floating.smoke` (graph); add manual/`test:floating-host`: drag title bar, click raise, `mod+w` close.
2. **Workspace model (mirror graph):** extend `Workspace` with `frameOrder: string[]`, `focusedFrameId`, `frames: Record<id, { rect, surfaceId, z, minimized? }>`, `projectionSeeded` implied by `projectionSetupComplete`. **No `config.root`** when `compositorMode === 'floating'` (ADR-0005 §1).
3. **Branch in `+page.svelte`:** pending → chooser; `tiling` → HorizonLayout; `floating` → FloatingDesktopHost.
4. **Chooser:** `showPresets` when `focusedId === 'floating'`; bind `FLOATING_PRESET_CATALOG`.
5. **Enable `floating` in `compositorModes.ts`** only when host AC met.
6. **Resize:** v0.1 — 8px edge handles; v0 ships move-only (document in AC).
7. **Minimize:** v0.1 — stub `minimized` on Frame; no matrix row in v0.
8. **Snippet reuse:** `views` map + surface id per frame; tiling split ops no-op when active workspace is floating.
9. **Shortcuts:** register `mod+shift+]` / `[` and `mod+w` in action catalog scoped to floating host.

## Do's and Don'ts

**Do**

- Reuse `--hl-*` tokens and TabGroup-close / toolbar sizing.
- Keep host route-local (ADR-0005).
- Mirror graph `projectFloatingDesktop` shape in Stage state.

**Don't**

- Mount a root tiling `HorizonLayout` for floating desktops (each floating window embeds `LayoutNode` inside `FloatingPaneFrame`).
- Break drag vs tab-click ergonomics (use a pointer-move threshold before capturing drag).
- Hardcode generic `aria-label` strings on floating windows.

## Design research

- ADR-0004, ADR-0005; `CompositorProjectionChooser.svelte`, `EmptyPane.svelte`, `TabGroup.svelte`, `horizon-layout.css`.
- Subagent: design-research pass (94870a7f-c939-4f55-b6a3-1dbd3df18a53).

## Design critique

| ID | Severity | Resolution |
| -- | -------- | ---------- |
| C1 | major | Editor geometry fixed to 0.72×0.76 in interaction matrix |
| C2 | major | Chooser preset rail section + mock legend / HTML note |
| C3 | major | Workspace mirror uses `frameOrder` + per-frame map; no `config.root` |
| C4 | major | `mod+shift+]` / `[` for frame cycle |
| C5 | major | `mod+w` close on focused frame |
| C6 | major | Mock adds `--hl-*` aliases matching `horizon-layout.css` |
| C7–C13 | minor | Resize/minimize v0.1; Group on empty; a11y rings in impl AC |

## Design verification

- refs: `docs/artifacts/floating-desktop-host_design.md`, `docs/artifacts/floating-desktop-host_mockup.html`, `src/lib/horizon-layout.css`, `src/routes/FloatingPaneFrame.svelte` (read & synced)
- interaction matrix: 14 rows, 0 empty cells
- a11y: focus order, `:focus-visible` rings, window `aria-label`, and `prefers-reduced-motion` verified
- token parity: YAML ↔ mock `:root` ↔ `horizon-layout.css` verified
- design.md lint: N/A (optional `npx @google/design.md lint` not run)
- design critique: 2 rounds, 0 blockers remaining
