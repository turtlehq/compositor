# Spec: Formulas as Horizon's runtime tuning layer

**Issue:** TRL-20 (epic) · **ADR:** [ADR-0014](../../adr/0014-formula-runtime-tuning-layer.md) · **Plan:** [TRL-20-formula-runtime-tuning.md](../../plans/TRL-20-formula-runtime-tuning.md)
**Visual:** [adr-0014-formula-runtime-tuning-layer_aid.html](../../artifacts/adr-0014-formula-runtime-tuning-layer_aid.html)

## Goal

Make formula-core expressions the implementation layer for Horizon's scalar motion and geometry numbers, and expose a live sheet an agent can read and patch against the running Qt and web targets.

Two layers, one contract:

1. **Implementation layer:** curves, per-frame scalar channels, animation-tree fields, and derived geometry tokens/insets evaluate from formula-core expressions compiled to closures. Defaults live in source.
2. **Agent surface:** a serializable runtime sheet with layered overrides, validation, reset, and devtools commands (`sheet`, `setFormula`, `resetFormulas`). A live edit changes the next frame or render without a rebuild or reload.

The host still owns everything structural or stateful. Formulas answer "what are the numbers", not "what happens when".

## Current state (2026-12-30)

- Upstream prototype `~/turtle/lab/sandbox/formula-motion` has formula-core v1, additive `motion-v1`/`motion-v2` registries, closure compiler, Horizon motion/geometry/tree formulas, and 80 tests (79 pass, 1 fail). It is dirty in `src/horizon/geometry.ts` (toolbar `headerGap` inset) and `sync-formula-motion.mjs` refuses dirty sources.
- `svelte-qml/src/vendor/formula-motion.js` is a generated bundle from formula-motion `@ a7e8272`; it already includes the dirty toolbar inset, so vendored behavior and reproducible source disagree.
- Curves are duplicated across `svelte-qml/examples/horizon/group-motion.js` (`MOTION_CURVES`, `curveByName`, `snappy`, `outExpo`, `softEaseOut`, `easeOutCirc`), `scroll-motion.js` (`cubicBezier`, wheel easing), `pin-morph.js`, and the formula sheet (`easeTab`, `easeLayout`, `easeOutExpo`).
- Settings expose `tabGeometryMs`, `tabCurve`, `slideCurve`, `hoverMs` with curve options `snappy`, `outExpo`, `easeOutCirc`, `softEaseOut`, `easeOutQuint`, `easeInOutCubic`, `quick`.
- Geometry is static: `HORIZON_METRICS` has 17 layout keys and about 66 references in Horizon components; about 28 hardcoded `rounded-[10px]` / `rounded-[4px]` / `rounded-[16px]` / `px-[6px]` sites sit beside it. `contentRectForPane` calls the formula sheet but receives static metric options.
- Qt's `tw.js` / `spacing.js` resolve `var(--x)` for colors and one `min-w-[var(--bits-...)]` path, but numeric arbitrary values reject `var(...)`. Web Tailwind CDN handles dynamic arbitrary values.
- Devtools MCP has 7 tools (`tree`, `inspect`, `highlight`, `click`, `type`, `screenshot`, `selected`). `registerCommand` in `devtools/agent/commands.js` is the extension hook; `agent/main.js` is app-agnostic, so Horizon has no registration hook.
- Qt QML has no `localStorage`; `settings-extra.js` persists only where storage exists. Live Qt overrides are session-only unless a store is added.

## Boundaries

| Surface | Formula-driven | Live agent editable | Notes |
| --- | --- | --- | --- |
| Curves / easing | Yes | Yes | Pure `f(t)`, already formula-core's shape. One registry replaces every curve table. |
| Per-frame scalar channels (translate, clip, pill x/w, lerp, spring step) | Yes | Yes | Host supplies flat scalar inputs; formula returns numbers. |
| Animation tree leaf fields (`durationMs`, `curve`, `style`, `minRatio`, `pointerOnly`, `reduced`) | Yes | Yes | Inherited leaf to parent to global; resolved before host starts an animation. |
| Derived geometry and tokens (radii, gaps, pads, tab/toolbar metrics, insets, content rect) | Yes | Yes | Replaces hardcoded classes and static metric reads where tunable. |
| Layout solve (split tree, rects, constraints, drag/resize sessions) | No | No | Recursive structural algorithm stays in host/core; formulas derive projections after it runs. |
| Event and lifecycle logic (click activation, cancellation, retargeting, focus, shortcuts, context menus) | No | No | State machines and ordering stay in Svelte. Host owns retargeting from current sampled state. |
| Colors and theme | No | Yes via existing `cssVars` | formula-core is scalar-only; `palette.js` + `cssVars` stays the color surface. |
| New interactions and controls | No | No | Still a Svelte source change. |

## Contract

### C1. Formula core and registries

- Keep formula-core v1 frozen and scalar-only. Use the `kernel-fn` dialect (`$mul($durationMs, 0.8)`) as the one authoring dialect for agents; do not mix in `cms-brace` or `pb-compat`.
- Version host builtins as additive registries (`motion-v1`, `motion-v2`, and a later `geometry-v1` only if a new builtin is required). Never shadow the 9 frozen core builtins.
- Compile expressions to closures. No `eval`, no `new Function`, no runtime source generation. Bound expression length and evaluation with host limits; reject non-finite results.
- Host owns inputs, state, retargeting, lifecycle, and scheduling. Formulas remain pure numeric projections of flat scalar records.

### C2. One curve registry

- One formula-backed curve table is the single source of truth for named curves. Supported names keep every existing settings slug and alias: `snappy`, `outExpo`, `softEaseOut`, `easeOutCirc`, `easeOutQuint`, `easeInOutCubic`, `quick`, plus aliases `tab`/`easeTab` to `snappy`, `layout`/`easeLayout`/`expo` to `outExpo`.
- `group-motion.js` (`curveByName`, `snappy`, `outExpo`, `softEaseOut`, `easeOutCirc`, `MOTION_CURVES`) delegates to the registry. `workspace-motion.js`, `scroll-motion.js` wheel sampling, `pin-morph.js`, and formula-motion `easeTab`/`easeLayout`/`easeOutExpo` resolve from the same table.
- Defaults preserve current sampled values within 1e-9 at `t = 0, 0.1, 0.25, 0.5, 0.75, 0.9, 1`.
- A registry update is visible on the next evaluation without Svelte reactivity because curves are read inside request-frame loops.

### C3. Geometry and token sheet

- Defaults for `HORIZON_METRICS` live in source as scalar formula inputs. The geometry sheet derives tokens and content geometry, including at least:
  - `paneInset = borderWidth + panePadding`
  - `paneRadius = wellRadius + gap` (`rounded-[10px]` model)
  - `workspaceRadius = wellRadius + gap + gap` (`rounded-[16px]` model)
  - content rect x/y/w/h from pane rect, border, padding, tab header (`tabBarHeight + headerGap` when tab bar visible), toolbar (`toolbarHeight + headerGap` when toolbar visible), and optional side/bottom insets.
- Radii, gaps, pads, header/toolbar insets, tab metrics, and content rect inputs used by Horizon components resolve from the geometry sheet. Hardcoded `rounded-[10px]`, `rounded-[4px]`, `rounded-[16px]`, `px-[6px]`, and duplicate static metric reads used for tuned surfaces are removed.
- Default geometry matches the current model: L0 zero radius, L2 pane/sidebar cards 10px, inner wells 4px, 6px gap between sidebars/panes/top bar (middle shell row `px-[6px]`, workspace stage `outerPadding={0}`).
- Live tokens reach the renderer through one of two routes, chosen by the geometry spike (TRL-23):
  - **Route A:** extend Qt `tw.js`/`spacing.js` numeric arbitrary values to resolve `var(--x)` and re-apply classes when a token subscriber fires; web uses the same CSS variables.
  - **Route B:** hold resolved tokens in reactive JS state and interpolate classes/props in components; web and Qt use identical strings.
- Live geometry changes re-layout/re-render. Keyframe and visual fixtures are regenerated and explained when defaults change.

### C4. Animation tree resolver

- Horizon's animation tree leaves (`global`, `panes`, `panesIn`, `panesMove`, `panesOut`, `tabs`, `tabsIn`, `tabsMove`, `tabsOut`, `overlays`, `overlaysIn`, `overlaysOut`, `workspaces`, `fadeSwitch`) resolve through formula-valued fields. Leaf names and existing behavior stay compatible.
- Resolution takes motion tier (`full`/`reduced`/`none`) and cause (`pointer`/`keyboard`) as inputs and returns `enabled`, `durationMs`, `curve`, `style`, `minRatio`, `pointerOnly`, `reduced`. Reduced/none gating stays intact.
- Precedence is explicit and single-valued:

  ```
  source defaults  <  persisted settings  <  live sheet overrides
  ```

  - Source defaults are the expressions/values in repo source.
  - Persisted settings are user controls (`tabGeometryMs`, `tabCurve`, `slideCurve`, `hoverMs`, motion tier/theme settings).
  - Live sheet overrides are the runtime tuning layer (session on Qt, localStorage on web).
  - `resetFormulas` clears live overrides only, revealing persisted settings and then source defaults.
  - Promotion is an explicit source/settings edit or a returned diff; live overrides never become a second project format.
- Settings remain the user-facing surface. Existing settings keys keep their names and options; the tree consumes them as inputs/vars rather than duplicating behavior.

### C5. Runtime sheet document and agent surface

- The sheet is a serializable document, versioned and addressed by stable paths. Minimum shape:

  ```json
  {
    "version": 1,
    "dialect": "kernel-fn",
    "curves": { "snappy": "$bezier($t, 0.2, 0, 0, 1)" },
    "geometry": {
      "tokens": { "paneRadius": "$add($wellRadius, $gap)" },
      "content": { "x": "$add($paneX, $paneInset)" }
    },
    "tree": { "tabsMove": { "durationMs": "$tabGeometryMs" } }
  }
  ```

  Paths address leaves, for example `curves.snappy`, `geometry.tokens.paneRadius`, `tree.tabsMove.durationMs`. Built-in defaults come from source; the runtime layer stores only diffs/overrides.
- Layers resolve deterministically: effective value = last valid override by layer order, else persisted settings input where that path is a setting, else source default.
- **Compile on apply:** parse and compile the changed expression before swapping. Reject unknown paths, parse errors, unknown builtins, arity/type errors, non-finite samples, or out-of-domain values (negative durations/radii, curve endpoints not 0 and 1). Return a structured error `{ ok: false, errors: [{ path, expression, error }] }` and keep the last-good sheet active. Never partially apply a failed patch.
- **Version and flush:** every successful apply increments a sheet revision and notifies subscribers. Curve consumers see the new value on next evaluation; geometry/tree consumers flush on the same subscriber path (mirroring `cssVars` `setThemeTokens` + `registerVarSubscriber`).
- **Devtools commands** registered by Horizon in devtools builds for both Qt and web:
  - `sheet` `{ path? }`: read resolved document, effective expressions/values, layer source, and current revision.
  - `setFormula` `{ path, expression }`: validate, apply, return `{ ok, revision, path, previous, next }` or structured errors.
  - `resetFormulas` `{ path? }`: clear one override or all live overrides; return new revision.
  - Expose all three as MCP tools in `svelte-qml/devtools/mcp.mjs` with JSON schemas and error text. Horizon registers through a `registerCommand`-compatible hook loaded only in devtools builds; `agent/main.js` stays app-agnostic.
- **Persistence:** web stores overrides under a dedicated localStorage key (separate from settings, e.g. `horizon-formula-sheet:v1`); Qt is session-only unless a real store is added. Reset always works. Invalid persisted data is discarded with last-good defaults.
- **No second project format:** source files remain the only project source of truth (per `svelte-qml/docs/plans/devtools-as-builder.md`). Live overrides are ephemeral tuning; promoting a tuned value back to source is an ordinary diff or settings value.

### C6. Qt and web parity

- Every user-visible formula effect lands in the shared Svelte/JS modules and is verified in both targets.
- Devtools build flag (`DEVTOOLS=1`) gates registration without affecting production bundles.
- Qt uses QV4-safe ES2016 output from the vendored bundle; no `eval`, no unsupported syntax.
- Verification covers both targets for live curve edits, live tree field edits, geometry token reactivity, invalid patch fallback, reset, and persistence semantics.

## Phase issues

| Phase | Issue | Scope | Exit criteria |
| --- | --- | --- | --- |
| 0 | TRL-21 | Reconcile formula-motion source of truth and sync | Clean in-repo source, parity green, vendored bundle reproducible |
| 1 | TRL-22 | One curve registry + thin runtime sheet + devtools `sheet`/`setFormula`/`resetFormulas` for curves and a few tree fields | One-day spike proving live agent loop in Qt and web |
| Spike | TRL-23 | Half-day go/no-go: `rounded-[var(--hl-radius-2)]` live in Qt `tw.js` | Chosen geometry reactivity route with evidence |
| 2 | TRL-24 | Geometry/token formula sheet sweep + live tokens | Radii/gaps/insets/content rect formula-driven, live in both targets |
| 3 | TRL-25 | Animation tree resolver + settings precedence | Tree fields resolve from formulas/settings/live overrides; gating preserved |
| 4 | TRL-26 | Full runtime sheet layers, validation, reset, persistence, devtools schemas | Hardened agent surface, documented, tested |
| 5 | TRL-27 | Verification, fixtures, docs gate | All suites/fixtures/docs/ADR updated |

## Non-goals

- Color/theme formulas. Keep `cssVars`.
- New interactions, controls, shortcuts, or layout modes.
- Replacing the layout solver, drag/resize sessions, retargeting, focus, or event logic with formulas.
- In-app formula editor UI, undo/promote automation beyond returning a diff, or Qt persistence bridge (unless later scoped).
- A scripting language beyond scalar formula-core expressions.

## Risks and stop points

- **Live geometry reactivity is the unknown.** Do not commit to Phase 2 before TRL-23 reports; if Route A fights back, use Route B or stop and rescope.
- **Upstream dirt blocks sync.** Phase 0 must land before Phase 1 work so edits are reproducible.
- **Two tuning sources.** Settings, tree defaults, module constants, and live overrides overlap until Phase 3; enforce the precedence chain and add tests that would catch shadowing.
- **Fixture churn.** Keyframes and visuals encode geometry/motion; regenerate intentionally and explain defaults.
- **Scope creep.** Every addition beyond the boundary table needs a new issue/ADR decision.

## Acceptance criteria

Tracked on TRL-20 and its child issues with machine-checkable test commands. Phase 1 is the first deliverable; geometry starts only after TRL-23.
