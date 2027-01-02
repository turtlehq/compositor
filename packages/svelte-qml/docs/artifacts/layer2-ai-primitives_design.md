---
version: 0.1
name: Layer-2 AI primitives
description: Trace, CodeBlock, Message, Bubble, MessageScroller for agent chat (Qt + web). TRL-38.
parent: TRL-36
refs:
  shadcn: https://www.shadcn-svelte.com/docs/ai-elements
  port: webcontainer-client src/lib/components/ui/message-scroller, chat-transcript, trace-line, chat-code-block
tokens: DESIGN.md + apps/compositor theme (--hl-* consumed via src/ui semantic tokens)
---

# Layer-2 AI primitives — TRL-38

## Overview

Port the **shadcn-svelte AI Elements base kit** into `packages/svelte-qml/src/ui` so `examples/agent` and future turtle-agent-on-svelte-qml share one transcript stack. Visual source of truth: existing `src/ui` (muted-foreground, border, card surfaces), not DaisyUI.

**Out of scope:** full pattern pages (Chat, Plan, Queue), Artifact (follow-on issue), TipTap Prose.

## Component families

| Family | Parts | Role |
| --- | --- | --- |
| **Trace** | `Root`, `Line`, `Icon`, `Title`, `Collapsible`, `CollapsibleTrigger`, `CollapsibleContent` | Reasoning + tool steps; status `running` \| `error` \| default |
| **CodeBlock** | `Root`, `Header`, `Content` | Tool stdout/stderr; `size` sm/default; copy action via `#platform.copyText` |
| **Message** | `Root`, `Content` | One turn wrapper; `align` start \| end |
| **Bubble** | `Root`, `Content` | User bubble; `variant` muted \| default |
| **MessageScroller** | `Provider`, `Root`, `Viewport`, `Content`, `Item`, `Button` | Scroll anchor on user turn; stick-to-bottom while streaming |

## Interaction matrix

| State | Input | Output |
| --- | --- | --- |
| Streaming reply | Assistant deltas | Scroller follows bottom if user at live edge |
| New user message | Send | `Item scrollAnchor` pins turn near top |
| Reasoning streaming | Part state | Trace line `running` + spinner icon |
| Tool done | output-available | Trace collapsible open; CodeBlock inside |
| Tool failed | output-error | Trace `error` tone; CodeBlock shows error text |
| Reduced motion | OS setting | No slide-in on messages (match agent example) |
| Qt | No `peer-*` / `::before` | Use explicit borders and `data-state` classes |

## Anatomy notes

- **Trace.Line:** row height ~32px; icon 16px; title `text-sm`; running uses `Spinner` or `icon loader` + spin.
- **CodeBlock:** `bg-muted` plate, mono `text-xs`, max-height scroll; header optional filename/lang.
- **Bubble (end):** `bg-muted` rounded-lg px-3 py-2; max width 85% of viewport.
- **MessageScroller.Button:** floating “scroll to latest” when not at edge.

## a11y

- `MessageScroller.Content` sets `aria-busy` while chat busy.
- Trace collapsibles: trigger is a `button`; content `id` wired via bits pattern.
- CodeBlock copy: `aria-label="Copy code"`.

## Design verification

| Check | Result |
| --- | --- |
| Tokens align with `src/ui` Card/Empty muted surfaces | Pass (semantic tailwind tokens only) |
| Qt parity constraints documented in matrix | Pass |
| Reference implementation named (webcontainer-client) | Pass |
| Conflicts with TRL-37 Prose/CodeBlock | None (tool code blocks ≠ document editor) |

## Full subagent trace spike

The spike extends the base `Trace` primitives into a subagent run view aligned
with turtle-agent `LaneRunEvent` and `LaneRunEnvelope`:

| Part | Inputs | Role |
| --- | --- | --- |
| `Trace.Status` | `status`, `label`, `showLabel` | One mark identity at every scale: colored icon, muted label |
| `Trace.Meta` | `durationMs`, `steps`, `tokens`, `diffstat`, `detail` | Tabular timing, steps, token counts, diffstat |
| `Trace.Output` | `text`, `stream` (`stdout`/`stderr`), `streaming`, `showCopy` | CodeBlock-backed run output; stderr gets the destructive border |
| `Trace.Failure` (alias `Trace.Error`) | `title`, `message`, `detail`, `code` | Destructive-tinted failure callout with optional code detail |
| `Trace.Approval` | `status` (`waiting`/`granted`/`declined`), `preview`, `onapprove`, `ondecline` | Approval gate with preview lines and Decline / Approve actions |
| `Trace.Cancelled` | `reason` (`cancel`/`timeout`/`step-budget`) | Cancellation card with copy from `cancellationInfo` |
| `Trace.Result` | `envelope` or fallback `status`/meta props | Goal, verify summary, changed files, outcome, error |
| `Trace.Tool` | `name`, `summary`, `status`, `input`, `output`, `open` | Collapsible tool call using Output for input/result |
| `Trace.Run` | `title`, `subtitle`, `status`, meta, `collapsible`, `open`, `showStatus` | Nested run card |
| `Trace.RunTree` | `events` + `initial` or `node`, `open`, `showStatus`, `showPendingApproval`, `onapprove`, `ondecline` | Recursive run tree folded with `foldTraceEvents` or built from a live node |
| `trace/session.js` | `sessionRunNodes(messages, { status, error })`, `activeRunIndex(...)` | Maps turtle-agent chat messages into run nodes and marks the live run |

Rules:

- Text stays `text-foreground` / `text-muted-foreground`; only status marks and
  callout tint borders/surfaces use the brand status colors.
- `foldTraceEvents` is pure and immutable, accepts every `LaneRunEvent` type
  (approval, worker stream/step/exit, verify stream/result, cancel, finish),
  and drops nothing unknown (`applyTraceEvent` returns the tree unchanged).
- Cancellation takes precedence over stale worker error state when
  `run-cancelled` arrives before `run-finished`.
- Dual-target demo: `packages/svelte-qml/examples/trace/` (`just trace`,
  `just trace-web`), Qt fixture `test/qml/TraceApp.svelte`, model tests
  `test/trace-model.test.mjs`.

### Live stream spike

The live path replaces full-array refolds with one incremental store and keeps
the transport neutral across Qt and the browser.

| Piece | File | Role |
| --- | --- | --- |
| Incremental store | `src/ui/trace/model.js` (`createTraceStore`) | Calls `applyTraceEvent` once per incoming event; `node`, `push`, `reset`, `subscribe` |
| Replay server | `examples/trace/server.js` | Serves recorded scenarios over SSE, CORS enabled; `POST /api/trace/runs`, `GET /api/trace/runs/:id/events`, approve/decline/cancel actions |
| Stream client | `examples/trace/transport.js` | Shared Qt and web client built on `fetch` plus `readEvents` from `src/net/events.js` |
| Demo controller | `examples/trace/playback.svelte.js` | Feeds streamed events into the store, drives actions, falls back to scripted playback if the server is down |
| Server selection | `examples/trace/config.js` | Qt `--server URL`, browser `?server=URL`, otherwise local replay server on port 4178 |

Findings:

| Check | Qt | Web |
| --- | --- | --- |
| Same `LaneRunEvent` stream renders approval, worker chunks, verify, result metadata | Pass (`test/trace-live.test.mjs`) | Pass (Playwright against `:4177` with `:4178` replay) |
| Approval POST from a live stream | Pass | Pass |
| Decline, cancel, verify failure, timeout envelopes | Pass | Pass |
| Scripted fallback when the server is unavailable | Pass (`test/trace-live.test.mjs`) | Pass |
| No console errors or Qt binding errors | Pass | Pass |
| No full refold per chunk | Pass (`createTraceStore` pushes one event at a time) | Pass |

Qt HTTP streaming with `Accept: text/event-stream` uses the existing worker
transport and does not block the UI thread, so both targets share the same
client and controller. The transport-neutral `LaneRunEvent` boundary holds;
recorded in ADR 0004 as Proposed.

## Deliverables

- This file: `packages/svelte-qml/docs/artifacts/layer2-ai-primitives_design.md`
- Mock: deferred; copy layout from webcontainer `chat-pane.svelte` during impl
- Trace spike demo: `packages/svelte-qml/examples/trace/`