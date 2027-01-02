# Horizon as a TurtleOS client — integrations, daily brief, peers, and the rest

**Status:** Accepted direction ([ADR-0023](../adr/0023-embedded-runtime-desktop-first-turtleos-client.md)) · 2027-01-02 · phases tracked as TRL-482–TRL-489 under epic TRL-481
**Scope:** `apps/compositor` (Horizon Stage) + `packages/svelte-qml`; sibling `turtleos` runtime packages (`turtle-connect`, `turtle-comms`, `turtle-brief`, `turtle-peer`, `turtle-graph`)
**Related:** [ADR-0023](../adr/0023-embedded-runtime-desktop-first-turtleos-client.md), [ADR-0021](../adr/0021-sku-split-compositor-and-svelte-qml.md), [ADR-0022](../adr/0022-decoupled-sidebar-lens-and-responsive-shell.md), [ADR-0013](../adr/0013-entity-projections-and-stage-contract.md)–[0019](../adr/0019-app-contributions-versioning-conformance.md), [svelte-qml-positioning-and-sku.md](svelte-qml-positioning-and-sku.md)
**TurtleOS contracts:** ADR 0006 (integrations in the hub), ADR 0017 (agent-curated feeds), ADR 0033 (machines as peers), ADR 0057 (graph-backed daily briefs), ADR 0058 (shared host scope), ADR 0059 (machine manifest + `turtle login`), ADR 0064 (secrets across approved devices), ADR 0065 (peer calls)

**Reading this:** **[user]** marks decisions made on 2027-01-02. **[proposed]** marks unratified design choices and recommendations.

## Telos

One installable app — Horizon Stage — that is a full **TurtleOS client on macOS, Windows, and Linux without dualbooting into TurtleOS**: it carries its own local TurtleOS runtime (hub, connectors, daily brief, peer service) so it works alone, and pairs with TurtleOS machines so the graph, peers, and messages stay one place.

It replaces "install TurtleOS on a spare partition" with "install the client on the machine you already use."

## Decisions taken (2027-01-02)

| Question | Decision |
| --- | --- |
| Data/jobs location on a non-TurtleOS machine | **[user]** Embedded local runtime — the machine is self-sufficient, not a thin client to a host hub |
| Lead targets | **[user]** Desktop-first (Qt desktop + embedded runtime); Web/PWA kept as a companion tier (see §3.2) |
| Peer affordances in v1 | **[user]** Pair, presence, messaging, file send. Calls and shared-secret flows deferred |

## 1. What exists today

### 1.1 TurtleOS runtime (reusable backend, `~/repos/turtlehq/turtleos`)

| Piece | Package / path | What it gives the client | Portability notes |
| --- | --- | --- | --- |
| Durable graph | `trellis db serve` (`trellis-hub`), REST `/entities`, `/entities/:id`, `/events`, relay `:4310` | One local truth; already what Horizon syncs `horizon:*` against | Bun + sqlite; loopback bearer key |
| Realtime overlay | `packages/turtle-graph` (`turtle-graphd`) + `graph:live` presence relay | Live windows/files/agents | Hyprland source is Linux-only; generic file/agent facts are portable |
| Integrations | `packages/turtle-connect` providers: `gcal`, `gmail`, `github`, `notion`, `beeper`, `spotify` | `core:Integration` rows, `credentialRef` pointers, incremental cursors, provider entities (`CalendarEvent`, `GmailMessage`, `Issue`, `NotionPage`, …), daemon + `turtle connect` CLI | OAuth via loopback redirect; tokens go through `turtle secret` (currently gnome-keyring) |
| Communication projections | `packages/turtle-comms` (`mail`, `calendar`, `temporal`, `triage`, `mail-workflow`) | Read models over hub entities; `turtle cal` projects date fields | Pure TS over hub |
| Daily brief | `packages/turtle-brief` (`gather.ts`, `rubric.ts`, `store.ts`, `onboard.ts`, `config/today`) | Stage A bounded packet → Stage B LLM → `Summary(kind: "daily-brief")` in hub + `~/library/briefs/YYYY-MM-DD.md` + `latest.json`; hub-synced `todosDone`; focus areas, muted senders, allowlisted links | Uses CLI LLM invocation (`claude` default, argv template for others); systemd timer |
| Peers | `packages/turtle-peer`, `turtle-msg`, `bin/turtle-peer` | `pair`/`unpair`/`join`/`revoke`, `trust`/`untrust`, `list`/`agents`/`messages` (JSON), `tell`/`prompt`/`reply`, `send` files, `pull` code, `call` (ADR 0065), secret sharing (ADR 0064) | Iroh endpoint keys (`@number0/iroh-<arch>`), LAN discovery + manual host:port, TLS-PSK channel; `turtle secret` |
| Feeds / inbox / graph tools | ADR 0017 (`turtle-connect` public sources, `Feed`), `turtle-msg` inbox | Curated web feeds, unified inbox | Mostly hub-side; UI is the gap |

### 1.2 Existing TurtleOS UI surfaces (`config/omarchy/plugins/trentbrew.*`)

Data-backed, portable intent: `today`, `mail`, `calendar`, `peers`, `notes`, `library`, `chat` (Turtle Agent), `issues` (cross-repo Trellis), `agents` (live sessions), `music`, `notifications`, `graphstats`, `clock`, `weathertemp`, `settings` (look'n'feel).

OS-bound shell chrome (belongs to the host desktop, not the client): `bar`, `workspaces`, `activewindow`, `windowbar`, `edgeshadow`, `screencorners`, `groupmenu`, `paneslot`, `newpane`, `displayzoom`, `osd`, `tray`, `controlcenter`, `power`, `background`, `uigallery`, `desktop`, `indicators`.

### 1.3 Horizon today (`apps/compositor`)

- Rail lenses already exist as placeholders: `workbench`, `inbox`, `calendar`, `notes`, `library`, plus `agent` (`src/model/lenses.js`); sidebar and stage projections are already decoupled (ADR-0022).
- `#platform` has `httpRequest`, storage, `openUrl`, `copyText`, launch args, theme — **no** process spawn, filesystem, keychain, or notification API yet. Qt is the only target that can host a sidecar.
- `src/model/trellis-store.js` already speaks the hub REST protocol (Bearer key, optional lane header, `/entities` list/get/upsert/delete) and `trellis-stream.js` consumes `/events` SSE / WS, syncing `horizon:*` settings/desk snapshots, with rollback into `Problems`.
- `CompanionSidebar` + `agent-client.svelte.js` already talk to `turtle-agent` (HTTP+SSE, local Ollama default) with approval cards.
- `entity-resolver.js`, `command palette`, `StageCommands` bus, `view-projection.js` (prose / terminal / browser) provide the extension points for new lens projections and pane kinds.
- Dual-target parity is mandatory (Qt + Web from the same Svelte source).

## 2. The client, in one picture

```mermaid
flowchart LR
  subgraph app["Horizon Stage (Svelte 5)"]
    UI[Lenses & panes<br/>Today · Mail · Calendar · Peers · Notes · …]
    DATA[hub client + view models<br/>typed reads, SSE, local cache]
    UI --> DATA
  end

  subgraph runtime["Embedded TurtleOS runtime (sidecar, desktop)"]
    HUB[(local trellis-hub<br/>sqlite)]
    CONN[turtle-connect daemons<br/>gcal · gmail · github · notion · beeper · spotify]
    BRIEF[turtle-brief<br/>gather → LLM → Summary]
    PEER[turtle-peer<br/>pair · presence · msg · file]
    GRAPH[turtle-graphd]
    CONN --> HUB
    BRIEF --> HUB
    GRAPH --> HUB
  end

  subgraph host["TurtleOS machine (optional peer)"]
    RHUB[(its hub)]
    RPEER[turtle-peer]
  end

  DATA <-->|loopback REST + SSE| HUB
  DATA -->|control API| CONN
  DATA -->|trigger / status| BRIEF
  DATA -->|pair · send · thread| PEER
  PEER <==>|Iroh / LAN| RPEER
  HUB <-.->|trellis wire (ADR 0033, later)| RHUB
```

## 3. Architecture [proposed]

### 3.1 Embedded local runtime (desktop)

The Qt app supervises a bundled **TurtleOS runtime** sidecar (Bun). It owns:

1. **Hub** — `trellis db serve` bound to loopback with a per-install admin key; local data dir per OS.
2. **Connector daemon** — `turtle-connect` loops for each connected provider.
3. **Brief scheduler** — runs `turtle-brief` (in-app scheduler default; optional launchd / Task Scheduler / systemd user timer).
4. **Peer service** — `turtle-peer listen` + a loopback JSON/SSE control API over the CLI verbs (so UI never shells out directly).
5. **Graph service** — `turtle-graphd` on a filesystem/generic source (no Hyprland).

The app talks to it over loopback HTTP/SSE with a per-launch token; Horizon's existing `#platform.httpRequest` and `trellis-stream` cover transport. New `#platform` capabilities needed: **service spawn/supervise/health** (Qt `QProcess`, web = absent), **keychain** (read/write named secret), **notifications** (native toast), and a portable **paths** resolver.

The runtime packages **stay in the turtleos repo** (they are TurtleOS, dogfooded there); Horizon consumes a versioned runtime distribution + its HTTP/CLI contract. Do not fork `turtle-connect`/`turtle-brief`/`turtle-peer` into `ui`.

### 3.2 Desktop vs Web/PWA — desktop first

**[user] Desktop-first**: the Qt app with the embedded runtime is the primary target. Web/PWA stays as a companion tier, not embedded **[proposed]** (accepted in ADR-0023 §2).

| Capability | Qt desktop (embedded runtime) | Web/PWA |
| --- | --- | --- |
| Local hub + connectors + scheduler | Yes | No — no persistent process, no loopback server for OAuth redirect, no OS keychain, no timers |
| Peers (Iroh UDP, mDNS, file receive) | Yes | No (browser cannot hold a listening peer) |
| Filesystem (notes, briefs, repos, library) | Yes | No |
| Hub data plane (read, some writes) | Yes | Yes, when connected to a runtime |

So: the **Qt app is the only shape that satisfies "embedded, self-sufficient"**. The Web/PWA target is still worth keeping because it is already a mandatory parity target and becomes the zero-install window into a connected runtime (a TurtleOS host hub, or the desktop app's loopback bridge with a pairing token). It is a read/light-write companion: Today, Mail, Calendar, Notes read, Peers view + messages. Do not block the embedded runtime on web parity for filesystem/peer features; document the intentional diffs (same policy as the existing Qt/web parity docs).

### 3.3 Identity, login, secrets

- Each install gets its own device key + local Trellis identity; the hub admin key is minted locally and never copied (ADR 0059/0064).
- **Onboarding wizard** in-app (replaces `turtle-brief onboard` and `turtle login` CLI steps): name/email, focus areas, repos/notes roots, LLM choice, connectors, optional pair-with-TurtleOS.
- **Secret store abstraction**: Linux libsecret (existing `turtle secret`), macOS Keychain, Windows Credential Manager; file fallback (0600) for headless/dev. OAuth refresh tokens are per-device (`here`, ADR 0064); they stay on the device that signed in.
- Pairing/enrolling as a device of the person identity follows ADR 0033/0064; on Mac/Windows (no fingerprint sensor) approvals use the non-biometric fallback (TRL-288) — explicit in-app confirm.
- Windows/macOS keychain access from Bun needs a small native helper or CLI call; treat as an explicit early spike.

### 3.4 Integrations (third-party connectors)

- Provider sync runs **in the local runtime** through the existing `turtle-connect` CLI/daemon; credentials resolve via the keychain adapter (`secret:<provider>/<key>` pointers only in the graph).
- OAuth: loopback ephemeral port + system browser, same as today; Google/Notion/GitHub client ids ship with the app or are user-supplied in Settings → Connections.
- **UI surfaces** read hub entities via `turtle-comms` projections, never provider APIs directly:
  - **Settings → Connections**: list `Integration` rows (label, status, `lastSyncedAt`, error, "Sync now", add/disconnect, accounts).
  - **Mail lens/panel**: Gmail metadata entities, threads, triage (`turtle-comms/mail`). Read-only mirror in v1; reply/draft goes through `mail-workflow` later.
  - **Calendar lens/panel**: `CalendarEvent` + hub `Event` entities, day/agenda via `temporal.ts`.
  - Then **Issues** (GitHub `Issue` + Trellis cross-repo view), **Notion** pages, **Beeper** chats, **Spotify**/music.
- Contract invariants from ADR 0006 stay: stable ids, `syncedVia`/`syncedAt`, idempotent upsert, no secrets in graph, incremental cursors on the Integration row.

### 3.5 Daily brief (Today)

- Reuse `turtle-brief` as the generation engine (keep its prompt/rubric/config contract; make paths/notifier/viewer/LLM pluggable):
  - **Gather**: hub `GmailMessage`, `CalendarEvent`, `Event`, `CollectionRecord`, Library notes, pinned repo commits, Trellis work issues; fresh machine with no data yields a short sparse brief and a pointer to connect sources.
  - **LLM**: today it shells to a CLI (`claude` etc.). For a GUI client, support both: configured CLI command **and** an HTTP provider (BYO key, or the local Ollama path `CompanionSidebar` already uses). Keep the same output shape (`## New since last brief`, `## In flight`, `## Open loops`, `## To-dos`).
  - **Persist**: identical hub `Summary(kind: "daily-brief")` with `todosJson` / `todosDone`; desktop also writes the Markdown note (`~/library/briefs` or per-OS equivalent) and `latest.json` cache.
  - **Schedule**: in-app scheduler (default) + optional native timer; manual "Regenerate".
- **Today surface**: stage lens + sidebar card, section icons/tones like `TodayBriefView`, interactive priority-ordered to-dos whose check-offs write `todosDone` to the hub (so agents and other devices see them), allowlisted link handling (`file://` only on desktop; web maps note links to a hub-backed note view), copy, regenerate, read-aloud (TTS) as a later slice.
- Links/files outside the allowed allowlist stay plain text, as today.

### 3.6 Peers v1 (pair · presence · messaging · file send)

Runtime: `turtle-peer` service with a loopback control API; UI: **Peers lens/panel** (modeled on `PeersSidebar.qml`: peer list, selected peer, thread, composer, agents, send file) plus incoming-request dialogs.

In scope:

- **Pair / unpair** with a compare-code handshake (same as `turtle peer pair`), rename self, trust/untrust current network.
- **Presence**: online/offline, last seen, paired state, owner label, own device name; refresh pulls `list --json`.
- **Messaging**: threads (`messages --json`), send `tell` / `prompt`, `reply`, target selector (lead agent or person), `agents --json` recipients.
- **File send / receive**: offer → accept/decline on the other side (`send` / `listen`), progress, destination folder picker; incoming offer shows an in-app dialog.
- **Requests & toasts**: any ask from a peer surfaces as an in-app card (accept / decline), not a terminal prompt.

Deferred to later phases: voice/video calls (ADR 0065), shared secret trust/settle flows (ADR 0064), `join`/`revoke` device identity, `pull` code, cross-network hole punching beyond LAN/Tailscale (ADR 0033 Iroh phases).

Platform notes: Iroh needs per-OS/per-arch packages (`darwin-arm64`, `windows-x64`, `linux-x64`, …); Windows firewall prompts on first UDP listen; mDNS is unreliable on Windows → keep manual `host:port` / ticket fallback; web has no peer service (read-only peer list via runtime if connected to one).

### 3.7 "And all else" — surface map

| Surface | Source in TurtleOS | Horizon shape | Phase |
| --- | --- | --- | --- |
| **Today** | `trentbrew.today` + `turtle-brief` | lens + sidebar card | 3 |
| **Mail** | `trentbrew.mail` + `turtle-comms/mail` | lens + message reader pane | 2 |
| **Calendar** | `trentbrew.calendar` + `turtle-comms/temporal` | lens (month, day timeline, agenda) | 2 |
| **Connections** | `turtle connect` CLI | Settings section | 2 |
| **Peers** | `trentbrew.peers` + `turtle-peer` | lens + thread pane + dialogs | 4 |
| **Issues** | `trentbrew.issues` | lens + detail pane | 5 |
| **Notes** | `trentbrew.notes` + `prose-qml` | lens + Prose editor pane | 5 |
| **Library** | `trentbrew.library` + `turtle-graphd` | lens + viewer panes | 5 |
| **Agent / Chat** | `trentbrew.chat` + `turtle-agent` | `CompanionSidebar` already exists; add full lens | 5 |
| **Agents (live)** | `trentbrew.agents` | status bar chip + popover | 5 |
| **Notifications** | `trentbrew.notifications` | in-app toast/inbox + native notifications | 4/5 |
| **Music** | `trentbrew.music` | pane view + controls | later |
| **Feeds / Inbox** | ADR 0017, `turtle-msg` | Inbox lens (currently placeholder) | later |
| **Graph stats** | `trentbrew.graphstats` | status bar chip | later |
| **Clock / Weather** | bar widgets | status bar cells | later |
| **Shell chrome** (bar, workspaces, activewindow, windowbar, edgeshadow, screencorners, groupmenu, paneslot, newpane, displayzoom, osd, tray, controlcenter, power, background, uigallery, desktop, indicators) | Hyprland/Omarchy/Quickshell | **Not ported** — host OS or Horizon's own equivalents; Horizon already owns workspace tabs, panes, status bar | — |

Pane kinds reuse `view-projection.js` + `entity-resolver.js`: add projections for `today`, `mail-thread`, `calendar-event`, `peer-thread`, `issue`, `note`, `library-item`, `agent-session`; the rail lenses already have sidebar + stage projections.

## 4. Phases

| Phase | Issue | Deliverables | Done when |
| --- | --- | --- | --- |
| **0. Runtime seam** | TRL-482 | `#platform` service supervisor (spawn/health/restart/stop, loopback token), keychain adapter (mac/Linux/Win), portable paths, runtime distribution bundled per OS/arch, in-app onboarding, local hub start + admin key | Launch app on a clean Mac/Windows/Linux install → local hub is up, app connected, settings persist |
| **1. Hub data plane & lens host** | TRL-483 | Typed hub client (query by type/attrs, pagination, changes stream, optimistic writes), local cache for web, lens projection contract, entity card primitives | Inbox/Calendar lens placeholders render real hub entities and live-update |
| **2. Integrations v0** | TRL-484 | Connections settings; Calendar + Mail lenses via `turtle-comms`; OAuth loopback + keychain; `gcal` + `gmail` first; then `github`/Issues, `notion`, `beeper`, `spotify` | User connects Google in-app, sees calendar + mail from hub, sync status/errors visible |
| **3. Today brief** | TRL-485 | `turtle-brief` service integration, scheduler + regenerate, LLM config (CLI + HTTP/Ollama), Today lens/sidebar, hub-synced to-dos, allowlisted links, native notification "Brief ready" | A brief generates on schedule and on demand, appears in Today, check-offs persist to hub, agents can read it |
| **4. Peers v1** | TRL-486 | Peer service control API, pair/unpair, presence, agents, message threads + composer, file send/receive, incoming-request cards, notifications | Two paired machines (Horizon client ↔ TurtleOS host, or two clients) pair, see presence, message, and send a file from the UI |
| **5. Rest of the lenses** | TRL-487 | Issues, Notes (Prose), Library (graphd/generic source), full Agent/Chat lens, live Agents chip, Notifications inbox | Each surface is a lens or pane backed by local runtime, both targets gate green |
| **6. Packaging & web tier** | TRL-488 | Signed/notarized macOS app, Windows installer, Linux AppImage/deb, bundled Bun + sidecars, auto-update, web/PWA remote window + loopback bridge token, docs/parity diffs | A non-developer can install the app on macOS/Windows and use it end to end; PWA connects to a runtime |
| **7. Parity follow-ups** | TRL-489 | Device identity `join`/`revoke`, trusted/limited devices + shared secrets (ADR 0064), calls (ADR 0065), `pull` code, `trellis wire` peer hub sync (ADR 0033) | Tracked as the upstream ADRs land; no fork of peer/secret logic |

## 5. Non-goals

- Replacing Hyprland/Omarchy or porting OS-bound shell chrome (bar, workspaces, display/power/tray/control center, edgeshadows, window rules).
- A TurtleOS installer, dual-boot flow, or boot/theme pipeline on Mac/Windows.
- Hosted cloud service or accounts owned by Turtle Labs; local-first, bring-your-own providers/keys.
- Two-way writes back to Gmail/Calendar/GitHub/Notion/Beeper/Spotify in v1 (hub is a read-only mirror, ADR 0006 default).
- Arbitrary third-party app hosting / app store.
- Forking `turtle-connect`, `turtle-brief`, or `turtle-peer` into `ui` — the runtime stays in the turtleos repo behind a contract.

## 6. Open questions

**Phase 0 answers (TRL-482, 2027-01-02):** portable per-OS paths landed in `packages/svelte-qml/native/runtime/paths.cpp` (macOS `~/Library/Application Support/TurtleOS`, Windows `%LOCALAPPDATA%/TurtleOS`, Linux XDG/Trellis conventions, all existing env overrides kept, web absent). Keychain access uses the C++ Qt runtime bridge (`Security.framework` / Windows Credential Manager / Linux `secret-tool` / 0600 file fallback), not platform CLIs. Iroh matrix recorded in [the spike](../spikes/2027-01-02-iroh-os-arch-matrix.md): `@number0/iroh` 1.2.0 covers darwin-arm64, win32 x64/arm64, linux x64/arm64 gnu+musl, **no darwin-x64** until 2.0.0. Windows Qt packaging findings are in [the packaging spike](../spikes/2027-01-02-windows-qt-packaging.md). The runtime seam is documented in [the Horizon map](../../packages/svelte-qml/docs/horizon.md).

1. **Runtime packaging:** bundle a compiled Bun executable per OS/arch, or a Bun binary + JS bundle? Iroh matrix is recorded (see Phase 0 answers); distribution shape and bundle size remain open for TRL-488.
2. **PWA tier:** confirm remote/companion-only (desktop runtime or TurtleOS host) vs trying to make web self-sufficient (impossible without a server). Recommended: companion-only.
3. **Brief LLM:** default to configured CLI (power users) vs local Ollama (already in CompanionSidebar) vs BYO HTTP key — and which is the out-of-box default for a clean install?
4. **Paths on macOS/Windows:** answered in Phase 0 (see above); per-OS `TurtleOSPaths` resolved with existing env overrides.
5. **Local hub ↔ TurtleOS hub sync:** `trellis wire` (ADR 0033 P0–P3) is still Proposed. Before it lands, is the expected sync path git (config/code), hub backup/restore (ADR 0059), or "two independent hubs, share only via peers/messages"?
6. **Secrets on Windows/macOS:** answered by the [keychain spike](../spikes/2027-01-02-keychain-macos-windows.md) — native C++ bridge in `SvelteQml.Runtime`, per-device credentials, file fallback when the OS keystore is unavailable; runtime provider secret access still needs the turtleos side of the contract in TRL-484/489.
7. **Runtime API shape:** Phase 0 keeps the app on the existing hub REST + Qt service supervisor; the thin local runtime HTTP API (`/runtime/status`, `/connect/*`, `/brief/*`, `/peer/*`) stays runtime-owned in `turtleos` and should be defined in TRL-484–486. UI never shells out directly.
8. **Web parity boundaries:** Phase 0 establishes runtime capabilities absent on web (`available:false`, Settings shows "Desktop only", onboarding does not open). Which later lenses/features are desktop-only and how they are hidden vs explained is finalized in TRL-488.
9. **Hub growth:** ADR 0059's G14 already flags 1.1 GB hubs from 60 s Gmail/Calendar sync ops. What default windows/sync cadence does a fresh client use?
10. **Notifications:** Phase 0 exposes native notifications (`SvelteQml.Runtime` + `#platform` `notify`/`notificationsAvailable`; Linux `notify-send`/`omarchy`, macOS `osascript`, Windows PowerShell toast); the product decision on when to use native vs in-app toasts remains open.
11. **Distribution/updates:** auto-update channel and what happens to a running hub/sidecar during update.

## 7. Risks

- **Cross-repo coupling:** Horizon would become a consumer of turtleos runtime packages + a sidecar distribution. Mitigate with a versioned runtime contract and side-by-side desktop/web parity tests; keep runtime owned in turtleos.
- **No runtime support on some targets:** svelte-qml native plugins (`glass`, `haptic`, force-touch) are macOS-only today; Windows Qt packaging is unproven — phase 0 should spike Qt on Windows early.
- **Bun/sidecar trust:** the hub admin key and OS keychain access are the client's crown jewels; loopback binding + per-launch token + no secret values in the graph must hold.
- **OAuth app review:** Google desktop/loopback client IDs may need verification for non-test users; Beeper/Spotify/Notion each have their own app registration.
- **Fresh-install cold start:** no notes, repos, or hub on a new machine → sparse brief and empty mail/calendar until connectors are added; onboarding must make this feel intentional.
- **Peer portability:** Windows firewall/mDNS and Iroh arch packages are the likely first failures; keep manual ticket fallback in v1.
- **Scope creep:** "all else" is 25 plugins; the phase table is the guardrail — today/mail/calendar/peers first, OS-bound surfaces permanently excluded.
