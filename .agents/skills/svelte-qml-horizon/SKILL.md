---
name: svelte-qml-horizon
description: >-
  Work on @turtle/svelte-qml or apps/compositor (Horizon Stage) in the turtle-ui
  monorepo (Stage.svelte, App.svelte, panes/tabs, motion, pin overlay, settings,
  shared web target). Use for Compositor/Svelte-QML edits, running or inspecting
  it live (Qt + browser preview + devtools), or QML/web tests.
---

# @turtle/svelte-qml / apps/compositor (Horizon Stage)

Monorepo layout:
- Runtime: `packages/svelte-qml/`
- Compositor app: `apps/compositor/` (`apps/compositor/src/App.svelte`, plus `components/`, `controllers/`, `motion/`, `layout/`, `theme/`, `settings/`, `devtools/`, `model/` under `apps/compositor/src/`)
- Layout core: `packages/compositor-core/` (`@turtle.tech/compositor`, linked directly via Bun workspace — no vendoring)
- Formula motion: `packages/formula-motion/` (`@turtle/formula-motion`, linked directly via Bun workspace — no vendoring)

Read `apps/compositor/` through the map in [`docs/horizon.md`](../../../packages/svelte-qml/docs/horizon.md). Don't read `App.svelte` / `Stage.svelte` whole; grep and read ranges.

## Fast path

- **Run live:** from the repo root, `just run` opens Compositor (same as `just horizon-dev` from `packages/svelte-qml/`): Qt window with 150 ms hot reload, devtools hub on `:4320`, and web preview at `http://127.0.0.1:4175/apps/compositor/web.html` (auto-opens; `--no-browser` / `SVELTE_QML_NO_BROWSER=1` skips, `PORT=...` changes the web port). Plain Qt is `just compositor [--seven|--bench|--shot PATH]`, browser only is `just compositor-web`.
- **Web parity:** Qt and the browser build the same `apps/compositor/src/App.svelte`. Build the web bundle from `packages/svelte-qml/` with `APP=../../apps/compositor/src/App.svelte OUT_DIR=dist/horizon node build.mjs --web`; it serves from `apps/compositor/web.html`. `#platform` maps to `packages/svelte-qml/src/platform.js` on QML and `packages/svelte-qml/src/platform-web.js` in the browser; keep their exports in sync. **Every Compositor change must be verified in both Qt and the browser** — QML-only verification is not done.
- **Inspect:** `just horizon-inspect <cmd>` (`status`, `tree`, `inspect`, `shot`, `click`, `type`, `sheet`, `web-probe`) drives both the live Qt hub (`:4320`) and headless Chromium in one call. The `svelte-qml-devtools` MCP (`packages/svelte-qml/.mcp.json`, `packages/svelte-qml/devtools/mcp.mjs`) exposes the same Qt RPCs.
- **Edit map:**
  - `apps/compositor/src/App.svelte` — desks/workspaces, pin layout, settings, shell
  - `apps/compositor/src/components/` — `Stage.svelte`, `GroupContent.svelte`, `PaneCard.svelte`, `ViewToolbar.svelte`, `ViewSidebar.svelte`, `SettingsDialog.svelte`, `GlassPlate.svelte`, `WorkspaceSnapshot.svelte`
  - `apps/compositor/src/controllers/` — `pin-controller.svelte.js`, `workspace-strip-controller.svelte.js`, `resize-controller.svelte.js`, `tab-pill-controller.svelte.js`, `pane-chrome-controller.svelte.js`
  - `apps/compositor/src/motion/` — `formula-sheet.js`, `group-motion.js`, `group-drag.js`, `tab-motion.js`, `workspace-motion.js`, `scroll-motion.js`, `pin-morph.js`, `pane-chrome-presence.js`
  - `apps/compositor/src/layout/` — `layout-ops.js`, `nav-tree.js`, `junctions.js`, `insert-affordance.js`, `pane-fullscreen.js`, `tab-strip-layout.js`
  - `apps/compositor/src/theme/` — `palette.js`, `tokens.js`
  - `apps/compositor/src/settings/` — `settings-schema.js`, `settings-json.js`, `settings-extra.js`
  - `apps/compositor/src/model/` — `app-fixtures.js`, `clock-helpers.js`, `key-chords.js`, `lenses.js`, `toolbars.js`, `view-meta.js`
- **Fast check loop:** `just impact <file-or-topic>` (twins, ADRs, bug lessons, exact tests), `just verify-static` (`<2s` static ratchets), and `just horizon-check` (quiet build + pure tests). Add `--visual` for QML visual checks + corner-pixel assertions, `--stage [test_fn]` for the QML stage suite. While iterating use `just horizon-fast <test_fn>` and `just test-compositor-web --grep "<case>"`.
- **Tests:** `just test` runs all workspace unit tests (`compositor-core`, `formula-motion`, `svelte-qml`). `just test-compositor-web` runs the Compositor web-target Playwright spec.
- **Contracts and docs:** `packages/svelte-qml/docs/horizon.md`, `packages/svelte-qml/docs/testing.md`, `packages/svelte-qml/docs/artifacts/horizon-*_design.md`, `packages/svelte-qml/.cursor/rules/svelte-qml-verification.mdc`.

Only do what was asked. Verify UI changes with the QML gate **and** the web target (browser spec or live preview) before claiming done.
