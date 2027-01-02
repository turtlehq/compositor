# ADR 0004: Transport-neutral LaneRunEvent streaming boundary

**Status:** Proposed  
**Date:** 2027-01-01  
**Related:** [0001](0001-layered-architecture-and-primitive-contract.md), [0003](0003-dual-target-surface-layout.md), `docs/artifacts/layer2-ai-primitives_design.md`, TRL-41

## Context

The subagent trace demo first folded a static array of `LaneRunEvent`s with
`foldTraceEvents`. A live run arrives incrementally over a stream, so folding
the full array on every chunk would repeat work and grows with run length. The
transport also differs by target unless the same fetch and SSE path works in
both Qt and the browser.

The spike wire format was an open question: can one `LaneRunEvent` boundary
feed the existing trace component tree on Qt and web without target-specific
UI code?

## Decision

1. **Incremental state belongs in the model.** `createTraceStore(initial)` in
   `src/ui/trace/model.js` keeps one run tree and applies each event with
   `applyTraceEvent` once. It exposes `node`, `push`, `reset`, and `subscribe`.
   Reactive demos own their `$state` around the store.

2. **Streaming uses `fetch` plus `readEvents` on both targets.** The demo client
   in `examples/trace/transport.js` is shared by Qt and the browser. It requests
   SSE with `Accept: text/event-stream` and feeds parsed `LaneRunEvent` objects
   into the store. Qt uses the existing streaming fetch worker; it does not
   block the UI thread.

3. **The server is a replay fixture, not the production protocol.**
   `examples/trace/server.js` streams recorded scenarios over SSE and accepts
   approve, decline, and cancel actions over JSON POSTs. A real turtle-agent
   lane can replace it behind the same endpoints later.

4. **Fallback is a transport concern.** If the replay server is unreachable,
   the demo controller switches to scripted playback with the same component
   tree. The model and components do not know which source produced the events.

5. **`RunTree` takes either side of the boundary.** A caller passes `events` and
   `initial` for a static trace, or a live `node` from a store. Passing `node`
   avoids refolding.

## Alternatives

- **Refold the event array on every chunk:** rejected; work grows with stream
  length and the existing fold already returns a new tree each time.
- **Qt-specific polling or queue transport:** rejected; the spike proved the
  existing streaming fetch and `readEvents` parser work on both targets.
- **Server owns all UI state transitions:** rejected; the model remains pure and
  testable, while the server only records events and answers actions.
- **Add reconnect and backfill semantics now:** deferred; `Last-Event-ID` replay
  exists in the replay fixture, but production reconnect and offline queues are
  out of scope for this spike.

## Consequences

- One stream client, one store, and one component tree serve Qt and web.
- Tests cover model folding, incremental store behavior, replay server actions,
  Qt live and fallback runs, and browser streaming.
- The replay server stays small and disposable; it does not define production
  authentication, multi-run retention, or durable event storage.
- A future real lane transport should implement the same `LaneRunEvent` stream
  and action calls, then retire the replay fixture from the demo recipe.
