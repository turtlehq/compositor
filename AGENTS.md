# turtle-ui

Trellis-tracked Bun monorepo for the Turtle UI runtime and applications:

- `packages/svelte-qml/` — Svelte 5 cross-platform runtime (Qt/QML desktop & mobile + Web DOM)
- `packages/compositor-core/` — `@turtle.tech/compositor`, renderer-agnostic flat-layout core
- `packages/formula-motion/` — `@turtle/formula-motion`, expression-driven motion engine
- `apps/compositor/` — Horizon Stage (TurtleOS Compositor), targeting Qt and Web from shared Svelte 5 source
- `archive/` — archived prototypes and legacy hosts (`legacy-web`, `legacy-desktop`, `ladybird`, `compositor-v0`)

Before building or changing UI, read `DESIGN.md`.

## Docs spine

- `packages/svelte-qml/docs/horizon.md` — Compositor / Horizon Stage map (Qt + web targets); short version: skill `svelte-qml-horizon`
- `docs/adr/` — decisions (ADRs touching layout, state, motion, or UI attach a visual aid/mock in `docs/artifacts/` linked from `Visual:`)
- `docs/issues/` — issue diaries
- `docs/bugs/` — bug reports and lessons
- `docs/plans/` — captured plans (`docs/plans/svelte-qml-positioning-and-sku.md` — runtime vs compositor SKU; **ADR-0021**, epic **TRL-31**)
- `docs/devlog/` — shipped narrative
- `docs/artifacts/` — design mocks and ADR visual aids (`adr-NNNN-<slug>_aid.html`, `*_mockup.html`)

## Bug fixes

Every bug fix includes a write-up: document the fix and draft a bug report in `docs/bugs/` (format in its README), so agents learn from each other's mistakes. Skim the table there before debugging.

## Qt + web parity

Compositor (`apps/compositor/`) ships as both a Qt desktop app and a web app from the same source. Every change must land in both targets: keep behavior in the shared Svelte/JS modules, mirror platform and renderer work across `packages/svelte-qml/src/platform.js` ↔ `packages/svelte-qml/src/platform-web.js`, `packages/svelte-qml/src/css-vars.js` ↔ `packages/svelte-qml/src/web-classes.js`, and verify the browser as well as Qt. A QML-only check is not enough for a UI change. For visual/layout/chrome/motion changes, run `just visual-shot [slug]` and `just visual-clip [slug] --steps "..."` (stored in `docs/artifacts/captures/`, or `--out-dir rug` for scratch) and inspect both targets before declaring done. See `packages/svelte-qml/docs/horizon.md` and `packages/svelte-qml/docs/testing.md`.

## Commands

`just install` · `just run` — Compositor: Qt window + web preview + devtools (`justfile`). `just test`, `just verify-static`, `just horizon-check`, `just horizon-fast`, `just horizon-inspect`, `just visual-shot`, `just visual-clip`, `just impact`.
