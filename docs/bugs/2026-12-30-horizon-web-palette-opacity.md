# Horizon web preview palette and opacity broken

**Status:** fixed in the working tree, uncommitted as of 2026-12-30

## Symptom

In the browser at `examples/horizon/web.html` (1920×1080, dark system):

- the editor search toolbar field rendered bright cyan instead of a subtle glass plate;
- glass surfaces looked washed out / too transparent, with missing pane and menu plates;
- borders fell back to a light Tailwind grey instead of the palette frame color;
- the pane action menu lost its dark plate (`bg-[var(--hl-popover)]/82`).

## Root cause

Three web-only breaks compounded:

- **Confirmed:** `applyHorizonPalette()` writes palette tokens through `setThemeTokens()`. QML resolves those through `resolveVar()`, but the web renderer emits raw Tailwind classes containing `var(--hl-*)`. Only theme `--color-*` variables were written to `document.documentElement`, so `--hl-*` was undefined in the browser and arbitrary-value utilities produced invalid declarations. Fixed by `syncDomTokens()` in `src/css-vars.js`, called from `setThemeTokens()` and `resetThemeTokens()`.
- **Confirmed:** `paletteVars()` returned QML 8-digit colors in `#AARRGGBB` order. CSS reads 8-digit hex as `#RRGGBBAA`, so alpha glass tokens got the wrong color and alpha. `paletteVars()` now converts only on the web host (`document` exists and `Qt` is undefined); QML tokens stay in QML order.
- **Confirmed in Chromium:** Tailwind 3's CDN build does not apply `/NN` opacity to an arbitrary value that is a CSS variable (`bg-[var(--hl-popover)]/82`, `border-[var(--hl-frame)]/35`). It emits no rule, so the menu lost its background and borders fell back to the preflight default color. `src/web-classes.js` now lowers these classes to `color-mix(in_srgb,var(--token)_NN%,transparent)` at render time; QML source classes stay untouched for `tw.js`.
- **Parity edge:** QML `tw.js` applies `/NN` only to 7-digit opaque hex, so alpha tokens ignore it. `Stage.svelte` had a glass branch `border-[${HL_GLASS.borderHover}]/65` where the web converter would double-apply alpha; that branch now emits a plain `border-[${HL_GLASS.borderHover}]`.

## Fix

- `svelte-qml/src/css-vars.js`: publish every token in `themeTokens` to `document.documentElement.style` via `syncDomTokens()`, and clear removed keys on reset.
- `svelte-qml/examples/horizon/palette.js`: `#AARRGGBB` → `#RRGGBBAA` conversion on the web host in `paletteVars()`.
- `svelte-qml/src/web-classes.js`: compose safe-area expansion with the var-opacity → `color-mix()` rewrite.
- `svelte-qml/src/renderer-web.js`: use `toWebClasses()` from `web-classes.js`.
- `svelte-qml/examples/horizon/Stage.svelte`: drop the `/65` suffix from the glass menu-border branch.
- Tests: `svelte-qml/test/web-classes.test.mjs`, plus the DOM token publication test in `svelte-qml/test/horizon-palette.test.mjs`.

## Verification

- `node --test test/web-classes.test.mjs test/horizon-palette.test.mjs test/theme.test.mjs test/safe-area.test.mjs`: pass.
- Playwright at 1920×1080 on `http://127.0.0.1:4175/examples/horizon/web.html`:
  - dark tokens resolve (`--hl-popover: #090909`, `--hl-glass-border-subtle: #fafafa1c`);
  - toolbar computed background is `rgba(250, 250, 250, 0.06)` (cyan gone);
  - pane menu computed background is `color(srgb 0.035 0.035 0.035 / 0.82)` and border `rgba(250, 250, 250, 0.24)`;
  - zero DOM classes match `[var(--…)]/NN` and zero console/page errors;
  - light and dark emulation both update tokens without errors.
- Not verified in Qt beyond unit tests: the source classes are unchanged, so the QML parser path is not affected by the web rewrite.

## Lesson

The web renderer resolves tokens two different ways from QML: CSS variables from the DOM root and Tailwind arbitrary values. Any change to palette publication must cover both, and the 8-digit hex order differs between QML and CSS. Tailwind 3's `/NN` modifier cannot be trusted on `var(...)` in arbitrary values — check computed styles in a real browser, not just that the class string is present. Keep browser-only class rewriting in `src/web-classes.js` so QML's `tw.js` still sees the original classes.
