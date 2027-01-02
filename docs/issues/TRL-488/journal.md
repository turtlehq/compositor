# TRL-488 journal

## 2027-01-02 — scoping · phase

Opened as Phase 6 of epic TRL-481 (medium priority, backlog, unassigned). Scope: signed/notarized macOS build, Windows installer, Linux AppImage/deb, bundled Bun + sidecars per OS/arch, auto-update, Web/PWA companion window + loopback bridge pairing token, and documented desktop-only parity diffs.

**Look at:** TRL-481, `docs/plans/horizon-turtleos-client.md` §3.2 and open questions 8/11, existing Qt/web parity docs in `packages/svelte-qml/docs`.

**Trap:** auto-update must account for a running hub/sidecar; desktop-only capabilities (peer listening/pairing, file receive, brief generation, connector setup, local filesystem, OAuth loopback) are intentional diffs documented like existing parity diffs, not hidden failures. Google desktop OAuth client ids may need verification for non-test users.

**Teach:** Qt desktop is the primary target with the embedded runtime; web/PWA is a companion into a runtime (TurtleOS host hub or the desktop app's loopback bridge), not self-sufficient.
