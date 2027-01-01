# Proposal: `fetch` for svelte-qml

**Part of:** Consolidation, step 1 ([product-direction.md](../../plans/product-direction.md))
**Status:** Slices 1 and 2 are built (2026-12-25) and work on the Mac
and the Galaxy S8. Not tried on the iPhone. **Before publishing an Android app,
replace its OpenSSL** (see below).

## Problem

Qt's JavaScript engine has no `fetch`. Apps have to use `XMLHttpRequest`, as
`examples/agent/server.js` does, and libraries that expect `fetch` don't work.
`AbortController` is missing too, so Svelte's `getAbortSignal()`, which cancels a
request whose result is no longer needed, can't work in Qt.

## Goal

The same data-loading code runs in Qt and in the browser:

```svelte
<script>
  import { getAbortSignal } from 'svelte';
  let { id } = $props();
  const item = $derived.by(async () => {
    const res = await fetch(`https://example.com/items/${id}`, { signal: getAbortSignal() });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    return res.json();
  });
</script>
```

The browser keeps its own `fetch`. Only the Qt build gets ours, on top of
`XMLHttpRequest`, with no C++.

## What Qt's XMLHttpRequest does

Measured 2026-12-25, Qt 6.12.1 on macOS, plain HTTP to a local server.

| Behavior | Result | What it means |
| --- | --- | --- |
| GET, HEAD, POST, PUT, PATCH, DELETE, OPTIONS | Work | No limits on method |
| `ArrayBuffer` body, binary response | Work | `arrayBuffer()` is possible |
| `Uint8Array` body | Sent as the text `0,255,128` | Convert to an `ArrayBuffer` first |
| `abort()` | The app gets no answer, but **the connection stays open** until the server is done | See [Cancelling](#cancelling). It also fires a final state change, which we must ignore |
| DELETE with a body | The body is dropped | Throw |
| `send(undefined)` | Sends the text `undefined` | Call `send()` |
| No `Content-Type` set | Binary data is labelled `text/plain` | Always set one |
| `response` when the body is empty | Throws | Return an empty `ArrayBuffer` |
| Line break in a header value | Sent as it is | Refuse it, as a browser does |
| HTTPS | Works; expired, self-signed, wrong-host and untrusted certificates all fail | Nothing to do |
| Connection refused or dropped | Status 0, no reason | Reject with a `TypeError` that names the URL |
| Redirects | Always followed; `responseURL` is right | `redirect: 'manual'` and `'error'` can't be honored |
| Cookies | Stored and sent automatically | `credentials: 'omit'` can't be honored. A `Cookie` header we set is dropped |
| `Set-Cookie` | Hidden from the response headers | Same as a browser |
| Timeouts | No support | Use `AbortSignal.timeout()` |
| Reading while data arrives | Works for text and binary | Streaming is possible |
| Buffer while streaming | Always holds everything so far | Long streams use more and more memory |
| Async generators | Syntax error in the engine | Don't rely on `for await` over a response |

Not measured: iOS, large downloads.

**HTTPS on Android** needs OpenSSL, which Qt uses there but doesn't ship. Without
it every request fails with "No functional TLS backend was found".
`mobile/CMakeLists.txt` adds KDAB's prebuilt files (about 4.7 MB unpacked, only
for arm64). They are OpenSSL 3.1.8, and
[3.1 has had no security fixes since March 2025](https://endoflife.date/openssl).
KDAB had nothing newer on 2026-12-25. A published app should use 3.5, supported
until April 2030; KDAB's `build_ssl.sh` could be adapted to build it.

### Cancelling

An earlier version of this table said `abort()` closes the connection. It does
not, in tests or in an ordinary app. Qt disconnects the request's own internal
signals before deleting it, so the network code never hears about it
([QTBUG-73438](https://bugreports.qt.io/browse/QTBUG-73438) looks like the same
bug). `QNetworkReply::abort()` called from C++ does close it.

- **HTTP/1.1:** Qt opens six connections per server. Six cancelled requests that
  the server is still working on hold up every new one to that server. They free
  up as the server answers; one that never answers holds its place until the app
  quits.
- **HTTP/2:** new requests are not held up (eight cancelled, the next took 0.1 s).
- **Either way** the server isn't told, so cancelling does not stop its work.

A request made inside a QML `WorkerScript` does close at once when the worker is
destroyed, with no C++. So `fetch` sends a request that way when it has
`Accept: text/event-stream`, where cancelling matters most. Other requests keep
the limits above. They don't use a worker because of what it costs:

- **Cookies and open connections aren't shared** with the rest of the app. An
  event stream that needs the app's cookies can ask with
  `credentials: 'include'`; it then has the limits above.
- Buffers can't cross to a worker, so bytes travel as text.
- Starting one takes about 2 ms, and Qt logs one harmless `QObject::connect ...
  invalid nullptr parameter` line each time.

The worker's code is part of the bundle, so there is no extra file to ship. A
phone app must include `QtQml.WorkerScript` (`mobile/Imports.qml`).

turtle-agent stops its model through `POST /api/chats/:id/cancel`, not by closing
the stream. There the fix matters for reopening the stream on long chats, which
used to leave a connection behind each time.

## Scope

### Slice 1: requests

- `fetch(url, { method, headers, body, signal })`
- Bodies: string, `ArrayBuffer`, typed arrays, `URLSearchParams`
- `Response`: `ok`, `status`, `statusText`, `url`, `redirected`, `headers`,
  `text()`, `json()`, `arrayBuffer()`
- `Headers`, `AbortController`, `AbortSignal` with `timeout()` and `any()`
- Options Qt can't honor throw a clear error instead of being ignored
- Unmounting or hot reload aborts requests in flight, as `clearAllTimers()` does
  for timers

### Slice 2: streaming

- Cancelling an event stream closes the connection (see [Cancelling](#cancelling))
- `response.body` with `getReader()` and `cancel()`: not a full `ReadableStream`,
  so no `pipeTo`, `tee` or `for await`
- `TextDecoder`, UTF-8 only, with `stream`
- `readEvents(response, onEvent)` in `src/net/events.js`, for Qt and the browser
- `examples/agent/server.js` runs on these. It still reopens its stream now and
  then, because Qt keeps all of a stream while it is open.

`fetch` resolves with the first data, not with the headers as in a browser: Qt
doesn't know the final URL sooner. A stream that opens and stays silent keeps it
waiting.

### Later or never

- `WebSocket`: separate piece, through Qt's `QtWebSockets` module
- `FormData` and file uploads: when an app needs them
- `Request` objects, cache modes, `Response.clone()`: when a library needs them
- CORS: doesn't apply, Qt isn't a browser

## Where it goes

| File | Change |
| --- | --- |
| `src/net/` | New: `fetch`, `response`, `transport`, `abort`, `text`, `url`, `events` |
| `src/globals.js` | Export the new names, so the build injects them into Qt bundles only |
| `src/qt.js` | Keep the list of open requests |
| `src/platform.js`, `src/platform-web.js` | `setBaseUrl()`; does nothing in a browser |
| `src/main.js` | Abort open requests in `stop()` |
| `build.mjs` | Turn on Svelte's `experimental.async`; make `globalThis.fetch` and the others mean ours in Qt bundles, for libraries that look there |

## Done when

- [x] One set of tests passes against both our `fetch` and Node's
  (`test/fetch-cases.js`).
- [x] A Qt test loads data from a local server, shows loading and error states,
  and refetches when state changes. The old answer is ignored when `id` changes.
- [x] Unmounting during a request causes no error and no late update.
- [ ] An HTTPS request works on the Mac (done), the Galaxy S8 (done) and the iPhone.
  Expired, self-signed, wrong-host and untrusted certificates are rejected (done
  on the Mac and the S8).
- [x] A stream is read as it arrives, and cancelling it closes the connection. More
  than six cancelled at once don't hold up the next request.
- [x] The agent demo runs against a real turtle-agent server, on the Mac and on the
  Galaxy S8 through `adb reverse`: streaming, Stop, reopening a long stream
  without leaving connections behind, and recovering when the server restarts.
- [x] An app that never uses `fetch` doesn't grow by more than 1 KB (469 bytes).

## Decided

1. **Relative URLs.** `setBaseUrl()` from `#platform`, called once when the app
   starts. Without it a relative URL throws.
2. **`await` in markup.** On, for Qt and the browser. Both were tried. Svelte
   marks `{#await}` as deprecated with it; it still works.
3. **Sign-in.** Use bearer tokens. Cookies are shared by the whole app and can't
   be turned off per request. Safe token storage on each OS is separate work.
