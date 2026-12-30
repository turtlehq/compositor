# TRL-27: Phase 5 verification, fixtures, and docs gate

**Parent:** TRL-20 · **Spec:** [TRL-20 summary](../TRL-20/summary.md) · **Blocked by:** TRL-21, TRL-24, TRL-25, TRL-26

## Goal

Final acceptance pass for the formula system across code, fixtures, docs, and the ADR, ensuring Qt and web parity and that the boundary table held.

## Scope

- Run formula-motion canonical/parity and sync checks, Horizon pure helper suites, keyframe/visual gates, Qt stage suite, and web e2e suite.
- Regenerate any keyframe/visual fixtures affected by geometry/tree changes; explain each diff and confirm default look/behavior changes are intentional.
- Update ADR-0014 status and implementation links, `svelte-qml/docs/horizon.md`, `testing.md`, `motion.md`, and `docs/issues/TRL-20/summary.md` for shipped state.
- Confirm non-goals were respected: no color formulas, no layout/event logic in formulas, no second project format, no in-app editor UI or Qt persistence store added without a separate decision.

## Acceptance

See TRL-27 in `trellis issue show TRL-27`: formula-motion parity, keyframes, Qt stage, and web e2e pass; ADR/docs/spec updated; fixture diffs explained.
