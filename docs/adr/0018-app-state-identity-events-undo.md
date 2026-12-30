# 18. App state, identity, events, and undo

- Status: Proposed
- Date: 2026-12-30
- Deciders: Trent (Turtle Labs)
- Related: [ADR-0011](./0011-pin-overlay-and-coalesced-ops.md), [ADR-0013](./0013-entity-projections-and-stage-contract.md), [ADR-0015](./0015-turtleos-apps-ontology-and-projections.md), [ADR-0017](./0017-app-command-surface-permissions-trust.md), [ADR-0019](./0019-app-contributions-versioning-conformance.md)
- Visual: [adr-0018-state-events-undo_aid.html](../artifacts/adr-0018-state-events-undo_aid.html)

## Context

ADR-0015 says each app owns its ontology, state, and commands, and projects them through GUI, CLI, and agent clients. It does not say:

- What an entity URI identifies when a file is renamed or moved.
- How a detached CLI or an agent sees and changes state while the GUI is open.
- How concurrent writes and conflicts are resolved.
- How app events reach the host, other clients, and the agent.
- Which layer owns undo when a command changes both domain state and stage layout.

Without answers, every app invents its own store, identity scheme, sync model, and undo behavior, and CLI/agent parity stops at the first mutation.

## Decision

### 1. Entity identity is separate from locator

An entity has a stable URI plus one or more locators used to resolve it. Pins, recents, mentions, relations, and transactions reference the stable URI only.

```text
turtle://code/file/01J8Z9V6K4Q2N7R3T5W8X1Y2Z3
  ^app  ^kind ^stable id
locator: workspace://compositor/src/main.js
alias:   turtle://code/file/src/main.js   (legacy path form, resolves while indexed)
```

Rules:

- **Format:** `turtle://<app>/<kind>/<id>`. The app owns its namespace and mints ids. ULID, UUID, or an externally stable domain id are all valid. Path-derived ids are allowed only for immutable paths.
- **Locators are attributes, not identity.** An app keeps a mapping from stable URI to current locator (file path, URL, project id) and updates it on move or rename. Pins and mentions do not change.
- **Old locators resolve through aliases.** A rename emits `entity.moved` and keeps the previous locator as an alias for a bounded window. A moved file still opens from a pinned card.
- **Canonicalization:** lowercase scheme and authority, percent-encode reserved characters in path segments, preserve case in path segments, no `..`, no trailing slash except root. Query strings and fragments are view targets or version selectors, never part of identity.
- **External entities** such as plain files are indexed on first resolve. If the underlying system has no stable id, the app mints one and stores the locator mapping in its own store. Reinstalling the app restores resolution only when that store survives.
- **Delete is a tombstone, not a silent drop.** Resolver returns `gone` with app metadata; the root renders an unavailable card with reinstall or locate actions where applicable.
- **Shared kinds are a mapping.** An app declares `mapsTo: 'shared:file'` on its own kind; root queries and cross-app mentions target the shared kind. The native kind stays `code:file`.

### 2. One app core owns state; clients share it

The app core is the only writer of its domain store. GUI, CLI, agent, and server clients call commands and subscribe to events; they never read or write the store directly.

Deployment modes:

| Mode | When | How clients connect |
| --- | --- | --- |
| Embedded core | Host is running a builtin or local app | GUI calls the in-process gateway; CLI and agent attach through the host's local socket with a per-session token |
| Detached CLI | No host is running | CLI starts a one-shot core against the store under an exclusive lock, runs one command, exits |
| App service | More than one client needs live state without a host, or the app declares a server | App core runs as a local service on loopback with a per-launch token; CLI, GUI, and agent connect as clients |

Rules:

- **Revisions.** Each app workspace has a monotonically increasing `revision`. Every successful mutation increments it once per transaction and returns it in `meta.revision`.
- **Optimistic concurrency.** Commands may declare `expectedRevision`. A stale value fails with `conflict` (exit 5) and no mutation. Commands without a precondition serialize at the core; their last-writer-wins behavior must be documented by the app.
- **Transactions.** A command runs inside a transaction with a `transactionId`. Mutations commit atomically or roll back; no partial state is visible.
- **Events after commit.** Subscribers only see events for committed transactions.
- **No CRDT in v1.** Multi-user collaboration and offline merge are out of scope; the single-writer revision model keeps conflicts explicit.
- **Schema migrations** run on open inside a transaction with a backup; failure rolls back and leaves the store untouched. An older app refuses to open a newer store except read-only.

### 3. Typed app events and observation

Apps declare event descriptors alongside commands:

```js
events: {
  'code.fileChanged': {
    subjectKinds: ['code:file'],
    payload: {
      type: 'object',
      properties: { path: { type: 'string' }, change: { type: 'enum', values: ['created', 'updated', 'deleted', 'moved'] } },
      required: ['path', 'change']
    }
  }
}
```

Event envelope:

```json
{
  "id": "evt_01J8...",
  "type": "code.fileChanged",
  "subject": "turtle://code/file/01J8...",
  "revision": 42,
  "at": "2026-12-30T12:00:00Z",
  "actor": "user",
  "origin": "gui",
  "causation": "req_01J8...",
  "payload": { "path": "src/main.js", "change": "updated" }
}
```

Rules:

- Events are emitted only after commit, carry the new revision and causation id, and match the declared payload schema.
- Subscriptions filter by event type, subject, and app workspace. A subscriber may pass `sinceRevision`; the core replays from its retained log or responds with `resyncRequired` plus a fresh snapshot.
- Retention is per app. Default is in-memory recent events plus the latest snapshot; apps that need durable replay declare an event log in their store.
- Agent observation uses the same subscription endpoint with `app:events` capability and audit records. The agent does not get a separate bus.
- **Long-running commands** declare `cancellable` and `streaming` in ADR-0017. The host exposes `command.cancel({ requestId })`; cancellation stops at a safe point and emits one terminal `cancelled` event. A cancelled mutation either rolls back or reports an explicit partial result, never a silent half-write.

### 4. Two undo stacks with correlated transactions

Undo is owned by the layer that owns the state:

| Mutation | Undo owner |
| --- | --- |
| Layout, tabs, split, focus, chrome, floating windows | Stage undo in the compositor (ADR-0011 coalescing) |
| Domain data, files, notes, playlists, formatting | App undo in the app core |
| Widget-internal typing and selection in `monaco-qt` or `prose-qml` | Embedded widget undo; enters app undo only when a command commits the result |
| Cross-boundary command touching domain and stage | Correlated entries on both stacks with one `transactionId` |

Rules:

- An undo entry records id, transaction id, command id, label, actor, origin, time, and optional `coalesceKey`. Apps may coalesce consecutive entries with the same key, mirroring stage coalesced ops.
- The gateway runs compound commands as one transaction. If either participant fails, both roll back. On success each stack gets an entry tagged with the shared `transactionId`.
- Undo targets the focused surface's stack first: an app pane undoes its own domain entries, while stage undo handles layout commands from the stage chrome or command palette. The command palette lists both scopes by label.
- Correlated entries undo together only when they are top on both stacks. If one side has newer entries, undo returns `conflict` and tells the user which entries must be undone first; silent selective undo is not allowed.
- Agent and CLI mutations create undo entries with their origin, so a human can undo them from the GUI. Commands declared irreversible require `confirm` and are excluded from undo.
- Detached CLI undo works on the persisted app undo log. It cannot undo stage layout because no stage is attached.

### 5. Ownership summary

| Concern | Owner |
| --- | --- |
| Stable URI, locators, aliases, resolution | App core, with root resolver registry |
| Domain store, revisions, transactions, migrations | App core |
| App event schemas, emission, retained log | App core |
| Stage snapshot, stage layout and chrome undo | Root compositor |
| Gateway transactions, correlation, audit, cancellation | Host |
| Subscriptions and agent observation | Host gateway over app event streams |

## Alternatives considered

| Option | Why not |
| --- | --- |
| Put all app state in `StageSnapshot` | Couples domain data to layout, bloats snapshots, breaks headless CLI, and prevents app schema evolution |
| Path-derived entity URIs | Simple, but every rename breaks pins, mentions, relations, and agent references |
| Shared files with no core service | Race conditions, no event stream, GUI misses CLI edits, and no place to enforce transactions or permissions |
| Event sourcing and CRDTs by default | Heavy for v1 single-user apps; revisions plus transactions solve conflicts explicitly; event logs stay optional retention |
| One global undo stack | Mixes widget typing, app domain edits, and layout into one timeline with cross-app side effects and unclear ownership |
| Guess-and-merge on stale writes | Silent data loss; optimistic preconditions make conflicts visible and testable |

## Consequences

- Pins, mentions, and cross-app references survive moves and renames once apps maintain stable ids and locators.
- CLI and agent become real clients of the same core with visible revisions, events, and conflicts.
- Apps must implement a store adapter, revision counter, and event payloads; the host gateway and SDK can provide shared helpers.
- Cross-boundary transactions and correlated undo entries require host gateway work before third-party apps depend on them.
- Event logs stay bounded unless an app opts into durable retention.

## Rollout

1. **URI helper and resolver alias table.** Implement canonicalization, stable id helpers, locator mapping, and move aliases in the SDK and root resolver.
2. **Revisions, transactions, and event envelope.** Add to the app core SDK and gateway; move one app store onto it.
3. **Local socket bridge.** Attach CLI and agent clients to the embedded core with per-session tokens.
4. **Compound transactions and correlated undo.** Wire stage and app stacks through the gateway and command palette.
5. **Event subscriptions and cancellation.** Implement `sinceRevision` replay, resync, and `command.cancel` with tests.

## Verification plan

1. Rename a file; the stable URI is unchanged, the old locator resolves through alias, and a pinned entity still opens.
2. A stale `expectedRevision` returns `conflict` and mutates nothing; the current revision succeeds.
3. Events are emitted only after commit, carry revision and causation, and a subscriber reconnecting with `sinceRevision` receives the tail or an explicit resync signal.
4. Cancelling a long-running command stops at a safe point and emits exactly one terminal event.
5. A compound stage and domain command rolls back both sides on failure; correlated undo entries undo together only when both are top.
6. A detached CLI mutation behaves as documented under the store lock and reports conflicts rather than overwriting.
7. A failed store migration rolls back to the backup and leaves the store readable.
8. Deleting an entity yields `gone` resolution and an unavailable card without crashing the stage.

## Open questions

- **Stable ids for plain files.** Is there a host-wide file index, content hash, or per-app mint on first sight? What happens across machines?
- **Durable event logs.** Which apps need retained events versus snapshot resync only?
- **Multi-user collaboration.** Does collaboration arrive as shared core service, CRDT store, or Git-like sync?
- **Undo palette scope.** Does the command palette show per-app undo history or only the focused stack and correlated transactions?
