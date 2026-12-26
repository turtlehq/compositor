# svelte-qml: product direction

**Status:** Draft, from a conversation on 2026-12-24. "Direction" is Trent's; everything marked proposed is open.

## Direction

- **Be the native target for Svelte.** Nothing maintained does this for Svelte 5 today.
- **QML is the point.** The components are ordinary Svelte, so a component gallery doesn't show why this matters.
- **Lead with the story and getting started,** backed by video and screenshots.
- **Stay at layer 0.** Primitives first. Keep TurtleOS and Trellis out of the pitch.
- **Use layer 2 for agent UI,** starting on Omarchy and Linux. Mobile comes later.
- **Full docs are probably too early.** The draft site at `~/turtle/products/sites/svelte-qml` stays private for now.

## Pitch (proposed)

> Svelte 5 for native Linux apps. No web view, no C++ to write. Save, and the window updates.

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
- Text can be selected and copied. `<text>` has no selection today.
- The approval works by mouse and keyboard.
- The same source runs in the browser.

If Qt's engine is what fails these, the native host (QuickJS and Taffy) moves up from Phase 5.

## Open questions

- **Name:** keep "svelte-qml", or pick one that survives replacing Qt's engine with the native host?
- **Protocol:** own event format, or the AI SDK's stream format with an adapter for turtle-agent?
- **Licensing:** svelte-qml has no license, and `prose-qml`'s needs checking before an open project depends on it.
- **Turtle UI:** if svelte-qml works out, does new TurtleOS UI go in Svelte or in Matter?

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
| Select and copy text | Fail, `<text>` has no selection in Qt |

Memory was 164 MB partway through the run.

Found on the way:

- A flex column inside `<scroll>` was cut to the height of the view, so the end
  of a long message could not be reached. Fixed in `src/layout.js`, with a test.
- `push` on a `$state` array stores `undefined` in Qt's engine, silently. The
  example replaces arrays instead. The library needs a fix or a compile error.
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

Not done: Markdown is stripped, not rendered; no list of past chats; the phone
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

