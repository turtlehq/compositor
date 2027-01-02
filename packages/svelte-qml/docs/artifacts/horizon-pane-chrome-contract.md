---
version: 0.3
name: Horizon pane chrome contract (toolbars + sidebars + bottom slot + icon rail + presence motion)
description: App-owned per-view toolbar row, left/right sidebar cards, optional bottom slot, and optional icon rail rendered by Stage and GroupContent beside each pane's content, with app-rendered content, per-pane descriptors, stage commands (v0.2), and floating document rules (v0.3).
---

# Horizon pane chrome contract

Horizon Stage and nested `GroupContent` reserve and render **pane chrome** for
views: an optional toolbar row under the tab strip and optional left/right
sidebar cards beside the content well. The app supplies descriptors; Stage owns
layout, state keys, and motion. Nothing in `svelte-qml` hard-codes app views.

## App props

Pass these to `<Stage>` (the same props recurse into nested `GroupContent`):

| Prop | Shape | Meaning |
| --- | --- | --- |
| `viewToolbars` | `{ [viewId]: ToolbarDescriptor }` | Toolbar row descriptors. Views not listed get no toolbar. |
| `viewSidebars` | `{ [viewId]: { left?: SidebarDescriptor, right?: SidebarDescriptor } }` | Per-pane sidebar descriptors. Views/sides not listed get no toggle and no card. |
| `tabBarHeight` | number, default `HORIZON_METRICS.tabBarHeight` (24) | Tab strip height. `0` hides the tab strip and reclaims its height. |
| `toolbarHeight` | number, default `HORIZON_METRICS.toolbarHeight` (28) | Chrome row height. `0` hides toolbars and reclaims the height. |
| `onToolbarAction` | `(viewId, actionId) => void` | Toolbar control click. A control marked `disabled: true` is dimmed and does not fire. |
| `onToolbarNavigate` | `(viewId, value) => void` | Toolbar field committed with Enter. The field is a plain editable input; the app resolves `value` to navigation. |
| `onSidebarToggle` | `(viewId, side, open, paneId) => void` | Sidebar open state changed. |
| `onSidebarAction` | `(viewId, side, itemId) => void` | Sidebar item click. |
| `onRequestClosePane` | `(tabIds, apply) => void` | Optional deferred close hook. Stage and GroupContent route header/menu pane close through it; the app calls `apply()` immediately for single-tab panes and confirms when `tabIds.length > 1`. Without it, close runs directly. |

Schema (see `examples/horizon/toolbars.js` for helpers):

```js
// ToolbarDescriptor
{
  label: "Browser toolbar",
  controls: [             // optional row buttons
    { id: "back", icon: "arrow-left", label: "Back", disabled: false }
  ],
  field: {                // optional editable text field
    icon: "globe",
    text: "https://example.com/",
    ariaLabel: "Address"  // optional; defaults to "Address"
  },
  status: "optional trailing text"
}

// SidebarDescriptor
{
  label: "Explorer",
  icon: "panel-left",     // lucide icon name
  width: 176,             // preferred card width, clamped to 45% of the content well
  defaultOpen: false,     // default false when omitted
  items: [                // optional; rendered as rows with onSidebarAction
    { id: "files", label: "Files", icon: "file", active: true }
  ]
}
```

## v0.2: app content, per-pane descriptors, and stage commands

The v0.1 descriptor API stays valid. v0.2 extends it so an app can put real
content in a sidebar (a file tree, an outline, page info), vary chrome per pane
and entity, and route chrome state through the stage contract so the agent and
undo see the same state as the pointer.

### Ownership

| Concern | Owner | Rule |
| --- | --- | --- |
| Toolbar row, sidebar card frame, header, toggle buttons | Stage | Placement, tokens, presence motion, clipping, focus ring |
| Toolbar items and sidebar content | App | Declarative items plus a content renderer keyed by id |
| Open state, width, active sidebar item | Stage snapshot | Per pane, view, and side; mutated only through commands |
| App action side effects | App | Host emits the command; the app decides what it does and whether it is undoable |
| Menus, popovers, mention popup | Root overlay host | Same layer and keyboard arbitration as the rest of the stage |

### Per-pane descriptor

Add an optional `paneChrome` resolver prop to `<Stage>` and `GroupContent`:

```js
paneChrome?: (ctx) => {
  toolbar?: ToolbarDescriptor | null
  left?: SidebarDescriptor | null
  right?: SidebarDescriptor | null
}
```

`ctx = { paneId, viewId, entityRef, snapshot, side }`. `viewToolbars` and
`viewSidebars` remain the default lookup when `paneChrome` is absent. A resolver
is called for the active tab only; switching tabs or changing the entity
recomputes chrome for that pane. Two panes showing the same view can therefore
show different toolbar items or sidebars. Descriptors are app-local and are not
serialized into the snapshot.

### App-rendered sidebar content

A sidebar descriptor can carry a `content` key instead of `items`:

```js
// SidebarDescriptor (v0.2 additions)
{
  label: "Explorer",
  icon: "panel-left",
  width: 176,
  defaultOpen: true,
  content: { key: "file-tree", props: { root: "turtle://workspace/main" } },
  items: undefined,        // convenience list still supported
  resizable: true,         // optional; host owns the drag handle
  actions: [               // optional header menu actions
    { id: "refresh", icon: "refresh-cw", label: "Refresh" }
  ]
}
```

The app registers renderers through `chromeSlots = { [key]: Renderer }`. In Qt
the renderer is a QML `Component` mounted in a `Loader`; on web it is a Svelte
component or snippet. The host passes `{ paneId, viewId, side, entityRef,
props, activeItemId, onAction }` and owns the card header, icon, title, width
clamp, presence motion, and scroll container. The renderer owns the body and
emits named actions; it does not draw its own frame or toggle. A sidebar with
`items` keeps the v0.1 list rendering. A sidebar with neither `items` nor
`content` is invalid and is ignored.

Toolbar items are extended additively. Existing `controls`, `field`, and
`status` keep their shape. New item kinds:

```js
{ kind: "button", id, icon, label, disabled?, permission?: "free" | "confirm" }
{ kind: "toggle", id, icon, label, pressed, permission? }
{ kind: "menu", id, icon, label, items: [{ id, label, icon?, disabled? }] }
{ kind: "separator" }
{ kind: "slot", key }        // app renderer from chromeSlots
```

Toolbar controls that are not `button` default to `button`. `permission` is
the agent policy for that action: `free` commands may be invoked without
confirmation, `confirm` commands require the same visible confirmation as a
style or shortcut change. Pointer clicks remain direct. Menus and popovers open
through the root overlay host.

### Snapshot and commands

`StageSnapshot` gains a chrome block per pane:

```js
chrome: {
  toolbar: { present: boolean },
  left:  { open: boolean, width: number, activeItemId: string | null },
  right: { open: boolean, width: number, activeItemId: string | null }
}
```

The state is keyed by `paneId`, `viewId`, and side, matching the v0.1 open
keys. Opening a second pane on the same view starts from `defaultOpen`; the
first pane's state does not leak.

Chrome mutations are `StageCommands`:

| Command | Coalescing | Undo |
| --- | --- | --- |
| `chrome.toggleSidebar({ paneId, side, open? })` | none | one entry per toggle |
| `chrome.resizeSidebar({ paneId, side, width })` | one entry per drag, like pane resize | yes |
| `chrome.setSidebarItem({ paneId, side, itemId })` | none | yes |
| `chrome.invokeToolbarAction({ paneId, viewId, actionId, origin, payload? })` | none | app-defined |
| `chrome.navigate({ paneId, viewId, value })` | none | app-defined |

`origin` is `user` or `agent` (plus an agent id). The host validates that the
action exists in the current descriptor before emitting. The app handles the
command and owns its effect; the host records the undo entry when the effect
mutates stage state. Sidebar content that mutates domain state (renaming a file
in the tree, for example) uses the app's own undo, not the stage undo stack.

Agent calls go through the same commands and permission gate. Reading chrome
state from `StageSnapshot` is free. Toggling sidebars, selecting sidebar items,
and invoking `free` toolbar actions are allowed; `confirm` actions and layout
rewrites require confirmation.

### Focus, keyboard, and overlays

- The toolbar field and toolbar buttons sit in the pane's focus order before
  the content well. The toolbar owns the field's draft, Enter, and Escape
  behavior; the app owns what navigation means.
- Sidebar content receives focus inside the card; Escape returns focus to the
  toggle or the content well. A renderer must not steal arrow keys from a pane
  shortcut unless focus is inside it.
- Toolbar menus, sidebar header menus, and mention popups all mount in the root
  overlay host so they escape pane and sidebar clipping. The popup gets
  arrows/Enter/Escape before pane shortcuts.
- A resizable sidebar exposes a `separator` handle with `aria-valuenow` and
  arrow-key resizing, matching pane resizers.

### Web parity and migration

The existing `viewToolbars`/`viewSidebars` props and `onToolbarAction`,
`onToolbarNavigate`, `onSidebarToggle`, and `onSidebarAction` callbacks keep
working as sugar over `paneChrome` and the chrome commands. Both targets
implement `chromeSlots` with their native renderer (QML `Component` / web
Svelte component) and share the same descriptor lookup, state keys, snapshot
shape, and command names. The existing pane chrome tests remain the regression
floor; new parity tests cover a file-tree sidebar renderer, per-pane descriptor
divergence, toggle/resize undo, and an agent toggle arriving in the same undo
stack.

## v0.3: bottom slot, icon rail, and floating documents

### Bottom slot

Add an optional `bottom` descriptor to `paneChrome(ctx)` (and a `viewBottoms`
map keyed by `viewId` as sugar, mirroring `viewToolbars`):

```js
bottom?: {
  label: "Timeline",
  icon: "history",
  height: 180,
  defaultOpen: false,
  align: "justify" | "center" | "left" | "right", // default justify
  maxWidth: 560,          // used by center / left / right
  content: { key: "timeline", props: { entityRef } },
  items: [{ id: "timeline", label: "Timeline" }, { id: "problems", label: "Problems" }],
  resizable: true,
  actions: [{ id: "clear", icon: "trash-2", label: "Clear" }]
}
```

- The bottom card sits inside the content column under the view well, between
  the sidebars. Sidebars keep full height; the bottom card never sits under
  them.
- `align` controls horizontal placement inside the content column: `justify`
  fills the column, `center` centers a `maxWidth` card, `left` and `right`
  anchor it. Width is clamped to the column; height is clamped to leave a
  minimum content well height. Below the pane threshold the slot auto-collapses
  visually while keeping its open intent in state.
- The toggle button trails the toolbar row before the right sidebar toggle and
  reflects `aria-pressed`. The header carries the label, optional item tabs,
  header actions, and a collapse button. The app renders the body through
  `chromeSlots` or the v0.1 `items` list.
- State lives at `StageSnapshot.chrome.bottom = { open, height, activeItemId }`.
  Commands: `chrome.toggleBottom`, `chrome.resizeBottom` (coalesced per drag),
  `chrome.setBottomItem`, and `chrome.invokeBottomAction` (with `origin` and
  permission policy like toolbar actions).

### Icon rail

An optional narrow rail gives an app a VS Code style activity strip beside a
sidebar without giving the host app semantics:

```js
rail?: {
  side: "left" | "right",  // default left
  width: 36,
  items: [
    { id: "files", icon: "files", label: "Explorer", target: "left", content: { key: "file-tree" } },
    { id: "search", icon: "search", label: "Search", target: "left", content: { key: "search" } },
    { id: "settings", icon: "settings", label: "Settings", target: "right", group: "bottom" }
  ]
}
```

- Stage renders the rail strip, icon buttons, active state, focus ring, and
  tooltip. The app supplies items and content keys.
- Selecting an item sets `chrome.rail.activeItemId`, opens its `target` side,
  and renders that item's `content` in the side card. Selecting the already
  active item toggles its side. `group: "bottom"` pins the item to the bottom
  of the rail.
- State lives at `StageSnapshot.chrome.rail = { activeItemId }`. Command:
  `chrome.selectRailItem({ paneId, itemId, origin })`, undoable like sidebar
  toggles. Without a rail, sidebars use their own descriptor content as in
  v0.2.

### Floating documents

Floating documents are not a pane chrome slot. They are the `window`
projection from ADR-0013 (and the floating projection from ADR-0005): an
entity floated over the workspace or canvas.

- The host owns the floating frame, z-order, drag and resize, focus, close, and
  the overlay layer so the document escapes pane clipping. The app supplies
  the document view and, if wanted, the same pane chrome descriptors inside the
  floating frame (toolbar, sidebars, bottom, rail). A Figma-like canvas is a
  workspace projection that hosts several floating document windows.
- Floating tool palettes and property inspectors (Figma's right panel, a color
  picker, a context menu) are overlay panels, not pane chrome slots. They mount
  in the root overlay host and may anchor to a selection or toolbar control.
- State lives at `StageSnapshot.floating = [{ id, entityRef, rect, z, focused,
  chrome? }]`. Commands: `window.float`, `window.move`, `window.resize`
  (coalesced), `window.focus`, `window.close`. All are undoable and available to
  the agent through the same permission gate. The persistent pin overlay is the
  existing docked variant of the same window state.

## Layout rules

- The toolbar row sits under the tab strip at `panePadding`, height
  `toolbarHeight`, width `pane.w - 2 * (borderWidth + panePadding)`. A view with
  only sidebars still keeps this row so its sidebar toggles have a home; the
  row shows toggles and an empty flexible spacer (no toolbar field).
- The toolbar row uses `--hl-toolbar-bg` (flat) / `HL_GLASS.toolbarBg` (glass),
  the midpoint between the `L0` body and the `L2` pane card, and a matching
  hairline border (`--hl-frame`/35 / `HL_GLASS.borderSubtle`); the field itself
  is transparent and borderless.
- The field is editable: `field.text` seeds a local `draft` that resyncs while
  unfocused. Clicking focuses the `TextInput` (`activeFocusOnPress`), typing
  edits the draft, Enter calls `onToolbarNavigate(viewId, draft)` (trimmed,
  non-empty), and Escape reverts to descriptor text and blurs. Blur also drops
  an uncommitted draft. The field has no autocomplete/IME or selection-on-focus
  behavior.
- Content wells (`pane-well-*` / `group-pane-well-*`) draw a hairline border and
  `HORIZON_METRICS.radius` (4 px) rounded corners over the reported
  `contentRectForPane` rect. That rect already includes the
  `borderWidth + panePadding` inset, so the well is positioned at
  `well.x - pane.x` / `well.y - pane.y` with no extra border offset. In
  Ladybird's native page host, `PageHost::set_rounded_content(true)` insets the
  page layer by 1 px and masks it to a 3 px radius (combined with occluder
  cutouts) so the Svelte ring stays visible.
- **Single-pane outline:** when `solved.paneList.length <= 1`, the top-level
  pane face border becomes `border-transparent` and the `pane-rim-*` lit rim is
  not rendered, so a lone pane has no window outline around it. The border
  width stays in place (preserving the 1 px offsets) and the shake danger
  border still wins; splitting restores the normal outline and rim. Nested
  `GroupContent` face borders are not affected.
- **Ungrouped pane flush chrome:** when `!isPaneGrouped(pane.config)`, pane
  chrome metrics zero `panePadding`, `borderWidth`, `headerGap`, and sidebar
  `gap` through `paneChromeMetrics`, so `contentRectForPane` reports the full
  pane rect. Stage, GroupContent, and WorkspaceSnapshot drop the pane card's
  radius, border, and background, the well backdrop renders with no border or
  fill, and the tab bar stays hidden. View toolbars and sidebars, when present,
  sit flush at the pane edge.
- **Per-tab favicons:** `<Stage>`/`GroupContent` accept
  `viewFavicons = { [viewId]: dataUrl }`. When present, the tab renders
  `<image objectName="tab-favicon-<tabId>" src={favicon}>` (nested group:
  `group-tab-favicon-<tabId>`), 12 × 12 px, `object-contain`, in place of the
  view-type `<icon>`. A missing or empty entry keeps the `<icon>` fallback.
  Ladybird supplies the entries from `HorizonBridge` state as
  `data:image/png;base64,…` values (32 px PNGs from `Tab::tab_icon()`), omitted
  when a tab has no icon.
- **Host titlebar strip:** Stage owns no native window controls, drag regions, or
  titlebar. A host that hides its native tab strip and toolbar can wrap `<Stage>`
  in an app-owned strip (Ladybird's `HorizonStage.svelte` uses
  `horizon-titlebar`) to reserve space for native traffic lights, then add the
  strip height to Stage-reported content and occluder rects before applying
  them. Drag, double-click zoom, and window context menu are host-to-native
  calls; Stage only receives workspace context-menu events to forward.
- Left toggle(s) lead the toolbar row; right toggle(s) trail it. `aria-pressed`
  reflects open state and the icon switches to `--hl-accent` when open.
- Sidebar cards live **inside the content well**, beside the content, not over
  it. Open sidebars shrink the content rect; each card keeps a `gap` (6 px)
  from the content and from the well edge. The card matches the content's top
  and height.
- Widths clamp to 45% of the base well. On very narrow wells the right card is
  trimmed first, then the left, so content stays positive.
- `sidebarLayout(well, { left, right }, gap)` returns `{ leftRect, rightRect,
  content }`; `contentRectForPane` receives the toolbar-adjusted content rect
  first, then sidebars are carved out.
- Cards are glass (`HL_GLASS.layer3Dim`, subtle border) or flat (`--hl-well-dim`,
  `--hl-frame`) matching the view material. They keep the 10 px card radius
  family and hairline border.
- An open state key is `paneId:viewId:side` with a scope prefix:
  `root:` for top-level panes, `group:<groupId>:` for panes inside a nested
  group. Keys are per pane, view, and side; opening Explorer on one pane does
  not open it on another. `defaultOpen` applies until the user toggles.
- Nested group panes use `group-toolbar-*`, `group-sidebar-*`, and
  `group-pane-well-*` names; top-level panes use `pane-toolbar-*`,
  `pane-sidebar-*`, and `pane-well-*`.

## Presence motion

Toolbar mount/unmount (switching to/from a view with chrome, toggling chrome in
settings, or a sidebar-only view) animates rather than snapping:

- Height eases from 0 to `toolbarHeight` on mount and back to 0 on unmount over
  `tabGeometryMs` (default 170 ms) using `tabCurve` (default `snappy`).
- The toolbar row also fades in/out and translates up to 4 px while animating.
- The content well's top follows the animated height, so content glides with the
  row; the resting layout matches `contentRectForPane` exactly.
- Closing keeps the last descriptor mounted until the height reaches 0, so the
  row does not blink empty mid-exit.
- Opening or closing a pane sidebar animates its card width, its gap, and its
  opacity over `tabGeometryMs` with `tabCurve`, and the content well narrows or
  widens on the same frame-by-frame envelope. Width clamping (45% of the base
  well) still applies at each frame. The card mounts at progress 0 and is
  removed once progress reaches 0 on close. Nested group panes animate the same
  way and report their per-frame card geometry upward so leaf view hosts stay
  aligned inside the shrinking content well.
- Showing or hiding the pane tab strip (Settings → Tabs, `tabBarHeight` 0↔24)
  animates each pane's tab-bar height over `tabGeometryMs` with `tabCurve`:
  tab controls, overflow buttons, and add/menu/close buttons scale with the
  animated height; the toolbar row and pane-menu anchor follow the animated
  height; and the content well glides until the strip unmounts below 0.5 px,
  fully reclaiming its space. Nested `GroupContent` panes animate identically.
- Reduced motion or `motionTier !== 'full'` snaps presence; `tabGeometryMs = 0`
  also snaps.

## Pane close confirmation

`ConfirmDialog.svelte` is the app-level confirmation surface for closing a pane
with multiple tabs. It uses `AlertDialog` bits (role `alertdialog`, focus taken
on open, Escape cancels, outside presses ignored) over a frosted `GlassPlate`
matching Settings. App owns the pending close:

- `tabIds.length <= 1` closes immediately with no dialog.
- `tabIds.length > 1` sets a pending `{ count, apply }` and shows
  `Close N tabs in this pane?` with description
  `All tabs in this pane will be removed from the workspace.`, Cancel, and a
  destructive `Close N tabs` action.
- Every close path routes through it: Stage header `pane-close-*`, Stage tab-bar
  context menu `ctx-close-pane`, nested `GroupContent` header
  `group-close-pane-*` and `group-menu-close`, and the pin overlay
  `ctx-pin-close-pane`. Cancel/Escape clears the pending close without mutating
  the workspace or capturing an undo snapshot.
- Hooks: `confirm-close-catcher`, `confirm-close-dialog`,
  `confirm-close-title`, `confirm-close-description`, `confirm-close-cancel`,
  `confirm-close-action`.

## Web parity

`renderer-web.js` applies `style:` declarations individually so `x/y/width/height`
geometry is not overwritten by `style:opacity` on the same box. Both Qt and the
browser pass the pane sidebar/toolbar tests: QML
`test_paneSidebarsRenderBesideContentWithGap` and Playwright
`pane-level app sidebars toggle from the toolbar and sit beside content with a gap`
plus `pane toolbars animate presence when hiding and showing from settings`.
Sidebar presence also has QML coverage in
`test_nestedGroupPaneSidebarsAnimateAndResizeNestedContent`. Tab-bar/presence
and confirmation parity are covered by Playwright
`pane tab bars animate presence when hiding and showing from settings on the web target`
and `multi-tab pane close asks for confirmation on the web target`, plus QML
`test_multiTabPaneCloseAsksForConfirmation`,
`test_nestedGroupCloseAsksForConfirmation`,
`test_pinOverlayClosePaneAsksForConfirmation`, and
`test_hideTabBarAndToolbarReclaimSpace`. Editable toolbar field focus/edit/Escape
revert, toolbar active-tab background, well border/radius, single-pane outline
hiding, and per-tab favicon fallback have QML coverage in
`test_zyWindowToolbarUnderTabs`,
`test_barsShare24pxHeightAndActiveBorderMatchesWell`,
`test_singlePaneHidesOutlineUntilSplit`, and
`test_tabFaviconsRenderWhenPresentAndFallBackToIcon`.
