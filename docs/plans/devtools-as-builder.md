# Devtools that grow into an app builder

**Status:** Draft scope, from a conversation on 2026-12-25. Nothing here is
built or approved. "Idea" is Trent's; everything else is proposed.

## Idea

App builders such as Framer, Webflow and FlutterFlow are close to devtools for
people who don't write code. So the devtools could double as a product: one
place to inspect, adjust and vibe code an app.

## Position (proposed)

**Make devtools that can edit, and let the builder grow out of them.** Don't
start with a canvas.

- A builder needs three things: know what each thing on screen is, change it, and
  see the result at once. The devtools already do the first. Hot reload does the
  third, though it resets the app's state. The second is missing.
- **The Svelte file is the only source of truth.** No project format, no export
  step. Every edit is a small diff a developer would accept, so the visual
  tools, an agent and a text editor can all work on the same app.
- **You point, the agent changes.** Selecting an element tells the agent exactly
  what "this" means. Direct controls are for small changes where a prompt is
  slower than a slider.

What would set it apart: the thing you edit is the running native app, not a
drawing of it, and the result is ordinary Svelte source.

## Who it is for

| Stage | Person | What they get |
| --- | --- | --- |
| Now | Trent and coding agents | Faster answers to "what is this, and where?" |
| Next | Svelte developers | Inspect and adjust a native app without leaving it |
| Later, if earned | People who don't write code | Describe an app, point at parts, get a real one |

The third group also needs project setup, templates, data, undo, packaging and
sharing. That is a separate product, not a feature of the devtools.

## Stages

Each stage is useful alone. Go on only if its check passes.

### 1. Picker

Hover outlines an element; a click selects it and shows its component, source
line and size. A second action opens that line in the editor. Agents can ask what
is selected, so "make this wider" works.

- **Has:** `highlight`, hit testing in `click`, source lines, the hub.
- **Needs:** a pick mode that catches the mouse before the app does, a
  selection stored in the hub, and a tool that reads it.
- **Check:** used for a week of real work here, it is faster than describing the
  element in words.

### 2. Panel

Element tree, classes, requested layout against actual size, update counts.
Read-only.

- **Start as a web page** served by the hub: text, search and long lists come free,
  and a renderer bug can't break the tool used to debug it. Port it to svelte-qml
  later as a showcase.
- **Needs:** a safe way in. The hub refuses browser requests on purpose, because any
  web page can reach a local port. A per-run secret in the page's address is one way.
- **Check:** it answers layout questions without anyone reading `layout.js`.

### 3. Small edits

Change a class or plain text on the selected element and write it to the file.

- **Needs:** the exact place in the source, not just the line; edits that keep the
  file's formatting; undo; a refusal when the file changed underneath.
- **Hard cases:** classes built from expressions, elements inside `{#each}`, and
  components used in many places, where one edit changes all of them. Say so
  before writing, or hand the change to the agent.
- **Check:** twenty varied edits each give a diff we would have written by hand.

### 4. Agent in the panel

A prompt box next to the selection. It sends the element, its source and a
screenshot, then shows the diff and the result.

- **Reuse** the agent UI and turtle-agent server from
  [product-direction.md](product-direction.md); don't build a second agent.
- **Check:** someone who knows Svelte but not this library changes a real screen
  without opening the editor.

### 5. Decide on the product

Only now choose whether to build for people who don't write code. Watch three of
them use stage 4 first.

## Not in scope

- A free-form canvas, drag to place, or multiplayer.
- A visual editor for logic or data.
- Hosting, accounts or a marketplace.
- Any format that has to be converted to Svelte.

## Where it sits in the current plan

The product direction puts foundations first: `fetch`, safe areas, OS tokens and
text selection. A builder on top of missing foundations would only expose them.
Stage 1 is small and helps that work, so it can go first. Stages 2 to 5 wait
until the agent runs as a real app on svelte-qml.

## Risks

- **It takes over.** A builder can absorb all the time meant for the library.
  The checks above are where to stop.
- **The pitch blurs.** "The native target for Svelte" and "build apps without
  code" speak to different people. Keep the first one public for now.
- **Overlap with earlier work.** Trellis Studio was archived on 2026-09-29 in favor
  of `webcontainer-client`. Check what that already covers before stage 2.
- **Crowded field.** Prompt-to-app tools are common. The case rests on native
  output and clean source, and neither is proven to matter to buyers.

## Open questions

1. Is the builder for svelte-qml apps only, or for any Svelte app? The browser
   target could support the second.
2. Does it stay part of this library, or become its own product and repo?
3. Hot reload resets the app's state. Must that be fixed before stage 3?
4. Should the picker live in the normal `local-dev` window, so there is no second
   window to open?
