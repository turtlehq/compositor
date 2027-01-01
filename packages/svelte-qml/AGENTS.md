# @turtle/svelte-qml

Svelte 5 cross-platform runtime (Qt/QML + Web) inside the `turtle-ui` Bun monorepo (`packages/svelte-qml/`).

## Docs spine

- `docs/horizon.md` — **Compositor (Horizon Stage) map**: file ownership, run/inspect commands, workspace packages, tests, contracts. Read this before editing `apps/compositor/`; skill `svelte-qml-horizon` (repo-root `.agents/skills/svelte-qml-horizon/SKILL.md`, mirrored in `.claude/skills/`) carries the short version.
- `docs/adr/` — decisions
- `docs/issues/` — issue diaries
- `docs/plans/` — captured plans
- `docs/devlog/` — shipped narrative
- `docs/artifacts/` — design mocks
- `docs/testing.md` — test gates, QML mount matrix, spread-attribute integrity ([ADR-0002](docs/adr/0002-spread-attribute-integrity.md))

## Dual-target parity

Compositor targets Qt and web from the same `apps/compositor/` source. Do not stop at a Qt/QML-only fix: keep logic shared, update the web-side modules when touching platform/classes/renderer code, and verify both targets. Run the QML gate (`just horizon-check --stage` / `just horizon-check --visual`) and a browser check (`just test-horizon-web` or the live web preview) for Compositor UI changes. While iterating, use `just horizon-fast <test_name>` (build once + pure tests + targeted stage test, stage shards across 4 processes by default) and `bun run test:e2e:horizon -- --grep "<case>"`; run the full gates once before finishing. Document any intentional Qt/web difference in `docs/horizon.md` and `docs/testing.md`.

## Commands

`just install` (at repo root), then:

- `just run` — **default local dev**: Compositor — Qt window + browser preview at `http://127.0.0.1:4175/apps/compositor/web.html` (auto-opens) + devtools hub (`:4320`), all hot reload. `--no-browser` / `SVELTE_QML_NO_BROWSER=1` skips the browser. `just showcase` opens the devtools hub + inspector window + `main.qml` showcase.
- `just local-dev` — single QML window on this machine (`brew install qt`)
- `just local-dual` — web + `main.qml` only (no devtools)
- `just local` / `just local-selftest` — no reload / headless selftest
- `just examples` lists examples; `just example bits` opens one in Qt; `just example bits --web` serves it at `http://127.0.0.1:4176/examples/explore.html`.
- `just horizon-dev` — **Compositor work loop**: Qt window + 150 ms hot reload + devtools hub (`:4320`) + web preview (`:4175/apps/compositor/web.html`). `just horizon` is plain Qt; `just horizon-web` is browser only.
- `just test-vm [name…]` — all suites but glass, on Linux in the `svelte-qml` VM
- `just test-qml-mounts` — offscreen QV4 mount smoke (full App tab tour + each demo entry)
- `src/markdown` — the `Markdown` component and its parser; `src/runs.js` is formatted text inside one `<text>`. Tests: `test/markdown.test.mjs`
- `src/ui` — styled components with shadcn-svelte's names (Button, Input, Sheet, Sidebar…), made of `src/bits`: `docs/ui.md`. Tests: `test/sidebar.test.mjs`
- `just glass` / `just test-glass` — the Mac plugin behind the `glass` and `above-glass` classes (`native/glass`)
- `just haptic` / `just test-haptic` — the `SvelteQml.Haptic` plugin (`native/haptic`) behind trackpad ticks
- `just dev` / `just vm-run` — QML window in the `vm-svelte-qml` VM

Use one of `just run`, `local-dev`, or `dev` per checkout at a time: they share `dist/`.

## Agent pipeline (dual Web + QML)

- `.cursor/rules/svelte-qml-verification.mdc` — verification ladder, spread touches, tab discipline
- `.agent/verify.json` — stop-hook smoke: `bun run agent:smoke` after UI edits

## QML hot reload

`main.qml` polls `dist/rev.txt` by default (`--no-hot-reload` to disable). **Alt+R** forces a remount and shows a short toast.
