# Horizon web preview fails to build: `getSystemTheme` missing from web platform

**Status:** fixed in the working tree, uncommitted as of 2026-12-30

## Symptom

`APP=examples/horizon/App.svelte OUT_DIR=dist/horizon node build.mjs --web` failed with:

```text
No matching export in "src/platform-web.js" for import "getSystemTheme"
```

so `just run` could start the Qt window but the browser preview bundle did not build.

## Root cause

`getSystemTheme` lives in `src/theme/theme.js` and was re-exported by `src/platform.js`, but was left out of the re-export list in `src/platform-web.js`. `#platform` resolves to a different module per target, so the QML build and tests never imported the web module.

- **Confirmed:** the export lists differed by exactly `getSystemTheme` (`src/platform.js` had 39 exports, `src/platform-web.js` had 38).
- **Inferred:** no single gate compared the two platform modules, so the mismatch reached the preview path.

## Fix

- `svelte-qml/src/platform-web.js`: re-export `getSystemTheme`.
- `svelte-qml/test/theme.test.mjs`: assert both platform modules export the same sorted runtime keys.

## Verification

- `node --test --test-name-pattern="platform runtime contract" test/theme.test.mjs`: pass
- `APP=examples/horizon/App.svelte OUT_DIR=dist/horizon node build.mjs --web`: succeeds
- `just run --no-browser`: Qt mounts (`SELFTEST mounted`), web endpoint returns 200, devtools hub starts
- Playwright at 1440×900: Horizon renders with no console/page errors
- Not run: the full QML test suite after this fix

## Lesson

QML and web share `#platform` imports but not the implementation files. When adding or importing a platform API, add it to both `src/platform.js` and `src/platform-web.js`, and rely on the export-parity test in `test/theme.test.mjs` rather than the QML build to catch it.
