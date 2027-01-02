# TRL-487: Phase 5: Remaining lenses — Issues, Notes, Library, Agent/Chat, live Agents, Notifications

**Parent:** TRL-481 · **Priority:** medium · **Labels:** `turtleos-client`, `phase`, `lenses`
**Decision:** [ADR-0023](../../adr/0023-embedded-runtime-desktop-first-turtleos-client.md) §7 · **Plan:** [§3.7, Phase 5](../../plans/horizon-turtleos-client.md)

## Goal

Fill out the remaining portable data-backed surfaces from the TurtleOS plugin inventory.

## Scope

- Issues lens + detail pane: GitHub `Issue` entities plus Trellis cross-repo view.
- Notes lens + Prose editor pane.
- Library lens + viewer panes via `turtle-graphd` on generic filesystem sources (no Hyprland dependency).
- Full Agent/Chat lens on `CompanionSidebar`/`turtle-agent`; live Agents status-bar chip + popover; Notifications inbox/toasts.
- Add pane projections in `view-projection.js` / `entity-resolver.js`: today, mail-thread, calendar-event, peer-thread, issue, note, library-item, agent-session.

Later surfaces (not this phase): Music, Feeds/Inbox, Graph stats, Clock/Weather. OS-bound shell chrome stays excluded (bar, workspaces, activewindow, windowbar, edgeshadow, screencorners, groupmenu, paneslot, newpane, displayzoom, osd, tray, controlcenter, power, background, uigallery, desktop, indicators).

## Acceptance criteria

- [ ] Issues, Notes, Library, Agent/Chat, live Agents chip, and Notifications are backed by local runtime projections
- [ ] Pane kinds today, mail-thread, calendar-event, peer-thread, issue, note, library-item, agent-session resolve through `view-projection.js`/`entity-resolver.js`
- [ ] `turtle-graphd` runs on generic filesystem sources without a Hyprland dependency
- [ ] Each surface is a lens or pane on Qt and web where applicable; both targets gate green
- [ ] Shell chrome surfaces remain out of scope and are not ported

## Done when

Each surface is a lens or pane backed by the local runtime, and both targets gate green.

## Links

[[issue:TRL-487]] · [[issue:TRL-481]] · [[file:docs/adr/0023-embedded-runtime-desktop-first-turtleos-client.md]] · [[file:docs/plans/horizon-turtleos-client.md]]
