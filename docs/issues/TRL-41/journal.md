# TRL-41 journal

## 2027-01-01 — executor · impl

Migrated `examples/agent` to shared kit: `MessageScroller` transcript, `Message`/`Bubble` user turns, `Trace` in `Thought`/`Tools`, `ReplyBody` splits fenced code to `CodeBlock` + `Markdown`.

**Trap:** Keep `Thought.svelte` / `Tools.svelte` filenames but implement with `Trace.*` so `App.svelte` block assembly stays stable.

**Trap:** Agent history QML timing ratchet (`long chat opened quickly`) needed slack after `MessageScroller` mount; do not tighten below 4s without profiling under full `pnpm check`.

**Look at:** `packages/svelte-qml/examples/agent/ReplyBody.svelte`, `reply-body.js`, `test/agent-reply-body.test.mjs`, `test/qml/tst_agent_history.qml`
## 2027-01-01 — strategist · ship

Reviewer PASS recorded as **TRL-70**; closed **TRL-41** under TRL-36. Wedge committed on `main` at `8093c33f`. Advisory follow-ups (unused `follow.js`, long-chat timing ratchet, fence language edge) not blocking.
