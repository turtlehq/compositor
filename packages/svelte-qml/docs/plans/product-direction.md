# svelte-qml: product direction

**Status:** Draft, from a conversation on 2026-12-24. "Direction" is Trent's; everything marked proposed is open.

**Monorepo positioning (2026-12-31):** [ADR-0021](../../../../docs/adr/0021-sku-split-compositor-and-svelte-qml.md) (split SKU), plan [docs/plans/svelte-qml-positioning-and-sku.md](../../../../docs/plans/svelte-qml-positioning-and-sku.md), epic **TRL-31**. Engineering sequencing is compositor-first; this document keeps the **layer-0 npm pitch** (primitives, TurtleOS out of the elevator pitch).

## Direction

- **Be the native target for Svelte.** Another maintained one exists: see [gpuix-svelte](#gpuix-svelte-checked-2026-12-26).
- **QML is the point.** The components are ordinary Svelte, so a component gallery doesn't show why this matters.
- **Lead with the story and getting started,** backed by video and screenshots.
- **Stay at layer 0.** Primitives first. Keep TurtleOS and Trellis out of the pitch.
- **Use layer 2 for agent UI,** starting on Omarchy and Linux. Mobile comes later.
- **Full docs are probably too early.** The draft site at `~/turtle/products/sites/svelte-qml` stays private for now.

## gpuix-svelte (checked 2026-12-26)

[khromov/gpuix-svelte](https://github.com/khromov/gpuix-svelte) draws Svelte 5 components
through GPUI, Zed's UI library, with the same custom renderer API. MIT, on npm since
2026-10-11. Compared from its docs and part of our source; neither was run for this.

- **Theirs:** Node or Bun instead of V4; selection, Markdown, code and diff built in; signed
  and notarized desktop builds; public.
- **Ours:** loads into QML (Quickshell, the compositor); phones; OS colors, safe areas and
  Liquid Glass; Tailwind and shadcn-style components.
- **Not seen in theirs:** Tailwind, mobile, transforms.
- **To do:** run the step 1 streaming check on it before investing more in the native host.

## Consolidation (2026-12-25)

**Direction (Trent's):** svelte-qml becomes the one place UI is written. Matter's
components move into it, and Music, the agent, prose-qml and the compositor are
rewritten on it. Components adapt to the OS they run on without the app author
defining styles. Notches and other dead zones are handled. Remote data and full
stack apps are supported.

The rest of this section is proposed.

### What moves

| Piece | Plan |
| --- | --- |
| Matter | Port components when an app needs them, not all 114 upfront. Port, don't wrap, so the browser keeps working. Retire it when nothing imports it |
| Agent, Music, Today | Full rewrites in Svelte |
| prose-qml | Keep the C++ editor and expose it as `<prose>`. The browser needs its own version (turtlenote / TipTap). **Spec:** TRL-37 → TRL-40; `<Prose editable mode>` façade per [architecture-roadmap.md](architecture-roadmap.md) §2.1 |
| Compositor (`turtle-comp`) | Bars, launcher and settings move to Svelte. Window handling stays in QML and C++ |

The QML agent app stays the daily driver until the Svelte one passes the checks
under "Order of work".

### Styling that follows the OS

Two layers, with the app's own classes always winning:

- **Tokens:** colors, radius, fonts, spacing and motion, read from the OS.
  Colors work: names such as `bg-primary` follow the Mac, Omarchy and the browser
  ([sqml-os-tokens](../issues/sqml-os-tokens/proposal.md)). The built-in components
  use the names too.
- **Recipes:** how each component is drawn and behaves per platform: Omarchy,
  Apple, Material, Windows. Behavior too, such as a sheet on a phone where the
  desktop shows a dialog.

Liquid Glass: a `glass` class puts an app's toolbar or sidebar on Apple's own glass, through
a C++ plugin on the Mac ([sqml-liquid-glass](../issues/sqml-liquid-glass/proposal.md)). The built-in menu,
popover, dialog and toast use it by themselves. Its finishing touches wait: functionality comes
first (Trent, 2026-12-26).
The Omarchy tokens are one adapter among several and stay out of the
pitch.

### Dead zones

Classes such as `pt-safe` and `pb-safe-or-4` leave room for the notch, the home
bar, the keyboard and the Mac's window buttons
([sqml-safe-areas](../issues/sqml-safe-areas/proposal.md)). The keyboard works on a Galaxy S8;
a phone with a notch is untested.

### Remote data and full stack

Tested 2026-12-25 on a Mac with Qt 6.12.1 against a local HTTP server:

| Test | Result |
| --- | --- |
| `{#await}`, loading and error states | Works today |
| `await` in markup, refetching when state changes | Works |
| `fetch`, `AbortController`, streaming, server-sent events | Work. [Cancelling has a limit](../issues/sqml-fetch/proposal.md#cancelling) |
| `WebSocket`, `EventSource` | Missing in Qt. `readEvents` covers most uses of `EventSource` |

### Markdown

`<Markdown text={reply} breaks />` from `src/markdown` draws headings, lists, checkboxes, quotes,
tables, code with a Copy button, and links, in Qt and the browser. It is made of our own elements,
so text can be selected and copied across it, and its colors follow the theme.
While a reply streams in, only its last two blocks are read again. `<text runs={…}>` draws the
formatted text inside a paragraph, and works on its own too.

- The parser is `markdown-it` (MIT, about 100 KB). `marked` needs regular expressions Qt's engine lacks.
- Two ideas come from [prose-qml](https://github.com/turtlehq/prose-qml)'s transcript: re-reading from the
  second-to-last block, and the test that any way of cutting up a stream gives the same blocks.
- HTML is shown as text, links open only for `http`, `https` and `mailto`, and pictures are links:
  loading one could tell its server what was read.
- Not done: code colors, footnotes, math, and hiding marks that aren't closed yet while streaming
  (`**bo` shows its stars for a moment). A very long text takes seconds to create, as all of it is drawn.

### Full stack

Full stack means a normal server, such as SvelteKit endpoints, with svelte-qml as
its client. SvelteKit's own pages and router don't run in Qt.

### Order

Tracked in Trellis under TRL-455 (re-numbered from Mac-local TRL-139 to avoid colliding with `turtleos` IDs). All of Bits UI comes first (Trent, 2026-12-26), because
shadcn-svelte's components need it.

1. Foundations: [`fetch`](../issues/sqml-fetch/proposal.md), safe areas, OS
   tokens, [text selection](../issues/sqml-text-selection/proposal.md), and the
   `$state` array bug. **Done 2026-12-26**
   ([log](../devlog/2026-12-26-foundations-and-motion.md)).
2. All 43 Bits UI components, in its shape (TRL-456). **Done 2026-12-27** (`be299288`);
   listed in [ui.md](../ui.md#the-parts-in-srcbits).
3. shadcn-svelte's components on top of them (TRL-457). **Done 2026-12-27** (`5b1da8b4`, 56/56 catalog coverage).
4. Agent, as the first real app with remote data, starting with chat history (TRL-458). **In progress.**
5. The Omarchy and Apple looks, starting with a mockup (TRL-459). Movement follows the
   [motion guide](../motion.md) (draft). Glass, presses, popovers and closing are in.
6. The rich text editor, on `prose-qml` (TRL-460).
7. Music, then Today, then the compositor's bars.

A public release as an experiment (TRL-461) waits for a license.

**Main risk:** every component times every platform look has to be checked. Do two
looks first, and add Material and Windows only if the design holds.

## Pitch (proposed)

> Svelte 5 inside Qt: your shell, your phone and your browser from one source.

The earlier line ("native Linux apps, no web view, no C++") fits gpuix-svelte too (2026-12-26).

Avoid the name "svelte-native". [Svelte Native](https://github.com/halfnelson/svelte-native) is an existing NativeScript project with about 1,800 stars. Its repo is archived, and the community fork requires Svelte 4.

Leave mobile out of the pitch until something runs on a phone. It is untested.

## Where turtle-agent and Matter fit

What exists today:

| Piece | What it is |
| --- | --- |
| turtle-agent server | Owns the model loop, tools and history. Sends chat events over HTTP (ADR 0052) |
| turtle-agent QML app | `ChatView.qml`, 2,678 lines, built on Matter |
| turtle-agent web app | Svelte 5. Has its own composer, message, tool call, thinking and questionnaire components |
| Matter | QML library, MIT. Already has chat, message, prompt input, tool, reasoning, plan and confirmation components |
| `Prose.Transcript` | C++ and QML markdown renderer built for streaming |

### Recommendation (proposed)

**Port neither app wholesale. Take the behavior from turtle-agent, and let svelte-qml become a second client of the same server.**

1. **turtle-agent supplies the contract.** Its server sends five event types: `snapshot`, `message`, `delta`, `status` and `ui`. Messages are lists of typed parts. Extract the generic part of this as the layer 2 protocol. `ui` and the TurtleOS tools stay behind.
2. **Its Svelte components are the starting point for layer 2.** They already hold the state and interaction logic in Svelte 5. Their markup needs rewriting from HTML and DaisyUI to svelte-qml primitives.
3. **Matter is the reference for native look and feel,** and a source of native parts. Wrap the few that need C++ or are hard to match, through `registerElement`. Don't wrap all of Matter: that would make svelte-qml a binding for one QML library and break browser parity.
4. **The QML app stays the daily driver.** Don't rewrite it in Svelte until the svelte-qml client matches it on the checks below.

Why not the other way around: turning svelte-qml output into Matter components would lose the browser target and the Svelte authoring that make it different.

### What this simplifies

The model loop runs in the server, so Qt's JavaScript engine doesn't need to run the AI SDK. The client only reads events and draws parts. The QML app already reads the stream with `XMLHttpRequest`.

### What to carry over

The QML app froze during fast streaming until these were fixed on 2026-12-17:

- Batch text updates to about 30 a second.
- Format each tool call's JSON once.
- Reuse existing rows instead of rebuilding them.
- Skip text work in collapsed sections.

Known and still open there: the `XMLHttpRequest` buffer grows for as long as a chat stays connected.

## Scripted chats

Follow the pattern of shadcn's [AI SDK helper](https://ui.shadcn.com/docs/helpers/ai-sdk): write a conversation in code and stream it through the real client, with no model or API key. Here, the script would emit the same events as the server.

It gives repeatable videos, screenshots and tests, and lets people try agent UI without a key.

## Order of work (proposed)

1. **Prove streaming.** Play one scripted chat through svelte-qml in a real Qt window: text, reasoning, a tool call and an approval.
2. **Decide on text rendering.** Compare plain `<text>` with a wrapped `Prose.Transcript`.
3. **Connect the real turtle-agent server** as a second client.
4. **Build the demo:** an agent panel on Omarchy.
5. **Record it:** the panel, hot reload, and Qt beside the browser.
6. **Make it installable:** public repo, license, and one command that opens a window.
7. **Publish one page:** the video, why it's different, how to start.

### Checks for step 1

- A 100 tokens per second reply streams without the window freezing.
- A long transcript scrolls smoothly while text arrives.
- Text can be selected and copied. (Since 2026-12-26, also on a Galaxy S8. Not tried on an iPhone or Linux.)
- The approval works by mouse and keyboard.
- The same source runs in the browser.

If Qt's engine is what fails these, the native host (QuickJS and Taffy) moves up from Phase 5.

## Open questions

- **App builder:** should the devtools grow into one? Scoped in [devtools-as-builder.md](devtools-as-builder.md).
- **Name:** keep "svelte-qml", or pick one that survives replacing Qt's engine with the native host?
- **Protocol:** own event format, or the AI SDK's stream format with an adapter for turtle-agent?
- **Licensing:** svelte-qml has no license, and `prose-qml`'s needs checking before an open project depends on it.
- **Turtle UI:** answered 2026-12-25: Svelte. See Consolidation.

## Known gaps in svelte-qml

- `line-clamp-*` has no effect in the browser.
- `hotState` isn't connected, so hot reload resets state.
- Text directly inside `<box>` or `<button>` shows in the browser but not in Qt.

## First run: pocket agent chat (2026-12-24)

`examples/agent`, run with `just agent` (Qt) or `just agent-web` (browser). A
scripted conversation at 360x640 using turtle-agent's event names. No model or
server is involved.

Measured on a Mac with Qt 6.12.1, not on pocket hardware:

| Check | Result |
| --- | --- |
| 100 tokens/s without freezing | Pass. Median frame 16.7 ms, p99 17.8 ms, worst 43 ms over 965 frames |
| Same source in the browser | Pass, same components and script |
| Approval | Works when triggered by the test script in Qt and by a click in the browser. Keyboard not tested |
| Long transcript | Not tested; this one is about two screens |
| Select and copy text | Fail, `<text>` has no selection in Qt. (Works since 2026-12-26, inside `select-text`, also on a Galaxy S8) |

Memory was 164 MB partway through the run.

Found on the way:

- A flex column inside `<scroll>` was cut to the height of the view, so the end
  of a long message could not be reached. Fixed in `src/layout.js`, with a test.
- `push` on a `$state` array stores `undefined` in Qt's engine, silently. The
  example replaces arrays instead. The library needs a fix or a compile error.
  (2026-12-25: `push` on a plain `Proxy` of an array also loses the value in Qt,
  with no Svelte involved, so the cause is the engine's `Proxy`.)
  Fixed 2026-12-25 in `src/proxy.js`. It was wider than `push`: `indexOf`, `shift`
  and `unshift` were wrong too, and adding a key to a `$state` object made
  `Object.keys` and `JSON.stringify` throw. Its header lists what is left.
- Qt's engine has no `.at()`, `.findLast()`, `.flatMap()` or `structuredClone`.
- Dragging a finger did not scroll. Fixed in `src/scroll-view.js`; `just test-touch`
  covers drag, tap, flick and edge bounce with simulated touches.

## On a phone: Galaxy S8 (2026-12-24)

Android 9, Snapdragon 835, 3.4 GB of memory. `just android` builds the same
Svelte source as an app with no web view, installs it and opens it. Android 9 is
the oldest version Qt 6.12 supports.

| Measure | Galaxy S8 | Mac |
| --- | --- | --- |
| Median frame at 100 tokens/s | 16.6 ms | 16.7 ms |
| p95 / p99 frame | 27.9 / 74.0 ms | 17.4 / 17.8 ms |
| Worst frame | 292 ms | 43 ms |
| Frames over 33 ms | 38 of 935 | 1 of 965 |
| Memory, measured differently on each | 168 MB (PSS, idle) | 164 MB (RSS, mid-chat) |

One run each, with the phone at 5% battery and 40 C, so it may have been slowed.
Tapping, approving, dragging and typing all worked. The package is 43 MB.

### Slow frames: layout did too much work

Every added word laid out the whole screen again. Layout now keeps what it knows
about parts that did not change. Same phone, 100 tokens/s, two runs each, with
timing code in the build:

| Measure | Before | After |
| --- | --- | --- |
| Slowest layout pass | 79 to 82 ms | 20 to 25 ms |
| Frames over 33 ms, of about 955 | 31 to 35 | 13 |
| p99 frame | 68 to 71 ms | 38 ms |
| Worst frame | 81 to 83 ms | 82 to 98 ms |

The worst frame did not improve. The likely cause is first-time creation: the
scroll area alone took 37 ms to create.

This also fixed an older bug: an empty box took its previous width as its natural
size, so the same screen could lay out differently depending on what came before.
`test/layout-incremental.test.mjs` makes random edits and compares each result
with a full layout.

### Real agent

`examples/agent/server.js` connects the same screens to a turtle-agent server.
Start the server, then `just android-connect`: USB tunnel, one-time pairing code,
token kept in memory. No turtle-agent code changed. Tested on the Mac with
`gemma4:e2b` through Ollama, including declining a real approval. That model is too
small for `ask_user`, whose nested arguments it got wrong every time; not yet confirmed on the phone, which was locked.

Not done: no list of past chats; the phone
needs the USB cable, because the server only accepts its own machine.

## On an iPhone (started 2026-12-25)

`just ios` builds the same source for iPhone from the shared `mobile/` project. It
compiles against Qt 6.12.1 and the iOS 27 SDK (28 MB, unsigned). Signed with
a free Apple account and installed on an iPhone 15 Pro (iOS 26.7.3) over USB, because
Xcode's device service could not reach the phone. It opens.
Sending a typed message left the screen blank; the suspected cause is iOS sliding the
window up for the keyboard. `main.qml` now makes room for the keyboard instead, not yet
confirmed on the phone (the simulator would not show its keyboard).
`aqt` cannot fetch Qt 6.12.1 for iOS; the device archives came from
download.qt.io (`mac_x64/ios/qt6_6121/qt6_6121_device`), checksums verified.

## Blank screen after sending, fixed on Android (2026-12-25)

Both phones went blank when a message was sent with the keyboard open. The reply
was there: the system had slid the whole window up, taking the top of the chat
off screen. On Android the manifest now asks for `adjustResize`; checked on the
S8 with a typed message to the real agent (`gemma4:e2b` over `adb reverse`), its
first confirmed reply on a phone. On iOS `main.qml` leaves room for the keyboard;
installed, not yet confirmed.

