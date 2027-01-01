# formula-motion

Prototype: use the frozen **Trellis formula-core v1** as the embedded expression
language for compositor animations.

It answers one question: can a compositor keep animation state host-side and treat
every animated number as a pure formula of `(t, params)` evaluated by formula-core,
with project-specific helpers added through a versioned registry rather than syntax
changes?

**Yes — and the frozen core stays untouched.** This repo vendors formula-core at a
pinned commit, layers additive `motion-v1` / `motion-v2` registries on top, compiles
expressions to closures (parse once, no `eval` / `new Function`), ports every
Horizon motion scalar channel into one formula sheet, and derives content geometry
from formulas too. The browser demo edits channels live.

This directory is the canonical formula-motion source. The sibling Horizon stage
consumes a generated bundle (`../src/vendor/formula-motion.js`); after changing
`src/horizon/`, commit this directory, then run
`node ../scripts/sync-formula-motion.mjs` from `svelte-qml/` and commit the vendor
refresh.

## Quick start

```bash
just install      # bun install
just test         # 82 unit tests
just typecheck
just bench        # interpreter vs closure compiler + sheet throughput
just run          # builds dist/ and serves http://localhost:4173
```

`just` is the entry point; `bun run demo`, `bun test`, `bun run typecheck`, and
`bun run bench` also work directly.

## What's in the prototype

| Path | Role |
| --- | --- |
| `src/formula-core/` | Verbatim vendored frozen core from `trellis-node` @ `fb215cca` (`src/formula`, no adapters). Do not edit; refresh with `bun run sync:formula-core`. |
| `src/motion/compile.ts` | Closure compiler over the frozen AST: each node becomes a closure once, literal-only subtrees fold, field dependencies are extracted, and v1 calls still execute formula-core's own `callBuiltin` implementations. |
| `src/motion/evaluate.ts` | Interpreter (semantic reference) + parse-once `createExpressionCompiler()` with validation, closure compile, and AST cache. |
| `src/motion/registry.ts` | `motion-v1`: `$lerp`, `$clamp`, `$bezier`, `$spring`. `motion-v2` adds `$min`, `$max`, `$abs`, `$floor`, `$ceil`, `$mod`, `$sqrt`, `$exp`, `$pow`, `$sin`, `$cos`, `$lt`, `$lte`, `$gte`, `$ne`, plus stateful-spring step builtins `$springStepValue`, `$springStepVelocity`, `$springStepSettled`. Additive only — shadowing a frozen builtin name throws. |
| `src/motion/spring.ts` | Closed-form spring step (`springFromResponse`, `stepSpring1D`) shared with the step builtins; exact horizon math. |
| `src/motion/tree.ts` | Inheriting animation tree (`leaf → parent → global`) whose fields (`durationMs`, `minRatio`, `enabled`, …) may be formulas. Resolution folds formulas against inherited fields, `$motion`, `$cause`, and host `vars`; then applies horizon-style gating (`none`, `reduced`, `pointerOnly`). |
| `src/motion/channels.ts` | Named per-frame expressions compiled once across shared groups: `compileChannels({ x, w, pillX })` → `sampleNumbers({ record })`. |
| `src/horizon/` | Horizon formula sheet: 28 channels covering curves (`easeOutExpo`, `easeLayout`, `easeTab`), reflow transform, clipped boxes, shake, ghost `lerpRect`, closed-form + stateful spring steps, `panesIn` entry rects, and tab FLIP thresholding — plus formula-derived tokens, `contentRectForPane` geometry, the full animation tree, and a drop-in `adapter.ts` matching horizon-core function signatures. |
| `src/demo/` | Live stage: two panes reflow and a tab pill glides from editable formulas. Buttons switch `motion` tier, `cause` (pointer vs keyboard), and `slowFactor`; the resolved leaf table shows what the tree folded to. |

## The split that matters

**Params (folded at leaf-resolve time):** animation-tree fields like duration are
formula expressions evaluated once per event resolution:

```ts
panes: {
  parent: 'global',
  curve: 'springLayout',
  pointerOnly: true,
  durationMs: formula('$mul($durationMs, $slowFactor)'),
},
panesMove: {
  parent: 'panes',
  reduced: 'disable',
  durationMs: formula('$round($durationMs)'),
},
```

Resolution context includes inherited fields (`$durationMs`, `$curve`, …), external
inputs (`$motion`, `$cause`), and caller `vars` (`$slowFactor`). `resolve('panesMove',
{ motion: 'reduced' })` returns disabled because of `reduced: 'disable'`; under
`full` with `slowFactor: 2` it returns `durationMs: 560`.

**Per-frame channels (evaluated per frame):** pure functions of normalized time and
elapsed seconds, using the same frozen AST + host builtins:

```
$lerp($from, $to, $bezier($t, 0.16, 1, 0.3, 1))
$lerp($from, $to, $spring($mul($t, $durationSec), 0.17, 1))
```

Host owns retargeting, interruption, and interpolation state (the demo keeps
`paneAnims` / `pillAnim`; formulas stay stateless). That matches the proposed
contract: formulas never own velocity or lifecycle.

## Versioned extension, not syntax change

- Frozen core stays v1: 9 builtins (`$add $sub $mul $div $if $gt $eq $round $concat`),
  `$field` references, scalar values. No `eval` / `new Function`.
- Host builtins live in named registries (`motion-v1`, additive `motion-v2`). They
  nest with frozen builtins in both directions (`$clamp($mul(3, 3), 0, 5)`,
  `$lerp($round(1.49), 10, 0.5)`).
- Compilation rejects unknown functions and wrong custom arity up front; it never
  alters frozen-core semantics, which parity tests pin against `parseAndEvaluate`.
- `sync:formula-core` refuses to vendor dirty formula-core files and records the
  source commit in `src/formula-core/VENDOR.md`.

## Closure compiler + benchmark

`createExpressionCompiler()` parses each source once, validates calls, extracts
dependencies (`expr.deps`, e.g. `['from', 't', 'to']`), folds literal subtrees, and
compiles the AST into closures. Standard builtins still delegate to formula-core's
`callBuiltin`, so semantics stay pinned to the frozen core.

`just bench` on this machine:

```
single expression (200,000 evals): interpreter=255.1ms closure=37.0ms speedup=6.90x
Horizon sheet (25 formulas compiled): 5 reflow channels = 2.77 us/frame
```

## Horizon parity

`test/horizon-parity.test.ts` compares the formula sheet against fixtures captured
from `horizon-layout`'s own parity suite (`608763a`) — rounded to the suite's 4
decimals:

| Surface | Status |
| --- | --- |
| Curves (`outExpo`, `easeLayout`, `easeTab`) | exact match |
| Reflow transform (`tx, ty, clipRight, clipBottom, active`) | exact |
| Clipped reflow boxes at `0 / 0.5 / 1` | exact |
| Ghost `lerpRect` mid-flight + settle | exact |
| Shake samples at 6 progress points | exact |
| Spring response at layout/rubber/overdamped samples | exact |
| Stateful `stepSpringRect` sequence + retarget (layout/tab/rubber) | exact at 4dp |
| Full animation tree: 14 leaves × 3 tiers × 2 causes (84 specs) | exact |
| `panesIn` entry rects (right/bottom + left/top) | exact |
| Tab FLIP deltas + 1px threshold | exact |
| Derived tokens (`paneInset 7`, `paneRadius 10`, `workspaceRadius 16`) | exact |
| `contentRectForPane` for all 7 solved panes + default/optional insets (toolbar adds `headerGap`) | exact |

## What's deliberately not here

- The svelte-qml Horizon stage consumes the vendored bundle of this module
  (`../src/vendor/formula-motion.js` generated from `src/horizon/index.ts`); the adapter
  replaces the motion/geometry math imported from horizon-core while host state
  (rAF lifecycle, spring state maps, drag sessions) stays in `Stage.svelte`.
  Browser-mock pixel keyframe diffing is still a follow-up gate.
- `$spring` here is the closed-form unit step response, not an interruptible
  integrator. Interruption/velocity carry remains host-side (or a later stateful
  builtin concern, not a pure expression).
- No arbitrary user-defined functions, arrays, or object values — formula-core v1 is
  scalar-only, and the prototype stays within that. The recursive split-tree solve
  also stays host-side; formulas derive each node's scalar projections.
