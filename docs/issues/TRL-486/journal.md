# TRL-486 journal

## 2027-01-02 — scoping · phase

Opened as Phase 4 of epic TRL-481 (medium priority, backlog, unassigned). Scope: loopback peer control API over `turtle-peer` verbs, Peers lens/panel (list, thread, composer, agents, send file), pair/unpair compare-code handshake, presence, messaging (`tell`/`prompt`/`reply`), file send/receive with in-app offer dialogs, notifications. User decision: v1 is pair, presence, messaging, file send; calls and shared-secret flows deferred.

**Look at:** TRL-481, `docs/plans/horizon-turtleos-client.md` §3.6, `turtleos/packages/turtle-peer`, `turtleos/config/omarchy/plugins/trentbrew.peers` (Quickshell `PeersSidebar.qml` as shape reference), ADR 0033/0064/0065 (deferred parts).

**Trap:** Iroh needs per-OS/arch packages; Windows firewall prompts on first UDP listen and mDNS is unreliable, so manual `host:port`/ticket fallback stays in v1. Any peer ask must surface as an in-app card, not a terminal prompt. Web has no peer service.

**Teach:** the UI talks to the runtime control API only — never shell out from Svelte code — so the same surface works on Qt and can degrade to read-only on web when connected to a runtime.
