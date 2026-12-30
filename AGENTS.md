# horizon-layout

Trellis-tracked product repo. Agent context: `.trellis/agents/AGENTS.md` (after `trellis init`).

Before building or changing UI, read `DESIGN.md`.

## Docs spine

- `svelte-qml/docs/horizon.md` — Horizon Stage map (Qt + web targets); short version: skill `svelte-qml-horizon`
- `docs/adr/` — decisions (ADRs touching layout, state, motion, or UI attach a visual aid/mock in `docs/artifacts/` linked from `Visual:`)
- `docs/issues/` — issue diaries
- `docs/bugs/` — bug reports and lessons
- `docs/plans/` — captured plans
- `docs/devlog/` — shipped narrative
- `docs/artifacts/` — design mocks and ADR visual aids (`adr-NNNN-<slug>_aid.html`, `*_mockup.html`)

## Bug fixes

Every bug fix includes a write-up: document the fix and draft a bug report in `docs/bugs/` (format in its README), so agents learn from each other's mistakes. Skim the table there before debugging.

## Qt + web parity

Horizon Stage ships as both a Qt desktop app and a web app from the same source under `svelte-qml/examples/horizon/`. Every Horizon change must land in both targets: keep behavior in the shared Svelte/JS modules, mirror platform and renderer work across `svelte-qml/src/platform.js` ↔ `platform-web.js`, `css-vars.js` ↔ `web-classes.js`, and verify the browser as well as Qt. A QML-only check is not enough for a UI change. See `svelte-qml/docs/horizon.md` (Qt and web targets) and `svelte-qml/docs/testing.md`. The legacy SvelteKit/Electrobun hosts (`just dev` / `just desktop`, `src/routes`) are separate; if a user-facing Horizon change also belongs there, mirror it and verify that host too.

## Commands

`just install` · `just run` — Horizon Stage: Qt window + web preview + devtools (`svelte-qml/justfile`). `just desktop` (Electrobun) and `just dev` (SvelteKit) are the legacy hosts.
