# TRL-41: Agent example on shared AI kit

**Parent:** TRL-36 · **Blocked by:** TRL-38 (kit landed locally)

## Scope

Migrate `packages/svelte-qml/examples/agent/` to consume layer-2 primitives from `src/ui/` without changing chat protocol or transports.

## Component mapping

| UI surface | Before | After |
| --- | --- | --- |
| Transcript scroll + stick-to-end | `scroll` + `follow.js` | `MessageScroller.*` (`autoScroll`) |
| User turn | ad-hoc muted box | `Message` + `Bubble` |
| Reasoning | `Thought.svelte` (bespoke) | `Thought.svelte` → `Trace.*` |
| Tool runs | `Tools.svelte` (bespoke) | `Tools.svelte` → `Trace.*` lines |
| Reply body | `ReplyBody` → `Markdown` + fenced `CodeBlock` | `Markdown` / code parts | `Markdown` + `CodeBlock` |
| Composer / sidebar / approval | `PromptInput`, `ChatSidebar`, `Approval` | unchanged (TRL-41 v1) |

## turtle-agent parity checklist (UIMessage parts)

| Part type | examples/agent | turtle-agent `chat/*` | Kit |
| --- | --- | --- | --- |
| `text` | `Markdown` | render markdown | `Markdown` |
| `reasoning` | `Trace` collapsible | thought / reasoning stream | `Trace` |
| `tool-call` + `tool-result` | `Trace` rows (via `Tools`) | tool cards | `Trace` (CodeBlock TBD for fenced output) |
| `tool-approval` / question | `Approval` | HITL flows | bespoke until shared primitive |
| Code fences in text | `ReplyBody` → `CodeBlock` | same | `CodeBlock` |

## Transports (must not regress)

- Scripted: `scripted.js` + `story.js` (no `--pair`)
- Live: `server.js` + `--pair` / `--port`

## Verification

- `node --test test/agent-reply-body.test.mjs`
- `node --test test/agent-history.test.mjs`
- `node --test test/agent-stop.test.mjs`
- `node --test test/ui-ai.test.mjs` (kit fixtures)