# TRL-51 · Pane focus bands and navigator parity

**Issue:** TRL-51 · **Tokens:** repo `DESIGN.md` / `--hl-*`

## Interaction matrix

| Pointer region | Activates | Super+,/. | Alt+,/. | mod+t | mod+g | mod+p |
| --- | --- | --- | --- | --- | --- | --- |
| Outer tab strip | Outer pane · `chrome` | Outer tabs | Move in outer strip / adjacent pane | Tab right in outer | Toggle outer grouping | Pin outer active tab |
| Outer well (leaf) | Outer pane · `body` | N/A (single tab) | Same | Split/new policy | — | Pin leaf |
| Outer well (nested group) | Deepest inner pane · `body` | Inner pane tabs | Cross inner/outer per move grammar | Tab in inner pane | Inner chrome if hovering inner strip | Pin inner leaf |
| Inner tab strip | Inner pane · `chrome` | Inner tabs | Inner move grammar | Inner new tab | Inner toggle group | Inner pin |

## Focus affordance

- Chrome band: keep existing tab-strip inset; add subtle top-edge accent on the strip container when `chrome` is active (no new L4 surface). Use `--hl-frame` focused tint (same as active pane border), not a new token.
- Body band: existing pane border focus stays on the pane card; when body is active inside a nested group, inner pane border takes accent.
- **Dismiss:** pointer down outside pane card clears band to default for that scope; Escape exits pane fullscreen first (existing), then clears chrome-only band without changing active tab.

## A11y

- Tab strips remain `role="tablist"`; navigator rows are `treeitem` with `aria-expanded` on groups/panes.
- Focus order: search → navigator tree → stage. Arrow keys in navigator follow visible rows; type-ahead uses existing search field.
- Top-edge chrome accent: instant on/off when `prefers-reduced-motion` or workspace motion tier is not `full`.

## Navigator

| Row kind | Label | Icon | Badges |
| --- | --- | --- | --- |
| Group tab | View title | `layers` | — |
| Inner pane | `Pane {n}` under expanded group | — | `ungrouped` dot if `grouped:false` |
| View | View title | view icon | — |
| Workspace | — | — | Global `hideTabBar`: section hint “Tab bars hidden (workspace)” in sidebar header when on |

Expand: chevron toggles children; single click on group row also activates group tab in stage.

## Open for architect

- Serialize `PinRestoreSlot` on pin ops.
- Closed-tab stack max depth (suggest 20 per workspace).
- Command palette v0: modal with filter list; actions registered from contributions region later.

## Design verification

- Tokens match DESIGN.md L2/L3 chrome only; no new primitives.
- Navigator badges are text/icon-only at 10px, muted foreground.