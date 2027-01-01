# Devtools that grow into an app builder

**Status:** Draft scope, from a conversation on 2026-12-25. Nothing here is
built. "Idea" and "Decided" are Trent's; everything else is proposed.

## Decided (2026-12-25)

- webcontainer-client is the host app for the builder. svelte-qml supplies the
  picker and the inspection data.
- turtle-agent replaces the agent webcontainer-client has now.
- Stage 1 is specified first: [sqml-devtools-picker](../issues/sqml-devtools-picker/proposal.md).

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

## Design reference: webcontainer-client

Named by Trent on 2026-12-25: "basically what we're describing but web-only and
with no inspector". Read, not run, on that date (`~/turtle/os/webcontainer-client`).

| It has | Where |
| --- | --- |
| Editor, files, terminal and live preview in dockable panes | `editorLayout.ts`, `editor-dock.svelte` |
| Agent with file tools, approvals and diffs | `src/lib/agent` |
| Undo of agent edits, recorded per file touched | `src/lib/agent/checkpoints` |
| Context chips that tell the agent which files and panes are open | `agent-context-chips.svelte`, `workspaceContext.ts` |
| Projects and templates | `src/lib/projects` |
| Two ways to run a project behind one interface | `sandboxStore.ts`, `sandbox/types.ts` |

It cannot tell what an element on screen is. Its "Inspector" pane is logs,
terminal, issues and graph. That is the part svelte-qml's devtools have.

**It is the host app, not only a reference:** the window, panes and editor the
inspector plugs into. (Not a desktop shell such as turtleOS's.) Stages 2 to 4 become
work there, and svelte-qml supplies the picker and the inspection data. Building a
second editor, agent and undo here would repeat it.

What would have to change:

- **Running the app.** Its local Bun server runs `bun install` and `bun run dev`
  in a workspace, then proxies a Vite preview. A svelte-qml project needs a
  third way to run: the Qt build and window on this machine. The in-browser
  WebContainer can't open a Qt window, but could show the browser target.
- **The preview.** It is an iframe. A Qt window can't sit inside one, so the
  native app is its own window beside the editor, or a stream of screenshots.
- **Selection.** A new kind of context chip for the picked element. Today chips
  cover files, panes, terminals and the inspector.
- **Its own files.** It edits copies in `.sandboxes/`. Editing a real project
  folder, such as this repo, is a different mode.

## Replacing its agent with turtle-agent

Decided as a direction; how is open. From reading both, not running them:

- **There is a place for it.** `src/lib/agent/runtime.ts` defines what a backend must
  do: sessions, prompts, cancel and a stream of updates. turtle-agent would be a third
  one, turning its server's events into those updates.
- **It reverses an accepted decision.** webcontainer-client's ADR 0006 says it owns its
  agent loop and does not embed another. That needs a new ADR, because approvals,
  undo and the session log all sit in its own tool pipeline.
- **The tools are on the other side.** webcontainer-client runs tools in the browser,
  where a WebContainer's files are. turtle-agent runs them on its server. That fits
  the local Bun server and native apps, where files are on disk. It doesn't fit
  the in-browser mode or a hosted site.
- **Undo must survive.** Edits made by turtle-agent's server would skip the checkpoints
  unless they go through the same pipeline or report what they changed.

**Suggested:** use turtle-agent for local projects first, keep the current agent for
in-browser ones until there is an answer for those, and settle undo before switching.
The picker depends on none of this, because it reaches agents over MCP.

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

In webcontainer-client, with the data coming from the devtools hub.

Element tree, classes, requested layout against actual size, update counts.
Read-only.

- **Being a web page helps:** text, search and long lists come free, and a renderer
  bug can't break the tool used to debug it.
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

- **Reuse** webcontainer-client's chat, approvals and undo, with turtle-agent behind
  them.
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
- **Tied to a second project.** Using webcontainer-client as the host makes the
  builder depend on its stability, and it is a much larger codebase than this one.
- **Crowded field.** Prompt-to-app tools are common. The case rests on native
  output and clean source, and neither is proven to matter to buyers.

## Open questions

1. Does webcontainer-client gain an element picker for its web projects too?
2. What runs the agent for in-browser and hosted projects, where turtle-agent's
   server can't reach the files?
3. Hot reload resets the app's state. Must that be fixed before stage 3?
4. Should the picker live in the normal `local-dev` window, so there is no second
   window to open?
