# svelte-qml

Trellis-tracked product repo. Agent context: `.trellis/agents/AGENTS.md` (after `trellis init`).

## Docs spine

- `docs/horizon.md` — **Horizon Stage map**: file ownership, run/inspect commands, generated core, tests, contracts. Read this before editing `examples/horizon/`; skill `svelte-qml-horizon` (repo-root `.agents/skills/svelte-qml-horizon/SKILL.md`, mirrored in `.claude/skills/`) carries the short version.
- `docs/adr/` — decisions
- `docs/issues/` — issue diaries
- `docs/plans/` — captured plans
- `docs/devlog/` — shipped narrative
- `docs/artifacts/` — design mocks
- `docs/testing.md` — test gates, QML mount matrix, spread-attribute integrity ([ADR-0002](docs/adr/0002-spread-attribute-integrity.md))

## Dual-target parity

Horizon targets Qt and web from the same `examples/horizon/` source. Do not stop at a Qt/QML-only fix: keep logic shared, update the web-side modules when touching platform/classes/renderer code, and verify both targets. Run the QML gate (`just horizon-check --stage` / `just horizon-check --visual`) and a browser check (`just test-horizon-web` or the live web preview) for Horizon UI changes. While iterating, use `just horizon-fast <test_name>` (build once + pure tests + targeted stage test, stage shards across 4 processes by default) and `pnpm test:e2e:horizon --grep "<case>"`; run the full gates once before finishing. Document any intentional Qt/web difference in `docs/horizon.md` and `docs/testing.md`. The legacy root SvelteKit host (`src/routes`) is separate; mirror user-facing behavior there too when it applies.

## Commands

`just install`, then:

- `just run` — **default local dev**: Horizon Stage — Qt window + browser preview at `http://127.0.0.1:4175/examples/horizon/web.html` (auto-opens) + devtools hub (`:4320`), all hot reload. `--no-browser` / `SVELTE_QML_NO_BROWSER=1` skips the browser. `just showcase` is the previous default: devtools hub + inspector window, browser tab at `http://127.0.0.1:4173/web.html` (auto-open), and `main.qml` showcase. For `just showcase`, `--no-glass` / `SVELTE_QML_NO_GLASS=1` draws plain panels on QML and the browser, for parity checks. The browser alone uses `web.html?no-glass`.
- `just local-dev` — single QML window on this machine (`brew install qt`)
- `just local-dual` — web + `main.qml` only (no devtools)
- `just local` / `just local-selftest` — no reload / headless selftest
- `just examples` lists examples; `just example bits` opens one in Qt; `just example bits --web` serves it at `http://127.0.0.1:4176/examples/explore.html`. Agent and Horizon still use `just agent` / `just horizon`. Builds go to `dist/explore`, so this can sit next to `just local-dev`.
- `just horizon-dev` — **Horizon Stage work loop**: Qt window + 150 ms hot reload + devtools hub (`:4320`) + web preview (`:4175/examples/horizon/web.html`). `just horizon` is plain Qt; `just horizon-web` is browser only. File map, tests and gotchas: `docs/horizon.md`.
- `just test-vm [name…]` — **run tests with this**: all suites but glass, on Linux in the `svelte-qml` VM, one run at a time. How it works: `docs/testing.md`
- `just test-qml-mounts` — offscreen QV4 mount smoke (full App tab tour + each demo entry)
- `src/markdown` — the `Markdown` component and its parser; `src/runs.js` is formatted text inside one `<text>`. Tests: `test/markdown.test.mjs`
- `src/ui` — styled components with shadcn-svelte's names (Button, Input, Sheet, Sidebar…), made of `src/bits`: `docs/ui.md`. Tests: `test/sidebar.test.mjs`
- `just glass` / `just test-glass` — the Mac plugin behind the `glass` and `above-glass` classes (`native/glass`), and its tests with real panels; `local` and `run` build it first
- `just haptic` / `just test-haptic` — the `SvelteQml.Haptic` plugin (`native/haptic`) behind trackpad ticks; Horizon uses it through `src/haptics.js` (no-op off Linux). `--no-haptic` / `SVELTE_QML_NO_HAPTIC=1` turns ticks off; `local` and `run` build it first
- `just dev` / `just vm-run` — QML window in the `vm-svelte-qml` VM

Use one of `just run`, `local-dev`, or `dev` per checkout at a time: they share `dist/`.

## Agent pipeline (dual Web + QML)

- `.cursor/rules/svelte-qml-verification.mdc` — verification ladder, spread touches, tab discipline
- `.agent/verify.json` — stop-hook smoke: `pnpm run agent:smoke` after UI edits

## Web preview in the VM

With QML on `just dev`, run `just web-vm` on the Mac and `just web-vm-open` to load Chromium on the guest at `http://10.0.2.2:4173/web.html` (Mac dev server via QEMU NAT).

## QML hot reload

`main.qml` polls `dist/rev.txt` by default (`--no-hot-reload` to disable). **Alt+R** forces a remount and shows a short toast.
