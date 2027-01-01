# TRL-66 journal

## 2026-05-01 — executor · impl

Refactored `CompanionSidebar` to example-agent kit: `MessageScroller` transcript, `Message`/`Bubble` user turns, `ReplyBody`/`Thought`/`Tools` from `packages/svelte-qml/examples/agent/`, and `AgentPromptComposer` (PromptInput UX + `MentionInput` mentions). Kept `createAgentSession`, connect bar, approval card, slash quick chips.

`canSend` includes `disconnected` so local `/desk` works offline. Composer `onsend(text)` accepts Enter payload from `MentionInput` even when bind lags.

E2e: `keyboard.type` for slash command + `chat-scroller` content asserts (kit `objectName` on `Message` roots is not yet in web `data-name` tree for nested bubbles).

## 2026-05-01 — reviewer · PASS (TRL-67)

Spec compliance: session/connect/approval/mentions retained; kit parity per summary. `trellis issue check TRL-66` 4/4. Closed TRL-66 + TRL-67.

## 2026-05-01 — strategist · route

Ship baton: commit TRL-66 paths (`CompanionSidebar`, `components/agent/`, `e2e` agent asserts, `docs/issues/TRL-66/`) then TRL-53 slice separately; `trellis issue close TRL-53 --confirm`. Resume active **TRL-22** after ship.