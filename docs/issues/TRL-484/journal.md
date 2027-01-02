# TRL-484 journal

## 2027-01-02 — scoping · phase

Opened as Phase 2 of epic TRL-481 (high priority, backlog, unassigned). Scope: Settings → Connections, Calendar and Mail lenses via `turtle-comms` projections, OAuth loopback + keychain adapter, `gcal`/`gmail` first, then `github`/`notion`/`beeper`/`spotify`. Read-only mirror in v1 per ADR 0006 default.

**Look at:** TRL-481, `docs/plans/horizon-turtleos-client.md` §3.4, `docs/adr/0023-embedded-runtime-desktop-first-turtleos-client.md` §4, `turtleos/packages/turtle-connect` and `turtleos/packages/turtle-comms`.

**Trap:** OAuth client ids may need verification/app registration for non-test users; tokens must resolve through the keychain adapter and never enter the graph (only `credentialRef`). Provider APIs are never called from lens UI — read hub projections.

**Teach:** the connector daemon belongs to the `turtleos` runtime sidecar; Horizon exposes status/actions and renders projections.
