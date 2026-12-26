# Proposal: select and copy text

**Part of:** Consolidation, step 1 ([product-direction.md](../../plans/product-direction.md))
**Status:** Both slices are built, and work on a Galaxy S8.

## Problem

In Qt, `<text>` can't be selected or copied. A chat reply that can't be copied is
the clearest case, and the first real app is a chat. The same markup in a browser
already allows it.

## Goal

```svelte
<scroll class="select-text">
  <text>…</text>
  <text class="select-none">12:41</text>
</scroll>
```

Drag across several texts, press Cmd+C or Ctrl+C, and get what was highlighted. On
a phone, press and hold to select, and swipe to scroll as before.

## How

Three ways were possible:

| Way | Problem |
| --- | --- |
| Draw selectable text with Qt's `TextEdit` | It has no line height, `truncate` or `line-clamp`. Line height can be had through rich text, but that means escaping every string. Each takes 1.5 to 3 times as long to create. A selection stays inside one text |
| Lay a see-through `TextEdit` over each `<text>` | The same creation cost, and its lines fall in different places |
| **Keep `<text>` as it is, and make a hidden `TextEdit` when a selection starts** | We draw the highlight and handle the drag ourselves |

**Suggested: the third.** Text nobody selects costs nothing and looks the same as
before. The hidden `TextEdit` only answers "which letter is here?" and "where is
this letter?". A selection can cross texts, as in a browser.

It depends on both types breaking lines in the same places, so that was tested first.

## What Qt does

Measured 2026-12-26, Qt 6.12.1, macOS, in a window and offscreen, with throwaway
code outside the library.

| Question | Result |
| --- | --- |
| Do `Text` and `TextEdit` break lines alike? | Yes, with normal wrapping and with wrap mode 4: 700 cases each of size, weight, letter spacing and width, with emoji, Japanese, Hebrew and Arabic. `TextEdit` adds one empty line after a final newline, which is harmless |
| And with `break-all`? | Mostly. 24 of 700 cases offscreen and 22 in a window differed by up to 19 px, all with emoji or right-to-left text. That may be the measurement |
| Cost of starting a selection | About 11 ms for a 6,700 character text |
| Drag across three texts of different sizes | Works. The highlight lines up, and the right text is copied, with blank lines and a joined emoji intact |
| Does the message box keep its focus? | Yes |
| Cmd+C while the message box has focus | The box swallows it. Handling it in the box first works, and text selected in the box itself still wins |
| Dragging over clickable text | Selects, and doesn't click. A plain click still clicks |
| Touch: swipe | Scrolls, selects nothing |
| Touch: hold half a second, then drag | Selects, and doesn't scroll |
| Touch: hold on clickable text | Scrolls. Its click area takes the touch, so nothing is selected |
| A text that grows while selected | Setting the text again drops a `TextEdit`'s own selection. We keep start and end ourselves, so a streaming reply can stay selected. Not yet tried |

Not measured: a real phone, Linux (including its middle-click paste), and touch
selection in right-to-left text.

## Scope

### Slice 1: mouse and keyboard

- `select-text` and `select-none`, passed down to everything inside, with the
  nearest one winning. `select-all` selects the whole text on one click
- Drag, double click for a word, triple click for a paragraph, Shift+click to extend
- Cmd+C or Ctrl+C, also while an input has focus and nothing selected in it
- Click elsewhere or press Escape to clear
- Text inside a `<button>` is never selectable
- A selection can't start on something clickable, or on an input or scrollbar: they
  take the press before selection hears it. It can still run across clickable text
- Dragging past the edge of a `<scroll>` scrolls it
- Copied text follows the order on screen, with a line break between texts
- A selection survives text being added at the end, and clears if the selected part
  changes
- The highlight is the theme's `primary` color at 35%, or blue if that is a grey
- The agent demo's messages become selectable

### Slice 2: phones

Agreed 2026-12-26, with Copy by the text:
[text-selection-phone_mockup.html](../../artifacts/text-selection-phone_mockup.html).

- Hold half a second to select a word, then drag to add whole words. A swipe still
  scrolls, and the selection stays
- Two handles in the `primary` color. Dragging one goes letter by letter, may pass
  the other, and scrolls at the edges
- "Copy" and "Whole text" above the selection, or below it if there is no room.
  "Whole text" selects all of the texts it touches. The mockup said "Whole message",
  but not every app shows messages
- After Copy it says "Copied" for a moment, then the selection clears
- A tap elsewhere clears it. A tap on something clickable does not, because its click
  area takes the touch. For the same reason, holding on clickable text selects nothing
- Not built: the mockup's short vibration

### Not now

- Links and rich text inside `<text>`, and Markdown
- Right-click menu, "select all" for a whole page
- Linux's middle-click paste

## Where it goes

| File | Change |
| --- | --- |
| `src/selection.js` | New: start and end, hit testing, highlight, copying |
| `src/tw.js` | The `select-*` classes |
| `src/keys.js` | The copy shortcut, before an input uses it up |
| `src/renderer.js` | Forget a text that is removed |
| `src/main.js` | Start and stop it |
| `src/scroll-view.js` | Slice 2: touch scrolling waits while a selection is being made |

## Done when

- [x] In the agent demo, dragging across several texts and copying gives exactly the
  highlighted text. In a browser this was checked once, with `SelectionApp.svelte`.
- [x] The message box still has focus afterwards.
- [x] A reply that grows keeps its selection. (Tested by adding text, not with a live model.)
- [x] Buttons, inputs and scrollbars work as before inside a `select-text` area.
- [x] Apps without `select-text` get no handlers and behave as before.
- [x] Slice 2: on the Galaxy S8, hold selects, swipe scrolls, and Copy works.

## Decided

Trent took both suggestions on 2026-12-26.

1. **Is text selectable by default?** *Suggested:* no, only inside `select-text`.
   Native apps, Flutter and React Native all work that way, and a drag in an
   existing app can't start selecting by surprise. The cost: a browser selects
   everything by default, so the two differ until an app says `select-text` or
   `select-none`.
2. **Mouse and keyboard first, or phones too?** *Suggested:* slice 1 first. Phones
   need handles and a Copy button that have to be designed.

## Found on the way

`break-words` and `line-clamp-*` cut ordinary words in half in Qt ("wor" / "ds").
Fixed: they used the wrap mode of `break-all`.

## Checked

2026-12-26, macOS, Qt 6.12.1: `test/selection.test.mjs`. The mouse tests ran
offscreen and in a window. The touch tests use simulated touch and ran offscreen;
holding and dragging in the agent demo was also looked at in a window.

2026-12-26, Galaxy S8 (Android 9), in the agent demo, with touches sent over USB, not
by hand: hold, drag, both handles, a swipe with a selection, scrolling at the edge, a
tap to clear, and Copy then Paste.

- **Copy first gave nothing to paste.** Copying went through a `TextEdit`, which also
  puts HTML on the clipboard. Through a `TextInput` it copies plain text only, and
  pastes exactly what was selected. No test here can catch that: on a Mac both work.
- **The highlight nearly disappeared on the dark message bubbles.** Android has no
  accent color here, so `primary` is nearly black, and so was the highlight. The
  highlight and handles are now blue when `primary` is close to black, white or grey.
  Not looked at on the phone since.
With 400 messages, a mouse move while dragging takes about 1 ms, selecting all of
them at once 200 ms, and each move after that 6 ms. Not tried on Linux.

A browser also selects the text of buttons, and drops blank lines inside a `<text>`,
because it doesn't show them either.
