# Horizon web dialogs lost their frosted plate and looked clipped/shifted

**Status:** fixed in the working tree, uncommitted as of 2026-12-30

## Symptom

On the web target (`examples/horizon/web.html`):

- Settings dialog looked dark/broken: the blurred wallpaper inside the plate was
  a clipped slice and the dialog tint was missing, showing a solid-dark surface
  through the panel.
- The new multi-tab close confirmation dialog looked shifted/clipped, with
  backdrop anomalies, even though its title, description and buttons were laid
  out at the right size.

## Root cause

Two web-only CSS problems compounded; the dialog DOM geometry itself was
already centered correctly in Chromium (`settings-dialog` 960×680 at 240,110;
`confirm-close-dialog` 368×176 at 536,362).

- **Confirmed in browser DOM:** Tailwind's preflight sets `img { max-width: 100% }`.
  `GlassPlate` renders the blurred wallpaper as an `<image>` sized to the full
  root (1440×900) and offset by `-dialogX/-dialogY` inside an
  `overflow-hidden` plate. Preflight clamped the image's used width to the
  dialog width (960 or 368) while keeping the negative root offsets, so the
  plate painted the wrong slice of the wallpaper.
- **Confirmed in browser DOM:** Tailwind 3 only generates named-color opacity
  modifiers for its 5%-step scale. `bg-popover/76` and `bg-popover/72` are valid
  in QML's `tw.js` but produce no CSS rule in the CDN build, so the tint layer
  computed to `rgba(0, 0, 0, 0)` (transparent). That exposed the mis-clipped
  blur image directly.

## Fix

- `svelte-qml/examples/horizon/GlassPlate.svelte`: add `max-w-none` to the
  blurred wallpaper `<image>` so preflight's `max-width: 100%` cannot clamp it.
- `svelte-qml/src/web-classes.js`: rewrite named-color opacity modifiers off
  Tailwind's 5% scale to arbitrary opacity syntax (`bg-popover/76` →
  `bg-popover/[0.76]`) at render time; skip `text-<size>/NN` line-height
  utilities. QML source classes stay unchanged.
- Tests: `svelte-qml/test/web-classes.test.mjs` covers the rewrite and the
  font-size exception; `svelte-qml/e2e/horizon-web.spec.ts` checks both dialogs
  are centered, their blur images span the root, and the tint has visible alpha.
- Related: [web palette opacity](2026-12-30-horizon-web-palette-opacity.md)
  covers the earlier `var(...)/NN` rewrite in the same file.

## Verification

- `node --test test/web-classes.test.mjs`: pass.
- Playwright against `examples/horizon/web.html` at 1440×900, light and dark:
  Settings and Confirm dialogs keep `1440×900` blur images at root offset,
  tint computes to visible color (`color(srgb … / 0.76)`), and dialog bounds
  match the centered layout. Screenshots reviewed in both schemes.
- QML behavior unchanged (source classes untouched; `max-w-none` is understood
  by QML's class parser and is a web preflight guard).

## Lesson

Web preview bugs can hide behind Tailwind's preflight and its fixed opacity
scale: a class name being present in the DOM does not mean CSS emitted a rule.
Check computed style and used rects for `<image>`/`img` plates in a real
browser, and lower non-standard `/NN` color modifiers in `web-classes.js`
instead of editing QML-compatible source classes. The dialog's apparent shift
was a rendering artifact — measure the dialog box itself before moving layout.
