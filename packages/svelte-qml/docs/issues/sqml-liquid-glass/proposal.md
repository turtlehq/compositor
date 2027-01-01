# Proposal: Liquid Glass on the Mac

**Part of:** Consolidation, the Apple look ([product-direction.md](../../plans/product-direction.md))
**Status:** Step 1 is built (2026-12-26): the Mac plugin and the `glass` class. Step 2, the built-in panels, mostly is. Steps 3 and 4 are not.

## What is built

`class="glass"` puts a toolbar or sidebar on Apple's glass, over the page. The class is
all an app needs.

| Where | What it draws |
| --- | --- |
| macOS 26 or later, with the plugin | Apple's glass. It replaces the background, border and shadow from the element's other classes |
| Browser | A see-through, blurred panel, in CSS |
| Anywhere else | A plain panel in the theme's `popover` color, or the element's own background |
| `--no-glass` / `?no-glass` | The same plain panel, on a Mac that has the plugin too, so QML and the browser can be compared |

- **The plugin** is `native/glass`, the QML module `SvelteQml.Glass`. `just glass` builds it, and
  `just local` and `just run` do so first. An app of its own has to ship the module and have it on
  its QML import path.
- **The rest** is in `src/glass.js`. Each panel's content is in its own Qt window, so focus, Tab,
  Escape and presses outside a popover had to work across windows. They do.
- **Positions:** the prototype added them up itself. Now Qt knows where each panel really is,
  and `mapToItem` is right to within a pixel.
- **Checked:** `just test-glass` (13 tests, with real Mac clicks and keys), full screen and back, light and
  dark, and an AddressSanitizer run.

Not yet: text on glass can't be selected with `select-text`. Closing a window or moving it to another
display wasn't tried. A keyboard `Shortcut` in the host's own QML doesn't fire while a field on glass
has the focus, going by Qt's rules; also not tried. A popover or dialog still opens under a glass
panel where they overlap, and a dialog leaves the toolbar bright and clickable. That is step 2.

## What was tested first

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

From back to front in one window (step 1 has only 2 and 3; a glass sidebar is a panel over the page):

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

Found with the prototype. Steps 1 and 2 fixed all but the muted text and scrolling areas.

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

## What Apple's guide changes

From [Adopting Liquid Glass](https://developer.apple.com/documentation/technologyoverviews/adopting-liquid-glass)
and its [slider](https://developer.apple.com/tutorials/videos/com.apple.TechnologyOverviews/adoption-guide-slider.mp4)
and [segmented control](https://developer.apple.com/tutorials/videos/com.apple.TechnologyOverviews/adoption-guide-segmented-control.mp4)
videos:

- **Glass is one layer for controls and navigation, above the content.** Use it sparingly and
  don't put glass on glass. So a control inside a glass panel stays plain, and cards and lists
  in the page never get glass.
- **Text over scrolling content is kept readable by a scroll edge effect,** which hides
  content as it passes under a bar. A glass toolbar needs that as well as stronger text.
- **People can reduce transparency or motion, or pick a look for the glass.** Apple's own
  controls follow that. Ours have to be checked.
- **Shapes are rounder and nest:** a corner inside a panel follows the panel's corner.
- **Slider, switch and segmented control:** the knob is plain at rest. While held it grows,
  turns into a clear lens that magnifies the track or label under it, and stretches as it moves.

**`NSGlassEffectView` can't make that knob.** Its regular and clear styles, with
and without `effectIsInteractive`, all blur a track drawn by Qt instead of magnifying it. Draw it
in Qt with a shader. That needs no native code, so it isn't tied to the Mac.

**Tested:** a small shader over a live copy of the track (`ShaderEffectSource`) magnifies it, bends
it at the edge and ran at 120 frames a second while the knob moved (macOS 27.2, Qt 6.12.1, M1 Max).
The look isn't finished: the rim is too hard and the color split at the edge too strong on text.
Growing, stretching and the return to a plain knob weren't tried.

## qt-liquid-glass

[fsalinas26/qt-liquid-glass](https://github.com/fsalinas26/qt-liquid-glass) (at `7f2b311`) puts the same Apple
class in Qt apps. Read, not run. It is for `QWidget`, and the glass always goes behind what
Qt draws, so it covers our sidebar and not our panels.

Don't depend on it or copy from it: many of its styles use Apple's private methods, which the
App Store doesn't allow, and its README says MIT but it has no license file. Worth knowing from it:

- Qt rebuilds the window's style when it leaves full screen, which drops a transparent
  title bar. It has to be set again, along with the window's size.
- The window has to be made see-through before Qt creates the native window.
- Before macOS 26, `NSVisualEffectView` can stand in for a sidebar's glass.

## liquid-glass-js

[dashersw/liquid-glass-js](https://github.com/dashersw/liquid-glass-js) (at `78cb6cc`, MIT) draws glass in the
browser with WebGL. Read, not run.

- **Its shader is a good reference for the lens knob:** distance to a rounded shape, then more
  bending toward the edge. The license allows reuse if its notice is kept.
- **Its way of seeing the page isn't usable for panels.** It takes one picture of the page with
  `html2canvas` and moves that as you scroll, so typing, video or animation behind the glass
  doesn't show.
- **For the browser,** the knob can draw its own track again, larger, inside itself, with no
  picture of the page. Panels can use CSS `backdrop-filter`, which blurs live. Neither is tried.

## Proposed

An app shouldn't have to ask for glass. The built-in menu, popover, dialog and toast use it
on a Mac that has it, and a `glass` class gives it to an app's own toolbar or sidebar.

1. **Built.** The plugin and the `glass` class, with positions and keys working across surfaces,
   and full screen checked. Public Apple methods only.
2. **Mostly built (2026-12-26).** The built-in menu, popover, date picker, dialog and toast are on
   glass by themselves. An `above-glass` class puts an element over all glass without being glass;
   a dialog's dark layer and tooltips use it, so a dialog covers a glass toolbar and blocks clicks on
   it. Panels stack in Qt's order, and their content follows the opening scale.
   Put aside, as functionality comes first: the scroll edge, reduced transparency, and stronger grey
   text. Over strong colors grey text gets as low as 2.3 to 1 (4.5 is the usual minimum); black and
   white text stays at 5.6 or more. Mixing in more of the panel's color helps only in dark mode and
   only while the window is in front.
3. Slider, switch and tabs with the lens knob, drawn by a shader in Qt.
4. The iPhone.
