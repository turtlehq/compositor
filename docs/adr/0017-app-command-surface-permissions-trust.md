# 17. App command surface, permissions, and trust

- Status: Proposed
- Date: 2026-12-30
- Deciders: Trent (Turtle Labs)
- Related: [ADR-0013](./0013-entity-projections-and-stage-contract.md), [ADR-0015](./0015-turtleos-apps-ontology-and-projections.md), [ADR-0016](./0016-gestures-events-and-shortcuts.md), [ADR-0018](./0018-app-state-identity-events-undo.md), [ADR-0019](./0019-app-contributions-versioning-conformance.md)
- Visual: [adr-0017-command-surface-trust_aid.html](../artifacts/adr-0017-command-surface-trust_aid.html)

## Context

ADR-0015 declares that every app has one typed command surface projected through GUI, CLI, and agent tools. It leaves three load-bearing pieces open:

1. What a command descriptor actually contains, so CLI parsing, agent tool schemas, help text, `--dry-run`, result envelopes, and permission checks can all be generated rather than hand-written per app.
2. What permissions mean. `free` and `confirm` describe confirmation, not capabilities like filesystem writes, network access, graph writes, shell, or stage control.
3. How app code executes. `defineApp` imports Svelte components and handlers; if any installed package runs in-process, installing it means executing arbitrary code in the host.

The manifest sketch in ADR-0015 also has two sources of truth for actions: `ontology.actions` and `contributes.commands`.

## Decision

### 1. Split the declarative manifest from runtime code

An app ships a declarative manifest that can be scanned, validated, indexed, and shown to a user before any app code executes.

```text
turtleos/apps/code/
  app.json          # declarative: identity, permissions, ontology, command metadata,
                    # contributions, targets, dependencies, API range
  app.js            # runtime entry: exports handlers and components by manifest id
  core/             # domain model and command handlers
  cli/              # optional CLI adapter over core commands
  src/              # shared Svelte GUI on svelte-qml primitives
  qt/               # optional native surfaces
  server/           # optional backend
```

`defineApp` in the SDK may generate and validate `app.json` at build time, but the host reads `app.json` first. Discovery, help, agent tool schemas, install prompts, and validation never execute app code.

Rules:

- The manifest contains data and stable references only. No functions, expressions, or import paths that execute on read.
- Handler and component references use declared entry ids resolved only after the app is enabled.
- Unknown manifest fields and contribution types are rejected with a path and message.
- The manifest records `manifestVersion`, a semver `apiVersion` range, and `appVersion`.

### 2. CommandDescriptor is the contract

One descriptor feeds the CLI adapter, agent tool definition, help text, permission gate, dry-run, tests, and command palette.

```js
{
  id: 'code.format',
  title: 'Format document',
  summary: 'Format one file in place.',
  appliesTo: ['code:file'],
  args: {
    uri: { type: 'entityRef', kinds: ['code:file'], required: true, positional: true },
    write: { type: 'boolean', default: true, flag: '--write' }
  },
  result: {
    type: 'object',
    properties: {
      changed: { type: 'boolean' },
      uri: { type: 'entityRef' }
    }
  },
  errors: ['notFound', 'permissionDenied', 'conflict'],
  mutating: true,
  idempotent: true,
  dryRun: true,
  streaming: false,
  cancellable: true,
  capabilities: ['fs:write'],
  confirm: 'free',
  examples: ['turtle app code format turtle://code/file/01H... --dry-run']
}
```

- **Schema subset.** JSON Schema draft 2020-12 subset with `string`, `number`, `boolean`, `enum`, `array`, `object`, `null`, plus an `entityRef` type carrying optional `kinds` and URI constraints.
- **Validation on load.** Ids are unique, `appliesTo` kinds are declared in the app ontology, handler entry exists, `capabilities` are a subset of manifest permissions, and every error code is known.
- **Actions are commands.** `ontology.actions` from ADR-0015 is removed. Entity actions are commands with `appliesTo`; the ontology declares kinds and relations only. This removes the duplicate action definition.
- **Mutating commands declare side effects.** `mutating`, `idempotent`, `dryRun`, `streaming`, `cancellable`, and `undo` (ADR-0018). A non-mutating command needs no confirmation.

#### CLI mapping

The canonical public CLI spelling is `turtle app <id> <command>` (`turtle app code format ...`) on macOS, in scripts, and for agents. It stays inside the host CLI namespace and names the app explicitly, so app ids never compete with host commands (`agent`, `music`, `graph`) or existing binaries on PATH.

The SDK also generates a thin per-app binary from the descriptor (`code format ...`). It is an optional TurtleOS PATH shim over the same adapter and dispatch path. On macOS and in Horizon it stays out of the default PATH, installs only after explicit opt-in, and must not overwrite an existing binary such as `music` or `agent`; the desktop terminal can offer it on collision. On TurtleOS, where the PATH is host-owned, the shim can be the bare spelling.

- The primary `positional: true` argument becomes the positional argument; other args become flags.
- Booleans accept `--flag` and `--no-flag`, arrays repeat `--item`, and `entityRef` args accept a URI or stdin lines.
- Standard flags: `--json`, `--dry-run` (only when `dryRun: true`), `--yes` (confirmation), `--help`.
- Human output is the default. `--json` switches to the result envelope. Long-running commands stream NDJSON when `streaming: true`.

Result envelope:

```json
{
  "ok": true,
  "data": { "changed": true, "uri": "turtle://code/file/01H..." },
  "meta": {
    "schema": 1,
    "command": "code.format",
    "actor": "user",
    "origin": "cli",
    "requestId": "req_...",
    "transactionId": "txn_...",
    "warnings": []
  }
}
```

Error envelope: `{ "ok": false, "error": { "code": "permissionDenied", "message": "...", "details": {} }, "meta": {...} }`.

Streaming NDJSON records use `type`: `progress`, `log`, `result`, or `error`. Exactly one terminal `result` or `error` record is emitted.

Exit codes:

| Code | Meaning |
| --- | --- |
| 0 | Success |
| 1 | Command failed |
| 2 | Usage or validation error |
| 3 | Permission or confirmation denied |
| 4 | Entity not found |
| 5 | Conflict (stale revision) |
| 6 | Unavailable or unsupported target |
| 7 | Timeout or cancelled |

Stdout carries data; stderr carries diagnostics and progress.

#### Agent tool mapping

- Tool id is the namespaced command id (`code.format`); input schema is `args`, output schema is `data`.
- Description comes from `title`, `summary`, and `examples`.
- Permission and confirmation are evaluated host-side at the gateway. Agent origin never bypasses confirmation.
- Tool lists are filtered by granted capabilities and target availability.

### 3. Capabilities, grants, and confirmation are separate

ADR-0015 used `free` and `confirm` as the whole permission model. Split what an app can touch from whether a human must approve a call.

**Capabilities** are declared in the manifest and required by commands:

| Capability | Scope |
| --- | --- |
| `app.storage` | Implicit, app-scoped store only |
| `fs:read`, `fs:write` | Workspace roots plus user-selected paths (scope model open) |
| `graph:read`, `graph:write` | TurtleOS graph records and relations |
| `network` | Outbound requests; host allowlist policy open |
| `shell` | Spawn local processes |
| `stage:read`, `stage:commands` | Read `StageSnapshot` and call `StageCommands` |
| `clipboard:read`, `clipboard:write` | System clipboard |
| `notifications` | User notifications |
| `secrets` | Host-managed app secrets and tokens |

Rules:

- The install or enable prompt lists manifest capabilities. Grants persist per app id and manifest revision; an update that adds a capability prompts again.
- Revocation is immediate at the command gateway. In-flight work is cancelled at the next boundary.
- A command missing a capability fails with `permissionDenied` (exit 3) and performs no mutation.
- Confirmation is a separate `confirm: "free" | "confirm"` field. Commands marked `confirm` need human approval even when capabilities are granted. Irreversible commands must be `confirm`.
- Confirmation by origin:
  - User GUI shows an inline dialog and records the approval.
  - CLI on a TTY prompts; non-TTY fails exit 3 unless `--yes` is passed, and the audit record notes the flag.
  - Agent calls prompt a human through the host. The agent cannot approve its own request. The approval token binds request id, args hash, and expiry.
- `--dry-run` never needs mutation confirmation; it still needs the read capabilities and is refused for commands without `dryRun: true`.

### 4. Trust and execution model

The declarative manifest is validated before any code loads. Three trust tiers are defined, though only the first two ship in v1:

| Tier | Loaded how | Meaning |
| --- | --- | --- |
| `builtin` | In-process, ships with TurtleOS | Trusted first-party code; capabilities still declared for audit and prompt-free enable |
| `local` | In-process after explicit user enable and grant | Trusted local package; capability checks are policy and audit boundaries, not a hostile-code sandbox |
| `sandboxed` | Out-of-process core over the command protocol | Future tier required for untrusted downloads; UI surface still open |

This is honest about the v1 boundary: in-process JavaScript and Svelte cannot be sandboxed away from the host. The install UI must say local apps are trusted code, and untrusted downloads are not supported until the sandboxed tier exists.

Other rules:

- **Loader stages:** discover manifests, validate, enable and grant, load runtime entries, register contributions, mark ready or failed. A failed app disables only itself with a structured error and the host plus other apps keep running.
- **Targets:** native entries check `targets`. A missing target disables only that surface; the app core stays available and the surface shows a clear unsupported message.
- **App servers:** bind loopback only by default, authenticate with a per-launch bearer token, and never expose themselves on the network without explicit configuration. The host talks to the server as a client.
- **Attached and detached CLI:** `turtle app <id> <command>` uses one spelling. With a host running, it goes through the host gateway and stage permission rules. Without a host, it runs as the OS user directly against the app core. Detached calls still validate confirmations, prompt on a TTY, and record audit events. The generated per-app shim dispatches the same way.
- **Audit log:** the gateway records app, command, actor, origin, request id, confirmation reference, capabilities used, transaction id, and result. Retention and location are open.
- **Dev reload:** hot reload is dev-only for builtin and local apps; contributions unregister and re-register without leaking subscriptions.

### 5. Command versioning

- Command ids are immutable. Within a major app version, schema changes are additive only.
- Breaking changes add a new command id and mark the old one `deprecated: { since, replacement }`. CLI and agent tool lists warn; invocation still works during the deprecation window.
- Removed commands return the stable `unknownCommand` error with the replacement in details.
- Manifest and API version mismatches fail validation with an actionable message before enable.

## Alternatives considered

| Option | Why not |
| --- | --- |
| Executable `app.js` manifest like the ADR-0015 sketch | Running code to learn help, tool schemas, and permissions means executing an app before the user trusts it; generated artifacts cannot be inspected safely |
| Use `free` and `confirm` as the whole permission model | Conflates approval with capability scope, so filesystem, network, shell, and graph access cannot be granted or revoked independently |
| Hand-written CLI parser and agent schema per app | Two paths drift from the command handlers; tests cannot prove parity; help and completion become stale |
| Separate ontology actions and commands | Duplicate definitions with no guaranteed shared handler; commands with `appliesTo` are the single source |
| Promise an OS sandbox for in-process third-party code | Misleading in JavaScript and the Svelte renderer; v1 should declare trusted-local apps honestly and reserve sandboxing for an out-of-process tier |
| Bind app servers to all interfaces | Unnecessary exposure; loopback plus per-launch token covers local GUI, CLI, and agent clients |

## Consequences

- Command adapters, help, agent schemas, and permission gates all derive from one descriptor, so parity is testable.
- The gateway becomes the single enforcement and audit point across GUI, CLI, agent, and HTTP clients.
- Local apps can be denied capabilities at the host boundary, but they remain trusted code; the sandboxed tier is a real future project.
- Apps must declare command metadata up front; the SDK can generate most of it from typed handler definitions.
- FS and network scope policy, secret storage, and audit retention need concrete answers before third-party install is useful.

## Rollout

1. **Manifest schema and validator.** Publish `app.json` schema, `defineApp` generator, and validation without code execution.
2. **Command gateway and adapter.** Implement envelope, exit codes, NDJSON streams, CLI generation, and agent tool generation from descriptors.
3. **Capability and confirmation policy.** Add grant storage, revocation, confirmation prompts per origin, and audit records.
4. **Trust loader.** Implement builtin and local tiers, failure isolation, target checks, and loopback server auth.
5. **First app migration.** Move one real app onto the split manifest, gateway, and generated CLI and agent tools.

## Verification plan

1. Manifest validation rejects duplicate ids, undeclared capabilities, missing handlers, unknown contribution types, and bad schemas without executing app code.
2. The same command returns equivalent envelopes and permission decisions from GUI, CLI, and generated agent tool.
3. Revoking `fs:write` makes a mutating command fail with exit 3 and no state change.
4. An agent-origin `confirm` command cannot proceed without a human approval token bound to request id, args hash, and expiry.
5. A non-TTY CLI call to a `confirm` command fails exit 3 without `--yes` and records the flag in audit.
6. `--dry-run` leaves state unchanged and is rejected for descriptors without `dryRun: true`.
7. NDJSON streaming emits progress records followed by exactly one terminal result or error; SIGINT cancels and reports code 7.
8. A failed app load leaves the host and other apps running.
9. Deprecated commands warn and run; removed commands return `unknownCommand` with replacement details.
10. `turtle app <id> <command>` returns equivalent envelopes attached and detached. A bare per-app shim is absent from default PATH unless explicitly opted in, and never overwrites `music` or `agent`.

## Open questions

- **FS and network scopes.** How granular are path grants and domain allowlists, and how does a user select a directory?
- **Secrets.** Does the host offer a keychain-backed secret store and how do CLI and server clients obtain tokens?
- **Sandboxed tier.** Which apps need it first, and can app UI also be hosted out-of-process or only the core?
- **Audit storage.** Local file, graph records, or both, and what retention applies?
- **In-process limits.** Should some capabilities (shell, stage writes) be denied to local in-process apps until the sandboxed tier exists?
