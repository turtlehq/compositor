# Ollama tool batches lost tool replies and cancel did not stop the loop

## Symptom

- A model reply with several `tool_calls` left later calls without a matching `role: 'tool'` message when one call was gated for approval, so the next Ollama request could reject the history.
- Cancelling the in-shell agent pane while a request or approval card was pending still let the turn continue or mutate the stage.
- A model that kept calling tools looped forever with no step cap.

## Root cause

- `runTurn` returned immediately after emitting the first approval questionnaire, skipping the remaining calls in the batch.
- `cancel()` only cleared the pending approval reference and emitted `ready`; it did not abort the in-flight request, and the awaiting loop could still run a tool afterwards.
- `runTurn` recursed through `needsFollowUp` with no counter.

## Fix

- `apps/compositor/src/model/agent-client.svelte.js`: every call in a batch now gets a tool message (approved, denied, cancelled, or failed); gated calls queue one card at a time; `OLLAMA_MAX_STEPS` caps the loop with a wrap-up notice; each turn owns an `AbortController` and a cancelled flag checked before every tool run.
- `packages/svelte-qml/src/platform.js`, `platform-web.js`: `httpRequest` honors `opts.signal` for XHR and fetch, with timeout and external abort combined.

## Verification

- `node --test packages/svelte-qml/test/horizon-agent-client.test.mjs` (batch replies, step cap, inflight and pending-approval cancel).
- `just verify-static --with-build`, `just test-compositor-web --grep "in-shell agent pane"`, QML `horizon-check` stage subset.

## Lesson

A tool-calling loop must maintain history invariants on every exit path: one assistant `tool_calls` message needs one tool message per call, including denials and cancellation. Cancel should abort the transport and gate the mutation, not just update status UI.
