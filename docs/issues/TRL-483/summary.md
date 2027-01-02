# TRL-483: Phase 1: Typed hub data plane and lens projection host

**Parent:** TRL-481 · **Priority:** high · **Labels:** `turtleos-client`, `phase`, `data`
**Decision:** [ADR-0023](../../adr/0023-embedded-runtime-desktop-first-turtleos-client.md) §1, §8 · **Plan:** [§3.7, Phase 1](../../plans/horizon-turtleos-client.md)

## Goal

Build the hub data plane and lens host the client surfaces sit on.

## Scope

- Typed hub client: query by type/attributes, pagination, changes stream (SSE/WS), optimistic writes with rollback into Problems; sits on/extends `trellis-store.js` and `trellis-stream.js` without breaking `horizon:*` sync.
- Local cache for the web target.
- Lens projection contract and entity card primitives; wire the existing placeholder Inbox/Calendar lenses to real hub data.
- Extend `view-projection.js` / `entity-resolver.js` toward the planned pane kinds (today, mail-thread, calendar-event, peer-thread, issue, note, library-item, agent-session) as needed for this phase.

## Acceptance criteria

- [ ] Typed hub client covers query by type/attributes, pagination, live changes stream, and optimistic writes with rollback
- [ ] Existing `trellis-store`/`trellis-stream` `horizon:*` sync behavior remains intact with tests
- [ ] Lens projection contract and entity card primitives exist and are exercised by the Inbox/Calendar placeholder lenses
- [ ] Inbox/Calendar placeholders render real hub entities and live-update on Qt and web (web with local cache)
- [ ] `just verify-static` and `just test` stay green on both targets

## Done when

Inbox/Calendar lens placeholders render real hub entities and live-update on Qt and web.

## Links

[[issue:TRL-483]] · [[issue:TRL-481]] · [[file:docs/adr/0023-embedded-runtime-desktop-first-turtleos-client.md]] · [[file:docs/plans/horizon-turtleos-client.md]]
