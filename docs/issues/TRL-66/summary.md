# TRL-66 — Compositor agent sidebar: example kit layout

**Parent:** TRL-41 · **Design reference:** `packages/svelte-qml/examples/agent/App.svelte`

## Goal

Make `apps/compositor/src/components/CompanionSidebar.svelte` use the **same transcript/composer kit** as the example agent, without forking transports or embedding the standalone example app.

## Keep (compositor-specific)

- `createAgentSession` from `agent-client.svelte.js` (Ollama, turtle-agent server, StageCommands tools, turn log, revision-gated apply).
- `AgentApprovalCard` for gated tool preview (wire alongside or instead of example `Approval.svelte` where equivalent).
- Right-sidebar chrome (`SidebarHeader`, agent lens width, connect bar, slash quick actions).
- `stageBus` mention resolve in composer (`entity.resolve`).

## Replace (UI parity with example)

| Area | Target primitives / modules |
| --- | --- |
| Transcript scroll | `MessageScroller.*` with `autoScroll` |
| User turns | `Message` + `Bubble` |
| Assistant text | `ReplyBody` (markdown + `CodeBlock`) |
| Reasoning | `Thought.svelte` from example (or `Trace` kit) |
| Tool runs | `Tools.svelte` from example (or shared extract under `examples/agent/`) |
| Composer | `PromptInput.svelte` (cancel while busy, hints by status) |
| `blocks()` | Port example `blocks()` incl. `reasoning` type (not only `groupBlocks` text/tools) |

## Non-goals

- Full-screen `Sidebar.Provider` + `ChatSidebar` history rail in v1 (optional follow-on: left `agent-history` when agent lens active).
- Replacing `createAgentSession` with example `Chat` class.
- turtle-agent QML app import.

## Files

- `apps/compositor/src/components/CompanionSidebar.svelte` (primary)
- Optional extract: `apps/compositor/src/components/agent/` re-exporting example `Thought.svelte`, `Tools.svelte`, `ReplyBody.svelte`, `PromptInput.svelte` **or** move shared copies to `@turtle/svelte-qml` only if synthesist ratchet agrees (prefer import from `examples/agent` paths only in compositor if allowed; else duplicate-minimal until promoted).

## Acceptance criteria

- [ ] `pnpm check`
- [ ] `just verify-static`
- [ ] `node --test packages/svelte-qml/test/agent-reply-body.test.mjs` (no regressions)
- [ ] `cd packages/svelte-qml && pnpm exec playwright test --config=playwright.horizon.config.js e2e/horizon-web.spec.ts --grep agent` (extend spec if missing: agent panel renders `MessageScroller` / `chat-scroller` or `agent-messages` with kit `objectName`s)
- [ ] Qt: existing agent lens smokes still pass (`tst_horizon_stage.qml` agent sections)

[[issue:TRL-66]]