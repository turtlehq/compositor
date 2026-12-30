# 13. Self-similar UI: entities, projections, and one stage contract

- Status: Proposed
- Date: 2026-12-30
- Deciders: Trent (Turtle Labs)
- Related: [ADR-0001](./0001-workspaces-above-layout-engine.md), [ADR-0008](./0008-surface-color-and-inset-hierarchy.md), [ADR-0011](./0011-pin-overlay-and-coalesced-ops.md), [ADR-0012](./0012-shared-layout-core-and-pane-vantage.md), [ADR-0015](./0015-turtleos-apps-ontology-and-projections.md), [ADR-0016](./0016-gestures-events-and-shortcuts.md), svelte-qml [ADR-0001](../../svelte-qml/docs/adr/0001-layered-architecture-and-primitive-contract.md)
- Visual: [adr-0013-self-similar-ui_aid.html](../artifacts/adr-0013-self-similar-ui_aid.html) · [pane chrome aid](../artifacts/adr-0013-pane-chrome_aid.html)

## Context

Four requests kept pointing at the same gap:

1. Hover thumbnail previews on tabs, and a mentions popup on `@`.
2. A location bar that resolves graph entities, files, and commands as suggestions.
3. An agent (`turtleos/packages/turtle-agent`) that knows what is on screen (panes, their contents, arrangement, and how long a workspace has been open) and can act on it: split and move panes, open tabs, create workspaces, change styles and shortcuts.
4. Dragging things between panes and apps, including grabbing a mention and dropping it into a new pane.

The instinct is that because these are interconnected, and because the UI is fractal (L0 to L3, app tabs sharing the window tab vocabulary), they belong at the root. That is half right: the **contracts and primitives** belong at the root. The **policies and domain state** do not.

Two naive placements both fail:

| Option | Why not |
| --- | --- |
| Put it in the compositor | The compositor would own app semantics and miss the web target; svelte-qml Horizon and the browser would drift apart |
| Copy it into each app | Tab chrome, mentions, drag, and overlays drift per app; cross-app drag has no shared payload |

The live apps in question are `turtleos/packages/turtle-agent` (the daily client; its web frontend already uses `HorizonLayout` in Svelte 5) and `turtleos/packages/prose-qml` (the native editor). `trellis-agent-react` is an old React task-list demo and is not part of this.

## Decision

There are three roots, plus one client. The agent is a client, not a fourth root.

### 1. One entity model, climbed through projections

An entity is URI-addressed (`turtle://…`, a file path, an app id). Everything a user can mention, open, or drag is one. The same entity is shown at different projections:

```
pill  →  card  →  view  →  pane  →  window  →  workspace
```

- A **mention** is the smallest projection. A hover thumbnail, a search result, a location-bar suggestion, and an agent's "look at this" are other projections of the same entity.
- A **drag payload** is the entity reference (plus optional origin metadata). The drop target decides the projection: insert pill, open tab, split pane, float window, pin.
- This is the only mechanism for dragging mentions out, tabs between panes, and items between apps. `Stage.svelte`'s `externalDragMove/End` payload is the seam; it is formalized as this entity payload with typed targets.
- Thumbnail previews are a projection of a view-snapshot provider (`viewThumbnail(viewId)`), rendered in the root overlay host.

### 2. Three layers, each with a single owner

| Layer | Owns | Lives in |
| --- | --- | --- |
| **Chrome & primitives** | Tabs, pane cards, overlays/portal, mention input (`@` popup), combobox, location bar, entity pill/card | `svelte-qml/src/bits` and the shared layers above it. App tabs and window tabs use the same component; only the state owner differs |
| **Provider / resolver registry** | `resolve(query) → EntityRef[]`, projections, and actions (`open`, `split`, `insert`, `pin`) | One platform-agnostic JS module. Providers: graph search, files, recents, commands, currently open tabs |
| **Host contract** | Serializable `StageSnapshot` (workspaces → panes → tabs → views → focus, dwell timestamps, focus history) + `StageCommands` (open, move, split, resize, style, shortcut, new workspace) + event stream | `src/lib/core`, growing from `operations.ts`, `onStageReady`, and `layoutOps`. Commands are undoable and coalesced like ADR-0011 |

Pane chrome follows [horizon-pane-chrome-contract.md](../../svelte-qml/docs/artifacts/horizon-pane-chrome-contract.md) v0.3: the app supplies per-pane toolbar, sidebar, bottom slot, and icon rail descriptors plus content renderers (for example a file tree, timeline, or devtools); Stage owns the frame, placement, alignment, motion, chrome state in `StageSnapshot`, and the `chrome.*` commands that the pointer, keyboard, and agent all call. Floating documents reuse the `window` projection and the same chrome inside the floating frame; floating tool palettes use the root overlay host.

The resolver is why mentions, the location bar, and the agent's lookup are one feature instead of three:

- Typing `@` in prose, in a comment, or in the location bar calls the same `resolve()`. Enter accepts; the surrounding context decides the projection.
- Graph candidates come from the same source everywhere: `GET /search` and `GET /files?sort=frecency` on `graphd`. `packages/mention-input` (TRL-181) is the proven Qt reference: `MentionController` with an injectable async provider, a generation counter that discards stale replies, `basePath`-relative shortening, and Markdown anchor serialization.
- Known gaps to carry, not rediscover: `graphd` ignores `scope` and `knownPaths` (TRL-187), wider recents and mentionable types wait on TRL-45 / TRL-189.
- The svelte-qml path needs the JS twin of the controller so the same behavior runs in Qt and web. The Qt-native twin stays available for native surfaces such as `<prose>`.

### 3. One overlay host at the root

Popovers, mentions, thumbnails, menus, and drag ghosts all escape pane and tab-strip clipping through the same overlay/portal host in both targets. The shell owes the feature an unclipped layer and correct z-order; the feature brings its own state. Keyboard arbitration (popup gets arrows/Enter/Escape before pane shortcuts) and focus scoping are part of the same host contract.

### 4. The agent is a client of the same contract

- **Observation:** the agent reads the same `StageSnapshot` and event stream the stage renders from. "What is on screen, what is inside each pane, how it is organized, how long we have been in this workspace" is a query, not screen scraping. Listener registrations and user activity feed the same history.
- **Action:** its tools map onto the same `StageCommands` the pointer and keyboard invoke. There is no parallel automation API, so agent actions and user actions cannot drift.
- **Trust:** commands mutate user-owned state. Style and shortcut changes from the agent are visible and confirmable (same treatment as an undoable user edit, with an auditable origin on the command). User drags stay trusted and direct; agent calls are permission-scoped.
- **Ownership:** the agent loop, tools, and history stay in `turtle-agent`'s server. The bridge that maps its tools to stage commands is a thin adapter, not compositor code. The compositor does not import or know about the agent.

### 5. Where the fractal boundary holds

Root = contracts, primitives, and the live stage model. Apps own their domain state and choose how to render a projection, but do not re-implement tab chrome, mentions, overlays, or drag payloads. Otherwise the compositor absorbs app semantics and Qt becomes the only real platform.

## Alternatives considered

| Option | Why not |
| --- | --- |
| Mentions live in `prose-qml` | The popup is the smallest projection of a general resolver; an input primitive in `bits` serves mentions, location bar, comments, and agent lookup in both targets |
| Agent integration in the compositor | Couples the shell to one app; a client of the same contract gives awareness and control without ownership |
| Separate agent-only tool API | Two mutation paths diverge; the agent would be able to do things the UI cannot and vice versa |
| Fully self-similar runtime (apps are stages all the way down) | Recursion belongs in the entity/projection model, not in module ownership. A stage inside a view stays a view to the host |

## Consequences

**Positive**
- Mentions, location bar, hover thumbnails, and drag-to-pane share one resolver, one overlay host, and one projection vocabulary.
- The agent's situational awareness and abilities are the same contract the UI uses; no duplicate state.
- `turtle-agent`'s web frontend already uses `HorizonLayout`, so the stage contract gets a second real consumer immediately.

**Costs and risks**
- The host contract has to be extracted and versioned before the agent adapter is useful; doing it piecemeal risks a second API growing inside `turtle-agent`.
- Style/shortcut mutations need undo and permission design up front.
- Qt/web parity applies to every new root primitive (mention input, location bar, overlay host).
- `prose-qml` embedding is Qt-only until `prose-web` exists; do not let the rich editor block the primitive layer.

## Rollout

1. **Core contract.** Promote the `externalDrag*` payload and pane/tab operations to an explicit, serializable `StageCommands` set with undo.
2. **Entity and resolver registry.** Entity refs, projection descriptors, providers (graph, files, recents, commands, open tabs), and actions.
3. **Primitives.** Mention input and location bar on the resolver, in `svelte-qml` for Qt and web; overlay host handles popup placement and keyboard.
4. **Agent adapter.** Expose `StageSnapshot` + commands + events as a host endpoint; map `turtle-agent` tools onto it.
5. **`<prose>`.** Only after the Qt module load, theme-token sync, focus ownership, and popup layering seams are proven in a small spike. Web twin (`prose-web` / Tiptap) comes later.

**Spike note (2026-12-30).** In a short spike at `/Users/trentbrew/turtle/lab/sandbox/qml-monaco`, two editor surfaces both embedded inside Horizon Stage wells: `monaco-qt` (PyPI, wrapping `QWebEngineView`) in code panes and `prose-qml` in a Markdown pane, side by side with the stage's tabs, split, drag, and resize. `prose-qml` renders its native block editor (toolbar, slash menu, callouts, tables, code blocks) and loads as a QML module. That proves both Qt editor surfaces are available now. It does not prove theme-token sync from `--hl-*`, focus and popup ownership (mention popup, floating toolbar, slash menu) across the native QML and web-view boundaries, or a web host; those seams stay open, and Monaco's JS core is a candidate shared config surface for the web twin.

## Verification plan

1. `src/lib/core` exports a snapshot type and a command set; every existing layout operation is expressible as one command, and a round-trip snapshot → command → snapshot is deterministic.
2. The same drag payload opens a tab, splits a pane, inserts a pill, or floats a window depending only on the drop target.
3. One resolver answers `@` in a bits input, in the location bar, and for the agent adapter with the same fixture results in Qt and web.
4. Thumbnail preview and mention popup both render above pane and pin chrome without clipping in both targets.
5. Agent adapter tests drive a split, a tab move, and a workspace create through commands, and the UI shows the same resulting state and undo entries as a user action.
6. Every gate in the repo's Qt + web parity rules passes for primitives touched.

## Open questions

- **Package boundary.** Does the resolver and entity layer ship inside svelte-qml's layer 2 or as its own package shared by `turtle-agent`, compositor, and svelte-qml?
- **Host transport.** Is the stage endpoint local HTTP/SSE from `turtle-agent`'s server, or an in-process bridge when the agent runs inside the svelte-qml host?
- **Permission shape.** Which commands are free for the agent (focus, open, split) versus confirm-first (styles, shortcuts, layout rewrites)?
- **Projection rendering for the web twin.** How much of `prose-qml`'s projection of entities maps one-to-one to a Tiptap node without forcing a shared visual contract too early?
- **Editor host.** Both `monaco-qt` and `prose-qml` load in Qt stage wells. Which pane kinds use which editor (code panes on Monaco, prose panes on `prose-qml`)? Can Monaco's JS core and theme config be shared with the web host, and how do mention popups and floating toolbars layer over the native QML and web-view boundaries?
