# 22. Decoupled sidebar lens and 3-tier responsive shell

- Status: Accepted
- Date: 2027-01-01
- Deciders: Trent (Turtle Labs)
- Related: [ADR-0013](./0013-entity-projections-and-stage-contract.md), [ADR-0015](./0015-turtleos-apps-ontology-and-projections.md), [ADR-0019](./0019-app-contributions-versioning-conformance.md), [ADR-0021](./0021-sku-split-compositor-and-svelte-qml.md)

## Context

Previously, clicking a lens icon on the shell rail switched both the **main stage** and the **primary sidebar** together. That made cross-lens workflows impossible — for example, opening Library to drag an image into an active Workbench pane immediately hid the Workbench pane.

In addition, as the shell gains left/bottom/right rail placement and rail-anchored sidebar mirroring, narrow viewports (tablet and mobile) need a single explicit layout contract so desktop, tablet, and phone remain projections of the same shell state instead of separate UIs.

## Decision

### 1. Decouple `sidebarLens` from `stageLens`

Every rail lens exposes two projections matching the ADR-0013/0015 projection ladder:

- **Sidebar projection (`sidebarLens`):** compact browse/pick/drag view hosted in the primary sidebar beside the rail.
- **Stage projection (`stageLens`, persisted as `activeLens`):** full working surface hosted in the main stage area.

`StageSnapshot` persists both `activeLens` and `sidebarLens` (`sidebarLens` falls back to `activeLens` for older snapshots without the field).

#### Rail interaction grammar

| Action | Behavior |
| --- | --- |
| **Single-click** a non-Workbench / non-Agent lens | Switches `sidebarLens` to that lens and opens the primary sidebar immediately (0 ms). **The stage stays put** so cross-lens drag-and-drop works directly. Clicking the already-active `sidebarLens` again collapses the primary sidebar after a `240 ms` debounce so a double-click promotes straight to stage without closing first. |
| **Double-click** a rail icon (`<= 320 ms`) **or** click the sidebar header expand button (`btn-sidebar-expand-lens`) | Promotes that lens onto `stageLens`. If the lens is already expanded on `stageLens` (and is not `workbench`), returns `stageLens` to `'workbench'` while keeping `sidebarLens` open. |
| **Single-click `workbench`** | Returns `stageLens` to `'workbench'` and sets `sidebarLens = 'workbench'`. Re-clicking while already active toggles the primary sidebar. |
| **Single-click `agent`** | Expands Turtle Agent to fill the companion area alongside `History` in the primary sidebar (unchanged). While Agent is expanded, clicking another rail icon exits fullscreen Agent and promotes that lens to `stageLens`. |
| **`⌘⌥↑/↓` or `⌘+wheel`** | Steps `stageLens` and syncs `sidebarLens` with it. |

The active `stageLens` icon shows `aria-current="page"` and the active pill border. When a different lens is open only in the sidebar (`sidebarLens !== stageLens && primaryOpen`), its rail icon shows `aria-pressed="true"` with a subtle muted indicator so both states stay legible at a glance.

### 2. Three-tier responsive shell contract

| Surface | Desktop (`>= 1024px`) | Tablet (`640–1023px`, `compactShell`) | Mobile (`< 640px`, `mobileShell`) |
| --- | --- | --- | --- |
| **Icon rail** | Honors `railPosition` (`left` / `bottom` / `right`) | Honors `railPosition` | **Auto-forces `bottom`** (`effectiveRailPosition = mobileShell ? 'bottom' : railPosition`) |
| **Sidebars** | Docked inline, resizable; `mirrorSidebarsWithRail` active when rail is on `right` | **Mutually exclusive overlay drawers** with dismiss scrim (`sidebar-overlay-scrim`) | **Clamped overlay drawers** (one at a time) + scrim; mirroring is a no-op |
| **Sidebar → Stage drag** | Direct drag across gutter | Overlay drawer hides (`opacity-0 pointer-events-none`) while dragging so stage panes remain live drop targets | Same drag auto-hide; tap actions remain primary |
| **Settings dialog** | Two-column (`sidebar + detail`) | Clamped two-column (`bounds - 32px`) | **Single-column drill-down** (`< 600px` dialog width): section list ↔ detail with `← Sections` (`btn-settings-back`) |

## Consequences

- Opening Inbox, Notes, or Library from the rail keeps the live Workbench stage intact, unlocking cross-lens drag-and-drop without adding nested tab bars inside the sidebar.
- Double-clicking any rail icon or clicking the sidebar header expand button gives immediate promotion to full stage and symmetric return to Workbench.
- Mobile and tablet derive from the same `railPosition`, `mirrorSidebarsWithRail`, `stageLens`, and `sidebarLens` state with zero duplicate components.
- `effectiveRailPosition` automatically transitions `mirrorSidebars` via a single effect, so shrinking a desktop window across `640px` and expanding it back preserves sidebar roles cleanly.
