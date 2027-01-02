# turtle-ui

Bun workspace monorepo for the Turtle cross-platform Svelte 5 UI runtime (Qt 6 / QML + Web DOM) and the TurtleOS Compositor (**Horizon Stage**).

Repository: <https://github.com/turtlehq/ui>

## Workspace layout

| Package / App | Name | Role |
| --- | --- | --- |
| `packages/svelte-qml/` | `@turtle/svelte-qml` | Svelte 5 cross-platform runtime for Qt 6 / QML and Web DOM, Tailwind utility lowering (`tw.js` ↔ `web-classes.js`), 56 shadcn-shaped `src/ui` components, Bits primitives, and declarative `contributions.js` registries. |
| `packages/compositor-core/` | `@turtle.tech/compositor` | Renderer-agnostic flat-layout docking engine (`LayoutConfig`, splits, tab groups, maximize, drag/drop ops). |
| `packages/formula-motion/` | `@turtle/formula-motion` | Expression-driven motion engine powering Horizon Stage curves and runtime formula sheets. |
| `apps/compositor/` | `@turtle/compositor-app` | Horizon Stage (TurtleOS Compositor), targeting both Qt desktop and Web DOM from a single Svelte 5 source tree. |
| `archive/` | — | Archived prototypes and legacy hosts (`ladybird`, `compositor-v0`, `legacy-web`, `legacy-desktop`). |

## Quick start

```bash
just install                # bun install across all workspaces
just run                    # Compositor: Qt window + 150 ms hot reload + devtools (:4320) + web preview (:4175)
just compositor-web         # Browser-only preview (:4175/apps/compositor/web.html)
```

## Checks and tests

```bash
just test                   # All workspace unit tests
just verify-static --with-build  # Static ratchets (UI barrels, Qt leaks, #platform parity, V4 calls, stale docs, bundle/warnings)
just horizon-check --stage  # QML stage test suite (sharded offscreen qmltestrunner)
just horizon-check --visual # QML visual chrome suite
just test-compositor-web    # Playwright browser regression suite (e2e/horizon-web.spec.ts)
just impact <file|topic>    # Derived parity twins, ADRs, bug lessons, and targeted tests
```

## Architecture highlights

- **Dual-target Qt + Web parity:** `apps/compositor/` renders identically on Qt 6/QML and the browser from one source tree. Platform and styling differences live behind `#platform` (`packages/svelte-qml/src/platform.js` ↔ `packages/svelte-qml/src/platform-web.js`), `packages/svelte-qml/src/tw.js` ↔ `packages/svelte-qml/src/web-classes.js`, and `packages/svelte-qml/src/css-vars.js`.
- **Declarative contributions (ADR-0019):** `@turtle/svelte-qml/contributions.js` exports renderer-agnostic `createMenuRegistry()` and `createSettingsRegistry()`. Domain modules declare menu commands and settings schemas as data; the shell owns one `<PopupMenu>`, one `<SettingsDialog>`, persistence, and validation.
- **Data + command plane (ADR-0013 / ADR-0016 / ADR-0017 / ADR-0018):** `apps/compositor/` routes keyboard, UI, and agent actions through one validated `StageCommands` bus (`apps/compositor/src/commands/stage-commands.js`) and data-driven keymap (`apps/compositor/src/model/keymap.js`), exposes `#horizon-stage-devtools` (`DEVTOOLS=1` only), syncs local-first snapshots/settings/formulas with a TrellisDB Hub (`apps/compositor/src/model/trellis-store.js`), and surfaces validation diagnostics in the in-compositor Problems panel (`Mod+Shift+M`).
- **Mechanical ratchets:** `just verify-static` enforces budgets in `.agent/budgets.json` — zero UI barrel imports, zero raw Qt leaks in `apps/`, zero `#platform` export drift, zero Qt V4 banned calls, zero stale doc paths, compositor Svelte **a11y** warning ceiling, and bounded bundle size/warnings. The Horizon web bundle budget measures minified non-watch builds (`build.mjs --web`), which are what browsers download; watch builds stay readable. Pre-commit (`lefthook`) and agent stop smoke run the fast gate automatically.

## Documentation

- [`DESIGN.md`](DESIGN.md) — product UI tokens and layer hierarchy
- [`AGENTS.md`](AGENTS.md) — contributor and agent workflow rules
- [`packages/svelte-qml/docs/ui.md`](packages/svelte-qml/docs/ui.md) — `src/ui`, `src/bits`, blur/mask utilities, and contribution registries
- [`packages/svelte-qml/docs/horizon.md`](packages/svelte-qml/docs/horizon.md) — Horizon Stage file map, live commands, Qt/web parity, and test gates
- [`packages/svelte-qml/docs/testing.md`](packages/svelte-qml/docs/testing.md) — testing matrix and mount safety
- [`docs/adr/`](docs/adr/) — architecture decision records
- [`docs/bugs/README.md`](docs/bugs/README.md) — bug reports and lessons learned

## License

MIT
