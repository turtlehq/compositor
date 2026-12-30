# Horizon vendor core drifted after merge and every commit

## Symptom

`svelte-qml/test/horizon-core-toolbar.test.mjs` failed: dropping a tab over a pane's tool band resolved to an `edge` target instead of `null`. `svelte-qml/test/horizon-core-parity.test.mjs` also failed after ordinary commits even when `src/lib/core` had not changed, reporting that `src/vendor/horizon-core.js` was stale.

## Root cause

Confirmed: the merge that brought the `svelte-qml` history back to `main` resolved `src/lib/core/dropHover.ts` from the pre-toolbar side, dropping the ADR 0048 `toolbarHeight`/`toolbarSide` pass-through and the `hit.kind === 'toolbar'` early return.

Confirmed: `scripts/sync-horizon-core.mjs` and `scripts/sync-formula-motion.mjs` stamped the repository `HEAD` commit in the generated bundle header. Bundling at commit N produced a header containing N's hash, so committing that bundle as N+1 immediately made the vendor check mismatch. For formula-motion the sandbox path was also still the default source.

## Fix

- `src/lib/core/dropHover.ts`: restore `toolbarHeight`/`toolbarSide` on the hit test and ignore `toolbar` hits.
- `svelte-qml/scripts/sync-horizon-core.mjs`: stamp the committed tree hash of `src/lib/core` instead of repository `HEAD`.
- `svelte-qml/scripts/sync-formula-motion.mjs`: resolve the in-repo `svelte-qml/formula-motion/` source by default, stamp the committed tree hash of that source directory, isolate the esbuild tsconfig, and reject dirty sources or stale bundles with explicit messages.
- Regenerate `svelte-qml/src/vendor/horizon-core.js` and `svelte-qml/src/vendor/formula-motion.js`.
- Move canonical formula-motion source into `svelte-qml/formula-motion/`; redirect the old sandbox path and archive the dirty checkout.

## Verification

- `bun src/lib/rect-solver.smoke.ts` and `bun src/lib/core/core-boundary.smoke.ts` pass.
- `cd svelte-qml/formula-motion && bun test && bun run typecheck` pass (82 tests).
- `cd svelte-qml && node --test test/horizon-core-parity.test.mjs` passes.
- `cd svelte-qml && node --test test/horizon-formula-motion.test.mjs test/horizon-motion.test.mjs test/horizon-group-motion.test.mjs test/horizon-core-toolbar.test.mjs test/horizon-tab-motion.test.mjs` passes (29 tests).

## Lesson

A merge can silently pick an older side of a conflict in a file that has no conflict marker left. Run the vendored core smoke tests after any history merge. Never stamp a bundle with a commit that the bundle's own commit will change; hash the committed source subtree instead so generated-output commits do not invalidate provenance.
