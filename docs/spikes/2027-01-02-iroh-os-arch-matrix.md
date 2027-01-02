# Spike: Iroh OS/arch support matrix

**Date:** 2027-01-02 · **Phase:** TRL-482 (Phase 0) · **Follow-up:** TRL-486 (peers), TRL-488 (bundling)

## Question

Which OS/architecture combinations does the peer transport (`@number0/iroh`, used by
`turtle-peer` / Trellis wire) support, and what does that mean for the bundled runtime on
macOS, Windows, and Linux?

## What was checked

- npm registry metadata (`npm view @number0/iroh@1.2.0 optionalDependencies --json` and
  `@number0/iroh@2.0.0`), plus the local pnpm store in `~/repos/turtlehq/turtleos`
  (`packages/turtle-agent/node_modules/.pnpm`, host aarch64 Linux).
- TurtleOS ADRs: `docs/adr/0033-machines-as-peers.md` (peer set: Arch aarch64, Arch
  x86_64, macOS arm64; Iroh transport delegated to Trellis ADR 0060).
- No Rust/cargo or Windows/macOS build host is available here; this is registry and
  repository inspection, not a cross-compile or runtime test.

## Matrix

| Platform | `@number0/iroh` 1.2.0 | `@number0/iroh` 2.0.0 | Notes for Horizon |
| --- | --- | --- | --- |
| macOS arm64 (`darwin-arm64`) | Yes | Yes | Primary Mac target; works today |
| macOS x64 (`darwin-x64`) | **No** | **Yes** | Intel Macs need a 2.0.0 bump (verify native module compatibility before upgrading) |
| Windows x64 (`win32-x64-msvc`) | Yes | Yes | Bundle this; firewall prompt on first UDP listen |
| Windows arm64 (`win32-arm64-msvc`) | Yes | Yes | Supported |
| Linux x64 (`linux-x64-gnu`/`-musl`) | Yes | Yes | Supported |
| Linux arm64 (`linux-arm64-gnu`/`-musl`) | Yes | Yes | Current dev host (only these packages are installed locally) |
| Linux armv7 / armhf | Yes | Yes | Not a v1 desktop target |
| Android arm64 / arm-eabi | Yes | Yes | Not relevant to desktop |
| FreeBSD x64/arm64 | No | Yes | Not a v1 target |

## Findings

1. **1.2.0 has no `darwin-x64` package.** On an Intel Mac, installing the runtime with
   `@number0/iroh@1.2.0` would fail to find a binding. `2.0.0` adds `darwin-x64` (and
   FreeBSD) and keeps every 1.2.0 platform. The runtime distribution must either require
   arm64 Macs for v1 or pin/upgrade to 2.0.0 for universal macOS bundles.
2. **The bundled runtime must resolve Iroh native bindings per target at build time.**
   Each platform package contains one `.node` file (`iroh.<platform>.node`). A universal
   macOS app bundle needs both `darwin-arm64` and `darwin-x64` binaries (or two builds),
   and the Windows/Linux bundles should include only their matching package. Confirm the
   `optionalDependencies` install actually pulls the right package on Windows CI.
3. **The local dev checkout is not representative.** Only
   `@number0+iroh-linux-arm64-gnu@1.2.0` / `-musl` are present in the local pnpm store;
   package install scripts/optional deps mean a Linux aarch64 install says nothing about
   Windows or macOS resolution. Add a CI install/smoke job per target.
4. **Peer service platform constraints (already in the plan):** Windows firewall prompts
   on first UDP listen; mDNS discovery is unreliable on Windows, so keep manual
   `host:port`/ticket fallback in v1 (TRL-486). Web has no peer service at all (companion
   tier only).
5. **Upstream peer secrets gap:** `turtle-peer/src/secrets.mjs` currently calls
   `secret-tool` directly and notes macOS is not implemented — see the
   [keychain spike](2027-01-02-keychain-macos-windows.md). Pairing/presence/messaging/file
   send do not depend on shared-secret flows (deferred to TRL-489), so v1 peers are not
   blocked by it.

## Recommendation / next steps

- Ship v1 desktop bundles for: macOS arm64, Windows x64 (also build arm64), Linux x64
  and arm64; treat Intel macOS as supported only after upgrading to `@number0/iroh@2.0.0`
  and re-testing, or document it as unsupported for v1.
- In TRL-488, build the runtime distribution per target in CI and assert the matching
  `@number0/iroh-*` optional dependency is present in the produced bundle.
- In TRL-486, exercise Iroh peer start/pair on Windows and macOS CI/VMs and keep the
  manual `host:port` fallback for mDNS/firewall failures.
