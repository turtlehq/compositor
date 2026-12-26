# Devtools

See inside a running svelte-qml app: which Svelte element a QML item is, where
it was written, what layout it asked for, and how often it changes. Made for
coding agents first, over MCP.

```sh
pnpm devtools                            # examples/App.svelte
pnpm devtools examples/agent/App.svelte  # another app
```

This opens a window that reloads on save. It builds into `dist/devtools`, so it
can run next to `just local-dev`. `.mcp.json` (Claude Code) and
`.cursor/mcp.json` (Cursor) register the MCP server for sessions started in this
folder; it can start before the app does.

| Tool | Answers |
| ---- | ------- |
| `tree` | What is on screen: one line per element with id, size, position, source line, listeners and update count. Narrow it with `id`, `depth` or `match`. |
| `inspect` | One element in full: the components it was created in, classes, attributes, requested layout, every size the layout engine tried, its parent's layout, the QML item, updates by attribute, warnings. |
| `highlight` | Draws a labelled frame around an element in the window. |
| `click` | Clicks an element with a real mouse event, so whatever is on top gets it, and says what that was. |
| `type` | Types text and presses keys with real key events, in one element or wherever focus is. |
| `screenshot` | A picture of the window, or of one element as it appears there. |

Ids look like `2.14`: element 14 since the second load. After a reload an old id
still works if its element can be found again, by its file, tag, surrounding
components, class and text; the answer then gives the new id. When that would be
a guess, it says so instead. The app's own state still starts over.

## How it fits together

```
MCP client -- stdio --> mcp.mjs -- POST /call --> hub.mjs <-- POST /app (long poll) -- agent/ in the app
```

- `run.mjs` starts the hub, the build and the window.
- `esbuild.mjs` changes the bundle when `DEVTOOLS=1`: it starts at
  `agent/main.js` and swaps `svelte/renderer` for a version that records what
  the renderer is asked to do. `src/` does not know about any of it, and normal
  builds contain none of it.
- Source lines come from Svelte's own `dev` compile, which also makes these
  builds slower. Don't measure performance in them.
- With `QT_QPA_PLATFORM=offscreen` everything works without a window, but
  elements with shader effects (`shadow-*`, `blur-*`) are missing from
  screenshots, along with everything inside them.
- The hub listens on 127.0.0.1 only and turns away anything a web page could
  send. `SVELTE_QML_DEVTOOLS_PORT` changes the port from 4320.

## Not there yet

- Picking an element in the window. Typing anything but ASCII.
- Naming the rule that decided a size. `inspect` shows the inputs and results.
- Phones. The app only calls out, so `adb reverse tcp:4320 tcp:4320` should be
  enough on Android, but nobody has tried it. `click` and `screenshot` also need
  Qt's QtTest module in the app, and `screenshot` saves on the phone, not here.
