# 19. App contributions, versioning, and conformance

- Status: Proposed
- Date: 2026-12-30
- Deciders: Trent (Turtle Labs)
- Related: [ADR-0013](./0013-entity-projections-and-stage-contract.md), [ADR-0015](./0015-turtleos-apps-ontology-and-projections.md), [ADR-0016](./0016-gestures-events-and-shortcuts.md), [ADR-0017](./0017-app-command-surface-permissions-trust.md), [ADR-0018](./0018-app-state-identity-events-undo.md)
- Visual: [adr-0019-contributions-versioning_aid.html](../artifacts/adr-0019-contributions-versioning_aid.html)

## Context

ADR-0015 shows a manifest with views, chrome, providers, commands, CLI, and settings. It does not enumerate the rest of the contribution points apps need (menus, palette, drag and drop, notifications, background tasks, dialogs, mention providers), state the obligations of app-rendered chrome, define app dependencies and migrations, settle shared vocabulary ownership, or provide a way for an app author to prove parity. ADR-0017 and ADR-0018 close the command and state contracts; this ADR closes the contribution, compatibility, and verification layer.

## Decision

### 1. Full contribution catalog

Every contribution is declared in `app.json` with a namespaced id, owned by one app, registered on enable, and removed on disable. The host validates the type and schema before load. Unknown contribution types fail validation.

| Category | Contributions | Host owns | App owns |
| --- | --- | --- | --- |
| Identity | id, name, icon, version, targets, apiVersion, permissions | Prompt, registry, target checks | Values |
| Data | Ontology kinds and relations, entity providers, shared kind maps, store schema version and migrations | Resolver registry, generic card fallback, shared kind registry | Schema, invariants, storage, migrations |
| Commands | Command descriptors, `appliesTo` actions, CLI entry, optional server endpoint | Gateway, adapters, permission and confirm policy, audit | Handlers and core logic |
| Input | Shortcuts and scopes, gesture bindings | Keymap registry, overlay priority, focus scope | Bindings and command targets |
| Views | Views per entity kind and media type, projections pill/card/view/window, preview cards | Projection ladder, pane tabs, window host | Components and presentation |
| Chrome | Pane chrome descriptors and `chromeSlots` for toolbar, sidebar, bottom, rail, floating chrome | Frame, placement, alignment, motion, state, focus | Slot content components |
| Shell surfaces | Settings schema and settings panels, command palette entries, context menus, location bar and mention providers, drag payload kinds and drop targets, dialogs, status items, workspace templates | Placement, arbitration, accessibility of host chrome, persistence of settings | Rendering, labels, validation, handlers |
| Runtime | Typed events, background tasks with progress and cancel, native element registrations per target, documentation and help entries | Event gateway, task UI, target routing | Payloads, task logic, platform components |

Rules:

- **No injection into another app's chrome.** An app renders only inside its own views and slots. Cross-app UI happens through host surfaces such as mentions, drop targets, and command palette entries.
- **Duplicate ids are rejected.** Contribution ids are namespaced and comparable across apps only where the host defines a shared registry (shared kinds, drag payload kinds).
- **Lazy registration.** Heavy views and native elements load on first use; manifest indexing does not import them.
- **Disable is complete.** Removing an app unregisters every contribution, its handlers, subscriptions, and tasks; unknown entity refs degrade to the generic card.
- **Every GUI action has a command.** Settings toggles, context menu items, palette entries, and drop handlers invoke commands from the descriptor set rather than hidden callbacks (ADR-0015 test).

### 2. Obligations for app-rendered UI

App content runs inside host chrome, so it inherits host guarantees and must honor them:

- **Tokens.** Product surfaces use Horizon `--hl-*` design tokens or svelte-qml primitives. No hardcoded light or dark palette values; theme changes propagate through tokens, and canvas surfaces redraw from tokens when theme changes.
- **Focus.** Interactive controls are focusable and show the standard focus ring. Lists use roving focus, overlays use the shared dismissable layer, and focus returns to the trigger on close. Apps do not install global key listeners outside their focused scope.
- **Keyboard equivalence.** Every pointer gesture has a command or keyboard path (for example pan and zoom on a canvas). Shortcuts are declared through the keymap, not ad hoc listeners.
- **Accessibility.** Controls have roles, accessible names, and state. Progress and important notifications are announced through host primitives where available. Hit targets meet the shared minimum, and text and states keep token contrast.
- **Motion.** Apps respect reduced motion or motion tier: no inertia, rubber-band, or decorative animation when disabled. Gesture recognition still works.
- **Locale.** User-facing strings come from app locale catalogs; dates, numbers, and plurals use platform formatting. Layout tolerates text expansion and declares RTL support if claimed.
- **Size.** Chrome slots handle narrow panes and auto-collapse thresholds from the pane chrome contract; views declare a minimum sensible size and degrade instead of overflowing.
- **No host internals.** Apps use public platform and stage APIs, never raw DOM or QML access into host chrome.

These are contract obligations with lint and conformance checks where automation is practical, and a review checklist where it is not.

### 3. Versioning, migrations, and dependencies

#### Versions

- `manifestVersion` versions the manifest shape; `apiVersion` is a semver range against host contracts; `appVersion` is the app's semver.
- Ontology and store schema carry their own integer or semver versions in the manifest. Host refuses an app whose `apiVersion` range excludes the host.
- Kind ids and command ids are immutable within a major version. Event payloads are additive; removing a field requires a new event id or a major version.
- Deprecation is declared in descriptors (`deprecated: { since, replacement }`); warnings surface in CLI and agent tools, and removal waits for the next major version.

#### Migrations

- Stored data and entity refs migrate at open through the app's `migrate({ from, to, store })` hook inside a transaction with backup and rollback (ADR-0018).
- Renaming a kind keeps the old id as an alias with a mapping to the new kind; stored refs resolve through the alias until migration completes.
- Changing entity URI shape requires a migration table from old URI to new URI plus resolver aliases. Apps should keep URIs stable instead.
- A downgrade opens read-only or refuses; it never silently rewrites newer data.

#### Dependencies

```js
requires: {
  apps: [
    { id: 'prose', api: '^1.0.0', kinds: ['prose:document'], optional: false }
  ],
  shared: '^1.0.0'
}
```

- Hard dependencies must be enabled at a compatible version; the host resolves load order and disables a dependent app with an actionable reason when unmet.
- Optional dependencies enable extra features without blocking registration; features degrade when the other app is absent.
- Hard dependency cycles are rejected.
- Apps interact with other apps only through public commands, entity refs, shared kinds, and events. Importing another app's internals is forbidden.

### 4. Shared vocabulary is root-owned

The root owns a small versioned registry of cross-app kinds:

`shared:file`, `shared:folder`, `shared:note`, `shared:task`, `shared:event`, `shared:message`, `shared:person`, `shared:place`.

- Apps declare a one-way mapping from their native kind (`code:file` maps to `shared:file`). The native kind remains authoritative for the app's own views and relations.
- Cross-app search, recents, mention lookup, and agent queries target shared kinds unless they name an app kind explicitly.
- The registry lives in the root contracts package and changes through an ADR or root change, not by app request at runtime. Additions are additive within `shared@1`; breaking changes need `shared@2`.
- If an app does not map a kind, generic cards, pins, and mentions still work through `EntityRef`; only cross-app typed queries skip it.

### 5. Conformance kit

Every app runs a shared conformance suite in `just test` and CI. The kit supplies fixtures: a fake stage, a temporary store, a headless CLI runner, an agent gateway mock, and a locale and theme switcher.

Checks:

1. **Manifest and registry.** Schema validation, duplicate ids, undeclared capabilities, dependency resolution, target declarations, handler and component presence.
2. **Command adapters.** For every command: generated help, `--json` envelope, error mapping, exit codes, `--dry-run` safety, confirm and capability denial when revoked, NDJSON terminal record.
3. **Projection parity.** Invoking the same command from the GUI adapter, CLI adapter, and generated agent tool yields the same result, revision, and emitted events, with matching permission decisions.
4. **State contract.** Revision increments, stale precondition conflict, event after commit only, cancellation terminal event, migration rollback.
5. **Contributions.** Disable removes every contribution; unknown entity refs render the generic card; shortcuts resolve through the keymap in scope order.
6. **UI checks.** Token lint rejects off-token colors; rendered views and slots pass a smoke fixture with empty, error, long, and non-Latin data; focusable controls have accessible names; reduced motion disables inertia.
7. **Locale.** Switching locale updates manifest labels and app strings without layout overflow in the fixture.

## Alternatives considered

| Option | Why not |
| --- | --- |
| Document contributions per app and let conventions emerge | Host registration, disable, and validation need a closed catalog; ad hoc contributions drift and leak on disable |
| Host injects app UI directly into other apps | Violates the app boundary in ADR-0015; permission and layout bugs become cross-app bugs |
| Let shared vocabulary grow per app | Conflicts and ambiguous cross-app queries; root ownership with explicit mappings keeps it small and testable |
| Skip migrations and break stored refs across majors | Pins, recents, and agent references break silently; migration hooks plus aliases keep them resolvable |
| Hand-written tests per app for parity | Parity is exactly what apps forget; a shared kit makes the same guarantees run everywhere |
| Hard app-to-app imports for reuse | Couples release cycles and bypasses commands, permissions, and audit; shared libraries belong in packages, not app internals |

## Consequences

- The contribution catalog is larger than the ADR-0015 sketch; the schema and validator must ship before third-party apps.
- Token lint, smoke fixtures, and parity tests raise the floor for app UI and automation quality.
- Shared vocabulary and dependency rules prevent cross-app drift but add root review work for new shared kinds.
- Migration hooks and aliases add app code, yet they keep pins, mentions, and agent references valid across upgrades.

## Rollout

1. **Catalog schema and validator.** Encode the contribution table, reject unknown types, and implement complete unregister on disable.
2. **Conformance kit skeleton.** Ship manifest, command adapter, and parity checks first; wire `just test` templates.
3. **Shared vocabulary registry.** Publish `shared@1`, mapping validation, and cross-app query tests.
4. **Migration harness and dependency resolution.** Add transaction-backed migrations, app requires/optional resolution, and cycle rejection.
5. **UI lint and smoke fixtures.** Add token lint, accessibility smoke, reduced-motion check, and locale fixture.

## Verification plan

1. An unknown contribution type or duplicate id fails manifest validation with a path.
2. Disabling an app removes all its contributions, subscriptions, and tasks; the stage keeps rendering generic cards for its refs.
3. Missing hard dependency disables the dependent app with an actionable reason; optional dependency absence degrades gracefully; dependency cycles fail validation.
4. Opening an older store migrates in a transaction; a failed migration rolls back to backup.
5. Renamed kinds and migrated URI shapes resolve through aliases.
6. Two apps mapping kinds to `shared:file` appear together in cross-app search and mention lookup.
7. The conformance kit rejects fixture apps with a missing envelope, a mutating dry run, an off-token color, or an unlabeled control.
8. Switching locale and theme updates app labels and surfaces without overflow or off-token colors.

## Open questions

- **Catalog sequencing.** Which contribution types ship in v1 versus later phases?
- **Settings panel API.** Do apps contribute settings forms declaratively or as Svelte components inside a host settings frame?
- **Shared kind proposals.** Can app authors propose additions through a documented root process, and who reviews them?
- **Locale negotiation.** Does the host pick locale per user or per workspace, and how are app translations distributed and reviewed?
- **Sandboxed UI.** If the sandboxed tier lands, which contributions remain declarative-only?
