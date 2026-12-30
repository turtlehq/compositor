# Plan: TRL-20 formula runtime tuning layer

**Issue:** TRL-20 · **Spec:** [docs/issues/TRL-20/summary.md](../issues/TRL-20/summary.md) · **ADR:** [ADR-0014](../adr/0014-formula-runtime-tuning-layer.md)

## Shape of the work

Treat this as an additive runtime tuning layer, not a new project format or scripting language. Formula-core stays frozen, scalar-only, and compiled to closures. The host owns state, retargeting, and lifecycle. Defaults remain in source; live overrides are ephemeral and promotable.

Calibration note: an earlier estimate of 10 to 17 engineer-days used the wrong unit and double-counted typing. A comparable completed spike in this workspace (Ladybird QML chrome handoff) was about 2,000 lines in one day, additive and feature-flagged, one target, no golden fixtures. This work is also additive for the thin slice, but geometry touches shared renderer code and fixtures, so it stays behind a go/no-go spike.

| Slice | Issue | Realistic agent time | Main risk |
| --- | --- | --- | --- |
| Phase 0 source of truth | TRL-21 | ~0.5 day | Moving/cleaning upstream, sync reproducibility |
| Phase 1 thin agent loop | TRL-22 | ~1 day | Devtools registration hook + validation semantics |
| Geometry token spike | TRL-23 | ~0.25 to 0.5 day | Qt `tw.js` numeric `var()` support |
| Phase 2 geometry sweep | TRL-24 | 1 to 2 days (2 to 3 if Route A fights back) | Shared renderer + fixtures + reactivity |
| Phase 3 animation tree resolver | TRL-25 | ~1 day | Precedence drift, many call sites |
| Phase 4 runtime sheet hardening | TRL-26 | ~0.5 to 1 day | Schema/validation/persistence polish |
| Phase 5 verification/docs gate | TRL-27 | ~0.5 day | Fixture and Qt/web parity latency |

Total: roughly 4 to 6 focused agent days, closer to 3 if geometry is clean. The one genuine unknown is live geometry token reactivity in Qt.

## Execution order

1. **TRL-21 Phase 0 (blocking):** commit/fix formula-motion `src/horizon/geometry.ts` and its parity fixture, move canonical source into the compositor repo, update `svelte-qml/scripts/sync-formula-motion.mjs` to bundle from the in-repo source, regenerate the vendored bundle, and prove upstream/canonical tests plus `test/horizon-formula-motion.test.mjs` pass.
2. **TRL-22 Phase 1 (one-day spike):**
   - Collapse curve tables: `group-motion.js` `curveByName` and aliases delegate to the formula curve registry; `scroll-motion.js` wheel easing, `pin-morph.js`, `workspace-motion.js`, and `Stage.svelte`/`GroupContent.svelte` consume the same registry.
   - Add minimal runtime sheet: document defaults + override map + revision + compile-on-apply validation + last-good fallback + reset.
   - Add Horizon devtools registration hook gated on `DEVTOOLS=1`; register `sheet`, `setFormula`, `resetFormulas`; expose MCP tool schemas.
   - Persist on web localStorage under `horizon-formula-sheet:v1`; Qt session-only.
   - Live-edit curves and a couple of tree fields in running Qt and web without reload; reset; invalid patch keeps last good.
   - Stop when the hard done-definition in TRL-22 passes.
3. **TRL-23 geometry spike (go/no-go):** prove one token (`rounded-[var(--hl-radius-2)]`) updates live in Qt and web. Compare Route A (`tw.js` numeric `var()` resolution + subscriber re-apply) against Route B (reactive JS token state interpolated into classes/props). Record files touched, test evidence, and route choice in the issue journal. Stop and rescope if neither route is clean.
4. **TRL-24 Phase 2:** move `HORIZON_METRICS` defaults and derived formulas into the geometry sheet, replace hardcoded classes/static reads for tuned surfaces, wire reactive/live token delivery via the chosen route, update `contentRectForPane` inputs, regenerate keyframe/visual fixtures with explanation.
5. **TRL-25 Phase 3:** resolve animation tree leaves from formulas and settings; enforce precedence `source defaults < persisted settings < live sheet overrides`; preserve reduced/none gating; replace module constants/override scatter where tunable; add precedence tests.
6. **TRL-26 Phase 4:** harden sheet layers, document schema, validation error shape, revisions/subscriber flush, path/all reset, MCP error semantics, persistence semantics, and promotion-to-source note. Keep `devtools-as-builder.md` intact.
7. **TRL-27 Phase 5:** run formula-motion sync/parity, keyframes, Qt stage, web e2e, visual checks; update ADR-0014, `svelte-qml/docs/horizon.md`, `testing.md`, `motion.md`, and spec summary; explain fixture diffs.

## Verification commands

Run from `svelte-qml/` unless noted:

- `node --test test/horizon-formula-motion.test.mjs` (sync/parity; Phase 0, 5)
- `node --test test/horizon-group-motion.test.mjs test/horizon-motion.test.mjs test/horizon-scroll-motion.test.mjs test/horizon-pin-morph.test.mjs` (curve behavior)
- `node --test test/horizon-formula-sheet.test.mjs` (new pure sheet/validation tests)
- `node --test test/horizon-token-live.test.mjs` (new geometry token spike tests)
- `node --test test/horizon-geometry-sheet.test.mjs` (new geometry formulas)
- `node --test test/horizon-motion-tree.test.mjs` (new tree/precedence tests)
- `node --test test/horizon-devtools.test.mjs` (new Horizon devtools/MCP schemas)
- `node --test test/horizon-keyframes.test.mjs` (regenerate with `UPDATE_HORIZON_KEYFRAMES=1` only when intended)
- `node --test test/horizon-stage.test.mjs` (Qt stage suite)
- `pnpm test:e2e:horizon` (web e2e)

## Files likely touched

- Phase 0: canonical formula-motion source in repo, `svelte-qml/scripts/sync-formula-motion.mjs`, `svelte-qml/src/vendor/formula-motion.js`, `svelte-qml/test/horizon-formula-motion.test.mjs`, `svelte-qml/test/qml/formula-motion-fixtures.js`.
- Phase 1/4: new `svelte-qml/examples/horizon/formula-sheet.js` (or similar), `group-motion.js`, `workspace-motion.js`, `scroll-motion.js`, `pin-morph.js`, `Stage.svelte`, `App.svelte`, `GroupContent.svelte`, `svelte-qml/devtools/agent/*`, `svelte-qml/devtools/mcp.mjs`, `settings-extra.js`.
- Phase 2: `tokens.js`, `App.svelte`, `Stage.svelte`, `GroupContent.svelte`, `PaneCard.svelte`, `WorkspaceSnapshot.svelte`, `ViewSidebar.svelte`, `GlassPlate.svelte`, `svelte-qml/src/tw.js`, `svelte-qml/src/spacing.js`, `svelte-qml/src/css-vars.js`, `svelte-qml/src/web-classes.js`, new geometry sheet module.
- Phase 3: `Stage.svelte`, `App.svelte`, `GroupContent.svelte`, `workspace-motion.js`, `group-motion.js`, `pin-morph.js`, `settings-schema.js`, `settings-extra.js`, new tree resolver module.

## Stop points

- After TRL-21: sync must be reproducible and clean before any formula edits.
- After TRL-22: the agent loop must be live in Qt and web, with reset and last-good fallback proven, before touching geometry or the full tree.
- After TRL-23: choose geometry route only with evidence. Do not start TRL-24 on an unresolved renderer question.
- Any expansion beyond the boundary table (colors, layout solve, interactions, in-app editor UI, Qt persistence store) gets a new issue or ADR decision first.
