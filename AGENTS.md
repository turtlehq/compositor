# horizon-layout

Trellis-tracked product repo. Agent context: `.trellis/agents/AGENTS.md` (after `trellis init`).

Before building or changing UI, read `DESIGN.md`.

## Docs spine

- `docs/adr/` — decisions (ADRs touching layout, state, motion, or UI attach a visual aid/mock in `docs/artifacts/` linked from `Visual:`)
- `docs/issues/` — issue diaries
- `docs/bugs/` — bug reports and lessons
- `docs/plans/` — captured plans
- `docs/devlog/` — shipped narrative
- `docs/artifacts/` — design mocks and ADR visual aids (`adr-NNNN-<slug>_aid.html`, `*_mockup.html`)

## Bug fixes

Every bug fix includes a write-up: document the fix and draft a bug report in `docs/bugs/` (format in its README), so agents learn from each other's mistakes. Skim the table there before debugging.

## Commands

`just install` · `just run` (see root `justfile`).
