# TRL-486: Phase 4: Peers v1 — pair, presence, messaging, file send

**Parent:** TRL-481 · **Priority:** medium · **Labels:** `turtleos-client`, `phase`, `peers`
**Decision:** [ADR-0023](../../adr/0023-embedded-runtime-desktop-first-turtleos-client.md) §6 · **Plan:** [§3.6, Phase 4](../../plans/horizon-turtleos-client.md)

## Goal

Deliver peers v1 over `turtle-peer` through a loopback control API, with a Peers lens/panel and in-app request handling.

## Scope

- Runtime peer service + loopback JSON/SSE control API over existing CLI verbs; UI never shells out directly.
- Pair/unpair with compare-code handshake, rename self, trust/untrust current network.
- Presence: online/offline, last seen, paired state, owner label, own device name (refresh pulls `list --json`).
- Messaging: threads (`messages --json`), send `tell`/`prompt`, `reply`, target selector (lead agent or person), `agents --json` recipients.
- File send/receive: offer/accept/decline (no terminal prompt), progress, destination folder picker; incoming offer shows an in-app card.
- Incoming requests and notifications surface as in-app cards/dialogs (accept/decline).

Deferred: voice/video calls (ADR 0065), shared-secret trust/settle flows (ADR 0064), `join`/`revoke` device identity, `pull` code, cross-network hole punching beyond LAN/Tailscale (ADR 0033). Platform notes: Iroh per-OS/arch packages; Windows firewall prompt on first UDP listen; Windows mDNS unreliable so keep manual `host:port`/ticket fallback; web has no peer service.

## Acceptance criteria

- [ ] Runtime exposes a loopback peer control API covering pair/unpair, trust, list/agents/messages, `tell`/`prompt`/`reply`, and file send/receive; UI does not shell out directly
- [ ] User can pair/unpair with the compare-code handshake and see presence (online/offline, last seen, paired state, owner label)
- [ ] Peers lens/panel lists peers, threads, message composer (`tell`/`prompt`/`reply`), and agents recipients
- [ ] File send/receive works with offer/accept/decline in-app (no terminal prompt), progress, and destination picker
- [ ] Two paired machines (Horizon ↔ TurtleOS host or two clients) pair, see presence, message, and send a file from the UI; manual `host:port` fallback works on Windows

## Done when

Two paired machines (Horizon client ↔ TurtleOS host, or two clients) pair, see presence, message, and send a file from the UI.

## Links

[[issue:TRL-486]] · [[issue:TRL-481]] · [[file:docs/adr/0023-embedded-runtime-desktop-first-turtleos-client.md]] · [[file:docs/plans/horizon-turtleos-client.md]]
