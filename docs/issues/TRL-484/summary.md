# TRL-484: Phase 2: Integrations v0 — Connections settings, Calendar, Mail

**Parent:** TRL-481 · **Priority:** high · **Labels:** `turtleos-client`, `phase`, `integrations`
**Decision:** [ADR-0023](../../adr/0023-embedded-runtime-desktop-first-turtleos-client.md) §4 · **Plan:** [§3.4, Phase 2](../../plans/horizon-turtleos-client.md)

## Goal

Bring third-party connectors into the client through the embedded runtime and hub mirror.

## Scope

- Settings → Connections: list `Integration` rows (label, status, `lastSyncedAt`, error, Sync now, add/disconnect, accounts).
- OAuth loopback ephemeral port + system browser; tokens resolve through the keychain adapter and only `credentialRef` pointers live in the graph; client ids ship with the app or are user-supplied.
- Calendar lens/panel: `CalendarEvent` + hub `Event` entities via `turtle-comms/temporal` (month, day timeline, agenda).
- Mail lens/panel: Gmail metadata entities, threads, triage via `turtle-comms/mail`; read-only mirror in v1 (no provider writes).
- Provider order: `gcal` + `gmail` first; then `github` (Issues), `notion`, `beeper`, `spotify` on the same contract.
- Keep ADR 0006 invariants: stable ids, `syncedVia`/`syncedAt`, idempotent upsert, incremental cursors on Integration, no secrets in graph.

## Acceptance criteria

- [ ] Settings → Connections lists Integration rows with status, `lastSyncedAt`, error, Sync now, add/disconnect, and accounts
- [ ] User completes Google OAuth in-app via loopback redirect; tokens are stored in the OS keychain and referenced only by `credentialRef`
- [ ] Calendar lens renders `CalendarEvent` and `Event` entities through the `turtle-comms` temporal projection
- [ ] Mail lens renders Gmail metadata/threads/triage through the `turtle-comms` mail projection (read-only in v1)
- [ ] Sync status and errors surface in UI; subsequent providers (`github`, `notion`, `beeper`, `spotify`) can follow the same provider contract

## Done when

A user connects Google in-app and sees calendar + mail from the hub, with sync status/errors visible.

## Links

[[issue:TRL-484]] · [[issue:TRL-481]] · [[file:docs/adr/0023-embedded-runtime-desktop-first-turtleos-client.md]] · [[file:docs/plans/horizon-turtleos-client.md]]
