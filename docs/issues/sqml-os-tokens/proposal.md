# Proposal: colors and type from the OS

**Part of:** Consolidation, step 1 ([product-direction.md](../../plans/product-direction.md))
**Status:** All three slices are built (2026-12-26).

## Using it

The names work wherever a color class does, such as `bg-card`, `text-muted-foreground`
and `border-border/50`. The app follows the system unless it says otherwise:

```js
import { getTheme, onThemeChange, setTheme } from '#platform';

setTheme({ scheme: 'light' });                    // or 'dark', or 'system'
setTheme({ colors: { primary: '#e11d48' } });     // its text color is worked out
setTheme({ colors: { dark: { card: '#111' } } }); // for one scheme only
setTheme({ system: false });                      // our own colors, not the system's
```

Names: `background`, `foreground`, `border`, `input`, `ring`; `card`, `popover`,
`primary`, `secondary`, `muted`, `accent` and `destructive`, each with
`-foreground`; and the theme's `red`, `green`, `yellow`, `blue`, `cyan`, `magenta`,
`orange` and `brown`.

A page that builds its own Tailwind CSS adds `tailwindColors()` from
`src/theme/system-web.js` to its config. With Tailwind's browser script it is
automatic.

## Problem (before)

An app looks the same on every machine. Nothing reads the system's light or dark
mode, accent color or font.

- **Color classes can't follow a theme.** `parseColor` in `src/tw.js` knows fixed
  palettes such as `zinc-800`, and no names such as `bg-primary`.
- **The token code isn't connected.** `src/css-vars.js` can hold live tokens, but
  only tests call `setThemeTokens`, and no color class reads from it.
- **The built-in components use fixed colors:** about 95 color classes in 26 files
  under `src/bits`, made for a dark background.
- `dark:` always applies, because the scheme starts as dark and nothing changes it.

## Goal

An app names what a color is for, and gets the right one everywhere:

```svelte
<box class="bg-background text-foreground rounded-lg border border-border">
  <button class="bg-primary text-primary-foreground">Save</button>
</box>
```

It follows the system while the app runs. Fixed colors such as `bg-zinc-800` keep
working, and an app can set its own tokens over the system's.

## What Qt gives us

Measured 2026-12-26, Qt 6.12.1, macOS. No C++ in any of it.

| Source | Result | What it means |
| --- | --- | --- |
| Mac light or dark | `styleHints.colorScheme` is right | Use it |
| Mac accent, window and text colors | `SystemPalette` has them | Use the accent. The rest are plain grays |
| Order of changes | The "scheme changed" signal fires **before** the colors change | Read the colors after the palette changes, or they are the old ones |
| Font | `Application.font` gives the system font, 13 px | Use it |
| Offscreen, as in tests | Scheme is "unknown", colors are generic | Needs a default, and tests need a way to pretend |
| Omarchy's `colors.toml` with `XMLHttpRequest` | Refused unless an environment variable is set | Don't use it |
| Omarchy's `colors.toml` with QML's `Settings` | Reads it, but **misses a switch when both files have the same size and time**. Three of this repo's themes are 662 bytes | Use it only to see whether the file is there |
| The same file through a `TextEdit`'s `textDocument.source` | Works, about 1 ms a read, and sees every switch | Use it, once a second. A new item each time: clearing the source to read again logs warnings |

Nothing may ever call `setValue` on that `Settings` or `save` on the document: they
would write to the theme file.

Not measured: Android, iOS, Windows, and changing the Mac's setting while an app is
open (the test switched the app's own setting).

## Scope

### Slice 1: color names

- Names as in shadcn, which Matter's `SwbTheme` mostly shares: `background`,
  `foreground`, `card`, `popover`, `primary`, `secondary`, `muted`, `accent`,
  `destructive`, `border`, `input`, `ring`, each with `-foreground` where it applies
- They work wherever a color does (`bg-`, `text-`, `border-`, `ring-`, `/50`), and
  change live without rebuilding the page
- Built-in light and dark sets for when the OS offers nothing
- The same names in the browser, through CSS variables

### Slice 2: read the system

| Where | Source |
| --- | --- |
| Mac | Light or dark, accent and font from Qt |
| Omarchy | `~/.local/state/omarchy/current/theme/colors.toml`, checked about once a second |
| Browser | `prefers-color-scheme` |
| Anything else | Light or dark and accent from Qt, if it reports them |

- The first frame already has the right colors
- Text on the accent stays readable: black or white, whichever has more contrast
- An app can fix light or dark, set its own tokens, or turn the system off

### Slice 3: the built-in components

- `src/bits` uses only names. The dark layer behind a dialog stays `bg-black/60`
- What has no color in its class gets one: `<divider>` is `border`, `<icon>` is
  `muted-foreground`, and typed text and its placeholder follow the theme. Selected
  text in an input uses the accent. On the web, only `<divider>` needed this
- Reds are moved toward the text color until they can be read on a panel, and a
  hover color that can't be told from the background gets stronger (Vercel, Supabase)
- Scrollbars keep their fixed gray, which shows on both light and dark
- The showcase follows the system on its Bits tab. The other tabs have fixed colors
  and stay dark

### Not now

- How a component is drawn per platform, and Liquid Glass: step 2
- Corner radius, gaps and borders from Hyprland: they come from its socket or
  `hyprctl`, which need C++ or Quickshell
- Omarchy's font size and spacing (`shell.toml`): it repeats sections such as
  `[popups]`, and a user file overrides a theme file. Check `Settings` against it first
- Android's wallpaper colors, high contrast, reduced motion
- Colors for one part of the page: a theme applies to the whole app

## Where it goes

| File | Change |
| --- | --- |
| `src/theme/colors.js` | New: names, light and dark sets, contrast, Omarchy's file |
| `src/theme/system.js` | New: reads Qt and Omarchy |
| `src/tw.js` | Look up names in `parseColor`; re-apply classes when a token changes |
| `src/css-vars.js` | Take its defaults from the new sets. Keep the old `--color-*` names |
| `src/main.js`, `src/main-web.js` | Start and stop the readers |
| `src/theme/theme.js`, `src/theme/system-web.js` | New: what is in use, and the browser's reader, which also tells Tailwind the names |
| `src/platform.js`, `src/platform-web.js` | `setTheme`, `getTheme`, `onThemeChange` |

## Done when

- [x] The same markup gets the same colors in Qt and the browser, light and dark.
- [ ] Changing the Mac's appearance or accent in System Settings updates an open app.
  Changing the app's own setting does; the system's was left alone.
- [x] Changing the Omarchy theme updates an open app within two seconds, and the
  theme file is untouched. About one second.
- [x] No flash of the wrong colors at start: they are right before the first frame.
- [x] Text on any accent has a contrast of at least 4.5 to 1.
- [x] Existing examples look the same until they use the new names.
- [ ] Checking the Omarchy file doesn't cost a frame. About 1 ms a second on a Mac;
  not measured on a slow machine.
- [x] Every text in the built-in components has a contrast of at least 4.5 to 1 in
  light, dark and all the Omarchy themes here, except what is faded on purpose:
  disabled items and days outside the month.

`test/bits-colors.test.mjs` opens every built-in component except the tooltip, in Qt, and
measures the text. Icons, borders and the browser were checked by eye.

`test/theme.test.mjs` covers the colors, the Qt side, and a switch between two files of
the same size and time. The browser, the Mac window, the pictures of the examples and
the Omarchy desktop (Qt in the `svelte-qml` VM) were one-off checks.

## Found on the way

**Removing a class was not undone in Qt.** When two classes went at once only the first
was undone, and a color never was. Conditional classes that swap one color for another
hid it. Fixed in `src/tw.js`; see
`docs/gotchas/2026-12-26-svelte-qml-removed-class-keeps-its-color.md`.

## Decided

1. **Names.** shadcn's. `accent` means a soft hover color, so the system's accent is
   `primary`. `--color-accent` changed its meaning to match.
2. **Following the system.** On by default, for the names and for `dark:`. Where the
   system doesn't say, dark, as before.
3. **Omarchy's theme.** Mapped as Matter's `SwbTheme` does, with two differences:
   borders are solid colors, not see-through ones, and text on `destructive` is black
   where that reads better.

**An open popover or menu never came to rest.** After each layout it set its position
again, which asked for another layout: about 150 a second in Qt for as long as it was
open. Each one also restarted its fade, so a 150 ms fade took about two seconds. Now
a position is only set when it changed, and a fade isn't restarted on the way.

**Closing a part of the page with an open panel in it broke layout in Qt.** The panel's
`<portal>` was forgotten only when it was removed by itself.

**A `<divider>` with a class had no line in the browser.** The class replaced its style.
