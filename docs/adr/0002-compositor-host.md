# 2. The compositor host lives here; `os/compositor` is the desktop switcher

- Status: Proposed
- Date: 2026-10-06
- Deciders: Trent (Turtle Labs)
- Depends on: ADR-0001 (workspaces above the layout engine)
- Related: os-sandbox ADR-0037 (Stage layout as graph entities), ADR-0023 (shell regions), ADR-0024 (shell spaces)

## Context

ADR-0001 fixed the layering — workspaces live _above_ the engine, and the engine
"is intended to become the layout engine inside TurtleOS, a sub-compositor." It
did not say where the **host** (the app that owns graph state, workspaces, and
the stage) lives. Candidates surveyed on 2026-10-06:

| Repo                                  | What it is                                                                                          | Verdict                                                    |
| ------------------------------------- | --------------------------------------------------------------------------------------------------- | ---------------------------------------------------------- |
| **this repo** (`compositor`)         | Svelte 5 engine + SvelteKit demo; published MIT                                                     | **Host lives here**                                        |
| `~/turtle/os/compositor`              | Svelte Grid WM prototype (grid/niri/floating/tabs/stack, SpacePager)                                | **Desktop switcher / mission control**, not the compositor |
| `~/turtle/os/shell`                   | `@trellis/cloud-shell` — Nuxt 4 / Vue cloud launcher (sandbox tray, Studio iframe)                  | Stays the cloud launcher; not a compositor                 |
| `~/turtle/lab/os-shell/shell-builder` | The actual electrobun app ("Trellis Studio"), deps `horizon-layout@^1.0.0` and **patches its dist** | Product app, not the OS compositor                         |
| `~/turtle/os/trellis-studio`          | turtlecode (OpenCode fork), Solid port of horizon-layout, Tauri/Electron                            | Separate lineage                                           |

Two facts decide it. First, the engine is already consumed by hosts that patch
its built output (`shell-builder/scripts/patch-horizon-layout.mjs` adds
`data-view-id` to `TabGroup.svelte`) — host-driven engine changes belong in the
engine's repo, upstream. Second, the host is a _consumer_ of the engine and the
graph; putting it in a separate repo means re-creating the demo skeleton,
electrobun packaging, and the engine import path that already exist here.

The forward direction: this repo relocates wholesale to `~/turtle/os/compositor`
when the Grid WM prototype is archived. Structure chosen now must survive that
move.

## Decision

### 1. This repo is the canonical compositor host

- `src/lib` remains the published, stateless engine (ADR-0001 intact). The
  `files: ["dist"]` publish surface is unchanged; nothing host-related ships in
  the npm package.
- The host lives outside `src/lib` — today `src/routes/compositor/` (route-local
  modules: `graph.ts`, `project.ts`, `ops.ts`, `state.svelte.ts`). It is not a
  nested `apps/` SvelteKit app: the repo _is_ the app, and a nested app would
  become a redundant `os/compositor/apps/compositor` after the move.
- The host owns the graph client, the projected `LayoutConfig`, the workspace
  (space) pager, and the slide transition. The engine receives a `LayoutConfig`
  and never learns about the graph.

### 2. `os/compositor` becomes the desktop switcher

The Grid WM prototype is the **mission control / activities layer**: a spatial
overview over the same `Space`/`Pane`/`Surface` entities, reading the graph
rather than owning layout. Its freeform/zoom modes are the right shape for that.
It is archived as a _compositor_ and retained as a _switcher_.

### 3. The graph is owned elsewhere; the host consumes a duck-typed client

os-sandbox owns the world model (TrellisDB) and the ADR-0037 layout adapter
(`lib/layout/*`). Those modules are pure and depend only on
`{ view, list, upsertEntity, applyDelta, onMutation }`, so the host implements
that interface over the Trellis transport (HTTP `/entities` `/query` + WS
`/realtime`) and the projector/ops run unchanged in the WebView. The in-memory
client in `src/routes/compositor/graph.ts` is the first implementation; the
transport-backed client is the next wedge.

### 4. This repo relocates to `~/turtle/os/compositor`

When the Grid prototype is archived, the repo moves as-is. No absolute paths to
this location, no cross-repo imports; the host imports the engine relatively
(`$lib`) and the graph through its client interface.

## Consequences

Positive:

- One home for the engine, the host, and host-driven engine changes; the
  `data-view-id` class of patch becomes an upstream feature instead of a dist
  patch.
- The published package stays clean and graph-agnostic; `publint` remains green.
- The host/engine boundary is the `LayoutConfig` projection — the same boundary
  the os-sandbox smokes already exercise.

Negative / costs:

- The repo now carries two audiences (library consumers and the compositor);
  lint/check/build must keep serving both.
- The in-memory client must be replaced by the real transport before the host is
  useful; until then the route is a demo.
- `os/compositor` and this repo both touch `Space` concepts until the switcher
  is rebased on the graph; the vocabulary split (space vs workspace, ADR-0024)
  must hold.

## Alternatives considered

1. **Nested `apps/compositor` SvelteKit app in this repo.** Rejected: the repo
   relocates wholesale, so the nested app becomes redundant, and it duplicates
   the SvelteKit app (vite config, deps, install) that already exists.
2. **Build the host from scratch under `~/turtle/os`.** Rejected: re-creates the
   demo skeleton, engine import, and electrobun packaging for no gain.
3. **Host inside `shell-builder`.** Rejected: that is the Trellis Studio product
   app; the OS compositor is a different surface.
4. **Host inside `os/shell` (Nuxt).** Rejected: it is a Vue cloud launcher, not
   a compositor, and would fork the Svelte stack.

## Wedge state (2026-10-06)

Implemented and verified (`pnpm check` clean, `pnpm build` + publint clean):

- `src/routes/compositor/graph.ts` — in-memory duck-typed client.
- `src/routes/compositor/project.ts` — `projectLayout` / `projectViews` /
  `projectSpaceTrack` / `collectPaneIds` (ADR-0037 §3 read path).
- `src/routes/compositor/ops.ts` — `seedDemoGraph`, `splitPane`, `closeTab`,
  `activateTab`, `switchSpace`, `createSpace`, `openSurface` (ADR-0037 §4 write
  path, one op per intent).
- `src/routes/compositor/state.svelte.ts` — the reactive bridge.
- `src/routes/compositor/+page.svelte` — top bar + space pager + slide animation
  - `HorizonLayout`.

Next: the transport-backed graph client; persist engine-internal mutations
(resize/drag) as coalesced ops (ADR-0037 §5).

## Addendum — 2026-10-06: the transport lands

The transport wedge is implemented and verified end to end.

**One new route on the graph side (os-sandbox).** The supervisor exposed reads
(`/graph/entity/:id`, `/graph/entities`) and the SSE bus (`/graph/events`) but no
generic write — only per-noun creates (`/graph/doc|surface|projection`). Added
`POST /graph/mutate`: an atomic `{ facts, links, deleteFacts, deleteLinks }`
delta as one op, attributed from `X-TurtleOS-Agent` / `X-TurtleOS-Session`
headers. Smoke: `lib/graph-mutate.smoke.mjs` (`bun run test:graph-mutate`).

**The client is a cached mirror, not a proxy.** The projector reads
synchronously (`view`/`list` are a pure tree walk), so
`src/routes/compositor/transport.ts` keeps a local mirror of the layout entity
types (`Space`/`Split`/`Pane`/`Surface`) and keeps it fresh:

- `connect()` fills the mirror (`GET /graph/entities?type=`).
- `applyDelta` / `upsertEntity` POST one op, then refresh the mirror and notify.
- `onMutation` opens one SSE stream; each frame refreshes the mirror, then
  notifies subscribers.

This is the local-first shape the doctrine calls for — the host renders from
local state and reconciles from the stream; a dropped connection degrades to the
last good mirror rather than a blank stage.

**Selection.** `?graph=<url>` (quick switching) or `VITE_TURTLE_GRAPH_URL`
(config) selects the transport; unset falls back to the in-memory client with
the seeded demo. Demo data is never written to a live graph unless `?seed=1` is
explicit. A new space creates its own first pane + tab, so a fresh real graph is
usable from the pager's `+`.

**Verification.** `pnpm check` + `pnpm build`/publint clean; `transport.smoke.ts`
(mock supervisor, `bun src/routes/compositor/transport.smoke.ts`) exercises
connect/create/update/delta/list/SSE/ops; and a throwaway end-to-end ran the
client against a live os-sandbox supervisor — create, mirror refresh, SSE
delivery from a second client, and agent attribution all held.

Next: engine-internal mutations (resize/drag) as coalesced ops (ADR-0037 §5),
and the electrobun packaging.

## Addendum — 2026-10-06: the Electrobun wrapper

The native wrapper is scaffolded at `desktop/` and builds and launches.

**Build shape.** `pnpm build:desktop` runs `SVELTE_ADAPTER=static
VITE_STAGE_DESKTOP=1 vite build`. The env gate in `svelte.config.js` swaps
`adapter-auto` for `adapter-static` (SPA fallback, output `desktop/dist`);
`VITE_STAGE_DESKTOP=1` makes the SPA's `/` redirect to `/compositor`
(`src/routes/+page.ts`). `electrobun.config.ts` copies `dist/index.html` and
`dist/_app` into `views/mainview/`; Electrobun's own output lands in
`desktop/build/` (kept separate so the two never collide).

**Main process** (`desktop/src/bun/index.ts`): in the `dev` channel it probes the
Vite dev server and loads it (HMR). Otherwise it serves the bundled SPA over
HTTP from a loopback `Bun.serve` and loads `http://127.0.0.1:<port>/`.

Three gotchas, found by running it, all fixed:

- **`views://` cannot serve the SPA.** `views://mainview/` 404s (no directory
  index) and `views://mainview/index.html` hands SvelteKit the pathname
  `/mainview/index.html`, which matches no route — blank stage. A loopback HTTP
  server gives a real origin and a pathname of `/`; it also gives the graph
  transport (fetch + SSE) an origin. The server applies SPA history fallback.
- **The web root is relative to the bundled main**, which lives at
  `<Resources>/app/bun/index.js`, not `<Resources>/main.js` — so the SPA is
  `../views/mainview/` from `import.meta.url`, and the pathname must be
  `decodeURIComponent`-ed (app names contain spaces).
- **The dev URL must use `localhost`, not `127.0.0.1`** — Vite binds IPv6
  loopback on macOS.

**Verified:** `pnpm check` and `pnpm build`/publint stay clean; `pnpm
build:desktop` writes `desktop/dist`; `hutch electrobun build` produces
`build/dev-macos-arm64/turtleOS Stage-dev.app` and a stable `.dmg`; the app was
launched in both modes — dev against Vite (HMR connected) and bundled (SPA served
from the loopback server; `/`, `/compositor`, and `_app` assets all 200).

**Scaffold, not a product.** Menus, global shortcuts, an icon set
(`desktop/icon.iconset` — Electrobun warns until present), signing/notarization,
and wiring `STAGE_GRAPH_URL` through to the host are follow-ups.

## Addendum — 2026-10-06: groups are graph-backed in the host

ADR-0001's `groupLayouts` map was the one layout concept with no graph
representation in the host: `ViewMeta.isGroup` was dead metadata, `buildNode`
never recursed, and `ops.ts` had no group ops. The gap is closed by porting the
os-sandbox adapter's P2 group model:

- **`wrapTabInGroup`** (`ops.ts`) — one atomic op: create a child Space + Pane
  holding the tab, replace the tab with a `kind: 'group'` Surface whose `ref` →
  the child space, and mark the child `parentSpace` so it stays out of the
  desktop pager (`projectSpaceTrack` / `switchSpace` filter it).
- **`ungroupTab`** — the inverse: lift the child tabs back into the pane,
  archive the group and child space, one op.
- **`projectGroupLayouts`** (`project.ts`) — `{ [groupSurfaceId]: LayoutConfig }`,
  the map the engine's `groupLayouts` prop consumes. **Recursive**: a group
  nested inside a group's child space is flattened into the same map, so
  arbitrary depth renders (a `visited` guard stops cycles).
- **`projectViewsDeep`** — view metadata for the space plus every nested group
  space, at any depth.
- The route passes `groupLayouts` to `<HorizonLayout>` and renders a group tab as
  a nested `<HorizonLayout>` (a layout within a layout), with Group/Ungroup
  actions.

`isGroup` is live. Verified by `src/routes/compositor/group.smoke.ts` (wrap is one
op, nested projection, pager exclusion, ungroup restore) and the desktop build.

## References

- ADR-0001 — workspaces above the layout engine.
- os-sandbox ADR-0037 — Stage layout as graph entities (the adapter this host
  consumes).
- `src/lib/HorizonLayout.svelte` — `config` (bindable), `views`, `groupLayouts`.
- `src/routes/demoState.svelte.ts` — the localStorage workspace layer this
  replaces with graph state.
- `src/routes/WorkspaceBar.svelte` — the workspace strip, predecessor of the
  graph-backed space pager.
