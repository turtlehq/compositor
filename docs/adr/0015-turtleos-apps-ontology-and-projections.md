# 15. TurtleOS apps: ontology, CLI and GUI projections

- Status: Proposed
- Date: 2026-12-30
- Deciders: Trent (Turtle Labs)
- Related: [ADR-0001](./0001-workspaces-above-layout-engine.md), [ADR-0008](./0008-surface-color-and-inset-hierarchy.md), [ADR-0012](./0012-shared-layout-core-and-pane-vantage.md), [ADR-0013](./0013-entity-projections-and-stage-contract.md), [ADR-0016](./0016-gestures-events-and-shortcuts.md), [ADR-0017](./0017-app-command-surface-permissions-trust.md), [ADR-0018](./0018-app-state-identity-events-undo.md), [ADR-0019](./0019-app-contributions-versioning-conformance.md), svelte-qml [ADR-0001](../../svelte-qml/docs/adr/0001-layered-architecture-and-primitive-contract.md)
- Visual: [adr-0015-turtleos-apps_aid.html](../artifacts/adr-0015-turtleos-apps_aid.html)

## Context

ADR-0013 defines the root contracts: one URI-addressed entity, a projection ladder, a resolver registry, pane chrome, and one stage snapshot and command set. It leaves open what an **app** is in TurtleOS.

Four questions kept coming up:

1. Are apps plugins or Chrome-style extensions, or something closer to desktop app bundles?
2. Do apps own their own ontology, or does the root define a universal schema?
3. Can one app be projected as both a GUI and a CLI, so agents have a first-class surface?
4. What does the package and file structure look like?

The existing `turtleos/packages` layout has real apps (`turtle-agent`, `prose-qml`, `music`), libraries (`mention-input`, `turtle-graph`), and tools (`turtle-cli`). Without an app model, each one invents its own manifest, command surface, and agent integration.

## Decision

An app is a self-contained package that registers into the root contracts. It owns its domain ontology, state, and commands, and projects one command surface through GUI, CLI, and agent clients.

### 1. App, not plugin or browser extension

An app is closer to a desktop app bundle with a VS Code-style contribution manifest than to a Chrome extension or host plugin.

| | Chrome extension or plugin | TurtleOS app |
| --- | --- | --- |
| Identity | Script attached to a host | Package with id, name, icon, version, targets, capability scopes (ADR-0017) |
| UI | Injects into host DOM or patches host | Contributes views and host-rendered pane chrome descriptors through Stage (ADR-0019; custom `chromeSlots` v1.1) |
| State | Often reads host state directly | Owns domain state and optional server; reads stage through `StageSnapshot` |
| Actions | Arbitrary host calls | Typed app commands (capability and confirmation scoped) and `StageCommands`, same path as the agent |
| Packaging | Manifest and scripts | Shared Svelte source, optional CLI, Qt, and server entries |

Apps do not inject DOM or QML into another app's chrome. Plugins can exist inside an app later; the app is the installable unit. Disabling an app removes its contributions and other apps keep working.

### 2. Each app owns its ontology

The root knows only the thin entity and projection contract: `EntityRef` (URI, kind, title, icon), the projection ladder, resolver interface, and stage commands. It does not know what a symbol, block, track, or diagnostic means.

| Layer | Owns | Examples |
| --- | --- | --- |
| Root | `EntityRef`, projections, resolver interface, stage commands, overlay host | `turtle://...`, open, split, pin |
| App | Namespaced kinds, relations, invariants, commands, settings, storage, view semantics | Code: `code:file`, `code:symbol`, `code:diagnostic`. Prose: `prose:document`, `prose:block`. Music: `music:track`, `music:album`. Agent: `agent:conversation`, `agent:message` |

An app declares its ontology in its contribution manifest:

```js
ontology: {
  kinds: {
    'code:file': { label: 'File', icon: 'file', projections: ['pill', 'card', 'view'] },
    'code:symbol': { label: 'Symbol', icon: 'symbol', projections: ['pill', 'card'] },
    'code:diagnostic': { label: 'Diagnostic', icon: 'alert-triangle', projections: ['pill', 'card'] }
  },
  relations: {
    'code:defines': { from: 'code:file', to: 'code:symbol' },
    'code:reports': { from: 'code:file', to: 'code:diagnostic' }
  }
  // actions removed: entity actions are commands with appliesTo (ADR-0017)
}
```

Rules:

- **Namespaced kinds.** `code:file` and `prose:file` do not collide. The root never joins app relations.
- **Outward, an `EntityRef` and small summary.** Other apps can mention, drag, or pin an entity without understanding its schema.
- **Inward, a query or reference.** The app's provider resolves it and its views render it.
- **Shared upper vocabulary is root-owned (ADR-0019, supersedes the earlier optional sketch).** The root publishes versioned `shared@1` kinds. An app declares a one-way mapping from its native kind (`code:file` maps to `shared:file`) so search, recents, pins, mentions, and agent lookup work across apps. Unmapped kinds still render generic cards and pins through `EntityRef`.
- **Unknown kinds degrade.** If an app is missing or a kind is unknown, the root renders a generic pill or card from URI, title, and icon, and can offer to install the app.

The test: if the root needs a field to lay out a pane or resolve a query, it belongs at root. If the root needs a field to understand what the thing means, it belongs to the app.

### 3. One domain core, projected as GUI, CLI, and agent tools

Every app is a domain core plus one typed command surface, projected through clients. The CLI is not a sidecar or a wrapper around the GUI.

```
                    app core
        ontology · state · commands · capabilities
              /            |             \
         GUI client    CLI client     agent client
       (Stage views)  (argv / --json)  (same commands)
```

- **GUI client:** Svelte views on svelte-qml primitives, host-rendered pane chrome descriptors, drag and drop, shortcuts. Custom `chromeSlots` renderers are deferred to v1.1 (ADR-0019). Runs in Stage on Qt and web.
- **CLI client:** argv adapter over the same command handlers. Human text by default, `--json` and NDJSON for structured output, stable exit codes, stdin entity refs. Canonical public spelling is `turtle app <id> <command>`; generated per-app binaries are optional TurtleOS PATH shims (ADR-0017).
- **Agent client:** tool definitions generated from the same command descriptors, same capability grants and confirmation gate, same origin tagging. No second automation API.
- **Optional HTTP/server client:** an app can run its own server and expose the same commands over HTTP/SSE. The host never imports it.

The test: every app GUI action has a command verb with a JSON shape, and every CLI command can be represented as an entity or stage projection. Host chrome actions such as toggling the sidebar or splitting a pane are root `StageCommands` with stage undo, not app commands (ADR-0013, ADR-0019). If only one is true, the app has a hidden surface.

#### Command surface conventions

- **Non-interactive by default.** Prompts and confirmations only on a TTY or when explicitly requested. Agents get deterministic output.
- **`--json` everywhere.** Every command returns typed data, especially `EntityRef`s, so output pipes into another app or opens in a pane.
- **Entity refs in and out.** Commands accept URIs and print URIs. A CLI result can become a mention, location-bar item, or new pane.
- **Capabilities and confirmation on commands (ADR-0017, supersedes the earlier `free` / `confirm` permission model).** Commands declare capability scopes (`fs:read`, `fs:write`, `graph:write`, `stage:commands`, and others) plus `confirm: "free" | "confirm"`. The host gateway gates capabilities, records confirmation per origin, shows an inline dialog in the GUI, prompts on a CLI TTY or fails exit 3 without `--yes`, and requires a human approval token for agents.
- **CLI shape is settled (ADR-0017).** The canonical public CLI is `turtle app <id> <command>` for macOS, scripts, and agents, attached or detached. Each app also gets a generated per-app binary as an opt-in TurtleOS PATH shim over the same adapter; it stays off the default macOS PATH and never overwrites existing binaries such as `music` or `agent`.
- **Help, completion, and schemas from descriptors.** The command manifest is the source for `--help`, shell completion, and agent tool schemas.
- **`--dry-run` for mutating commands.**
- **Streams and exit codes.** Stdout is data, stderr is diagnostics, exit codes are stable. Long-running commands can stream NDJSON events.
- **Stage-aware when attached.** `open`, `split`, `focus`, `pin` map to `StageCommands` and enter undo with the user origin. Without a stage, they return the ref or open the app's own window.

Example CLI surface:

```sh
turtle app code open src/main.js             # opens a pane in the stage, prints EntityRef
turtle app code search "paneChrome" --json   # structured results for an agent or pipe
turtle app code split --view code.editor     # stage command if a stage is attached
turtle app code format src/main.js --dry-run

turtle app prose open turtle://note/123
turtle app prose blocks turtle://note/123 --json
turtle app prose append turtle://note/123 "new paragraph"

turtle app music search "ambient" --json
turtle app music play turtle://track/42
```

Bare `code`, `prose`, and `music` work only where TurtleOS owns PATH and the shim is opted in. They are not installed on the default macOS PATH.

### 4. Root and app boundary

| Concern | Owner | Rule |
| --- | --- | --- |
| Stage layout, tabs, chrome frames, overlay host, focus | Root | Apps contribute descriptors and content renderers |
| `StageSnapshot`, `StageCommands`, stage undo | Root | Includes chrome state and floating windows |
| Domain ontology, relations, invariants, storage | App | Never serialized into the stage snapshot |
| Domain commands and their effects | App | Exposed as typed commands with permissions |
| App server and model loop | App | Host talks to it as a client |
| Agent loop, tools, chat history | `turtle-agent` server | Maps its tools onto app commands and stage commands through a thin adapter |

### 5. Package and file structure

Apps live as packages, for example under `turtleos/apps/<id>` (or `turtleos/packages/<id>` when the package is also a library):

```text
turtleos/apps/code/
  app.json               # declarative manifest: scanned and validated before code loads (ADR-0017)
  app.js                 # runtime entry: handlers and components resolved by manifest id
  justfile               # just install / just run
  README.md
  core/                  # domain model, command handlers, storage access
    entities.js
    commands/
      open.js
      search.js
      format.js
  cli/
    bin/code.js          # argv adapter over core commands
    output/              # human, json, ndjson
  src/                   # shared Svelte 5 GUI on svelte-qml primitives
    App.svelte
    views/
      EditorView.svelte
      PreviewView.svelte
    chrome/
      EditorToolbar.svelte
      FileTree.svelte
      Timeline.svelte
      ActivityRail.svelte
    providers/
      files.js
      commands.js
    state/
      workspace.svelte.js
    app.test.js
  qt/                    # optional native-only surfaces (QML, C++, plugins)
    CMakeLists.txt
    qml/MonacoHost.qml
  server/                # optional backend (SvelteKit endpoints, agent server)
  docs/
```

The shared `src/` is the default. `qt/`, `cli/`, and `server/` are opt-in. Native-only pieces such as Monaco or `prose-qml` live behind a registered element and declare platform support in the manifest.

Manifest sketch (historical; superseded by the declarative `app.json` split in ADR-0017, the capability model in ADR-0017, and the v1 catalog cut in ADR-0019):

```js
export default defineApp({
  id: 'code',
  name: 'Code',
  icon: 'code',
  targets: ['qt', 'web'],
  permissions: ['graph:read', 'fs:read', 'stage:commands'],
  ontology: { /* kinds, relations, actions */ },
  contributes: {
    entities: ['code:file', 'code:folder'],
    views: [
      { id: 'code.editor', entity: 'code:file', match: ['*.js', '*.ts', '*.svelte'], component: EditorView }
    ],
    providers: [filesProvider, commandsProvider],
    chrome: {
      'code.editor': {
        toolbar: editorToolbar,
        rail: activityRail,
        bottom: timelinePanel,
        slots: { 'file-tree': FileTree, timeline: Timeline }
      }
    },
    commands: [openCommand, searchCommand, formatCommand],
    cli: { bin: 'code', entry: './cli/bin/code.js' },
    settings: codeSettings
  }
})
```

In the settled shape, `app.json` is scanned and validated before code loads; `defineApp` generates and validates it at build time; runtime handlers and components live in `app.js`. `ontology.actions` is gone, manifest permissions are capability scopes, and custom `chromeSlots` renderers are deferred to v1.1 until Stage mounts them in Qt and web.

### 6. Lifecycle

1. The host loads installed apps and registers their ontology, providers, views, chrome, commands, and CLI entry into the registries.
2. Opening an entity asks the resolver and view registry which app handles it. The same entity can open in Code, Preview, or Prose depending on the chosen view.
3. Stage owns the frame, layout, tabs, toolbars, sidebars, bottom slot, rail, overlays, focus, and stage undo. The app owns what is inside a view and its content slots.
4. The app's server, if any, is a normal endpoint. Its GUI, CLI, and agent clients all speak to the same core commands.
5. Disabling an app removes its contributions; unknown entity refs degrade to the generic card.

## Alternatives considered

| Option | Why not |
| --- | --- |
| Apps as Chrome-style extensions or host plugins | Host injection creates privilege and coupling problems; apps own state and surfaces, not patches to another app |
| Universal root schema for all domain types | The root cannot know every app's ontology and would block app evolution; namespaced app ontologies plus root-owned `shared@1` mappings scale better (ADR-0019) |
| Separate agent automation API | Two mutation paths drift; agent calls must hit the same commands, permissions, and undo entries as the GUI and CLI |
| CLI as a wrapper around GUI actions | Fragile, interactive-only, and hides the real command surface from agents; core commands come first and clients adapt them |
| GUI-only apps with a separate CLI project | Duplicate logic and permissions; every app gets a CLI adapter from its command definitions |

## Consequences

**Positive**
- One command surface serves people, scripts, and agents. Agent tools are derived from the app's own command definitions.
- Apps can evolve their ontologies independently while mentions, drag, pins, and search still work through `EntityRef`.
- CLI output can feed the GUI and GUI actions are legible as CLI verbs, which makes apps testable and automatable.
- The root stays thin: no domain schema, no app loop, no parallel automation API.

**Costs and risks**
- Every app must define its ontology and command descriptors up front; this is more work than a quick view component.
- The manifest and adapter layer need a real implementation before apps can share it.
- CLI and GUI parity needs tests so a command is not added to only one client.
- Distribution, signing, and permission review for installing apps are unresolved.
- Native-only surfaces (`monaco-qt`, `prose-qml`) remain Qt-only until a web twin exists.

## Rollout

1. **App manifest and registry.** Define `defineApp`, ontology descriptors, command descriptors, permissions, and contribution registration in the host.
2. **Command adapter.** Generate CLI argument parsing, `--help`, `--json`, and agent tool schemas from command descriptors. Wire stage-aware verbs to `StageCommands`.
3. **First app package.** Move a real app (`turtle-agent` or a code spike) onto the structure and prove GUI, CLI, and agent calls hit the same handlers.
4. **Shared vocabulary.** Add the small cross-app kind map (file, note, task, event, message) only as real cross-app queries need it.
5. **Distribution.** Decide install, enable/disable, signing, and permission prompts.

## Verification plan

1. The same command handler is invoked by a GUI action test, a CLI test, and an agent tool test, with identical state and permission behavior.
2. CLI commands return `EntityRef` JSON that opens as a GUI view and can be mentioned or dragged.
3. Unknown entity kinds render a generic card and do not crash the stage.
4. GUI actions produce the same stage undo entries as the equivalent CLI and agent commands when a stage is attached.
5. Manifest validation rejects duplicate namespaced kinds, missing command handlers, and undeclared permissions.
6. Apps disabled at runtime remove their contributions without breaking the resolver or other apps.
7. Every gate in the repo's Qt + web parity rules passes for shared views and chrome touched.

## Open questions

- **Shared vocabulary scope.** Resolved by ADR-0019: root owns `shared@1` kinds, apps declare one-way native mappings, and root review handles additions.
- **CLI shape.** Resolved by ADR-0017: `turtle app <id> <command>` is canonical; generated per-app binaries are optional TurtleOS PATH shims that never overwrite existing binaries.
- **Install and trust.** ADR-0017 settles v1 builtin/local tiers, capability grants, confirmation, and loopback server tokens. Still open: FS and network scope, secrets, sandboxed tier, and audit retention.
- **App server boundary.** ADR-0018 settles the local service mode and embedded/detached core modes. Still open: which apps need their own server versus a shared host endpoint.
- **Native-only apps.** Does an app declare a missing web target and degrade to a message, or hide from web entirely?
- **Ontology versioning.** Resolved by ADR-0019: versions, migrations, kind aliases, and URI migration tables with aliases. Still open in ADR-0018: stable ids for plain files across machines.

## Addendum (2026-12-30): follow-up decisions

ADR-0017, ADR-0018, and ADR-0019 narrow and supersede parts of the sketch above. Where this ADR and a follow-up differ, the follow-up wins.

- **Declarative manifest first (supersedes section 5).** `app.json` is scanned, validated, and shown before any app code loads. `defineApp` generates and validates it at build time; runtime handlers and components live in `app.js` and resolve by declared ids. `ontology.actions` is removed: entity actions are commands with `appliesTo`. Manifest permissions are capability scopes, not the old `free` / `confirm` pair (ADR-0017).
- **Capability and confirmation are separate (supersedes section 3).** Commands declare capabilities plus `confirm: "free" | "confirm"`. GUI shows an inline confirmation dialog, CLI prompts on a TTY or fails exit 3 without `--yes`, and agent calls wait for a human approval token. One `CommandDescriptor` generates GUI, CLI, help, and agent tool surfaces, including result envelopes and streaming (ADR-0017).
- **CLI shape is settled.** `turtle app <id> <command>` is the canonical public CLI on macOS, in scripts, and for agents, attached or detached. Generated per-app binaries are optional opt-in TurtleOS PATH shims over the same adapter (ADR-0017).
- **Shared vocabulary is root-owned, not optional (supersedes section 2).** The root publishes `shared@1` kinds; apps declare one-way mappings from native kinds. Unmapped kinds still render generic cards, pins, and mentions through `EntityRef` (ADR-0019).
- **One app core serves every client (extends sections 3 and 4).** The app core is the only writer of its store. GUI, CLI, agent, and optional server clients call commands and subscribe to events. Stable URIs are separate from locators, mutations carry revisions and transactions, and events publish after commit (ADR-0018). Stage and app undo stacks stay separate and correlate cross-boundary entries by transaction id.
- **Contribution catalog and v1 cut (supersedes section 5 catalog sketch).** ADR-0019 defines the closed contribution catalog, UI obligations, versioning, migrations, dependencies, shared vocabulary, and conformance kit, including the v1 cut. Custom `chromeSlots` renderers are deferred until Stage mounts them in Qt and web. Native wells use an explicit host well carve-out and token bridge, not only a canvas redraw rule.
- **Stage chrome is not an app command.** Stage chrome actions such as `chrome.toggleSidebar`, split, focus, and pin are root `StageCommands` with stage undo. "Every GUI action has a command" applies to app GUI actions, which call app commands; host chrome actions call `StageCommands`.

Remaining open questions move to the follow-ups: FS and network scope, secrets, sandboxed tier, and audit retention in ADR-0017; stable ids for plain files, durable event logs, and collaboration in ADR-0018; v1.1 contribution sequencing, locale negotiation, and sandboxed UI in ADR-0019.
