# TRL-485 journal

## 2027-01-02 — scoping · phase

Opened as Phase 3 of epic TRL-481 (medium priority, backlog, unassigned). Scope: reuse `turtle-brief` generation contract, make LLM/paths/notifier pluggable, persist hub `Summary(kind: "daily-brief")` + Markdown note + `latest.json`, in-app scheduler + optional native timer, Today lens/sidebar with hub-synced to-dos and allowlisted links.

**Look at:** TRL-481, `docs/plans/horizon-turtleos-client.md` §3.5 and open questions 3/8/9, `turtleos/packages/turtle-brief`, `apps/compositor` CompanionSidebar Ollama path.

**Trap:** keep the `turtle-brief` output shape and prompt contract; don't fork brief logic into `ui`. On a fresh machine there is no data yet — the sparse brief should point to connecting sources rather than look broken. Non-allowlisted links stay plain text.

**Teach:** `todosDone` in the hub is the shared contract so agents and other devices see check-offs.
