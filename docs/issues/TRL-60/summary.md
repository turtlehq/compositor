# TRL-60: Proposal: Settings borderless mode and custom fonts

## Context

Two Horizon Settings requests from the human (4 reference screenshots in the
originating session):

1. **Borderless mode** — a Settings option that hides all borders in the UI.
   Today Horizon leans on per-layer borders (pane cards, nested groups, tabs,
   mini-card controls, menus/dialogs) with no single switch. Borders must
   continue to not carry layout: disabling them should leave a readable
   inset/luminance ladder, intact hit targets, and a visible focus affordance.
2. **Custom fonts** — support for choosing custom UI typography. Typography is
   currently hardcoded (system sans stack in the web host / Qt host and
   Tailwind `font-sans` / `font-mono` classes). Users need a way to select or
   override the UI sans and mono families, with live preview, persistence, and
   clean fallbacks.

This is a UI wedge spanning the Settings surface, theme tokens, persistence, and
Qt + web parity (shared Svelte/JS modules).

## Constraints

- Keep behavior in shared modules; mirror platform/renderer work across Qt and
  web per `AGENTS.md`.
- Settings schema/extra/json parity across surfaces (see TRL-4) and persisted
  across reload; defaults and reset must stay intact.
- Follow `DESIGN.md` and Turtle brand tokens (no hardcoded hex).
- Qt and web must both render the chosen fonts; missing families fall back
  cleanly.

## Open design questions

- What "all borders" covers: focus rings, resizer hover handles, menus, dialogs,
  tooltips, the L0 edge. Which are exempt?
- Font source model: curated system list, free-text family names, file
  upload / `@font-face`, or a mix? Separate sans and mono controls?
- Font loading and availability on Qt versus web.

## Links

[[issue:TRL-60]]
Parent: [[TRL-2]]
Related: [[TRL-4]]
