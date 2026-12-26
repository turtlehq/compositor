# Proposal: colors and type from the OS

**Part of:** Consolidation, step 1 ([product-direction.md](../../plans/product-direction.md))
**Status:** Scoping. Nothing is built. Open questions below need an answer first.

## Problem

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
| Omarchy's `colors.toml` with QML's `Settings` | Works. All 234 values in this repo's 9 themes match a real TOML parser | Use it. Strip quotes and trailing comments, which it leaves in |
| Switching the Omarchy theme | Read again with `sync()`, the new theme is there, though its folder is a link that moved | No change signal, so something must check now and then |

`Settings` reads the file as INI, not TOML, so it suits flat files only. It did not
change the files, but it could: nothing may ever call `setValue` on it.

Not measured: a real Omarchy desktop, Android, iOS, Windows, and changing the Mac's
setting while an app is open (the test switched the app's own setting).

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

- Replace the fixed colors in `src/bits` with names. **Another session has been
  working there**, so agree on timing first.

### Not now

- How a component is drawn per platform, and Liquid Glass: step 2
- Corner radius, gaps and borders from Hyprland: they come from its socket or
  `hyprctl`, which need C++ or Quickshell
- Omarchy's font size and spacing (`shell.toml`): it repeats sections such as
  `[popups]`, and a user file overrides a theme file. Check `Settings` against it first
- Android's wallpaper colors, high contrast, reduced motion

## Where it goes

| File | Change |
| --- | --- |
| `src/theme/tokens.js` | New: names, light and dark sets, contrast |
| `src/theme/system.js`, `src/theme/omarchy.js` | New: one reader per source |
| `src/tw.js` | Look up names in `parseColor`; re-apply classes when a token changes |
| `src/css-vars.js` | Take its defaults from the new sets. Keep the old `--color-*` names |
| `src/main.js`, `src/main-web.js` | Start and stop the readers |
| `web.html` | Tell Tailwind the names |

## Done when

- [ ] The same markup gets the same colors in Qt and the browser, light and dark.
- [ ] Changing the Mac's appearance or accent in System Settings updates an open app.
- [ ] Changing the Omarchy theme updates an open app within two seconds, and the
  theme file is untouched.
- [ ] No flash of the wrong colors at start.
- [ ] Text on any accent has a contrast of at least 4.5 to 1.
- [ ] Existing examples look the same until they use the new names.
- [ ] Checking the Omarchy file doesn't cost a frame.

## Open questions

1. **Names.** *Suggested:* shadcn's. Matter's components port more directly, and
   shadcn-svelte code can be reused. In shadcn, `accent` means a soft hover color, so
   the system's accent becomes `primary`.
2. **Following the system by default.** *Suggested:* yes, for the new names and for
   `dark:`. No example or built-in component uses `dark:` today.
3. **How much of Omarchy's theme to use.** *Suggested:* background, text, accent,
   red for `destructive`, and lighter shades for cards and borders, mapped as
   `SwbTheme` does so ported apps match. The other colors stay available as tokens.
