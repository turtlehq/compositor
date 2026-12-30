# TRL-26: Phase 4 runtime sheet document, validation, and devtools surface

**Parent:** TRL-20 · **Spec:** [TRL-20 summary](../TRL-20/summary.md) · **Blocked by:** TRL-22, TRL-24, TRL-25

## Goal

Harden the Phase 1 thin loop into the full runtime tuning layer for all formula-driven groups, with clear validation, reset, persistence, and agent ergonomics.

## Scope

- Serializable versioned sheet document with groups (`curves`, `geometry`, `tree`, and channels where applicable), stable paths, source defaults in repo source, and only overrides in the runtime layer.
- Layered resolution with deterministic layer source reporting, revision counter, and subscriber flush (curves next evaluation; geometry/tree via reactive subscriber like `cssVars`).
- Compile-on-apply validation: unknown path/builtin, parse errors, arity/type errors, non-finite results, out-of-domain values. Structured `{ ok:false, errors:[{path, expression, error}] }`, atomic apply, last-good fallback. Bounded expression length/cost.
- Devtools commands `sheet { path? }`, `setFormula { path, expression }`, `resetFormulas { path? }` with MCP tool schemas and clear errors; Horizon registration only in `DEVTOOLS=1` builds on Qt and web; `agent/main.js` remains app-agnostic.
- Persistence: web dedicated localStorage key `horizon-formula-sheet:v1`; invalid persisted data discarded; Qt session-only unless a store is added later. Reset-all and reset-path always work.
- Document schema and promotion to source: live overrides are ephemeral and promoted by an ordinary source/settings diff. No second project format; keep `devtools-as-builder.md` intact.

## Acceptance

See TRL-26 in `trellis issue show TRL-26`: runtime sheet tests, Horizon devtools/MCP tests, Qt stage invalid-edit/reset/persistence checks, web e2e invalid-edit/reset/localStorage checks, documented sheet schema and source-of-truth rule.
