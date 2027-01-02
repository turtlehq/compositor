# TRL-489 journal

## 2027-01-02 — scoping · phase

Opened as Phase 7 of epic TRL-481 (low priority, backlog, unassigned). Tracks upstream parity as TurtleOS ADRs land: device identity `join`/`revoke`, trusted/limited devices + shared secrets (ADR 0064), calls (ADR 0065), `pull` code, `trellis wire` peer hub sync (ADR 0033), and the local-hub ↔ host-hub sync decision.

**Look at:** TRL-481, `docs/plans/horizon-turtleos-client.md` §3.6 and open questions 5/6, TurtleOS ADRs 0033/0064/0065.

**Trap:** ADRs 0033/0064/0065 are still upstream contracts in flux; expose them through the runtime contract when they land and do not fork `turtle-peer` or secret logic into `ui`. Sync path before `trellis wire` lands (git, hub backup/restore, or peers-only) is undecided.

**Teach:** this phase is gated on upstream, not on Horizon schedule — keep it low priority until the upstream ADRs land.
