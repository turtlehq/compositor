# Proposal: `fetch` for svelte-qml

**Part of:** Consolidation, step 1 ([product-direction.md](../../plans/product-direction.md))
**Status:** Scoping. Open questions below need an answer before building.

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
| `abort()` | Closes the connection | Real cancellation. It also fires a final state change, which we must ignore |
| Connection refused or dropped | Status 0, no reason | Reject with a `TypeError` that names the URL |
| Redirects | Always followed; `responseURL` is right | `redirect: 'manual'` and `'error'` can't be honored |
| Cookies | Stored and sent automatically | `credentials: 'omit'` can't be honored. A `Cookie` header we set is dropped |
| `Set-Cookie` | Hidden from the response headers | Same as a browser |
| Timeouts | No support | Use `AbortSignal.timeout()` |
| Reading while data arrives | Works for text and binary | Streaming is possible |
| Buffer while streaming | Always holds everything so far | Long streams use more and more memory |
| Async generators | Syntax error in the engine | Don't rely on `for await` over a response |

Not measured: HTTPS, Android, iOS, large downloads.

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

- `response.body.getReader()` and a streaming `TextDecoder`
- A small server-sent events reader, then move `examples/agent/server.js` onto it
- Keep that example's periodic reconnect, because of the growing buffer

### Later or never

- `WebSocket`: separate piece, through Qt's `QtWebSockets` module
- `FormData` and file uploads: when an app needs them
- `Request` objects, cache modes, `Response.clone()`: when a library needs them
- CORS: doesn't apply, Qt isn't a browser

## Where it goes

| File | Change |
| --- | --- |
| `src/net/abort.js`, `src/net/fetch.js` | New |
| `src/globals.js` | Export the new names, so the build injects them into Qt bundles only |
| `src/qt.js` | Also put `fetch` on the stand-in `globalThis`, for libraries that look there |
| `src/main.js` | Abort open requests in `stop()` |
| `build.mjs` | Turn on Svelte's `experimental.async`, if agreed below |

## Done when

- One set of tests passes against both our `fetch` and Node's: methods, bodies,
  headers, errors, abort before and during a request, timeout.
- A Qt test loads data from a local server, shows loading and error states, and
  refetches when state changes. A changed `id` cancels the old request.
- Unmounting during a request causes no error and no late update.
- An HTTPS request works on the Mac, the Galaxy S8 and the iPhone. A bad
  certificate is rejected.
- An app that never uses `fetch` doesn't grow by more than 1 KB.

## Open questions

1. **Relative URLs.** A browser resolves `/api/items` against the page. Qt has no
   page. *Suggested:* a base URL set once when the app starts; without one, a
   relative URL throws.
2. **`await` in markup.** It needs Svelte's experimental flag, which also marks
   `{#await}` as deprecated. *Suggested:* turn it on. It worked in Qt; the browser
   build hasn't been tried with it.
3. **Sign-in.** Cookies are shared by the whole app and can't be turned off per
   request. *Suggested:* recommend bearer tokens. Safe token storage on each OS is
   separate work.
