# TRL-481: Epic: Horizon as a TurtleOS client — embedded runtime, desktop-first

**Status:** Backlog (opened 2027-01-02) · **Priority:** high · **Labels:** `epic`, `horizon`, `turtleos-client`
**Decision:** [ADR-0023](../../adr/0023-embedded-runtime-desktop-first-turtleos-client.md) · **Plan:** [horizon-turtleos-client.md](../../plans/horizon-turtleos-client.md)

## Goal

Horizon Stage (`apps/compositor`) becomes an installable TurtleOS client on macOS, Windows, and Linux without dualbooting: it carries its own local TurtleOS runtime (hub, connectors, daily brief, peer service) so it works alone, and pairs with TurtleOS machines so the graph, peers, and messages stay one place.

## Decisions (2027-01-02)

- **Embedded local runtime** on desktop; the machine is self-sufficient, not a thin client to a host hub.
- **Desktop-first** (Qt app + embedded runtime); Web/PWA stays a companion tier connected to a runtime.
- **Peers v1**: pair, presence, messaging, file send. Calls and shared-secret flows deferred.
- Runtime packages stay in the `turtleos` repo behind a versioned contract; no fork of `turtle-connect`, `turtle-brief`, or `turtle-peer` into `ui`.

## Phases

| Phase | Issue | Focus |
| --- | --- | --- |
| 0. Runtime seam | TRL-482 | `#platform` service supervisor, keychain, portable paths, onboarding, local hub |
| 1. Hub data plane & lens host | TRL-483 | Typed hub client, live changes, local cache, lens projection contract |
| 2. Integrations v0 | TRL-484 | Connections settings, Calendar + Mail lenses, OAuth loopback + keychain |
| 3. Today brief | TRL-485 | `turtle-brief` integration, scheduler, Today lens/sidebar, hub-synced to-dos |
| 4. Peers v1 | TRL-486 | Peer control API, pair/presence/messaging/file send, in-app requests |
| 5. Rest of the lenses | TRL-487 | Issues, Notes, Library, full Agent/Chat, live Agents chip, Notifications |
| 6. Packaging & web tier | TRL-488 | Signed/notarized/installer builds, auto-update, Web/PWA companion |
| 7. Parity follow-ups | TRL-489 | Device identity, shared secrets, calls, `pull` code, `trellis wire` sync |

## Epic acceptance criteria

- [ ] Clean install of Horizon desktop starts the embedded TurtleOS runtime (hub, connectors, brief, peers) and can pair with a TurtleOS machine
- [ ] Today, Mail, Calendar, Connections, and Peers are usable from Horizon on the Qt desktop target
- [ ] Web/PWA companion connects to a runtime with documented desktop-only diffs and shared Qt+web gates green
- [ ] Runtime packages remain in `turtleos` behind a versioned contract; no connector/brief/peer fork in `ui`

## Non-goals

Porting Hyprland/Omarchy shell chrome; a TurtleOS installer or dualboot flow; hosted cloud accounts; two-way provider writes in v1; arbitrary third-party app hosting; forking `turtle-connect`/`turtle-brief`/`turtle-peer` into `ui`.

## Links

[[issue:TRL-481]] · [[issue:TRL-482]] · [[issue:TRL-483]] · [[issue:TRL-484]] · [[issue:TRL-485]] · [[issue:TRL-486]] · [[issue:TRL-487]] · [[issue:TRL-488]] · [[issue:TRL-489]]
[[file:docs/adr/0023-embedded-runtime-desktop-first-turtleos-client.md]] · [[file:docs/plans/horizon-turtleos-client.md]]
