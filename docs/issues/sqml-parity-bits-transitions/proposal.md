# Proposal: bits-ui transitions / mount contract

**Graph:** TRL-126 (spike) → impl child of TRL-125  
**Parent:** [sqml-parity-bits-api-epic.md](../sqml-parity-bits-api-epic.md)  
**Refs:** [bits-ui transitions](https://www.bits-ui.com/docs/transitions), [styling — starting/ending](https://www.bits-ui.com/docs/styling)

## Problem

| Gap | Impact |
| --- | --- |
| Dialog `Portal` uses `{#if open}` instant unmount | No exit animation on web or QML |
| No `forceMount` / `child({ props, open })` on Content | Cannot use bits-ui + shadcn transition recipes |
| `Presence` is fixed `exitMs` timer | Not tied to CSS `transition` end or `data-ending-style` |
| Toast uses timer + `data-[state=closed]:opacity-0` | Partial; not generalized |

## Spike goal (TRL-126, timebox ~1 session)

Answer three questions with **one** vertical slice (`Dialog.Content` only):

1. **CSS path (dual target):** Can we set `data-ending-style` on close, keep node mounted until `tw.js` / web CSS finishes opacity+scale, then unmount?
2. **API path:** Does `forceMount` + `child({ props, open })` compile and mount on **both** `renderer.js` and `renderer-web.js`?
3. **Svelte `transition:` path (web only?):** With `forceMount`, does `transition:fly` on a delegated `div` work under custom renderer, or do we document “CSS-only on QML, Svelte transitions web-only”?

## Spike non-goals

- Popover `wrapperProps` (follow spike if Dialog succeeds)
- `tailwindcss-animate` full parity
- Anime.js / Motion engine

## Success → impl slice

- `Presence` or replacement listens for **exit duration** from tokens OR transition-end hook on web
- `Dialog.Portal` / `Content` match bits-ui mount semantics
- `test:dialog-presence-exit` + `manual:dialog-exit-web-qml`
- Bits tab dialog shows visible open/close motion on both targets

## Plan

See [`docs/plans/bits-ui-transitions-spike.md`](../../plans/bits-ui-transitions-spike.md).