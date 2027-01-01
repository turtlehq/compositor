---
version: alpha
name: dashboard-01 — Dual-Renderer Analytics Workbench (Qt Quick + Web)
description: Design artifact for TRL-463 / TRL-468 (parent epic TRL-455). Ports shadcn-svelte's dashboard-01 block onto svelte-qml's 56 in-tree src/ui components, deriving every surface and chart color from src/theme/colors.js with full keyboard, empty-state, and dual-renderer parity.
source:
  tool: svelte-qml
  mock: lab/sandbox/svelte-qml/docs/artifacts/dashboard-01_mockup.html
  progress: lab/sandbox/svelte-qml/docs/artifacts/dashboard-01-progress.html
  plan: lab/sandbox/svelte-qml/docs/plans/dashboard-01-spike.md
  theme-engine: lab/sandbox/svelte-qml/src/theme/colors.js
colors:
  background: "#0a0a0a"
  foreground: "#fafafa"
  card: "#111111"
  card-foreground: "#fafafa"
  popover: "#090909"
  popover-foreground: "#fafafa"
  primary: "#e5e5e5"
  primary-foreground: "#000000"
  secondary: "#262626"
  secondary-foreground: "#fafafa"
  muted: "#1b1b1b"
  muted-foreground: "#a1a1a1"
  accent: "#171717"
  accent-foreground: "#fafafa"
  destructive: "#ff6467"
  border: "#3f3f3f"
  input: "#3f3f3f"
  ring: "#737373"
  sidebar: "#111111"
  sidebar-foreground: "#fafafa"
  sidebar-accent: "#282828"
  sidebar-border: "#3f3f3f"
  chart-desktop: "#80aee7"
  chart-mobile: "#80bc88"
typography:
  sans:
    fontFamily: "-apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif"
    fontSize: 14px
    fontWeight: 400
    lineHeight: 1.45
  heading:
    fontFamily: "-apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif"
    fontSize: 16px
    fontWeight: 600
    lineHeight: 1.3
  metric:
    fontFamily: "-apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif"
    fontSize: 24px
    fontWeight: 600
    fontVariantNumeric: tabular-nums
  caption:
    fontFamily: "-apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif"
    fontSize: 12px
    fontWeight: 500
    lineHeight: 1.35
rounded:
  sm: 4px
  md: 6px
  lg: 8px
  xl: 12px
  pill: 9999px
spacing:
  xs: 4px
  sm: 8px
  md: 12px
  lg: 16px
  xl: 24px
motion:
  fast: 150ms
  drawer: 300ms
  drawer-exit: 150ms
  curve: "cubic-bezier(0.16, 1, 0.3, 1)"
  reduced: "0ms"
components:
  sidebar-shell:
    backgroundColor: "{colors.sidebar}"
    borderColor: "{colors.sidebar-border}"
    activeBackground: "{colors.sidebar-accent}"
    width: 288px
    collapsedWidth: 48px
    mobileBreakpoint: 720px
  site-header:
    backgroundColor: "{colors.background}"
    borderColor: "{colors.border}"
    height: 56px
  kpi-card:
    backgroundColor: "{colors.card}"
    borderColor: "{colors.border}"
    borderRadius: "{rounded.xl}"
    padding: "{spacing.lg}"
  area-chart:
    desktopStroke: "{colors.chart-desktop}"
    mobileStroke: "{colors.chart-mobile}"
    fillOpacity: 0.2
    height: 220px
    maxTicks: 7
  data-table:
    borderColor: "{colors.border}"
    borderRadius: "{rounded.md}"
    selectedRowFill: "{colors.muted}"
    pageSize: 10
  detail-drawer:
    backgroundColor: "{colors.background}"
    borderColor: "{colors.border}"
    width: 288px
    enterDuration: "{motion.drawer}"
---

# Design: dashboard-01 Dual-Renderer Analytics Workbench

**View:** [dashboard-01_mockup.html](./dashboard-01_mockup.html) · **Progress:** [dashboard-01-progress.html](./dashboard-01-progress.html)  
**Issues:** TRL-463 (spike), TRL-468 (design critique & polish), TRL-467 (`DataTable` prop forwarding) · **Parent:** TRL-455

## Overview

`dashboard-01` is the canonical multi-surface workbench stress test for `svelte-qml`: an inset collapsible sidebar, sticky site header, responsive 4-card KPI grid, interactive dual-series visitor area chart, and 68-row operational data table with status tabs, column visibility, bulk row selection, and an editable right-hand detail drawer. The same Svelte 5 runes source compiles to native Qt Quick (`qml6` V4 engine) and the Web DOM renderer without HTML-only tags or CSS-only hacks.

Sibling artifacts referenced for token discipline and shell layering:
- `docs/artifacts/top_bar_ephemeral_shelf_design.md` + `_mockup.html`
- `docs/artifacts/settings_instrument_panel_design.md` + `_mockup.html`

## Colors

All colors come directly from `lab/sandbox/svelte-qml/src/theme/colors.js` (`buildColors('dark')` in YAML front matter above; `buildColors('light')` in `[data-theme="light"]`). No ad-hoc Tailwind blue/green literals (`#2563eb`, `#16a34a`) appear in the example or chart primitives:

- **Desktop series (`chart-desktop`)** maps to `--color-blue` (`#80aee7` dark / `#0066cc` light).
- **Mobile series (`chart-mobile`)** maps to `--color-green` (`#80bc88` dark / `#008000` light).
- **Surfaces** layer cleanly from `--color-background` (`#0a0a0a`) to `--color-card` / `--color-sidebar` (`#111111`) and `--color-popover` (`#090909`) bordered by `--color-border` (`#3f3f3f`).

## Typography

System UI sans renders body copy (`14px`) and controls (`12px`), while all numeric metrics (`$1,250.00`, `+12.5%`, visitor counts, `Target`/`Limit` cells, tab badges, and bulk selection counts) enforce `tabular-nums` so figures align vertically without horizontal jitter during filtering or theme toggles.

## Layout

- **Outer shell (`Sidebar.Provider` + `Sidebar.Inset`):** `288px` inset sidebar collapsing to `48px` icon rail on desktop (`>= 720px`) or a modal sheet below `720px`.
- **Responsive KPI grid:** `grid-cols-1 md:grid-cols-2 lg:grid-cols-4` (`gap-4`, `lg:gap-6`), exercising single-column mobile, 2×2 tablet, and 4-up desktop breakpoints as the window resizes.
- **Table column allocation:** `Table.Head` and `Table.Cell` enforce `min-w-0 overflow-hidden` with explicit flex/fixed widths (`Header` `flex-[2] min-w-[160px]`, `Section Type` `w-40`, `Status` `w-28`, `Target` `w-16` right-aligned, `Limit` `w-16` right-aligned, `Reviewer` `w-36`, `actions` `w-10` right-aligned) so long `Badge` labels (`Table of contents`) truncate cleanly instead of colliding into adjacent cells.

## Elevation & Depth

- **Base stage:** `bg-background` inside `Sidebar.Inset`, framed by `bg-sidebar`.
- **Floating layers:** `Select.Content`, `DropdownMenu.Content`, `Chart.Tooltip`, `Drawer.Content`, and `Sonner.Toaster` mount into the stage-scoped `<portal>` overlay so QML and Web stacking and coordinates match 1:1.
- **Stable chart height:** `Chart.Tooltip` floats at `absolute top-2 left-3 z-10 pointer-events-none` inside `Chart.Container`, preventing vertical layout shift when hovering or keyboard-stepping across dates.

## Shapes

- KPI and chart cards use `rounded-xl` (`12px`) with `1px` `border-border`.
- Inputs, triggers, buttons, and table frame use `rounded-md` (`6px`).
- Status and delta `Badge` chips use `rounded-full` (`9999px`) with `max-w-full overflow-hidden` + inner `truncate`.

## Components

Every component maps to an existing primitive in `lab/sandbox/svelte-qml/src/ui/*` (no unflagged custom widgets):

| Piece | Example file | `src/ui` / `src/bits` primitives | Notes / primitive updates |
| ----- | ------------ | -------------------------------- | ------------------------- |
| Shell & nav | `examples/dashboard-01/App.svelte`, `app-sidebar.svelte` | `src/ui/sidebar/*`, `src/bits/collapsible/*`, `src/ui/avatar/*`, `src/ui/dropdown-menu/*`, `src/ui/sonner/*` | Shared `activeSection` syncs sidebar selection with `SiteHeader`; document `More` and user menu trigger real actions + toasts |
| Top bar | `examples/dashboard-01/site-header.svelte` | `src/ui/sidebar/Trigger.svelte`, `src/ui/Separator.svelte`, `src/ui/Badge.svelte`, `src/ui/Button.svelte` | Dynamic section title, row count badge, live Light/Dark theme switch, upstream reference toast |
| KPI strip | `examples/dashboard-01/section-cards.svelte` | `src/ui/card/*`, `src/ui/Badge.svelte` | 4 metric cards with accessible delta `aria-label` |
| Visitor chart | `examples/dashboard-01/chart-area-interactive.svelte` | `src/ui/chart/{Container,AreaChart,LineChart,Tooltip}.svelte`, `src/ui/toggle-group/*`, `src/ui/select/*` | Updated `Chart.Container` for theme tokens, `LineChart` for `role="img"`, roving-tabindex keyboard points, and `maxTicks=7` thinning; relies on `Select.Trigger`'s single built-in chevron |
| Operations table | `examples/dashboard-01/data-table.svelte` | `src/ui/data-table/{DataTable.svelte,table.svelte.js}`, `src/ui/table/{Head,Cell}.svelte`, `src/ui/tabs/*`, `src/ui/drawer/*`, `src/ui/Input.svelte`, `src/ui/Label.svelte` | Updated `DataTable` to forward `...rest` (TRL-467) and two-way bind `filter`, `selected`, `page`; added `overflow-hidden` to `Table.Head`/`Cell` |

## Interaction matrix

| Control | Component path | Default | Hover / Focus | Active / Open | Empty / Edge Case | Keyboard |
| ------- | -------------- | ------- | ------------- | ------------- | ----------------- | -------- |
| Sidebar collapse trigger | `site-header.svelte` → `Sidebar.Trigger` | `288px` inset sidebar (`aria-expanded="true"`) | `bg-accent` button + `2px` ring on `:focus-visible` | Collapses to `48px` icon rail (desktop) or modal sheet (`< 720px`) | Tooltips reveal truncated nav labels when collapsed | `Tab` to focus, `Enter` / `Space` toggles |
| Primary & document nav | `app-sidebar.svelte` → `Sidebar.MenuButton` | `Documents` active; `SiteHeader` displays active title | `hover:bg-sidebar-accent` highlight | Sets `isActive`, updates `SiteHeader` title | Long titles truncate with tooltip fallback | `Tab` + `Enter` / `Space` activates |
| Document search input | `app-sidebar.svelte` → `Sidebar.Input` | Empty query, all 3 documents shown | `focus:border-ring` outline | Live-filters `documents` list on input | Zero matches renders `No docs matching "<query>"` | `Search` secondary nav item expands group & focuses input |
| Document `More` menu | `app-sidebar.svelte` → `Sidebar.MenuAction` + `DropdownMenu` | Subtle action button on each doc item | Appears on row hover or keyboard focus | Opens 3-item menu: `Open workspace`, `Filter matching rows`, `Pin to top` | `Pin to top` is idempotent when doc is already first | `Enter` / `Space` opens; `ArrowDown`/`Up` navigates; `Escape` closes |
| User account menu | `app-sidebar.svelte` → `Sidebar.Footer` + `DropdownMenu` | `SL` avatar + `shadcn` / `m@example.com` | `hover:bg-sidebar-accent` | Opens `Profile`, `Settings`, `Log out` menu with toast feedback | Collapsed rail hides text stack and keeps `32px` avatar | `Enter` / `Space` opens; arrow keys + `Escape` |
| Theme switcher | `site-header.svelte` → `dash-theme-toggle` | Reflects active `dark` or `light` scheme | `bg-accent` + focus ring | Calls `setTheme({ scheme })`, recoloring surfaces & chart strokes live | Rapid toggles preserve table filter, drawer, and chart period | `Tab` + `Enter` / `Space` toggles scheme |
| Series toggle group | `chart-area-interactive.svelte` → `ToggleGroup.Root` | Both `Desktop` and `Mobile` pressed | Outline border + focus ring | Toggles individual SVG area/line series | Unselecting both shows `dash-chart-empty` status panel + `Show both series` reset button | `Tab` enters group; `Enter` / `Space` toggles item |
| Period selector | `chart-area-interactive.svelte` → `Select.Root` | `Last 30 days` with single chevron (`w-40`, `size="sm"`) | Border highlight + focus ring | Opens portal listbox (`7d`, `30d`, `90d`) with checkmark on active item | `7d` uses all 7 rows; `90d` samples ~11 points and thins axis ticks to `maxTicks=7` | `Enter`/`Space`/`ArrowDown` opens; arrows select; `Escape` closes |
| Chart data points | `src/ui/chart/LineChart.svelte` → `chart-point-*` | Roving `tabindex="0"` on active point, tooltip hidden | Crosshair band tint (`bg-accent/10`), floating `Chart.Tooltip` top-left | Announces `<date>: Desktop N, Mobile M` via `aria-label` and `role="status"` tooltip | Disabled/omitted when `series.length === 0` or `data.length === 0` | Single `Tab` stop; `ArrowLeft`/`Right`/`Home`/`End` steps points; `Escape` hides tooltip |
| Status tabs | `data-table.svelte` → `Tabs.Root` | `Outline 68` active (`In Process` & `Done` counts live) | Muted pill highlight + focus ring | Filters rows by status, resets `tablePage = 0` and clears `selectedRows` | Counts update immediately after bulk `Mark Done` or row status flip | `Tab` to active tab; `ArrowLeft`/`Right` switches tab |
| Customize columns menu | `data-table.svelte` → `dash-columns` | All 6 data columns checked | Outline hover + focus ring | Toggles column visibility in original column order | Last remaining visible column is `disabled` with toast guard; `Show all columns` appears when `< 6` shown | `Enter`/`Space` opens; arrows + `Enter` toggle; `Escape` closes |
| Section filter & sort | `src/ui/data-table/DataTable.svelte` | Empty filter, unsorted, `Page 1 of 7` | Input ring; column header hover text | Substring filter across visible columns; 3-state sort (`asc` → `desc` → `none`) | Zero matches renders `No sections match your current filter.` row and `Page 1 of 1` | Direct typing in `dt-filter`; `Enter`/`Space` on `dt-sort-*` |
| Row selection & bulk bar | `data-table.svelte` → `dash-bulk-bar` | Unchecked; bulk bar hidden | Row `hover:bg-muted/50`; checkbox focus ring | `data-state="selected"` row fill; reveals `N of M selected` bar with `Mark Done` & `Clear` | `Select all` toggles current page rows; tab switch clears selection | `Space` / `Enter` toggles checkboxes and bulk buttons |
| Row actions & detail drawer | `data-table.svelte` → `row-menu-*` + `Drawer.Root` | `more-vertical` icon button (`aria-label="Actions for <header>"`) | Ghost hover + focus ring | `View details` opens read-only drawer; `Edit targets` opens form drawer (`Target`, `Limit`, `Reviewer`); `Mark Done` flips status inline | Empty input draft preserves existing field value on `Save changes`; `motion-safe:` slides drawer, `motion-reduce:` snaps | Focus trapped in open drawer; `Escape` or `Close`/`Cancel` dismisses and restores focus |

## Accessibility

1. **Focus order:** `Sidebar.Root` (brand → primary nav → collapsible Documents trigger → doc search → doc items + action triggers → secondary nav → footer user menu) → `SiteHeader` (`Sidebar.Trigger` → theme toggle → `GitHub` button) → `ChartAreaInteractive` (`ToggleGroup` Desktop/Mobile → `Select` period → single roving-tabindex chart point stop) → `DashboardTable` (`Tabs.List` → `Customize Columns` → bulk action bar when active → `dt-filter` → `dt-select-all` & sortable headers → page rows `[checkbox, header button, action menu]` → `Previous`/`Next` pagination). Modal `Drawer` traps focus while open.
2. **Labels & live regions:**
   - Icon-only buttons carry explicit labels: `Sidebar.Trigger` (`Toggle sidebar`), document actions (`More actions for <title>`), user trigger (`Account menu for shadcn`), theme button (`Switch to light/dark theme`), row menu (`Actions for <header>`), pagination, and selection checkboxes (`Select all`, `Select row <id>`).
   - `LineChart` exposes `role="img"` with an auto-computed summary `aria-label` (date span + per-series peaks) and per-point `aria-label` buttons; `Chart.Tooltip` uses `role="status"` and `Toaster` uses `role="region" aria-label="Notifications"`.
3. **Reduced motion (`prefers-reduced-motion`):**
   - `src/theme/system.js` binds Qt 6.12 `Application.styleHints.accessibility.motionPreference` to `motion-safe:` / `motion-reduce:` variants in `src/tw.js`; browsers evaluate `@media (prefers-reduced-motion: reduce)` natively.
   - `Drawer.Content` gates slide transitions behind `motion-safe:transition-transform`, snapping open/closed instantaneously when reduced motion is active. Both HTML artifacts (`dashboard-01_mockup.html` and `dashboard-01-progress.html`) disable transitions under `@media (prefers-reduced-motion: reduce)`.

## Do's and Don'ts

- **Do** resolve every chart series color through `Chart.Container` theme tokens (`token: 'blue'`, `token: 'green'`) so QML `ShapePath` and Web SVG stay synchronized across dark, light, and Omarchy system themes.
- **Do** give every `Table.Head` / `Table.Cell` column explicit width or flex weight alongside `min-w-0 overflow-hidden` so pill badges truncate instead of colliding.
- **Don't** place a child `<icon name="chevron-down">` inside `Select.Trigger` — `src/ui/select/Trigger.svelte` already renders the trailing chevron.
- **Don't** wrap `src/ui/{select,dropdown-menu}/Content.svelte` in an outer `*.Portal` — styled `Content` components already include their own portal.

## Open for Architect

Tracked as standalone follow-up issues under `TRL-455` (explicitly out of scope for `TRL-463` / `TRL-468`):
- **TRL-464:** `@container` and `@[width]/name:*` container-query support in `src/tw.js:2310` so card grids respond to `Sidebar.Inset` width in addition to viewport width.
- **TRL-465:** Drag-to-reorder rows and columns (`@dnd-kit` equivalent) in `src/ui/data-table/`.
- **TRL-466:** Y-axis gridlines/ticks and Catmull-Rom / monotone cubic smoothing in `src/ui/chart/LineChart.svelte`.
