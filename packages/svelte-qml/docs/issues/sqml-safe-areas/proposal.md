# Safe areas

**Part of:** Consolidation, step 1 ([product-direction.md](../../plans/product-direction.md))

## Problem

Phones cover parts of a full-screen window: the notch, rounded corners, the home
bar and the keyboard. A Mac window that draws under its title bar has the window
buttons there. Only `examples/agent/main.qml` leaves room for these, with code of
its own, and only by shrinking the whole app. So a background can't reach the
edge of the screen while its content stays clear.

## Goal

An app says where to leave room, with classes, and the same markup works in a
browser:

```svelte
<box class="flex h-full flex-col bg-zinc-900 pt-safe px-safe">
  <scroll class="flex-1">…</scroll>
  <box class="px-4 pt-2 pb-safe-or-5">…</box>
</box>
```

## Scope

| Class | Space |
| --- | --- |
| `pt-safe` | What is covered at the top |
| `pt-safe-or-4` | That, or `4` if larger |
| `pt-safe-offset-4` | That plus `4` |

- For `p`, `px`, `py`, `pt`, `pr`, `pb`, `pl`; the same with `m`; and `top`,
  `right`, `bottom`, `left`, `inset`, `inset-x`, `inset-y` for things that float.
  The names are those of the `tailwindcss-safe-area` plugin.
- The bottom includes the keyboard while it is open.
- The space is what covers the **app's area**, not the box that has the class: a
  `pt-safe` box halfway down the page still gets it. That is how CSS does it.
- An app whose window already leaves the room gets none added.
- Space changes while the app runs: rotation, the keyboard, full screen.
- The agent demo uses the classes instead of its own code.

Not now: `h-screen-safe`, scrolling a focused input into view above the keyboard.

## Done when

- [x] In Qt, each class gives the right space, and it follows changes.
- [x] In a browser, the same classes give the space CSS reports.
- [x] An app that already leaves room gets no extra.
- [x] Classes without `safe` behave as before; the smoke and browser tests pass.
- [x] The agent demo on the Galaxy S8 keeps its message box above the keyboard and
  clear of the edges. (Needs the phone.)
- [ ] The same on an iPhone with a notch. (Needs the phone.)

## Checked

2026-12-25, macOS, Qt 6.12.1. `test/safe-area.test.mjs` uses a pretend notch in Qt
(`SafeArea.additionalMargins`), offscreen. Chromium, given the same insets, put
every element of `test/qml/SafeAreaApp.svelte` in the same place; that was a
one-off check, not a test. The agent demo was also pictured in a real Mac window
with a pretend notch. The iOS keyboard code has not run on a phone in this form.

Galaxy S8, Android 9: the message box sits just above the keyboard and returns when
it closes, with no extra space. This phone keeps the status bar outside the app's
window and shrinks the window for the keyboard, so it shows that nothing is added
twice, not that a real notch is cleared. That still needs an iPhone, or an Android
phone whose apps draw behind the system bars.
