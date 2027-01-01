# turtleOS Stage — Electrobun wrapper

Native shell for the Stage host at `src/routes/+page.svelte` (workspace pager +
HorizonLayout). Electrobun owns a Bun main process and a system webview; the
webview loads either the Vite dev server (HMR) or the bundled adapter-static SPA.

See [docs/adr/0002](../docs/adr/0002-compositor-host.md) for host/engine split.
Graph projection code lives under `src/routes/compositor/` (library for ops/tests);
the UI is unified at `/`.

## Layout

```
desktop/
  electrobun.config.ts   app metadata + bundle/copy map
  hutch.config.ts        hutch run scripts (prepare/dev/build)
  src/bun/index.ts       main process — window + dev-server detection
  dist/                  adapter-static SPA output (gitignored)
  build/                 Electrobun output, e.g. build/dev-macos-arm64/ (gitignored)
```

## Prerequisites

[Hutch](https://hutch.blackboard.sh/electrobun/guides/quick-start/) (the
Electrobun toolchain):

```bash
curl -fsSL https://hutch.blackboard.sh/hutch/install.sh | sh
```

## Run

```bash
# from the repo root
just run            # starts Vite if needed, then Electrobun → localhost:7777 (HMR)
just dev            # browser-only Vite (no native window)
just stop           # quit a running wrapper
```

`pnpm desktop` runs the same flow as `just run` (`scripts/stage-dev.sh`).

**Agent desk logs** (Cursor debugging, not product UI): `rug/stage-desk.log` (Vite +
main process) and `rug/stage-renderer.log` (webview console/errors). See
`.cursor/rules/stage-desk-logs.mdc`.

Static bundle (no HMR): `pnpm build:desktop` then run Electrobun with Vite stopped — the main
process falls back to `desktop/dist/`.

## How the view is chosen

`src/bun/index.ts` loads the Vite dev server when it is reachable
(`STAGE_DEV_URL`, default `http://localhost:7777/`). Otherwise it serves the
bundled SPA over HTTP from a loopback `Bun.serve` and loads
`http://127.0.0.1:<port>/` — `views://` cannot serve the SPA root, and a real
origin is what future graph transport wants.

Browser and Electrobun both open `/` (same workspace state; the **Demo**
workspace is the seeded IDE layout).

## The graph (follow-up)

Graph client modules remain under `src/routes/compositor/`. Wiring
`?graph=` / `VITE_TURTLE_GRAPH_URL` into workspace state is not done yet;
`/compositor?graph=…` redirects to `/?graph=…` for bookmark compatibility.

## Static desktop build only

```bash
pnpm build:desktop   # SVELTE_ADAPTER=static vite build
```

Output: `desktop/dist/` (`index.html` fallback + `_app/`). This is what
`electrobun.config.ts` copies into `views/mainview/`.

## Notes

- Electrobun warns `macOS icon source not found: desktop/icon.iconset` until an
  icon set is added; the build still completes.
- The wrapper is a scaffold: dev-server detection, the bundle/copy map, and a
  native window. **View → Toggle Developer Tools** (⌘⌥I) opens Web Inspector;
  packaging/signing remain follow-ups.
