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

## Deliverables

- This file: `packages/svelte-qml/docs/artifacts/layer2-ai-primitives_design.md`
- Mock: deferred; copy layout from webcontainer `chat-pane.svelte` during impl