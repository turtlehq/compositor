# TRL-482: Phase 0: Embedded runtime seam — platform supervisor, keychain, paths, onboarding

**Parent:** TRL-481 · **Priority:** high · **Labels:** `turtleos-client`, `phase`, `runtime`, `platform`
**Decision:** [ADR-0023](../../adr/0023-embedded-runtime-desktop-first-turtleos-client.md) §1, §3 · **Plan:** [§3.1, §3.3, Phase 0](../../plans/horizon-turtleos-client.md)

## Goal

Own the desktop runtime seam: the Qt app supervises a bundled Bun TurtleOS runtime sidecar (hub, connector daemons, brief scheduler, peer service, graph service), and `#platform` gains the capabilities the UI needs.

## Scope

- `#platform` service supervisor: spawn/health/restart/stop, loopback control API with per-launch token and thin local API (`/runtime/status`, `/connect/*`, `/brief/*`, `/peer/*`); UI never shells out directly.
- Keychain adapter: macOS Keychain, Windows Credential Manager, Linux libsecret; owner-only (0600) file fallback for dev/headless. Graph stores `credentialRef` pointers only.
- Portable paths resolver for per-OS data dirs (hub data, briefs, notes, repos) with existing env overrides.
- Runtime distribution bundled per OS/arch; local hub start bound to loopback with a per-install admin key minted locally and never copied.
- Native notifications capability and in-app onboarding (profile/focus areas, roots, LLM choice, connectors, optional pairing with a TurtleOS machine) replacing CLI steps.
- Early spikes: Qt packaging on Windows; keychain helper on macOS/Windows; Iroh OS/arch support matrix.

## Acceptance criteria

- [ ] `#platform` exposes service spawn/supervise/health/restart/stop, keychain read/write, notifications, and portable paths on Qt; web reports these capabilities absent
- [ ] Launching the app on a clean macOS/Windows/Linux install starts the local hub/runtime with a per-launch loopback token and persists settings
- [ ] Secrets resolve through OS keychain (macOS Keychain, Windows Credential Manager, Linux libsecret) with a 0600 file fallback; graph stores `credentialRef` pointers only
- [ ] In-app onboarding replaces `turtle-brief onboard` / connector CLI setup (profile, roots, LLM choice, connectors, optional pairing)
- [ ] Spike findings recorded for Windows Qt packaging, macOS/Windows keychain access, and the Iroh OS/arch support matrix

## Done when

Launching the app on a clean macOS/Windows/Linux install brings up the local hub and runtime, the app connects over loopback, and settings persist.

## Links

[[issue:TRL-482]] · [[issue:TRL-481]] · [[file:docs/adr/0023-embedded-runtime-desktop-first-turtleos-client.md]] · [[file:docs/plans/horizon-turtleos-client.md]]
