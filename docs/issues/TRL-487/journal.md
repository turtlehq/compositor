# TRL-487 journal

## 2027-01-02 — scoping · phase

Opened as Phase 5 of epic TRL-481 (medium priority, backlog, unassigned). Scope: Issues, Notes (Prose), Library (`turtle-graphd` on generic filesystem sources), full Agent/Chat lens, live Agents chip, Notifications inbox, and the pane-kind projections in `view-projection.js`/`entity-resolver.js`.

**Look at:** TRL-481, `docs/plans/horizon-turtleos-client.md` §3.7 and the surface map, existing `CompanionSidebar`/`agent-client.svelte.js`, `turtleos/packages/turtle-graph`.

**Trap:** `turtle-graphd`'s Hyprland source is Linux-only; only generic file/agent facts are portable. Do not port OS-bound shell chrome (bar, workspaces, windowbar, osd, tray, controlcenter, power, etc.) — Horizon owns its own workspace tabs, panes, status bar, and chrome. Music, Feeds/Inbox, Graph stats, and Clock/Weather are later surfaces, not this phase.

**Teach:** lens and stage projections are already decoupled (ADR-0022); new surfaces extend the projection contract rather than branching the shell.
