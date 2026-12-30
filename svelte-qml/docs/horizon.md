# Horizon Stage map

Horizon is the desktop-shell demo inside `svelte-qml`: workspaces of split panes
and tabs, a pinned overlay, and settings. It renders in Qt and in the browser.
This page is the fast orientation; the per-wedge contracts are in
[`artifacts/`](artifacts/) and the research notes are in
[`plans/horizon-research-notes.md`](plans/horizon-research-notes.md).

## File map

All paths are under `examples/horizon/` unless noted.

| File | Owns |
| --- | --- |
| `App.svelte` (~3.2k lines) | App shell and state: desks/workspaces (`desks`, `activeDesk`, `config`, `switchDesk`, `WorkspaceSnapshot`), pinned overlay (`pinOpen`, `pinMode`, `pinRect`, `pinConfig`, `presentPinOpen`, `closePin`, `togglePinMode`), settings (`settingsOpen`, `material`, `rim`, `motionTier`, `motionOptions`, `collapseInactiveTabs`, `themePresetId`, `wallpaperId`), top bars, shortcuts, navigator. Renders the main `<Stage>` and the pin `<Stage>`. |
| `Stage.svelte` (~2.9k lines) | One stage/workspace: pane/tab layout, resizers and junctions, tab strip/overflow, drag/drop ghosts, tab/view motion, focus and keyboard. `solved = $derived.by(...)` calls `computeLayoutRects(...)` (plus `stackForMobile` below 640px). Exposes its imperative API through `onStageReady` (`captureBefore`, `getPaneRect`, `getViewRect`, `activateView`, `externalDrag*`, `runAnimated`). |
| `GroupContent.svelte` | Recursive nested-group pane/tab layout; its own strip scroll, reveal-underneath group slide, nested split/close/drag. Uses the same `computeLayoutRects` and helper modules. |
| `PaneCard.svelte`, `ViewCard.svelte` | Pane chrome and view host; module-level root `mountCounts` make remounts visible to the QML tests (`Mount: 1` must survive moves/splits/group changes). |
| `GlassPlate.svelte` | Frosted plate used by overlays (blurred wallpaper copy + tint + border), clipped to its bounds. |
| `SettingsDialog.svelte` + `settings-schema.js`, `settings-extra.js`, `settings-json.js` | Settings UI, canonical schema/sections, localStorage extras (`horizon-settings-extra:v1`), JSON snapshot/apply. Only extras and theme/wallpaper persist; workspaces stay in memory. |
| `palette.js`, `tokens.js` | `HL` / `HL_GLASS` / `HL_NESTED` tokens, metrics (`HORIZON_METRICS`), semantic motion tokens (`MOTION`), theme/wallpaper selection and CSS vars. |
| `workspace-motion.js` | Workspace switch slide plan/frame (`WORKSPACE_SLIDE_MS` 400, `easeOutCirc`, retarget from current x). |
| `pin-morph.js` | Pin target rect and sampled morph (`pinTargetRect`, `samplePinMorph`); enter 200 ms, morph 280 ms, exit 160 ms. |
| `scroll-motion.js` | Tab-strip wheel physics (112 px notch, 100–200 ms, pending-destination retarget, `wheelShouldHandle`, `classifyWheel`). |
| `group-motion.js`, `group-drag.js`, `junctions.js` | Group slide/snap helpers, pure group relocation/cycle guard, omnidirectional resize junctions. |
| `main.qml` | Qt window (1440×900) and CLI args: `--seven`, `--overflow`, `--pin`, `--pin-dock`, `--sidebars`, `--group`, `--settings`, `--bench`, `--shot PATH`, `--keep-open`, `--devtools DIR`, `--no-hot-reload`. Polls the bundle `rev.txt` for 150 ms hot reload. |
| `web.html` | Browser host for the same bundle. |

## Generated core — do not edit in place

`src/vendor/horizon-core.js` and `src/vendor/formula-motion.js` say
`// generated, do not edit`. Horizon-local pure helpers above are editable.

- `horizon-core.js`: bundled from the shared layout core
  (`src/lib/core/index.ts`) by
  `node scripts/sync-horizon-core.mjs` (set `HORIZON_LAYOUT_DIR` to override;
  refuses a dirty upstream `src/lib/core`). The core lives at the root of this
  repo (`../src/lib/core/`, exported as `@turtle.tech/compositor/core`; see
  `docs/adr/0012-shared-layout-core-and-pane-vantage.md`).
  The vendored snapshot is stamped `d1882ec`, which is not in the current
  `compositor` history, so a sync will pull newer core — run the Horizon tests
  before committing that update.
- `formula-motion.js`: bundled from the separate `formula-motion` repo
  (`src/horizon/index.ts`) by `node scripts/sync-formula-motion.mjs` (override
  with `FORMULA_MOTION_DIR`). Neither the legacy sibling path nor the
  `~/turtle/lab/sandbox/formula-motion` fallback exists on this host today;
  set `FORMULA_MOTION_DIR` to an explicit checkout if you need to sync it.

Stage comments and the `justfile` cite ADR-0012; the ADR lives upstream in
`compositor/docs/adr/0012-shared-layout-core-and-pane-vantage.md`, not in this
repo's `docs/adr/`.

## Run and inspect

From `svelte-qml/`:

| Command | What it opens |
| --- | --- |
| `just horizon-dev` | **Use this for Stage work:** Qt window + 150 ms hot reload + devtools hub on `http://127.0.0.1:4320` (`SVELTE_QML_DEVTOOLS_PORT`) + browser preview on `http://127.0.0.1:4175/examples/horizon/web.html`. Devtools bundles use the Svelte dev build and are slower — don't benchmark through them. |
| `just horizon [args]` | Plain Qt window from `dist/horizon`. Forward args, e.g. `just horizon --seven` or `just horizon --bench`. |
| `just horizon-web` | Browser only, same port 4175. |

Use one of these per checkout: they share `dist/horizon`. Hot reload resets
state; **Alt+R**, or **Reload** in the workspace/status context menus, forces a
remount. The `svelte-qml-devtools`
MCP server (`.mcp.json`, `devtools/mcp.mjs`) drives the live window: `tree` then
`click`/`type` tells you which element really received the event, and
`screenshot` is for appearance (offscreen Qt drops shadows/blur). `main.qml`
also accepts `--shot PATH` and `--bench`.

Desk switches, tab switches, and the pin toggle tick the trackpad through
`src/haptics.js` and the native `SvelteQml.Haptic` plugin (`native/haptic`,
built by `just haptic`). On Linux that runs `turtle-haptic` (needs the udev
rule); elsewhere and in the browser it is a no-op. `--no-haptic` disables it.

## Tests

| Gate | Covers |
| --- | --- |
| `node --test test/horizon-stage.test.mjs` | Builds `examples/horizon/App.svelte` and runs `qmltestrunner -input test/qml/tst_horizon_stage.qml` offscreen. The suite has ~60 cases: resize clamps, tab split/move/close, drag/drop, pin overlay/morph, workspace slide/retarget, settings, groups, responsive shell, context menus, motion controls. Skips if `qmltestrunner` is absent. |
| `node --test test/horizon-*.test.mjs` | Pure helpers (`motion`, `group-motion`, `scroll-motion`, `pin-morph`, `palette`, `settings-*`, `formula-motion`) plus parity/keyframe/fixture suites. Fixture parity reads `horizon-contract` from the resolved `horizon-layout` root and skips when absent. |
| `just test` / `just test-vm [name]` | All unit tests; VM is the recommended Linux gate (one at a time). |
| `just test-qml-mounts`, `just local-selftest`, `pnpm run agent:smoke` | QML mount/smoke gates. Spread/attribute changes also follow `.cursor/rules/svelte-qml-verification.mdc`. |
| `pnpm test:e2e` | Bits DOM parity only — **no Horizon spec and web-only tests cannot catch QML mount/spread/interaction failures.** |

## Design contracts and history

- Motion/scroll: `docs/artifacts/horizon-motion-parity_design.md` (wheel 112 px,
  reveal-underneath 450 ms, snap on width change, semantic motion tokens) and
  `docs/plans/horizon-research-notes.md`.
- Other Horizon wedges: `docs/artifacts/horizon-{group-top-drag,pin-morph,responsive-shell,settings-parity,workspace-motion-settings}_design.md` (+ matching `_mockup.html`).
- Backlog: `docs/plans/horizon-consolidation-and-polish.md`; issue specs/diaries:
  `docs/issues/TRL-{3,6,7,8,11,12,15,16,19,20,22,26,27}/`.
- General rules: `docs/testing.md`, `docs/motion.md`, `docs/ui.md`, and the
  svelte-qml gotcha entries in the repo root `docs/gotchas/` (Qt JS lacks newer
  array methods, loose text needs `<text>`, classes don't un-apply, etc.).

## QML pitfalls that cost time

- Qt's V4 engine is older than the browser's: no `.at()`, `.findLast()`,
  `.flatMap()`, or `structuredClone` (see `README.md`).
- Touch, dialog, popover, wheel, and class-removal quirks are already recorded
  in `docs/gotchas/` — check them before debugging.
- Mount tests call `clicked()` directly and pass even when something covers the
  control; verify dialogs/menus/popovers/focus/blur/transitions with devtools
  `tree` + `click` + `screenshot` on a real window.
