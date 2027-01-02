# TRL-489: Phase 7: Upstream parity follow-ups — device identity, shared secrets, calls, hub sync

**Parent:** TRL-481 · **Priority:** low · **Labels:** `turtleos-client`, `phase`, `parity`
**Decision:** [ADR-0023](../../adr/0023-embedded-runtime-desktop-first-turtleos-client.md) §6 · **Plan:** [§3.6, §6, Phase 7](../../plans/horizon-turtleos-client.md)

## Goal

Track upstream TurtleOS contracts as they land and expose them through the runtime contract with no fork of peer or secret logic.

## Scope

- Device identity `join`/`revoke`, trusted/limited devices and shared-secret trust/settle flows (ADR 0064).
- Peer voice/video calls (ADR 0065).
- `pull` code and cross-network peer transport beyond LAN/Tailscale (ADR 0033 phases).
- `trellis wire` peer hub sync (ADR 0033); decide the local hub ↔ host hub sync path before it lands (git, hub backup/restore, or peers-only).

## Acceptance criteria

- [ ] Device `join`/`revoke` surfaces in the client when ADR 0064 / ADR 0033 land
- [ ] Shared-secret trust/settle flows and trusted/limited device handling are exposed without forking peer/secret logic
- [ ] Voice/video calls from ADR 0065 are exposed when upstream lands
- [ ] `pull` code and `trellis wire` peer hub sync (ADR 0033) are wired through the runtime contract
- [ ] Local-hub ↔ host-hub sync decision is documented before `trellis wire` lands

## Done when

Each upstream ADR lands and is wired through the runtime contract without forking `turtle-peer`/secret logic.

## Links

[[issue:TRL-489]] · [[issue:TRL-481]] · [[file:docs/adr/0023-embedded-runtime-desktop-first-turtleos-client.md]] · [[file:docs/plans/horizon-turtleos-client.md]]
