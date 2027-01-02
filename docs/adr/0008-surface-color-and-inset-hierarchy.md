# 8. Surface color and inset layer hierarchy

- Status: Accepted
- Date: 2026-12-26
- Deciders: Trent (Turtle Labs)
- Related: `src/lib/horizon-layout.css`, `src/routes/+page.svelte`, `src/routes/WorkspaceBar.svelte`, `src/routes/FloatingPaneFrame.svelte`, `.cursor/rules/color-and-layer-hierarchy.mdc`

## Context

As the Stage shell and compositor moved from flush border-collapsed splits to rounded card tabs, outer pane cards, and a framed workspace card on a black base layer, surface colors, border alphas, radii, and gutters were expressed via repeated inline `color-mix(...)` rules. Without a named ladder, hosts drift toward:

- Hardcoded hex colors (`#000000`) bypassing light/theme presets.
- Uneven gutters or double borders where chrome meets panes or floating windows.
- Ambiguous contrast between passive containers, interactive chrome, and active focus.
- Mismatched icon sizing and button styling across statusbar vs tab bar.

## Decision

### 1. Four-layer elevation ladder (`L0`–`L3`)

Every visible container belongs to exactly one layer token in `src/lib/horizon-layout.css`:

| Layer | Role / Elements | Surface token | Border token | Radius token |
| ----- | --------------- | ------------- | ------------ | ------------ |
| **L0** | Viewport base layer / top statusbar well | `--hl-layer-0` (`#000000` dark; cool tinted canvas light) | none | `0` |
| **L1** | Workspace card (`.demo-layout`), shell sidebars, `.horizon-layout` root | `--hl-layer-1` | `--hl-border-layer-1` | `--hl-radius-layer-1` (`max(--hl-radius + 5px, 8px)`) |
| **L2** | Per-pane outer card (`.horizon-layout-tabgroup` wrapping tab row + body) | `--hl-layer-2` | `--hl-border-layer-2` (`--hl-frame` when focused) | `--hl-radius-layer-2` (`--hl-radius + 3px`) |
| **L3-muted** | Inactive tab cards, `+` button, overflow counters, ellipsis pane-actions pill | `--hl-layer-3-muted` (hover: `--hl-layer-3-hover`) | `--hl-border-subtle` (hover: `--hl-border-hover`) | `--hl-radius` |
| **L3** | Active tab card and pane content card (`.horizon-layout-tabgroup__content`) | `--hl-layer-3` | `--hl-frame` (focused tab tints toward accent) | `--hl-radius` |

### 2. Color and accent discipline

- **Monotonic luminance climb:** in dark mode, surfaces strictly step lighter inward (`L0 < L1 < L2 < L3-muted < L3`). Nested `.group-pane` layouts stay transparent inside the parent `L2` card by default (see §6).
- **Accent is semantic, never decorative:** `--hl-local-accent` and `--hl-theme-accent` are reserved for focused pane/tab indicators, keyboard `:focus-visible` rings, active resize handles (hover/drag/focus), drop hints, and open menu triggers. Semantic tones (`success`, `warning`, `danger`) stay scoped to tab status indicators/badges.
- **Unfocused pane dimming:** under `data-pane-focus-chrome="true"`, unfocused panes mute border opacity, active-tab title luminance, and `.horizon-layout-tabgroup__body` brightness (`--hl-layer-3` tracks dimmed `--hl-active-bg`).
- **No raw hex in components:** component CSS consumes `--hl-layer-*`, `--hl-border-*`, `--hl-fg`, `--hl-muted`, and `--hl-frame` (with fallback values only if necessary for standalone rendering).

### 3. Uniform gap law

- Every structural gutter uses `var(--hl-pad)` (`--hl-pane-gap`) — achieved cleanly via symmetric half-gaps (`--hl-pane-half-gap`) between adjacent siblings:
  - Viewport perimeter around the statusbar (`padding: var(--hl-pad)` on `.demo-bar`).
  - Shell padding and sidebar-to-workspace gap (`.demo-shell`).
  - Horizontal and vertical gutters between split panes (`margin: var(--hl-pane-half-gap)` on `.horizon-layout-tabgroup`, `padding: var(--hl-pane-half-gap)` on `.horizon-layout`).
  - Internal pane padding and tab-row-to-content-card gap (`padding` + `gap: var(--hl-pane-gap)` on `.horizon-layout-tabgroup`).
- **No resting divider lines in gutters:** split resizer handles stay invisible (`opacity: 0`) at rest and reveal only on hover, drag, or `:focus-visible`.

### 4. Concentric radius law

Nested rounded rectangles step outward by layer:

- `R_L3` = `var(--hl-radius)`
- `R_L2` = `calc(var(--hl-radius) + 3px)`
- `R_L1` = `max(calc(var(--hl-radius) + 5px), 8px)`

### 5. Icon and chrome parity

Action icons in the top statusbar and pane tab bars share a single baseline: `12px` size, `strokeWidth={2}`, muted color at rest transitioning to `--hl-fg` on hover, and `--hl-radius` hover plates.

### 6. Nested layouts and floating windows

- **Nested groups (`.group-pane`):** `.horizon-layout-tabgroup__content:has(.group-pane)` strips its `L3` border and background, and `.group-pane > .horizon-layout` strips outer root padding so there is no extra outer gap inside the parent `Group` `L2` card. Each child pane (single or split) retains its own `L2` card border, padding, and radius (unsplit sets `margin: 0`; split aligns flush at the perimeter via a negative half-gap offset while keeping `var(--hl-pad)` between siblings). `data-hl-inset-hierarchy="true"` remains the opt-in inset override.
- **Floating windows (`FloatingPaneFrame`):** the window frame acts as the outer `L2` card; a direct single-root `> .horizon-layout-tabgroup` strips its redundant margin, border, and radius so borders never double up. Internal splits keep their per-pane `L2` cards.

## Consequences

- Light mode, dark presets, and custom theme injection automatically propagate through the entire `L0–L3` ladder without editing component CSS.
- Statusbar, workspace, sidebars, and panes align on one geometric grid (`--hl-pad`) and concentric radius scale.
- Future projections (canvas, scroll-tiling, filegraph) and design artifacts must reference these tokens rather than inventing parallel palettes.

## Addenda

### 2026-12-26: Status bar as the shell tab row

The demo shell now wraps the status bar, sidebars, and workspace in one `L1` card (`.demo-frame`) inset from the `L0` viewport by `--hl-pad`. The status bar is that card's tab row. Workspace tabs stay a tab list. Search, settings, sidebar toggles, and the clock use the same mini-card chrome as pane tab-bar actions. Sidebars step to `L2` so they sit inside the shell card beside pane cards. `.demo-layout` no longer draws its own `L1` border.

### 2026-12-27: Toggleable brand Inset Hierarchy flag (`data-hl-inset-layers="true"`)

Added `settings.brandInsetLayers` (default `true`, **Settings → Theme**) reflecting `data-hl-inset-layers="true"` on `.demo-root`. Uses **back:darker → front:lighter** luminance (`L0 < L1 < L2 < L3-muted < L3`, via `--hl-inset-l3`), exact concentric radii (`--hl-radius-layer-2 = --hl-radius + --hl-pad`, `--hl-radius-layer-1 = --hl-radius + 2 * --hl-pad`), softened borders, and no static `box-shadow` on tabs or sidebars (shadows reserved for passing overlays). Toggling the flag off cleanly restores the default `#000000`-base ladder with stronger borders and tab shadows.

### 2026-12-27: Root Pane (`L0`) fractal rule & tab-bar gap parity

The base layer (`L0`, `.demo-root` / `.demo-frame`) is always the darkest on-theme surface in the active palette (or an ambient mesh / custom image backdrop) with no rounded corners and no border, acting as the fractal root pane that carries root-level chrome (status bar in an OS, nav in a website, sidebar in a dashboard) and directly wraps child cards (sidebars + panes). Top-level `.horizon-layout` becomes transparent inside `.demo-layout` so `L0` flows continuously behind panes. `.demo-shell` uses `gap: 0` so sidebar-to-pane gutters match pane-to-pane gutters (`var(--hl-pad)`). In pane tab bars, `gap: var(--hl-tab-gap)` and negative half-gap `margin-inline` on `.horizon-layout-tabgroup__tab-bar-drag` guarantee uniform `var(--hl-tab-gap)` spacing between `[ tabs ]`, `[ + ]`, and `[ ... ]` on overflow. Reflected in `~/turtle/company/brand/system/NOTES.md`.

### 2026-12-27: Solid vs Frosted Glass modes, lighter active tab, overlaid overflow counters, and vertical launcher

- **Surface material (`settings.surfaceMaterial` → `data-hl-material="solid"|"glass"`):** Solid mode steps opaque on-theme layers (`--hl-layer-0: color-mix(var(--hl-panel) 28%, black)`). Frosted glass mode uses translucent alpha-stacking layers (`--hl-layer-1..3`, `--hl-tab-active-bg`) with live-tunable `backdrop-filter: blur(--hl-glass-blur) saturate(--hl-glass-saturate) contrast(--hl-glass-contrast)` over any `L0` theme darkest fill, ambient gradient preset (`aurora`, `ember`, `dusk`), or custom wallpaper image URL (`settings.baseImageUrl`).
- **Lighter active tab (`--hl-tab-active-bg`):** Active tabs step lighter than the `L3` pane content card across solid, inset-layers, light, and glass modes.
- **Overlaid overflow counters:** `< N` and `N >` render `position: absolute` inside `.horizon-layout-tabgroup__tabs-viewport` directly over the scrolling tabs (zero tab-row shift on enter/exit) with eased `mask-image` fades and directional drop shadows; `scrollTabs()` and `scrollTabIntoContainer()` offset bounds by the counter width so scrolled tabs land fully clear of the pill.
- **Vertical empty pane launcher:** `EmptyPane.svelte` stacks actions vertically (`grid-template-columns: 1fr`, `max-width: 16rem`) at all container widths.

### 2026-12-30: Pane view toolbars sit between body and pane

Horizon Stage view toolbars no longer reuse `--hl-tab-active-bg`. They paint `--hl-toolbar-bg`, the midpoint of `--hl-layer-0` (body) and `--hl-layer-2` (pane card). In frosted glass the same role is half the pane `L2` white-alpha, so the strip stays darker than the active tab and the content well. Active tabs keep `--hl-tab-active-bg`.

### 2026-12-30: Light scheme uses a light solid bed

The default solid wallpaper (`black`) follows the active scheme. Dark keeps `solid-black.png`. Light uses `solid-light.png`, the Turtle light `L0` `#ebebeb`, so white-alpha glass sits on a light bed and gutters stay on the ladder. Photo wallpapers stay as chosen. The system-theme light ladder also climbs in luminance (`L0` toward black, front layers toward white) instead of mixing higher layers toward the dark foreground. Light glass panes composite near white on that bed, so the light glass toolbar uses the opaque solid toolbar fill (`#f0f0f0`) rather than a lower white-alpha, which would disappear into the well.

### 2027-01-01: Borderless chrome controls

The L3-muted mini-card row in §1 describes fill and state, not a required outline. Rail buttons, navigator rows, status chips, workspace tabs, and pane or group tabs drop visible borders at rest, hover, and active. Active and hover state read through `--hl-tab-active-bg`, `--hl-layer-3-muted`, and `--hl-layer-3-hover`. Drag keeps its dashed accent border; pane focus, resize handles, and keyboard focus rings keep their borders. Standalone content cards (L1, L2, L3 wells) keep their borders.
