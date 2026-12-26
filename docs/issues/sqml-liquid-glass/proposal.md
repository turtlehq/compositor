# Proposal: Liquid Glass on the Mac

**Part of:** Consolidation, step 2 ([product-direction.md](../../plans/product-direction.md))
**Status:** It works. Tested with a throwaway prototype on 2026-12-26; nothing is built here yet.

## What was tested

Apple's own `NSGlassEffectView` in a Qt window, with a scratch copy of svelte-qml running
on it. The toolbar, menu, popover, dialog and toast were glass, and all but the toolbar
were our own components. macOS 27.2, Qt 6.12.1, M1 Max. The class needs macOS 26.

| Question | Result |
| --- | --- |
| Can glass show our own content through it? | Yes. It blurs and picks up the colors of rows Qt draws under it |
| Can Qt draw sharp text on the glass? | Yes |
| Do clicks and typing work? | Yes: picking from the menu, typing in a field in the popover, clicks beside a panel |
| Does it follow light and dark? | Yes |
| Does text stay with its glass when a panel moves? | Only if each panel has its own Qt surface: 0 to 1 px off, against up to 40 px |
| What does a panel cost? | One frame to open (17 ms) in a bare test, 41 and 49 ms for the popover and dialog, and a few MB each. Scrolling under two panels stayed at 60 frames a second |

The graphics load couldn't be measured: other programs were using the chip.

## How it has to be built

From back to front in one window:

1. **Sidebar glass**, inside Qt's own view but below its drawing (`zPosition = -1000`). The
   window is transparent there. This glass sees only what is behind the window. Putting it
   in the window's frame view instead breaks the title bar.
2. **The page**, drawn by Qt as now.
3. **Panels.** Each is an `NSGlassEffectView` with a small transparent `QQuickWindow` as its
   `contentView`, and the panel's children go into that window.

One shared layer for all panels' text is simpler, but text and glass drift apart by one or
two frames as they move. Moving the glass after Qt's frame, `presentsWithTransaction` and
the basic render loop did not fix that.

This needs C++, the first in svelte-qml for the Mac. As a QML plugin it can be left out:
without it, or before macOS 26, a panel is drawn as it is today.

## What it breaks

- **Nothing Qt draws in the page can cover a glass panel.** The dark layer behind a dialog
  leaves a glass toolbar bright. Such a layer needs a surface of its own, above the
  other glass. A glass panel inside a scrolling area wouldn't be cut off at its edge either.
- **Escape doesn't close a dialog.** `followFocus` in `src/keys.js` watches one window, and
  each panel is now another. It works in the same app without glass. Tab likely has the
  same fault; not tried.
- **Positions between surfaces are wrong in Qt.** `mapToItem` put the popover about 40 px too low,
  because Qt doesn't know its view was moved into the glass. `mapPointToStage` has to add
  up the surfaces itself; the prototype does. `src/selection.js` and `src/platform.js`
  call `mapToItem` or `mapFromItem` directly and need the same.
- **Muted text gets too faint** over strong colors. Apple's own text adapts; ours has fixed
  colors, so text on glass needs stronger ones.
- **Scaling.** The glass follows an opening panel's scale, and its content doesn't.

Not tried: iPhone (`UIGlassEffect`), panels that merge as they meet, reduced transparency,
VoiceOver, dragging a panel between displays, and a graphics chip slower than an M1 Max's.

## Proposed

An app shouldn't have to ask for glass. The built-in menu, popover, dialog and toast use it
on a Mac that has it, and a `glass` class gives it to an app's own toolbar or sidebar.

1. The plugin and the `glass` class, with positions and keys working across surfaces.
2. The built-in panels, the layer behind a dialog, and text colors for glass.
3. The iPhone.
