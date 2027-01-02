# 23. Horizon as a TurtleOS client: embedded runtime and desktop-first

- Status: Accepted
- Date: 2027-01-02
- Deciders: Trent (Turtle Labs)
- Issues: TRL-481 (epic), TRL-482–TRL-489 (phases)
- Related: [ADR-0021](./0021-sku-split-compositor-and-svelte-qml.md), [ADR-0022](./0022-decoupled-sidebar-lens-and-responsive-shell.md), plan [horizon-turtleos-client.md](../plans/horizon-turtleos-client.md)
- TurtleOS contracts: ADR 0006 (integrations in the hub), ADR 0017 (agent-curated feeds), ADR 0033 (machines as peers), ADR 0057 (graph-backed daily briefs), ADR 0058 (shared host scope), ADR 0059 (machine manifest and `turtle login`), ADR 0064 (secrets across approved devices), ADR 0065 (peer voice and video calls)

## Context

TurtleOS today is the daily driver, and its data-backed surfaces live in Quickshell plugins (`config/omarchy/plugins/trentbrew.*`) backed by a local Trellis hub, `turtle-connect` providers, `turtle-brief`, and `turtle-peer`. Using those surfaces on another machine currently means dualbooting into TurtleOS or staying in the terminal.

Horizon Stage (`apps/compositor`) is a Svelte 5 shell that already runs on two targets from one source: Qt/QML desktop and Web/DOM. It already has placeholder lenses for Today-adjacent surfaces (`workbench`, `inbox`, `calendar`, `notes`, `library`, `agent`), a hub client (`src/model/trellis-store.js`) that speaks the Trellis REST API with SSE/WS events, and a `turtle-agent` companion sidebar. What it lacks is a runtime behind those surfaces and the surfaces themselves.

The goal is an installable app that is a full **TurtleOS client on macOS, Windows, and Linux without dualbooting**: it works on its own (integrations, daily brief, peers) and pairs with TurtleOS machines so the graph, peers, and messages stay in one place.

The 2027-01-02 scoping session fixed the load-bearing choices:

- The non-TurtleOS machine is **self-sufficient**, not a thin client to a host hub.
- **Desktop leads**; Web/PWA is kept as a companion tier rather than a gate on the embedded runtime.

## Decision

### 1. Embed the TurtleOS runtime on desktop

The Qt app supervises a bundled **TurtleOS runtime sidecar** (Bun) that owns:

1. **Hub** — `trellis db serve` bound to loopback with a per-install admin key and a per-OS data directory.
2. **Connectors** — `turtle-connect` sync loops for each configured provider.
3. **Brief scheduler** — runs `turtle-brief` on a schedule and on demand.
4. **Peer service** — `turtle-peer listen` plus a loopback control surface over the existing CLI verbs.
5. **Graph service** — `turtle-graphd` over generic filesystem sources; no Hyprland dependency.

The runtime packages **stay in the `turtleos` repo** (`turtle-connect`, `turtle-comms`, `turtle-brief`, `turtle-peer`, `turtle-graph`) and are dogfooded there. Horizon consumes a versioned runtime distribution and its HTTP/CLI contract behind a thin local control API; it does not fork connector, brief, or peer logic into `ui`.

The app talks to the runtime over loopback HTTP/SSE with a per-launch token. Horizon's existing `#platform.httpRequest` and `trellis-store`/`trellis-stream` cover the data plane. `#platform` gains four capabilities: service spawn/supervise/health (Qt `QProcess`; absent on web), OS keychain access, native notifications, and a portable paths resolver.

### 2. Desktop-first; Web/PWA is a companion tier

The **Qt desktop app is the only shape that carries the embedded runtime**: the browser cannot hold a persistent hub, an OAuth loopback redirect, an OS keychain, background timers, filesystem access, or a listening peer.

The Web/PWA target remains a mandatory parity target for shared UI code and ships as a zero-install **companion window** into a runtime — a TurtleOS host hub or the desktop app's loopback bridge with a pairing token. It supports read and light-write surfaces (Today, Mail, Calendar, Notes, Peers view and messages) and explicitly omits runtime-only features (peer listening/pairing, file receive, brief generation, connector setup, local filesystem). Desktop-only differences are documented like existing Qt/web parity diffs rather than hidden. Embedded-runtime work is not gated on web parity for those features.

### 3. Identity and secrets are per-install

- Every install mints its own device key, local Trellis identity, and local hub admin key; the admin key is never copied (ADR 0059, ADR 0064).
- Secrets go through an OS keychain adapter: libsecret on Linux (existing `turtle secret`), macOS Keychain, Windows Credential Manager, with an owner-only (0600) file fallback for development/headless runs. The graph stores only `credentialRef` pointers, never secret values (ADR 0006).
- OAuth refresh tokens are per-device (`here`, ADR 0064) and stay on the device that signed in. Approvals on machines without a biometric sensor use an explicit in-app confirm (TRL-288, ADR 0064).
- Onboarding in the app replaces the CLI steps (`turtle-brief onboard`, connector setup): profile/focus areas, roots, LLM choice, connectors, optional pairing with a TurtleOS machine.

### 4. Integrations mirror into the local hub

- Provider sync runs in the embedded runtime through existing `turtle-connect` providers (`gcal`, `gmail`, `github`, `notion`, `beeper`, `spotify`); credentials resolve through the keychain adapter.
- OAuth uses the existing loopback ephemeral port + system browser flow; client ids ship with the app or are user-supplied in Settings → Connections.
- Lens and pane UI reads hub entities through `turtle-comms` projections (`mail`, `calendar`, `temporal`, `triage`), never provider APIs directly.
- v1 remains a **read-only mirror** (the ADR 0006 default). Provider invariants stay: stable ids, `syncedVia`/`syncedAt`, idempotent upsert, incremental cursors on `core:Integration`, no secrets in the graph.

### 5. Daily brief reuses the `turtle-brief` contract

- `turtle-brief` remains the generation engine with its existing gather → rubric → LLM → store contract, prompt, and config.
- **LLM** supports both the existing CLI command adapter and an HTTP provider path (BYO key or the local Ollama endpoint `CompanionSidebar` already uses).
- **Persist** the same hub `Summary(kind: "daily-brief")` with `todosJson`/`todosDone`, plus the Markdown note (`~/library/briefs` or per-OS equivalent) and `latest.json` cache on desktop.
- **Schedule** with the in-app scheduler by default and an optional native timer (launchd / Task Scheduler / systemd user timer), plus manual regenerate.
- **Today surface** is a lens + sidebar card with the brief sections, priority-ordered interactive to-dos whose check-offs write hub-synced `todosDone`, and allowlisted link handling (`file://` only on desktop; web maps note links to a hub-backed view).

### 6. Peers v1: pair, presence, messaging, file send

Runtime exposes `turtle-peer` through the local control API; UI is a Peers lens/panel plus incoming-request cards and notifications.

In scope: pair/unpair with compare-code handshake, rename self, trust/untrust current network; presence (online/offline, last seen, paired state, owner label); agents/messaging threads (`tell`, `prompt`, `reply`, target selector); file send/receive with offer/accept/decline (no terminal prompt), progress, and destination picker; incoming request dialogs.

Deferred to later phases: voice/video calls (ADR 0065), shared-secret trust/settle flows (ADR 0064), `join`/`revoke` device identity, `pull` code, and cross-network peer transport beyond LAN/Tailscale (ADR 0033 phases). Platform constraints are accepted: Iroh packages must exist per OS/arch; Windows firewall prompts on first UDP listen; Windows mDNS is unreliable so manual `host:port`/ticket fallback stays in v1; web has no peer service.

### 7. Transport surfaces and "all else"; shell chrome stays out

Portable data-backed surfaces map to lenses/panes: Today, Mail, Calendar, Connections (Settings), Peers, Issues, Notes, Library, Agent/Chat (building on `CompanionSidebar`), live Agents chip, Notifications inbox/toasts, and later Music, Feeds/Inbox, Graph stats, Clock/Weather. Pane kinds extend `view-projection.js`/`entity-resolver.js`.

OS-bound Hyprland/Omarchy shell chrome is explicitly **not ported**: bar, workspaces, activewindow, windowbar, edgeshadow, screencorners, groupmenu, paneslot, newpane, displayzoom, osd, tray, controlcenter, power, background, uigallery, desktop, indicators. Horizon owns its own workspace tabs, panes, status bar, and chrome.

### 8. Delivery phases

Phases are tracked under epic TRL-481 as TRL-482–TRL-489, in order: runtime seam → hub data plane/lens host → integrations v0 (Connections, Calendar, Mail) → Today brief → Peers v1 → remaining lenses → packaging and web companion → upstream parity follow-ups. Done criteria for each phase live in the phase issues and [the plan](../plans/horizon-turtleos-client.md).

## Alternatives considered

| Option | Pros | Cons | Why not |
| --- | --- | --- | --- |
| **A. Embedded runtime, desktop-first** (chosen) | Self-sufficient on macOS/Windows/Linux; reuses TurtleOS packages; peers/files/brief work offline; dogfoods hub contracts | Bundling and supervising a Bun sidecar; keychain and Iroh portability per OS; Windows Qt packaging unproven | Only shape that meets "client without dualbooting" and works when no TurtleOS host is reachable |
| **B. Remote-first host hub client** | Smallest client; no sidecar or per-OS secrets; connectors/brief/peers stay on host | Requires a reachable TurtleOS machine; useless standalone; does not meet the user's embedded decision | Rejected by user 2027-01-02 |
| **C. Web/PWA-first or web-only** | Fastest to ship; no Qt packaging | Browser cannot host hub, connectors, OAuth loopback, keychain, timers, files, or listening peers | Fails embedded requirement; web remains a companion tier by Decision §2 |
| **D. Rebuild the client in Tauri/Electron** | Familiar packaging and ecosystem | Throws away Horizon's Qt/web parity and existing shell components; duplicates runtime/host plumbing | Not aligned with the existing Svelte+Qt stack (ADR-0021) |
| **E. Status quo (TurtleOS only)** | No new client work | Requires dualbooting for these surfaces | Problem statement |

## Consequences

### Positive

- One installable app covers integrations, daily brief, peers, and the rest of the data-backed TurtleOS surfaces without dualbooting.
- Runtime logic stays in `turtleos`; Horizon stays a consumer and keeps its SKU boundary (ADR-0021).
- Local-first by construction: works offline on a fresh machine, and pairing is additive rather than required.
- Existing Horizon seams carry much of v1: `trellis-store`/`trellis-stream` for the hub, `#platform.httpRequest`, decoupled lens projections (ADR-0022), and `CompanionSidebar` for `turtle-agent`.

### Negative / tradeoffs

- Horizon becomes a consumer of cross-repo runtime packages and a per-OS sidecar distribution; a versioned runtime contract and bug surface span two repos.
- Desktop gets capabilities that web cannot have; parity tests must encode intentional diffs instead of failing on missing runtime-only features.
- Keychain, Iroh arch packages, Windows firewall/mDNS, Qt on Windows, and OAuth app review are all real portability risks; Phase 0 should spike Windows Qt early.
- Cold start on a fresh machine is sparse until connectors are added; onboarding must make that feel intentional.
- Hub admin key and OS keychain access are the crown jewels: loopback binding, per-launch token, and no secrets in the graph must hold.

### Follow-ups

- [x] Plan captured in `docs/plans/horizon-turtleos-client.md`
- [x] ADR accepted with user decisions (embedded runtime, desktop-first, peers v1 scope) on 2027-01-02
- [x] ADR indexed in `docs/adr/README.md`
- [x] Phase issues TRL-482–TRL-489 filed under epic TRL-481
- [x] Issue docs added under `docs/issues/TRL-481/`–`docs/issues/TRL-489/`
- [x] Phase 0 spikes recorded: [Windows Qt packaging](../spikes/2027-01-02-windows-qt-packaging.md), [macOS/Windows keychain access](../spikes/2027-01-02-keychain-macos-windows.md), [Iroh OS/arch matrix](../spikes/2027-01-02-iroh-os-arch-matrix.md)
- [ ] Confirm runtime distribution shape (Phase 0 matrix recorded; bundle layout/packaging in TRL-488)
- [x] Define per-OS paths for `~/library/briefs`, notes, and repo roots (`packages/svelte-qml/native/runtime/paths.cpp`; env overrides preserved, web absent)
- [ ] Decide brief LLM default on a clean install (Phase 3; CLI vs Ollama vs BYO HTTP key)
- [ ] Decide local-hub ↔ host-hub sync path before `trellis wire` lands (Phase 7; ADR 0033 still Proposed)
- [ ] Confirm PWA is companion-only and document desktop-only feature diffs (Phase 6; Phase 0 runtime seam already reports desktop-only runtime capabilities on web)

## Addenda

- **2027-01-02:** Scoped in `docs/plans/horizon-turtleos-client.md` from TurtleOS ADRs 0006/0017/0033/0057/0058/0059/0064/0065, `turtle-connect`/`turtle-brief`/`turtle-peer` source, and the `trentbrew.*` Quickshell plugin inventory. User selected embedded local runtime, desktop-first, and peers v1 scope (pair, presence, messaging, file send).
- **2027-01-02 (TRL-482):** Phase 0 runtime seam implemented: `SvelteQml.Runtime` Qt plugin (`packages/svelte-qml/native/runtime/`) with portable paths, keychain (macOS Security.framework, Windows Credential Manager, Linux `secret-tool`, 0600 file fallback), notifications, token generation and QProcess service supervisor; `#platform` runtime exports on Qt and absent-on-web; app runtime bootstrap supervises the local hub on loopback with per-launch token + per-install admin key (keychain `turtle`/`trellis/admin-key`, `credentialRef` only in config), persists `client.json`, and replaces CLI setup with an in-app onboarding wizard. Phase 0 spikes recorded under `docs/spikes/`. QML test mounts skip runtime side effects.
