# TRL-86 journal

## 2027-01-01 - strategist · proposal

Parity analysis answered the question "are we ready to carry over most of turtle-agent?" with a split verdict: the chat loop and shared kit primitives carry over and already speak turtle-agent's `/api/chats` HTTP+SSE contract, while history wiring, composer richness, questionnaires, and secondary pages do not.

Opened the program epic TRL-85 (Compositor agent parity with turtle-agent, in-shell) and this first proposal TRL-86: wire real chat history into the Compositor agent surface. `agent-client.svelte.js` already exposes chat list/open/create/remove and emits `chats`/`activeId` events from `/api/chats`; `packages/svelte-qml/examples/agent/ChatSidebar.svelte` already renders day-grouped searchable history with tests. The live gap is that `PrimarySidebar`'s `agent-history` renders hardcoded `AGENT_CONVERSATIONS` and `CompanionSidebar` has no history, new, search, or delete controls. TRL-66 deferred the history rail explicitly.

Sequence recorded on TRL-85: history rail (TRL-86), composer richness, interactive parts (questionnaire and reply actions), then secondary pages (Traces, Evals, Graph, MCP, Settings). Server stays turtle-agent as the record; compositor consumes it.

**Look at:** TRL-85 (program), TRL-86 (proposal), `apps/compositor/src/model/agent-client.svelte.js`, `packages/svelte-qml/examples/agent/ChatSidebar.svelte`, `apps/compositor/src/components/PrimarySidebar.svelte`, `apps/compositor/src/components/CompanionSidebar.svelte`.

**Trap:** the working tree carries unrelated uncommitted changes (grouping/flattened-tab work, settings dialog, turtle-agent `scripts/qml-chat.sh`); design and implementation must not stage or touch those paths. `Stage.svelte` LOC budget is tight (`3707/3730` on the committed tree), so new agent UI belongs under `apps/compositor/src/components/agent`.

**Teach:** the history gap is wiring, not transport. The client methods and kit sidebar already exist and are tested; the wedge is placement, states, and wiring in both Qt and web targets.

## 2027-01-01 - strategist · proposal addendum

Human direction: webcontainer-client is the closer visual match for the goal look. Recorded on TRL-86 as the primary visual reference for Designer, adapted to Horizon tokens and the compositor shell: `~/turtle/os/webcontainer-client/src/lib/components/agent-rail.svelte`, `agent-pane.svelte`, `chat-pane.svelte`, `chat-transcript.svelte`, `design-sidebar.svelte`, `chat-message.svelte`, `chat-code-block.svelte`, `chat-markdown.svelte`, plus `docs/artifacts/dashboard_sidebar_design.md` and `docs/artifacts/mobile_workspace_shell_design.md`.

**Look at:** TRL-86 description (Visual reference), `~/turtle/os/webcontainer-client/src/lib/components/agent-rail.svelte`, `agent-pane.svelte`, `chat-pane.svelte`, `design-sidebar.svelte`.

**Trap:** `bun run agent:smoke` currently fails in `Pickers::test_combobox` (`tst_pickers.qml` line 28) under the parallel unit suite; the same test passes standalone three times and in a clean HEAD worktree, and no UI files were edited in this pass. Treat it as an unowned timing flake until reproduced cleanly.

## 2027-01-01 - strategist · handoff refresh

Updated the Designer handoff message TRL-87 so its body carries the webcontainer-client visual reference alongside TRL-86's description. No source edits in this pass; graph and issue docs only.

**Look at:** TRL-87 (updated HANDOFF body), TRL-86 description (Visual reference), `docs/artifacts/` (Designer deliverable still pending), `~/turtle/os/webcontainer-client/src/lib/components/agent-rail.svelte`, `agent-pane.svelte`, `chat-pane.svelte`, `design-sidebar.svelte`.

**Teach:** Designer receives the visual direction on both the proposal issue and the baton message, so the Studio pass can start from webcontainer-client's layout and chrome density without hunting through the thread.
