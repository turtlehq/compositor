# 14. Formula runtime tuning layer for Horizon motion and geometry

- Status: Proposed
- Date: 2026-12-30
- Deciders: Trent (Turtle Labs)
- Related: [ADR-0006](./0006-motion-doctrine.md), [ADR-0008](./0008-surface-color-and-inset-hierarchy.md), [ADR-0013](./0013-entity-projections-and-stage-contract.md), svelte-qml [devtools-as-builder plan](../../svelte-qml/docs/plans/devtools-as-builder.md), [TRL-20 spec](../issues/TRL-20/summary.md)
- Visual: [adr-0014-formula-runtime-tuning-layer_aid.html](../artifacts/adr-0014-formula-runtime-tuning-layer_aid.html)

## Context

Horizon's motion and look and feel numbers live in several disconnected places:

- Curves are duplicated in `group-motion.js` (`curveByName`, `MOTION_CURVES`), `scroll-motion.js` (`cubicBezier`), `pin-morph.js`, and the vendored formula-motion sheet (`easeTab`, `easeLayout`, `easeOutExpo`).
- Geometry is static in `HORIZON_METRICS` plus hardcoded `rounded-[10px]`, `rounded-[4px]`, `rounded-[16px]`, and `px-[6px]` classes.
- Settings (`tabGeometryMs`, `tabCurve`, `slideCurve`, `hoverMs`) select some curves and durations, animation-tree defaults hold others, and module constants such as `TRANSITION_MS` override behavior at call sites.
- A formula-motion prototype outside the repo already compiles formula-core expressions to closures and proves Horizon curves, reflow, springs, tab FLIP, animation tree, and geometry content rect. Its live editing exists only in a sandbox demo.

Trellis wants formulas to be usable by agents against the running compositor, not only as a build-time implementation detail. The naive version of that idea creates a second project format, a half-scripting language, or a duplicate source of truth beside Svelte source. `svelte-qml/docs/plans/devtools-as-builder.md` already decided that the Svelte file is the only source of truth.

## Decision

### 1. Formulas are the scalar layer, not the host

Formula-core v1 stays frozen, scalar-only, and compiled to closures (no `eval`, no `new Function`). Host builtins are additive, versioned registries. The host keeps owning layout solve, drag/resize sessions, retargeting, focus, shortcuts, event ordering, and lifecycle.

Formula-driven: curves/easing, per-frame scalar channels, animation-tree leaf fields (`durationMs`, `curve`, `style`, `minRatio`, `pointerOnly`, `reduced`), derived geometry and tokens (radii, gaps, pads, tab/toolbar metrics, insets, content rect).

Not formula-driven: split-tree layout solve, event/lifecycle logic, colors (keep `cssVars`), and new interactions or controls.

### 2. One curve registry

All named curves resolve from one formula-backed table. `curveByName` and its aliases, wheel/scroll easing, pin morph, workspace/group/tab motion, and the formula sheet's curve exports consume the same registry. Existing curve names and settings slugs stay valid.

### 3. Animation tree resolves with explicit precedence

Leaf fields resolve from source defaults, persisted settings, and live overrides in one order:

```
source defaults  <  persisted settings  <  live sheet overrides
```

Reduced/none motion gating stays host-owned. `resetFormulas` clears live overrides only. User settings remain the persistent user-facing surface.

### 4. Live overrides are a runtime tuning layer, not a project format

A serializable sheet document holds named groups (`curves`, `geometry`, `tree`) addressed by stable paths. Defaults live in repo source; the runtime layer stores only overrides.

- Compile-on-apply validation rejects unknown paths/builtins, arity/type errors, non-finite or out-of-domain values, and keeps the last-good sheet active with structured errors.
- Successful applies bump a revision and flush subscribers. Curves update on next evaluation; geometry/tree consumers subscribe like `cssVars`.
- Devtools commands `sheet`, `setFormula`, and `resetFormulas` (plus MCP tool schemas) are registered by Horizon only in devtools builds on both Qt and web. `agent/main.js` remains app-agnostic.
- Web persists overrides under a dedicated localStorage key; Qt is session-only until a store exists. Reset is always available.
- Promoting a tuned value back to source is an ordinary source/settings diff, not an export step.

### 5. Geometry reactivity is gated by a spike

Radii/gaps/insets/content rect move into the formula geometry sheet only after a go/no-go spike proves one live token (`rounded-[var(--hl-radius-2)]`) in Qt and web. The spike chooses between extending Qt `tw.js` numeric `var()` resolution with subscriber re-apply (Route A) and reactive JS token state interpolated into classes/props (Route B). Defaults must preserve the current 10px card, 4px well, 6px gap model.

### 6. Formula-motion source lives in the repo

The canonical formula-motion source and parity tests live in the compositor repo so edits are reproducible. `svelte-qml/scripts/sync-formula-motion.mjs` bundles the vendored artefact from that clean source and records provenance.

## Alternatives considered

| Option | Why not |
| --- | --- |
| Keep formula-motion as an external sandbox dependency | Dirty tree and failing parity block sync; other agents cannot reproduce edits; friction every phase |
| Make formulas a project format or full scripting language | Duplicates Svelte source of truth, expands scope into stateful/behavioral semantics, threatens Qt/web parity |
| Formula-drive the layout solver and event logic | Needs state, recursion, ordering, and side effects; formulas are scalar and pure. Keep host scalar inputs and retargeting |
| Do geometry first | Qt renderer `var()` support is the expensive unknown; prove it with a half-day spike before a sweep |
| Add formula editing UI now | Agents use devtools/MCP; UI is a separate product surface and scope risk |
| Persist live overrides as settings by default | Blurs ephemeral tuning with user preferences and creates precedence confusion; promotion should be explicit |

## Consequences

- Agents can read and patch curves and animation-tree fields in a running Qt or web compositor without rebuild, with validation and reset.
- One curve source and one precedence chain remove duplicate tables; settings surfaces keep working.
- Geometry becomes live-tunable only after the renderer route is proven; keyframe/visual fixtures will churn and must be regenerated intentionally.
- Formula-motion moves in-repo, adding a small package/vendor step but making future formula work reproducible.
- Qt overrides do not survive reload unless a store is added later; this is an explicit, documented limit, not an accident.
- Colors, layout solve, event logic, and new interactions remain outside formulas, keeping the language bounded.

## Implementation

Tracked by TRL-20 and child issues TRL-21 through TRL-27. Phases: source-of-truth reconciliation, formula curve registry + devtools thin loop, geometry token spike, geometry/token sweep, animation tree resolver, runtime sheet hardening, verification/docs gate. Status moves to Accepted only after TRL-22 proves the live agent loop and TRL-23 selects the geometry route.
