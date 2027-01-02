# TRL-488: Phase 6: Packaging, updates, and Web/PWA companion

**Parent:** TRL-481 · **Priority:** medium · **Labels:** `turtleos-client`, `phase`, `packaging`
**Decision:** [ADR-0023](../../adr/0023-embedded-runtime-desktop-first-turtleos-client.md) §2 · **Plan:** [§3.2, Phase 6](../../plans/horizon-turtleos-client.md)

## Goal

Ship installable builds across desktop OSes and keep the web/PWA target as a companion window.

## Scope

- Signed/notarized macOS app, Windows installer, Linux AppImage/deb; bundle Bun + runtime sidecars per OS/arch.
- Auto-update channel and behavior for a running hub/sidecar during update.
- Web/PWA remote window: connect to a runtime (TurtleOS host hub or desktop app loopback bridge with pairing token); read/light-write companion surfaces (Today, Mail, Calendar, Notes read, Peers view + messages).
- Document intentional desktop-only parity diffs (peer listening/pairing, file receive, brief generation, connector setup, local filesystem, OAuth loopback) instead of failing parity on them.

## Acceptance criteria

- [ ] Signed/notarized macOS app, Windows installer, and Linux AppImage/deb bundle Bun and the runtime sidecars
- [ ] Auto-update channel handles updating while the hub/sidecar are running
- [ ] Web/PWA companion connects to a runtime (TurtleOS host or desktop loopback bridge with pairing token) and supports read/light-write surfaces
- [ ] Desktop-only features (peer listening/pairing, file receive, brief generation, connector setup, local filesystem) are documented as intentional parity diffs
- [ ] A non-developer installs on macOS/Windows and completes onboarding end to end

## Done when

A non-developer can install the app on macOS/Windows and use it end to end; the PWA connects to a runtime.

## Links

[[issue:TRL-488]] · [[issue:TRL-481]] · [[file:docs/adr/0023-embedded-runtime-desktop-first-turtleos-client.md]] · [[file:docs/plans/horizon-turtleos-client.md]]
