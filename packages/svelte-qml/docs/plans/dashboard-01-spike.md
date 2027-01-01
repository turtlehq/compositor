# dashboard-01 example — scope and spike

**View:** [artifacts/dashboard-01-progress.html](../artifacts/dashboard-01-progress.html) · **Design:** [artifacts/dashboard-01_design.md](../artifacts/dashboard-01_design.md) ([mockup](../artifacts/dashboard-01_mockup.html))
**VCS:** TRL-463 (closed), TRL-468 (design critique & polish), TRL-467 (`DataTable` prop forwarding) — under epic TRL-455 · svelte-qml consolidation roadmap
**Date:** 2026-12-27 · **Status:** done

Port shadcn-svelte's `dashboard-01` (`registry:block`, 24 files) into `examples/dashboard-01/`
as a dual-renderer (Qt Quick + Web) example using the 56 in-tree `src/ui` components.

## What is in scope

A dashboard-01-shaped example with the same structure, sample data and main interactions:

1. `Sidebar.Provider` + inset `AppSidebar` (brand, nav main, nav documents, nav secondary, nav user).
2. `SiteHeader` with `Sidebar.Trigger`, vertical separator and title.
3. Four `SectionCards` (Total Revenue, New Customers, Active Accounts, Growth Rate) with `Badge` deltas.
4. `ChartAreaInteractive` — area chart of desktop/mobile visitors with `Select` period and `ToggleGroup` series.
5. `DataTable` on the 68 upstream rows — filter, sort, pagination, selection, status/type/target/limit/reviewer cells, and the mobile `Drawer` viewer.

## Non-goals for this spike

- `@dnd-kit-svelte/svelte` drag-to-reorder columns and rows in `data-table.svelte`.
- `@container` / `@[...]` container queries (`@container/main`, `@[250px]/card:*`, `@xl/main:*`).
- `layerchart` / `d3-scale` / `d3-shape` date-scaled curves, axis ticks and crosshair tooltip.
- Upstream TypeScript syntax and `@tabler/icons-svelte` component imports.

These are tracked separately as follow-up gaps; see "Adjacent gaps" below.

## Phases and progress

| # | Phase | Estimate | Status | What lands |
| --- | --- | --- | --- | --- |
| 0 | Scope + VCS tracking | ~0.5h | done | This doc, HTML view, TRL-463 and follow-up gaps TRL-464..466 |
| 1 | Scaffold + data | ~1h | done | `examples/dashboard-01/{App.svelte,main.qml,web.html,data.js,chart-data.js}`; dual build |
| 2 | Sidebar + header + cards | ~1–2h | done | `app-sidebar.svelte`, `site-header.svelte`, `section-cards.svelte` |
| 3 | Interactive area chart | ~1–2h | done | `chart-area-interactive.svelte` using `Chart.AreaChart`, `Select`, `ToggleGroup` |
| 4 | Data table | ~2–3h | done | `data-table.svelte` using `DataTable`, `Table`, `DropdownMenu`, `Checkbox`, `Badge`, `Drawer` |
| 5 | Verification + tracking | ~1h | done | `pnpm check`, dual bundle build, offscreen QML mount/unmount, Playwright spec, HTML view + VCS ACs |
| 6 | Design critique & polish | ~1.5h | done | `dashboard-01_design.md` + `_mockup.html`, interaction matrix, chart a11y/keyboard/tokens, bulk actions, TRL-467 + TRL-468 |

**Outcome:** all seven phases landed on 2026-12-27. Spike and Design Studio critique pass complete; the three deferred parity items remain in TRL-464..466.

Estimates are for the in-tree substitutions above; literal parity for the three non-goals adds 1–2 days.

## Upstream dependencies → svelte-qml

All 17 `registryDependencies` resolve in `src/ui/index.js`, plus `is-mobile`:

| Upstream | In-tree | Notes |
| --- | --- | --- |
| `sidebar`, `card`, `select`, `toggle-group`, `dropdown-menu`, `button`, `drawer`, `input`, `label`, `separator`, `checkbox`, `badge`, `table`, `tabs`, `avatar` | `src/ui/*` | Full catalog coverage (`5b1da8b4`, `docs/ui.md`) |
| `chart` | `Chart.Container`, `Chart.AreaChart`, `Chart.Tooltip` | Straight SVG polylines with hover columns, no axes/curves |
| `is-mobile` | `sidebar.isMobile` (`src/ui/sidebar/context.svelte.js:26`) or `getViewport().width` | Viewport width hook exists |
| `svelte-sonner` | `Toaster`, `toast` (`src/ui/sonner/index.js`) | Sonner-shaped API |
| `@tabler/icons-svelte` | `<icon name="...">` (`src/icons/lucide.js`, 55 names) | Map ~15 Tabler names to existing Lucide paths |
| `@tanstack/svelte-table` | `DataTable`, `createSvelteTable` (`src/ui/data-table/table.svelte.js`) | Filter, sort, page, select; no column ordering |
| `layerchart`, `d3-scale`, `d3-shape` | — | Substituted by `Chart.AreaChart` |
| `@dnd-kit-*` | — | Drag reorder deferred |
| `zod` | — | Row typing only; dropped in JS |

## Key adaptations

- `<div>`, `<header>`, `<h1>` → `<box>` / `<text>`; loose text inside a `<button>` is not drawn in Qt (`docs/ui.md:55`).
- `@container/*`, `@xl/main:*`, `@5xl/main:*`, `@[250px]/card:*` → `md:` / `lg:` viewport breakpoints (`src/tw.js:2321`).
- `*:data-[slot=card]:bg-gradient-to-t`, `shadow-xs`, `h-(--header-height)`, `group-has-data-[...]` → plain `bg-card`, `border`, fixed header height.
- `data.ts`, `schemas.ts`, `<script lang="ts">` → plain JS (`build.mjs:132-140` only strips TS in `.svelte.(js|ts)`).
- Sample rows copied verbatim from the upstream `dashboard-01/data.ts` registry file (68 rows), kept as `data.js` for realistic sample data.

## Decisions

**Decided (2026-12-27):**
- Scope the spike to in-tree substitutions; defer dnd-kit (`TRL-465`), container queries (`TRL-464`) and layerchart axes/curves (`TRL-466`); track under `TRL-463` + `TRL-468` inside `TRL-455`; write the example in plain JS.
- Keep `examples/dashboard-01/` standalone with its own `main.qml` and `web.html` (no showcase tab so `tst_demo_mounts.qml` stays untouched).
- Use `md:` / `lg:` viewport breakpoints inside a fluid `100%` `#app` shell (`web.html`) and resizable QML window (`main.qml`) rather than a pinned `1200×820` web stage; keep container queries deferred to `TRL-464`.
- Map ~15 upstream Tabler icons to existing `src/icons/lucide.js` paths for this example.
- Derive chart series colors from `src/theme/colors.js` (`--color-blue`, `--color-green`) via `Chart.Container` tokens, and expose `role="img"`, roving-tabindex keyboard point focus, and `maxTicks=7` tick thinning on `LineChart`.

## Resolved questions (archive)

1. **Add a showcase tab for dashboard-01?** Resolved: no — standalone window keeps `tst_demo_mounts.qml` and `main.qml` untouched.
2. **Implement container queries in `tw.js` or use viewport breakpoints?** Resolved: viewport breakpoints in `dashboard-01`, container queries tracked in `TRL-464`.
3. **Add ~15 Lucide paths to `src/icons/lucide.js` for exact icons, or map to existing ones?** Resolved: mapped to existing Lucide paths for `dashboard-01`.

## Verification

- `pnpm check` — 232 pass, 28 skipped, 1 fail (`tail-calls.test.mjs` spawns `qmltestrunner`, absent on this host); after phase 6, targeted `node --test test/markdown.test.mjs test/sidebar.test.mjs` — 8 pass, 2 skipped.
- `APP=examples/dashboard-01/App.svelte OUT_DIR=dist/dashboard-01 node build.mjs` and `--web` — both bundles build.
- `QT_FORCE_STDERR_LOGGING=1 QT_LOGGING_RULES="qt.qml.usedbeforedeclared=false" QML_XHR_ALLOW_FILE_READ=1 QT_QPA_PLATFORM=offscreen qml6 examples/dashboard-01/main.qml -- --selftest` — `SELFTEST PASS` with non-zero geometry for all five landmarks, followed by `SELFTEST unmount OK`.
- `--shot /tmp/opencode/dashboard-qml.png` on the same command writes an offscreen QML screenshot.
- `CHROMIUM_PATH=/usr/bin/chromium pnpm exec playwright test e2e/dashboard-01.spec.ts --retries=2 --workers=1` — 3 specs pass (landmarks + theme/aria chart, chart period/series/keyboard/theme, tabs/bulk/columns/edit drawer), with `--no-proxy-server` and a navigation retry for intermittent host-level `page.goto` stalls before DOMContentLoaded (seen on both Node 24 and 26). `CHROMIUM_PATH` points at system Chromium because Playwright's bundled headless shell is absent.
- `~/.config/opencode/skills/interactive-docs/scripts/view-check docs/artifacts/dashboard-01-progress.html --stamp --smoke ...` and `view-check docs/artifacts/dashboard-01_mockup.html --stamp --smoke ...` — both FRESH, scripts parse, 0 errors, smoke interactions pass; YAML front matter ↔ mock `:root` dark tokens and `buildColors('light')` verified with zero diffs.
- `qml mounts: waived — no qmltestrunner on host` (per `.cursor/rules/svelte-qml-verification.mdc`); QML verified with `qml6` offscreen mount/unmount instead.

### Renderer fix found by the spike

`src/renderer.js` teardown assigned `node.item.visible = false` unconditionally; `<path>` creates a `ShapePath` (a QObject, not a QQuickItem), so replacing a chart series crashed Qt with `Cannot assign to non-existent property "visible"`. Guarded with `'visible' in node.item`.

## Adjacent gaps (filed in VCS)

- TRL-464 — container-query variants (`@container`, `@[...]`) missing from `src/tw.js:2310`.
- TRL-465 — data-table drag reorder (`@dnd-kit` equivalent) missing from `src/ui/data-table/`.
- TRL-466 — chart Y-axis gridlines/ticks and curve smoothing missing from `src/ui/chart/LineChart.svelte`.
- TRL-467 — resolved in TRL-468: `DataTable` now forwards `...rest` (`objectName`) and supports bindable `filter`, `selected`, and `page`.
