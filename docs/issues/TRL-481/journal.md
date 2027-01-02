# TRL-481 journal

## 2027-01-02 — scoping · epic

Scoped Horizon as a cross-platform TurtleOS client from TurtleOS ADRs 0006/0017/0033/0057–0059/0064/0065, the `turtle-connect`/`turtle-brief`/`turtle-peer` sources, and the `trentbrew.*` Quickshell plugin inventory. User decisions: embedded local runtime (self-sufficient machine), desktop-first with Web/PWA as a companion tier, peers v1 = pair/presence/messaging/file send.

Wrote ADR-0023 and `docs/plans/horizon-turtleos-client.md`; opened epic TRL-481 with phases TRL-482–TRL-489 in sequence (runtime seam → hub data plane → integrations v0 → Today brief → peers v1 → remaining lenses → packaging/web tier → upstream parity follow-ups). All default backlog, unassigned; runtime work stays in the `turtleos` repo behind a versioned contract.

**Look at:** `docs/adr/0023-embedded-runtime-desktop-first-turtleos-client.md`, `docs/plans/horizon-turtleos-client.md`, phase issues TRL-482–TRL-489.

**Trap:** this checkout had no `.trellis/` tracker state (fresh clone); the local tracker was initialized and TRL-481–TRL-489 were minted with the recovery `forceIssueId` path to continue above TRL-480 without colliding with historical IDs. Historical TRL-1..480 issue entities are not present in this local tracker — rely on git history and `docs/` for those. Do not re-run `trellis init`, and keep `.trellis/` changes to the CLI/engine API (never hand-edit).

**Teach:** the client reuses existing seams — `#platform.httpRequest` plus `trellis-store`/`trellis-stream` for the hub, decoupled lens projections (ADR-0022), and `CompanionSidebar` for `turtle-agent`. The new work is the embedded runtime sidecar, local runtime seam, and the surfaces on top.
