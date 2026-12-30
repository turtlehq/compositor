# TRL-22: Phase 1 spike, curve registry and live agent loop

**Parent:** TRL-20 · **Spec:** [TRL-20 summary](../TRL-20/summary.md) · **Blocked by:** TRL-21

## Goal

Prove the agent loop in one focused day: an agent reads a formula sheet, patches a curve or tree field, sees the running Qt and web compositor respond without reload, and can reset or recover from an invalid patch.

## Scope

1. **One formula curve registry.** Route `group-motion.js` (`curveByName`, `snappy`, `outExpo`, `softEaseOut`, `easeOutCirc`, `MOTION_CURVES`), `workspace-motion.js`, `scroll-motion.js` wheel easing, `pin-morph.js`, and formula-motion `easeTab`/`easeLayout`/`easeOutExpo` through one formula-backed curve table. Keep every existing curve name/alias and settings slug; defaults match current sampled values within 1e-9.
2. **Minimal runtime sheet document v1.** Groups: curves and a small set of animation-tree leaf fields (enough to prove live behavior). Defaults in source, override map, revision counter, compile-on-apply validation (`kernel-fn` only), structured errors, last-good fallback, reset.
3. **Horizon devtools registration hook.** App-specific registration loaded only in `DEVTOOLS=1` builds on Qt and web. Register `sheet`, `setFormula`, `resetFormulas`; add matching MCP tool schemas in `svelte-qml/devtools/mcp.mjs`; keep `devtools/agent/main.js` app-agnostic.
4. **Persistence.** Web stores overrides in a dedicated localStorage key (for example `horizon-formula-sheet:v1`), separate from settings. Qt is session-only and documented as such.
5. **Live behavior.** A curve edit and a tree field edit change the next animation/evaluation in running Qt and web without rebuild or reload. Invalid patch returns structured errors and leaves last-good active. Reset restores source/settings behavior.

## Hard done-definition

- Pure tests for registry, validation/last-good, reset, and persistence pass (`test/horizon-formula-sheet.test.mjs`).
- Existing curve/motion helper tests pass unchanged in behavior.
- QML stage test proves live devtools edit, invalid fallback, and reset (`test/horizon-stage.test.mjs`).
- Web e2e proves live edit, invalid fallback, reset, and persistence (`pnpm test:e2e:horizon`).
- MCP tools `sheet`, `setFormula`, `resetFormulas` are callable with schemas and clear error text.

Do not start geometry or the full animation-tree sweep in this spike; stop at the done-definition and hand off to TRL-23 and later phases.
