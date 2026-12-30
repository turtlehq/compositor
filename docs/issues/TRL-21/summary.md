# TRL-21: Formula-motion Phase 0 source of truth

**Parent:** TRL-20 · **Spec:** [TRL-20 summary](../TRL-20/summary.md)

## Goal

Make formula-motion reproducible and clean before extending it. Today `~/turtle/lab/sandbox/formula-motion/src/horizon/geometry.ts` is dirty (toolbar `headerGap` inset), its parity suite has 1 failing test, and `svelte-qml/scripts/sync-formula-motion.mjs` refuses dirty sources while the vendored `src/vendor/formula-motion.js` already contains the dirty change.

## Scope

- Fix the toolbar inset parity fixture/test in formula-motion so the geometry parity suite is green (80/80).
- Move canonical formula-motion source and tests into the compositor repo (for example under `svelte-qml/formula-motion/` or an equivalent in-repo path chosen during implementation). Retire or redirect the sandbox copy so there is one editable source.
- Update `svelte-qml/scripts/sync-formula-motion.mjs` to resolve the in-repo source by default, still bundle ES2016 ESM/QV4-safe output with provenance header, and refuse dirty/stale states clearly.
- Regenerate `svelte-qml/src/vendor/formula-motion.js` from the clean source. Behavior stays identical to the current vendored toolbar-inset geometry.

## Acceptance

See TRL-21 in `trellis issue show TRL-21`: clean in-repo source with green parity tests, reproducible sync with provenance, and existing `horizon-formula-motion`, `horizon-motion`, `horizon-group-motion`, and `horizon-core-toolbar` suites passing.
