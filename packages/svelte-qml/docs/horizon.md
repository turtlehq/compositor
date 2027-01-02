# Horizon Stage map

Horizon is the desktop-shell demo inside `svelte-qml`: workspaces of split panes
and tabs, a pinned overlay, and settings. It renders in Qt and in the browser.
This page is the fast orientation; the per-wedge contracts are in
[`artifacts/`](artifacts/) and the research notes are in
[`plans/horizon-research-notes.md`](plans/horizon-research-notes.md).

## File map

All paths are under `apps/compositor/` (`apps/compositor/src/App.svelte`, plus `components/`, `controllers/`, `contributions/`, `motion/`, `layout/`, `theme/`, `settings/`, `devtools/`, `model/` under `apps/compositor/src/`) unless noted.

| File | Owns |
| --- | --- |
| `App.svelte` (~3.6k lines) | App shell and state: desks/workspaces (`desks`, `activeDesk`, `config`, `switchDesk`, `WorkspaceSnapshot`), pin layout mutations (`pinConfig`, `ensurePinConfig`, `handlePin*`), settings (`settingsOpen`, `material`, `rim`, `motionTier`, `motionOptions`, `collapseInactiveTabs`, `hideTabBar`, `hideToolbar`, `themePresetId`, `wallpaperId`), top bars, shortcuts, navigator. Renders the main `<Stage>` and the pin `<Stage>`. Pin overlay animation lives in `pin-controller.svelte.js`. Workspace strip/slide motion lives in `workspace-strip-controller.svelte.js`. |
| `Stage.svelte` (~3.6k lines) | One stage/workspace: pane/tab layout, resizers and junctions, tab strip/overflow, drag/drop ghosts, tab/view motion, focus and keyboard. Pane tabs default to the 24px workspace-tab height and 11px label; grouped panes show the tab bar even with one tab, ungrouped panes hide it, drop pane padding, gap, border, and background, and reclaim the height (ADR-0020; Super+G groups, Super+Shift+G ungroups, Super+Alt+G leaves). The Tabs settings can hide the tab bar or view toolbar on grouped panes and their layout height is reclaimed. App-owned per-view chrome comes from `viewToolbars`/`viewSidebars` (animated toolbar presence and sidebar open/close with `tabGeometryMs` + `tabCurve`; see [`artifacts/horizon-pane-chrome-contract.md`](artifacts/horizon-pane-chrome-contract.md)). Contract fixture/keyframe stages pin `tabBarHeight={28}` for golden geometry. `solved = $derived.by(...)` calls `computeLayoutRects(...)` (plus `stackForMobile` below 640px). Exposes its imperative API through `onStageReady` (`captureBefore`, `getPaneRect`, `getViewRect`, `activateView`, `externalDrag*`, `runAnimated`). |
| `GroupContent.svelte` (~1.8k lines) | Recursive nested-group pane/tab layout; its own strip scroll, reveal-underneath leaf/group slides on the shared tab-motion clock, nested split/close/drag. Uses the same `computeLayoutRects` and helper modules. |
| `pane-chrome-presence.js`, `pane-chrome-controller.svelte.js` | Shared pure state transitions and reactive `$state` RAF controller for pane toolbar, tab-bar, and sidebar presence animations across `Stage.svelte` and `GroupContent.svelte`. |
| `tab-strip-layout.js` | Shared pure tab-strip overflow/scroll math and edge-fade mask color helpers (`TAB_COUNTER_PAD`, `maskAlphaColor`, `measurePaneTabLayout`, `overflowCountsFor`, `computeRevealScroll`, `nextStepScrollTarget`). |
| `clock-helpers.js`, `view-meta.js`, `resize-controller.svelte.js`, `tab-pill-controller.svelte.js`, `stage-actions.js` | Shared virtual-clock + tracked-timer wrapper, view title/icon/favicon lookups, resizer/junction pointer & keyboard controller, interruptible active-tab pill controller, and shared tab/fullscreen/split action controller across `Stage.svelte` and `GroupContent.svelte`. |
| `app-fixtures.js` | Pure desk/pane seed fixtures, toolbar/sidebar descriptors, `parseStartupFlags`, and `makeDeskConfig` factories extracted from `App.svelte`. |
| `layout-ops.js`, `desk-recipes.js` | Pure layout lookups and tab insertion (`findPaneById`, `locateView`, `collectGroupSubtreeIds`, `insertTabsIntoConfig`) plus declarative desk recipe compiler (`compileDeskRecipe`, `DESK_RECIPE_PRESETS`: `single`, `split`, `coding`, `tri-column`, `grid-2x2`) wired to `desk.applyRecipe`. |
| `nav-tree.js` | Pure navigator tree, search, collapse, and pinned-row helpers (`buildNavTree`, `flattenNavRows`, `collectPinnedViewIds`, `filterPinnedNavRows`). |
| `pin-controller.svelte.js` | Pin overlay open/close, modal/dock morph, dock resize, scrim/tint, and transfer state. Layout mutations stay in `App.svelte`. |
| `workspace-strip-controller.svelte.js` | Workspace tab-strip enter/FLIP/pill, deck slide offsets, and button attachment. Desk/config mutation stays in `App.svelte`. |
| `cross-boundary-drop.js` | Pure cross-boundary drag/drop layout calculation (`computeCrossBoundaryDrop`) between outer stage and nested groups, including same-pane reorder and empty-group cleanup. |
| `context-menu-controller.js` | Contributed context menu resolution and stage/shell/navigator/pin context handlers (`createContextMenuController`) extracted from `App.svelte`. |
| `pane-fullscreen.js` | Pane-fullscreen layout root (`effectivePaneRoot` / `paneFullscreenActive`): Stage and GroupContent solve only the tab group holding `maximizedView` while `maximizeMode === 'pane'`. |
| `PaneCard.svelte`, `ViewCard.svelte` | Pane chrome and view host; module-level root `mountCounts` make remounts visible to the QML tests (`Mount: 1` must survive moves/splits/group changes). `view-projection.js` maps `viewUris` + tab icon to **prose** (`Markdown` read), **terminal** (fixture transcript), or **browser** (web iframe; Qt stub) inside `components/view/*`; unmatched URIs keep the harness size overlay (TRL-68). |
| `toolbars.js`, `ViewToolbar.svelte`, `ViewSidebar.svelte` | App-owned pane chrome contract: `viewToolbars`/`viewSidebars` lookup, `sidebarLayout`, open-state keys, animated toolbar height and sidebar width/gap/opacity presence; toolbar row with left/right sidebar toggles and sidebar cards beside content. Shape and naming are documented in [`artifacts/horizon-pane-chrome-contract.md`](artifacts/horizon-pane-chrome-contract.md). |
| `GlassPlate.svelte` | Thin declarative glass plate for remaining frosted overlays (confirm dialog). Pin and settings dialogs use opaque `--hl-popover` plates. |
| `contributions/` (`index.js`, `workspace-menu.js`, `shell-menu.js`, `navigator-menu.js`, `pane-menu.js`, `command-palette-menu.js`, `settings-contributions.js`) | Shared `menuRegistry` (18 regions: `workspace`, `workspace.tab`, `shell.top`, `shell.bottom`, `shell.navigator`, `shell.inspector`, `rail.bar`, `rail.lens`, `nav.view`, `nav.group`, `nav.pinned`, `pane.tab`, `pane.bar`, `pane.menu`, `pane.menu.group`, `pin.tab`, `pin.bar`, `command.palette`) and `settingsRegistry` (composes all 9 canonical sections / 45 schema keys without modifying `settings-schema.js`, preserving byte-parity with `horizon-layout`). Uses `registerSettingsMenuBridge` to project component-scoped settings onto `rail.bar`, `pane.tab`, `pane.bar`, and `pin.bar` with section deep-links. |
| `keymap.js`, `shell-window-chords.js` | Data-driven keyboard shortcut table (`DEFAULT_SHORTCUTS`, `normalizeChord`, `eventToChord`, `formatChordDisplay`, `validateShortcutOverrides`, `resolveKeymap`) and chord router dispatching through `StageCommands` (with fallback callbacks). Super+,/. cycles the active tab across panes and wraps onto the next workspace; Alt+,/. moves the tab along the same spine. |
| `commands/stage-commands.js` | Serializable `StageCommands` bus & ADR-0017 descriptors (`workspace.*`, `pane.*`, `tab.*`, `pin.*`, `sidebar.*`, `lens.*`, `settings.*`, `shortcuts.*`, `formula.*`, `stage.*`, `problems.*`, `trellis.*`) with arg validation, `expectedRevision` conflict checks, reversible undo/redo (`stage.undo`, `stage.redo`, `stage.history`), dry-run, ok/error envelopes, and bounded audit log. |
| `CommandPalette.svelte` | Searchable `⌘Space` palette: descriptors with `palette: true`, `command.palette` contributions (`command-palette-menu.js`), fixed `stage.undo` / `settings.open` rows, and `resolveKeymap(...)` shortcuts. |
| `devtools/stage-devtools-{qml,web,stub}.js`, `packages/svelte-qml/devtools/stage-client.mjs`, `packages/svelte-qml/scripts/dogfood-smoke.mjs` | Dual-target `#horizon-stage-devtools` bridge registering `stageSnapshot`, `stageCommands`, `runStageCommand`, `stageAudit`, and `trellisSync` on the Qt devtools hub and `window.horizonStage` / `window.horizonStageCommands` (`DEVTOOLS=1` only), the standalone app-agnostic `:4320/call` bridge client for `turtle-agent`, and the repeatable live end-to-end dogfood smoke script. |
| `stage-store.js` | Swappable `StageSnapshot` persistence adapter (`createLocalStageStore`, `serializeStageSnapshot`, `deserializeStageSnapshot`, `validateStageSnapshot`) storing workspaces, layouts, pins, lenses, and shell appearance through `#platform` storage. |
| `runtime/` (`platform-runtime.js`, `client-config.js`, `runtime-resolver.js`, `bootstrap.js`, `prompt-template.js`, `app-runtime.js`), `OnboardingWizard.svelte` | Embedded TurtleOS runtime seam (TRL-482, [ADR-0023](../../../docs/adr/0023-embedded-runtime-desktop-first-turtleos-client.md)): resolves portable paths and runtime binary/manifest, boots the local Trellis hub on loopback with a per-launch token + per-install admin key (keychain `turtle`/`trellis/admin-key`, config keeps only `credentialRef`), writes `client.json`/`sources.jsonc`/`prompt.md`, supervises services, and gates the in-app onboarding wizard on fresh installs (profile, focus areas, roots, LLM, connectors, optional pairing). `SettingsDialog` workspace section shows runtime status and "Desktop only" on web. Runtime bridge lives in `packages/svelte-qml/native/runtime/` (`SvelteQml.Runtime`, paths/keychain/notifier/supervisor); JS wrapper is `packages/svelte-qml/src/runtime-api.js`. |
| `problems-store.js`, `ProblemsPanel.svelte` | Structured data-plane Problems store (`settings`, `shortcuts`, `formula`, `stage`, `trellis`) with deterministic keys and agent-ready `formatFixPrompt()`, rendered as a floating Qt + Web dialog (`Mod+Shift+M` / `btn-problems`). |
| `trellis-store.js`, `trellis-stream.js`, `trellis-sync-controller.js` | Local-first TrellisDB Hub client & adapter syncing `horizon:settings:*`, `horizon:formula-sheet:*`, `horizon:stage:*`, and `horizon:desk:*` over `#platform` `httpRequest` plus live SSE (`@turtle/svelte-qml/net/events.js`) / WebSocket streaming with exponential backoff reconnect, self-echo suppression, polling fallback, and validate-on-pull rollback into `Problems`. |
| `agent-client.svelte.js`, `AgentApprovalCard.svelte`, `CompanionSidebar.svelte` | In-shell `turtle-agent` sidebar pane (Qt + Web parity): live HTTP+SSE transport (`@turtle/svelte-qml/net/events.js`), auto-connected local Ollama transport (`gemma4:e2b` with gated StageCommands tools, `dryRun` previews shown in the approval card, `expectedRevision` captured at preview and enforced on apply, turn-scoped `Allow all this turn`, one tool reply per call, sequential approval queue, `OLLAMA_MAX_STEPS` wrap-up cap, durable append-only turn log restored on reload with an interrupted-turn marker and settled dangling tool calls, bounded `stage_snapshot` results and old tool output trimmed from outbound history, and abort-safe cancel through `httpRequest` signals), `Trace.RunTree` run cards for the active run and collapsed history (from the shared `trace/session.js` adapter), inline gated tool approval card (`Approve`/`Deny`), and offline local `StageCommands` slash commands (`/desk`, `/open`, `/undo`, `/redo`, `/status`, `/problems`, `/help`). |
| `entity-resolver.js` | Platform-agnostic ADR-0013 `EntityRef`, projection descriptors (`chip`, `row`, `card`, `pane`), multi-provider resolver registry (`tabs`, `recents`, `commands`, `graph`, `files`), and `executeEntityAction` (`open`, `split`, `insert`, `pin`), wired to `entity.resolve` / `entity.open` and persisted `viewUris`. |
| `packages/svelte-qml/src/ui/entity/` | Shared `@turtle/svelte-qml` entity UI primitives (`mention-helpers.js`, `EntityPill.svelte`, `EntityPopup.svelte`, `MentionInput.svelte`, `LocationBar.svelte`) using `<portal>` + `bindFloatingPosition` so popups clear pane and pin chrome in Qt and Web; wired into `CompanionSidebar.svelte` and `ViewToolbar.svelte`. |
| `SettingsDialog.svelte` + `settings-schema.js`, `settings-extra.js`, `settings-json.js` | Settings UI, canonical schema/sections, persistent extras (`horizon-settings-extra:v1` via `#platform` storage), JSON snapshot/apply. Subscribes to `settingsRegistry` and renders dynamically contributed sections via a schema-driven `{:else}` panel (`boolean`, `select`, `number`, `string`, `action`). |
| `palette.js`, `tokens.js`, `formula-sheet.js` | `HL` / `HL_GLASS` / `HL_NESTED` tokens, metrics (`HORIZON_METRICS`), semantic motion tokens (`MOTION`), theme/wallpaper selection, CSS vars, and live `horizon-formula-sheet:v1` covering `curves.*`, `tree.*`, and `geometry.*` (`radiusLayer1`, `radiusLayer2`, derived `wellRadius`, `gap`, `pad`, `headerGap`, `tabHeight`) synced live via `setThemeTokens` (`--hl-radius-*`, `--hl-gap`, `--hl-pad`). On the web, `src/css-vars.js` publishes tokens on the DOM root and `src/web-classes.js` lowers `var(--hl-*)` slash opacity to `color-mix()`. |
| `workspace-motion.js` | Workspace switch two-card slide plan/frame; `WORKSPACE_SLIDE_MS` aliases the shared `TRANSITION_MS` (170 ms), default `outExpo`, retarget from current x. The runtime drives workspace switches on the resolved `tabMotion` clock (`tabGeometryMs` + `tabCurve`). |
| `pin-morph.js` | Pin target rect and sampled morph (`pinTargetRect`, `samplePinMorph`); enter 200 ms, morph 280 ms, exit 160 ms. |
| `scroll-motion.js` | Tab-strip wheel physics (112 px notch, 100–200 ms, pending-destination retarget, `wheelShouldHandle`, `classifyWheel`). |
| `tab-motion.js`, `group-motion.js`, `group-drag.js`, `junctions.js` | Shared tab-motion resolver and frames (`resolveTabMotion`, enter/FLIP/close/pill/slide frames, `createTabSlideTrack`) plus group slide/snap helpers, pure group relocation/cycle guard, omnidirectional resize junctions. |
| `main.qml` | Qt window (1440×900) and CLI args: `--seven`, `--overflow`, `--pin`, `--pin-dock`, `--sidebars`, `--group`, `--settings`, `--bench`, `--shot PATH`, `--keep-open`, `--devtools DIR`, `--no-hot-reload`. Polls the bundle `rev.txt` for 150 ms hot reload. |
| `web.html` | Browser host for the same bundle. |

## Workspace packages (no vendoring)

`apps/compositor/` imports directly from the monorepo workspace packages via Bun workspaces:

- `@turtle.tech/compositor` (`packages/compositor-core/src/index.ts`): shared renderer-agnostic flat-layout core (see `docs/adr/0012-shared-layout-core-and-pane-vantage.md`).
- `@turtle/formula-motion` (`packages/formula-motion/src/horizon/index.ts`): expression-driven motion engine (`just test-formula-motion`).
- `@turtle/svelte-qml` (`packages/svelte-qml/`): Svelte 5 cross-platform runtime for Qt/QML and Web.

## Run and inspect

From the repo root (or `packages/svelte-qml/`):

| Command | What it opens |
| --- | --- |
| `just run` / `just horizon-dev` | **Use this for Stage work:** Qt window + 150 ms hot reload + devtools hub on `http://127.0.0.1:4320` (`SVELTE_QML_DEVTOOLS_PORT`) + browser preview on `http://127.0.0.1:4175/apps/compositor/web.html` (opens automatically; `--no-browser` / `SVELTE_QML_NO_BROWSER=1` skips). Devtools bundles use the Svelte dev build and are slower — don't benchmark through them. |
| `just horizon [args]` | Plain Qt window from `dist/horizon`. Forward args, e.g. `just horizon --seven` or `just horizon --bench`. |
| `just horizon-web` | Browser only, same port 4175. |
| `just horizon-inspect <cmd>` | One-command live Qt + web inspector (`status`, `tree`, `inspect`, `shot`, `click`, `type`, `sheet`, `web-probe`). |
| `just impact <file-or-topic>` | Derived impact & provenance lookup: parity twins, imports, governing ADRs/`DESIGN.md`, prior `docs/bugs/` lessons, and exact test commands. |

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
rule); on macOS it calls `NSHapticFeedbackManager` (`native/haptic/haptic.mm`).
A Force Touch deep click within 32 px of pointer down picks up the pane under
the pointer for a drag, mirroring Linux `hypr-force-drag`: `src/force-touch.js`
(`createForceDrag`) feeds the plugin's `ForceTouch` QML item, whose Cocoa hook
(`native/haptic/forcetouch.mm`) overrides `pressureChangeWithEvent:` on the
window view. Elsewhere, in the browser, and with `--no-haptic` there is no
bridge, so force drag and ticks do nothing.

## Qt and web targets

Both targets render the same `apps/compositor/src/App.svelte`. `build.mjs` builds
the QML bundle by default; `APP=../../apps/compositor/src/App.svelte OUT_DIR=dist/horizon
node build.mjs --web` builds `dist/horizon/web.mjs` for
`apps/compositor/web.html`. The `#platform` import maps to `src/platform.js`
on QML and `src/platform-web.js` in the browser; keep their exports in sync —
`test/theme.test.mjs` asserts the same runtime contract. Shared runtime helpers
`isNativePlatform()`, `resolveAsset()`, `getLaunchArgs()`, `getStorage()`,
`getStorageItem()`, `setStorageItem()`, and `removeStorageItem()` live on `#platform`
(`QtCore.Settings` on Qt with `qmltestrunner` isolation; `localStorage` on Web)
so app code never branches on raw `Qt.*` or browser globals.

The runtime seam (`getRuntimeCapabilities`, `getRuntimePaths`, `ensureRuntimeDir`,
runtime files, `keychainRead/Write/Remove`, `notificationsAvailable`, `notify`,
`generateToken`, `getRuntimeEnv`, service spawn/stop/restart/state/logs/subscribe) is on
both `#platform` targets with exact export parity. On Qt it wraps the
`SvelteQml.Runtime` plugin built by `just runtime` into `dist/native/SvelteQml/Runtime`
(QML import path export lives in the justfile). On Web the bridge is null: capabilities
report `available: false`, `platform: 'web'`, keychain `none`, and every runtime call
returns absent/empty values. **Desktop-only by design:** local hub/connectors, OS
keychain, native notifications, filesystem roots, and onboarding are Qt-only; the web
companion keeps the hub data plane (`trellis-store`/`trellis-stream`) and shows the
intentional "Desktop only" runtime status in Settings instead of opening onboarding.
QML test runs (including `qmltestrunner`) skip runtime bootstrap side effects so stage
and visual suites stay hermetic.

`just run` (or `just horizon-dev`) starts Qt and serves/auto-opens the web
preview; `just horizon-web` is browser only. Intentional differences:
Qt-only `MultiEffect` glass and tab masks are simplified in the browser;
haptics are a no-op in the browser; the web host loads Tailwind from its CDN
(needs network). The root SvelteKit host (`just dev`) is a separate legacy
renderer, not the Horizon target.

Runtime formula overrides (`sheet` / `setFormula` / `resetFormulas`) and stage
commands (`stageSnapshot` / `stageCommands` / `runStageCommand` / `stageAudit` /
`trellisSync`) register only in `DEVTOOLS=1` builds. The web hooks own
`window.horizonFormulas` and `window.horizonStage` /
`window.horizonStageCommands`; a default web build leaves those globals unset. Web persists formula overrides under
`horizon-formula-sheet:v1` in localStorage, separate from settings. Qt persists
settings/stage snapshots through `#platform` (`QtCore.Settings`), while formula
overrides use runtime storage.

**Every Horizon change must work in both targets.** Shared Svelte/JS edits cover
most behavior, but a change is not done until the browser target is verified
too. When touching platform APIs, CSS/token publication, or renderer classes,
update the web modules (`src/platform-web.js`, `src/css-vars.js`,
`src/web-classes.js`, `src/renderer-web.js`) alongside the QML path. Run the QML
gate (`just horizon-check --stage`, plus `--visual` for chrome) **and** a browser
check (`just test-horizon-web`, or the live preview when inspecting visuals).
While iterating use `just horizon-fast <test_name>` and
`pnpm test:e2e:horizon --grep "<case>"`, then run the full gates once. `--stage`
shards across 4 `qmltestrunner` processes by default; `--jobs N` overrides.
Record intentional Qt/web differences here instead of letting them drift.

## Tests

| Gate | Covers |
| --- | --- |
| `just horizon-fast [test...]` | Fast loop while iterating: builds once, runs pure Horizon helper tests plus the named QML stage test(s) (sharded by `horizon-check`). Skip visual/browser gates until the final pass. |
| `just verify-static [--with-build]` | Fast static ratchets against `.agent/budgets.json`: UI barrel ban, `app_qt_leaks=0`, `runtime_coupling=0`, `#platform` parity, Qt V4 calls, stale docs, monolith size/dup counts, **`horizon_a11y_warnings`** (Svelte compile over `apps/compositor`), and bundle/warning budgets. Runs on **pre-commit** and **agent stop** smoke. |
| `just horizon-diagnostics [--fix-prompt] [--fail-on a11y]` | Compile `apps/compositor/**/*.svelte` and emit Svelte compiler warnings (a11y + compile). `--fix-prompt` prints a webcontainer-style agent brief; `--write-rug` saves JSON under `rug/`. |
| `just horizon-check --stage [test...]` | Builds and runs the QML stage suite offscreen, sharded across up to 4 `qmltestrunner` processes by default (`--jobs 1` for serial, `--jobs N` to tune). The suite has ~60 cases: resize clamps, tab split/move/close, drag/drop, pin overlay/morph, workspace slide/retarget, settings, groups, responsive shell, context menus, motion controls. |
| `node --test test/horizon-stage.test.mjs` | Serial wrapper around `qmltestrunner -input test/qml/tst_horizon_stage.qml` offscreen. Skips if `qmltestrunner` is absent. Default `pnpm check` skips this file unless `SVELTE_QML_FULL_STAGE=1` (use `just horizon-check --stage` for the full suite). |
| `node --test test/horizon-*.test.mjs` | Pure helpers (`motion`, `group-motion`, `scroll-motion`, `pin-morph`, `palette`, `settings-*`, `formula-motion`, `formula-sheet`, `app-fixtures`, `layout-ops`, `nav-tree`, pane chrome, tab-strip, clock/meta), plus `test/contributions.test.mjs` and parity/keyframe/fixture suites. Fixture parity reads `horizon-contract` from the resolved `horizon-layout` root and skips when absent. |
| `just test-runtime` | Native `SvelteQml.Runtime` plugin under offscreen Qt (`test/qml/tst_runtime.qml`): per-OS paths, files/modes, keychain file fallback, notifications stub, tokens, service supervision/health/restart/logs. Node runtime tests: `test/runtime-api.test.mjs`, `test/horizon-runtime-{config,bootstrap,app}.test.mjs` (shared fixture in `test/runtime-fixture.mjs`). |
| `just test` / `just test-vm [name]` | All unit tests; VM is the recommended Linux gate (one at a time). |
| `just test-qml-mounts`, `just local-selftest`, `pnpm run agent:smoke` | QML mount/smoke gates. Spread/attribute changes also follow `.cursor/rules/svelte-qml-verification.mdc`. |
| `just test-horizon-web` | Horizon web-target Playwright spec (`e2e/horizon-web.spec.ts`): pane fullscreen (header icon, menu, context menu, shortcut, Escape, nested groups), 24px tab sizing, borderless toolbar field, hide-tab-bar/hide-toolbar settings, animated toolbar presence, pane-level app sidebars (including open/close animation), tab/workspace reveal-underneath + FLIP/pill/clone motion and reduced/instant tiers, Super+G/Super+Shift+G pane grouping, and the keyboard/pin flows in Chromium. |
| `pnpm test:e2e` | Bits DOM parity only — **web-only tests cannot catch QML mount/spread/interaction failures**, so run the QML gate too. |

## Design contracts and history

- Motion/scroll: `docs/artifacts/horizon-motion-parity_design.md` (wheel 112 px,
  reveal-underneath 170 ms Snappy on the shared tab clock, structural Out Expo reflow, semantic motion tokens) and
  `docs/plans/horizon-research-notes.md`.
- Pane chrome: `docs/artifacts/horizon-pane-chrome-contract.md` (per-view
  `viewToolbars`/`viewSidebars` descriptors, toggle placement, sidebar layout
  and gap, toolbar/sidebar presence animation, nested-group naming).
- Other Horizon wedges: `docs/artifacts/horizon-{group-top-drag,pin-morph,responsive-shell,settings-parity,workspace-motion-settings}_design.md` (+ matching `_mockup.html`).
- Backlog: `docs/plans/horizon-consolidation-and-polish.md`; issue specs/diaries:
  `docs/issues/TRL-{3,6,7,8,11,12,15,16,19,20,22,26,27}/`.
- General rules: `docs/testing.md`, `docs/motion.md`, `docs/ui.md`, and the
  bug-report lessons in repo-root `docs/bugs/README.md` (Qt JS lacks newer
  array methods, loose text needs `<text>`, classes don't un-apply, etc.).

## QML pitfalls that cost time

- Qt's V4 engine is older than the browser's: no `.at()`, `.findLast()`,
  `.flatMap()`, or `structuredClone` (see `README.md`).
- Touch, dialog, popover, wheel, and class-removal quirks are recorded in
  repo-root `docs/bugs/README.md` and `docs/testing.md` — check them before
  debugging.
- Mount tests call `clicked()` directly and pass even when something covers the
  control; verify dialogs/menus/popovers/focus/blur/transitions with devtools
  `tree` + `click` + `screenshot` on a real window.
