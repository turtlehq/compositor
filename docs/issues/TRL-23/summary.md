# TRL-23: Geometry token live reactivity spike (go/no-go)

**Parent:** TRL-20 · **Spec:** [TRL-20 summary](../TRL-20/summary.md) · **Blocked by:** TRL-21

## Goal

Answer the expensive unknown in half a day: can one geometry token update live in both Qt and web without rebuild or reload?

## Target

Prove `rounded-[var(--hl-radius-2)]` (`radiusLayer2`, default 10px) updates live when the token value changes from the formula geometry sheet.

## Routes to compare

- **Route A:** extend Qt `tw.js` / `spacing.js` numeric arbitrary value parsing to resolve `var(--x)` and re-apply classes when a token subscriber fires. Web already resolves CSS variables through Tailwind CDN; keep the same classes and variable names.
- **Route B:** keep tokens in reactive JS state and interpolate resolved values into classes/props in `App.svelte`/`Stage.svelte`/cards. Same source strings for Qt and web, more component edits, less renderer risk.

## Deliverable

- Working live token update in Qt stage test and web e2e (`test/horizon-token-live.test.mjs`, `test/horizon-stage.test.mjs`, `pnpm test:e2e:horizon`).
- Default rendering unchanged before any token change.
- Go/no-go note in the issue journal: chosen route, files touched, test evidence, estimated sweep cost for TRL-24. If neither route is clean, recommend stopping or rescoping geometry work before TRL-24 starts.
