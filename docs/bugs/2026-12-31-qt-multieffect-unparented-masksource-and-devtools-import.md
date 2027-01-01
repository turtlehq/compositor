# Qt 6 `MultiEffect` unparented `maskSource` renders alpha=0 and `DEVTOOLS=1` stale import

- **Date:** 2026-12-31
- **Area:** `packages/svelte-qml/src/tw.js`, `apps/compositor/src/devtools/formula-devtools-qml.js`, `packages/svelte-qml/package.json`

## Symptom

1. Floating overlays in the live Qt Compositor window (context menus, Settings dialog, Pinned dialog) rendered translucent or completely transparent without a blurred backdrop, even after `backdrop-blur-2xl` was applied.
2. Rebuilding and hot-reloading during `just run` did not update the live Qt window — it continued rendering a stale pre-reorganization bundle.

## Root cause

1. **Confirmed (Qt Quick 6 scene graph):** Inside `tw.js`, `Component { MultiEffect { maskSource: ShaderEffectSource { sourceItem: Item { ... } } } }` declared the mask's `sourceItem` unparented inside the component expression. Qt Quick 6 does not render unparented items into a `ShaderEffectSource` texture, so the rounded-corner mask sampled as alpha=0 across the entire plate, making `MultiEffect` output fully transparent.
2. **Confirmed (monorepo move):** After moving `examples/horizon/` to `apps/compositor/`, `apps/compositor/src/devtools/formula-devtools-qml.js` still had a relative `../../devtools/agent/commands.js` import. `DEVTOOLS=1` builds in `horizon-dev` failed silently on that missing path, so `dist/horizon-devtools/rev.txt` never advanced and the running Qt window stayed on the old bundle.

## Fix

1. **`packages/svelte-qml/src/tw.js`:** Changed both `applyBackdropBlur` and complex `applyEffects` edge masks to create a scene-parented helper `Item` holding `maskRect` and `maskSrc` (`ShaderEffectSource`) so Qt always renders the mask texture before feeding it to `MultiEffect`.
2. **`packages/svelte-qml/package.json` + `apps/compositor/src/devtools/formula-devtools-qml.js`:** Exported `./devtools/*` from `@turtle/svelte-qml` and switched the devtools import to `@turtle/svelte-qml/devtools/agent/commands.js`.
3. **Architectural hardening:** Promoted live `backdrop-blur-*`, `backdrop-saturate-*`, `backdrop-contrast-*`, and dual-edge `mask-*-from-[Npx]` utilities into `tw.js` / `web-classes.js`, simplified `GlassPlate.svelte` to use `backdrop-blur-2xl`, and added the `max_app_qt_leaks: 0` ratchet in `packages/svelte-qml/scripts/verify-static.mjs` so apps cannot reintroduce inline `ShaderEffectSource` / `MultiEffect` QML.

## Verification

- Verified `just verify-static --with-build` passes (`app_qt_leaks=0/0`, `ui_barrels=0/0`, `platform_diff=0/0`, `v4_banned=0/0`, `stale_docs=0/0`).
- Verified `DEVTOOLS=1 APP=../../apps/compositor/src/App.svelte OUT_DIR=dist/horizon-devtools node build.mjs` succeeds cleanly and writes a fresh `rev.txt` / `Host.qml` hot-reload revision.
- Verified `just horizon-check --visual`, QML stage tests, and `just test-compositor-web` (22 Playwright tests) all pass.

## Lesson

- In Qt Quick 6, any `Item` referenced as a `ShaderEffectSource.sourceItem` (especially a `MultiEffect.maskSource`) **must be parented inside the live scene graph** — an inline unparented `Item` inside a `Component` silently yields an empty alpha=0 texture.
- When `just run` appears to ignore UI fixes, check the `DEVTOOLS=1` build output and `dist/horizon-devtools/rev.txt` first; a failing dev build leaves the live window displaying the last good bundle.
- Keep `ShaderEffectSource` / `MultiEffect` inside `packages/svelte-qml/src/tw.js` and enforce `max_app_qt_leaks: 0` so every overlay gets the fixed, tested path automatically.
