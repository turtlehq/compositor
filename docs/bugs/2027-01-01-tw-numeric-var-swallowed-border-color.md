# `tw.js` numeric `var(--x)` regex swallowed `border-[var(--*)]` color tokens

## Symptom
After generalizing `resolveNumericVarToken` in `packages/svelte-qml/src/tw.js` (`10734975`), pane and chrome borders in the Qt Horizon Compositor rendered dark/missing instead of their light glass/frame border colors.

## Root cause
Confirmed: `NUMERIC_VAR_RE` included `border(?:-[trblxy])?`, which matched color utilities such as `border-[var(--hl-border-subtle)]`. `parseFloat('#1cece7e2')` evaluated to `NaN`, causing `resolveNumericVarToken` to return `null` and drop the entire border color token before `parseToken` could resolve it as a color.

## Fix
- `packages/svelte-qml/src/tw.js`: removed `border(?:-[trblxy])?` from `NUMERIC_VAR_RE` so `border-[var(--*)]` passes through untouched to the color parser.
- `packages/svelte-qml/test/horizon-token-live.test.mjs`: added regression assertion that `border-[var(--hl-border-subtle)]` is returned unchanged.

## Verification
- `node --test packages/svelte-qml/test/horizon-token-live.test.mjs`
- `just verify-static`
