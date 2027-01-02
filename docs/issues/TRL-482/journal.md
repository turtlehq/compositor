# TRL-482 journal

## 2027-01-02 — scoping · phase

Opened as Phase 0 of epic TRL-481 (high priority, backlog, unassigned). Scope fixed in ADR-0023 and the plan: embedded runtime sidecar, `#platform` supervisor/keychain/paths/notifications, in-app onboarding, local hub start + admin key, and early Windows Qt / keychain / Iroh spikes.

**Look at:** TRL-481, `docs/adr/0023-embedded-runtime-desktop-first-turtleos-client.md` §1/§3, `docs/plans/horizon-turtleos-client.md` §3.1/§3.3 and open questions 1/4/6/7.

**Trap:** Windows Qt packaging, macOS/Windows keychain access, and the Iroh OS/arch matrix are unproven; spike them before locking the runtime distribution shape or bundle size.

**Teach:** the runtime packages stay in `turtleos` behind a versioned contract — the sidecar wraps their existing CLI/HTTP surface rather than forking logic into `ui`.
