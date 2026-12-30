# Proposal: pick an element in the running app

**Part of:** Stage 1 of [devtools-as-builder.md](../../plans/devtools-as-builder.md)
**Status:** Spec, ready for review. Not started.

## Problem

Agents can ask what is on screen, but a person can't. To say "make this wider"
you have to describe the element in words, and the agent has to guess which one
you mean.

## Goal

In the devtools window, point at an element to see what it is, click it to select
it, and open its source. An agent can then ask what is selected.

## How it works for the person

1. **Cmd+Shift+C** (Ctrl+Shift+C on Linux) turns picking on, as in a browser. The
   window title names the shortcut, and changes while picking is on.
2. Moving the mouse outlines the element under it, with today's `highlight` label:
   tag, size, file and line.
3. A click selects it. The app does not get the click. Picking turns off and the
   outline stays.
4. A small card shows the selection: tag, size, classes, and two places:
   - **Written at:** where the element itself is, such as `Button.svelte:14`
   - **Used at:** where the component around it was used, such as `App.svelte:32`
5. Clicking either place opens it in the editor.
6. While something is selected, **Up** selects the element around it and **Escape**
   clears it. **Escape** while picking turns picking off.

Both places matter. A click on a button lands inside the `Button` component, but
"make this one wider" is usually a change where it is used.

## How it works for the agent

One new read-only MCP tool, `selected`:

```json
{
  "id": "2.27",
  "tag": "button",
  "text": "Increment",
  "class": "h-11 px-6 rounded-lg",
  "source": { "file": "/…/Button.svelte", "line": 14, "column": 3 },
  "usedAt": [{ "component": "Button", "file": "/…/App.svelte", "line": 32, "column": 5 }],
  "box": { "x": 62, "y": 180, "width": 160, "height": 44 },
  "selectedAt": "2026-12-25T18:04:11Z"
}
```

- `null`, with how to pick something, when nothing is selected.
- The id works with `inspect`, `click` and `screenshot`.
- The tool's description tells agents to call it when someone says "this" or
  "the selected one".
- Nothing in this shape is specific to Qt, so a web page picker in
  webcontainer-client can produce the same thing.

## Which element gets picked

The topmost one drawn at that point, then the deepest inside it. Skip:

- hidden elements
- elements scrolled or clipped out of view at that point
- elements with no size
- the devtools' own outline and card

Two traps:

- **Order on screen isn't order in the tree.** Dialogs and menus are drawn in a
  portal above everything. Use the items' real parents and `z`.
- **Full-size empty containers.** A portal can cover the window with nothing at that
  point. If a branch has no element there, keep looking underneath. Qt's `childAt`
  doesn't do this, since it returns only the first match.

A backdrop does count: clicking it selects the backdrop.

## Checked in Qt

Offscreen, Qt 6.12.1 on macOS, 2026-12-25, with a throwaway test:

| With a full-size `MouseArea` over the app | Result |
| --- | --- |
| Clicks | Only the overlay gets them |
| Hover, both `MouseArea` and `HoverHandler` | The app gets none, and loses any it had |
| Wheel, when the overlay passes it on | Reaches the app |
| Overlay turned off again | The app gets everything as before |

Not checked: touch, a real window, and the listener `src/main.js` puts on the whole
stage. Put the overlay beside the stage, not inside it, to keep clear of that.

**Known limit:** turning picking on ends hover, so a tooltip that shows only on
hover can't be picked. `tree` still finds it if it is mounted.

## Where it goes

| File | Change |
| --- | --- |
| `devtools/agent/pick.js` | New: overlay, hit test, card, keys |
| `devtools/agent/commands.js` | Share the outline, `boxOf` and source helpers |
| `devtools/agent/connection.js` | Tell the hub when the selection changes. The open poll is held, so this is a separate request |
| `devtools/hub.mjs` | Keep the selection. Open the editor |
| `devtools/mcp.mjs` | The `selected` tool |
| `devtools/main.qml` | Window title |
| `test/devtools.test.mjs`, `test/qml/` | Tests below |

Nothing in `src/`.

**After a reload** the hub finds the selected element again the way ids already
work, and the outline returns. If that would be a guess, the selection clears and
the card says why.

**Opening the editor** happens in the hub, so it also works for an app on a phone.
It opens `cursor://file/<path>:<line>:<column>`; a setting changes the editor. The
app only says "written at" or "used at". The hub takes the path from its stored
selection and refuses anything outside the project.

## Slices

1. **Pick and see:** shortcut, outline, selection, card, keys.
2. **Agent:** `selected`, and keeping the selection across a reload.
3. **Editor:** open either place.

Each can be committed alone. Slice 2 is the one that matters most to test with
real use.

## Done when

- With picking on, clicking Increment selects it and the count stays the same.
- With a dialog open, clicking its button selects the button, and clicking beside
  it selects the backdrop, not the page behind.
- An element scrolled out of a list can't be picked through whatever covers it.
- Clicking near the edge of a `<Button>` gives its file and the place it is used.
- After saving an edit to the selected element, `selected` still names it.
- Removing the selected element clears the selection without an error.
- With picking off and nothing selected, the app gets every click and key it gets today.
- The normal bundle is byte-identical.
- Checked in a real window, not only offscreen.

**Then use it for a week.** Stage 2 goes ahead only if pointing turned out faster than
describing.

## Not included

- Editing anything, a tree view, or a prompt box.
- Selecting several elements.
- Picking in the `local-dev` window or in the browser target.

## Open questions

1. **Card or label?** The card covers part of a small window. *Suggested:* put it in
   whichever corner is furthest from the selection.
2. **Does Up conflict with the app?** While something is selected, Up would not reach
   a list or text field. *Suggested:* take keys only until the next click in the app.
