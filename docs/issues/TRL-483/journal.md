# TRL-483 journal

## 2027-01-02 — scoping · phase

Opened as Phase 1 of epic TRL-481 (high priority, backlog, unassigned). Scope: typed hub client over the existing `trellis-store`/`trellis-stream` REST+SSE protocol (type/attr queries, pagination, optimistic writes with rollback), web local cache, lens projection contract + entity card primitives, and placeholder Inbox/Calendar lenses rendering real hub entities.

**Look at:** TRL-481, `docs/plans/horizon-turtleos-client.md` §3.7, `apps/compositor/src/model/trellis-store.js`, `trellis-stream.js`, `lenses.js`.

**Trap:** keep `horizon:*` settings/desk sync and rollback-into-Problems behavior intact; behavior belongs in shared modules so Qt and web both get it (parity rule). ADR-0023 §2 makes web a companion tier, but this data plane still ships to both targets.

**Teach:** the hub already speaks enough protocol for Horizon; this phase is a typed client and projection contract, not a new backend.
