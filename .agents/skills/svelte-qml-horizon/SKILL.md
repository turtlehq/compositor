---
name: svelte-qml-horizon
description: >-
  Work on svelte-qml or its Horizon Stage desktop demo in this compositor repo
  (Stage.svelte, App.svelte, panes/tabs, motion, pin overlay, settings, shared
  web target). Use for Horizon/Svelte-QML edits, running or inspecting it live
  (Qt + browser preview + devtools), vendor-core sync, or QML tests. Skip for
  the legacy root SvelteKit/Electrobun host.
---

# svelte-qml / Horizon Stage

Base dir: `svelte-qml/` in this repo. Read `examples/horizon/` only through the
map in [`docs/horizon.md`](../../../svelte-qml/docs/horizon.md). Don't read
`App.svelte` / `Stage.svelte` whole; grep and read ranges. Shared helpers live
beside them (`layout-ops.js`, `nav-tree.js`, `pin-controller.svelte.js`,
`app-fixtures.js`, `pane-chrome-*.js`, `tab-strip-layout.js`).

## Fast path

- **Run live:** from the repo root, `just run` opens Horizon Stage via
  `svelte-qml` (same as `just horizon-dev` from `svelte-qml/`): Qt window with
  150 ms hot reload, devtools hub on `:4320`, and web preview at
  `http://127.0.0.1:4175/examples/horizon/web.html` (auto-opens;
  `--no-browser` / `SVELTE_QML_NO_BROWSER=1` skips, `PORT=...` changes the web
  port). From `svelte-qml/`, plain Qt is `just horizon [--seven|--bench|--shot
  PATH]`, browser only is `just horizon-web`, and the legacy showcase is
  `just showcase [--no-glass]`. Legacy Electrobun/SvelteKit hosts from the repo
  root are `just desktop` / `just dev`. One live session per checkout — they
  share `dist/horizon`. Hot reload resets state; Alt+R (or Reload in the
  workspace/status context menu) remounts.
- **Web parity:** Qt and the browser build the same
  `examples/horizon/App.svelte`. Build the web bundle with
  `APP=examples/horizon/App.svelte OUT_DIR=dist/horizon node build.mjs --web`;
  it serves from `examples/horizon/web.html`. `#platform` maps to
  `src/platform.js` on QML and `src/platform-web.js` in the browser; keep their
  exports in sync — `test/theme.test.mjs` asserts the runtime contract. Web
  palette gotchas: tokens are published to the DOM root by `syncDomTokens()`,
  `paletteVars()` converts QML `#AARRGGBB` to CSS `#RRGGBBAA`, and
  `src/web-classes.js` rewrites `bg-[var(--x)]/NN` to `color-mix()` because
  Tailwind 3 ignores slash opacity on arbitrary CSS variables (QML keeps the
  original classes). Known intentional gaps: Qt `MultiEffect` glass/tab masks
  are simplified in the browser, haptics are a no-op in the browser, and the
  web host loads Tailwind from its CDN (needs network). The root SvelteKit
  host (`just dev`) is a separate legacy renderer, not the Horizon target.
  **Every Horizon change must be verified in both Qt and the browser** — shared
  Svelte/JS lets one edit cover both, but QML-only verification is not done.
  Mirror platform/token/renderer changes to the web modules and run both gates.
- **Inspect:** `just horizon-inspect <cmd>` (`status`, `tree`, `inspect`, `shot`,
  `click`, `type`, `sheet`, `web-probe`) drives both the live Qt hub (`:4320`)
  and headless Chromium in one call. The `svelte-qml-devtools` MCP
  (`svelte-qml/.mcp.json`, `devtools/mcp.mjs`) exposes the same Qt RPCs. Mount
  tests call `clicked()` directly, so check covering/focus/blur/transitions in
  the live window.
- **Edit map:** `App.svelte` = desks/workspaces, pin layout, settings, shell;
  `pin-controller.svelte.js` = pin overlay animation;
  `workspace-strip-controller.svelte.js` = workspace tab strip and deck slide;
  `layout-ops.js` / `nav-tree.js` / `app-fixtures.js` = App pure helpers;
  `Stage.svelte` = one workspace's solver/tabs/resizers/drag/motion;
  `GroupContent.svelte` = nested groups; shared Stage/Group helpers in
  `examples/horizon/{pane-chrome-presence,tab-strip-layout,clock-helpers,view-meta,resize-controller.svelte,tab-pill-controller.svelte,workspace-motion,group-motion,group-drag,scroll-motion,pin-morph,junctions}.js`;
  tokens in `palette.js`/`tokens.js`.
- **Do not edit** `src/vendor/horizon-core.js` or `src/vendor/formula-motion.js`
  (generated). Layout core upstream is repo-root `src/lib/core/`; refresh with
  `node scripts/sync-horizon-core.mjs` (from `svelte-qml/`; it may pull newer
  core than the vendored snapshot — test first). `formula-motion` canonical
  source lives in-repo at `svelte-qml/formula-motion/`; refresh with
  `node scripts/sync-formula-motion.mjs` (or `--check` to detect drift).
- **Fast check loop:** from `svelte-qml/`, `just impact <file-or-topic>` (twins, ADRs, bug lessons, exact tests), `just verify-static` (`<2s` static
  ratchets: UI barrel ban, `#platform` parity, Qt V4 calls, stale doc paths) and
  `just horizon-check` (quiet build + pure Horizon tests). Add `--visual` for QML visual checks + corner-pixel
  assertions, `--stage [test_fn]` for the QML stage suite (optionally filtered,
  sharded across up to 4 processes by default; `--jobs N` overrides), `--js` to
  combine, `--no-build` to skip rebuilding, `--verbose` for child logs. While
  iterating use `just horizon-fast <test_fn>` (build + pure tests + targeted
  stage test) and `pnpm test:e2e:horizon --grep "<case>"`; run the full gates
  once at the end. Logs go to `dist/horizon-check/logs/`.
- **Tests:** `node --test test/horizon-stage.test.mjs` runs QML
  `test/qml/tst_horizon_stage.qml` (skips without `qmltestrunner`);
  `node --test test/horizon-*.test.mjs` for pure helpers; `just test` for all;
  `just test-vm [name]` on Linux; `pnpm run agent:smoke` for the stop-hook gate.
  Web/e2e (`pnpm test:e2e`) is Bits-only DOM parity — never use it alone to
  prove QML mount/interaction safety. `just test-horizon-web` runs the Horizon
  web-target Playwright spec; use both the QML gate and a browser check for
  Horizon changes (add a web case for new behavior).
- **Contracts and docs:** `svelte-qml/docs/horizon.md`, `svelte-qml/docs/testing.md`,
  `svelte-qml/docs/artifacts/horizon-*_design.md` (+ mockups), research
  `svelte-qml/docs/plans/horizon-research-notes.md`, backlog
  `svelte-qml/docs/plans/horizon-consolidation-and-polish.md`, and
  `svelte-qml/.cursor/rules/svelte-qml-verification.mdc`.

Only do what was asked. Verify UI changes with the QML gate **and** the web
target (browser spec or live preview) before claiming done.
