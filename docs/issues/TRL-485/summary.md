# TRL-485: Phase 3: Today surface and turtle-brief integration

**Parent:** TRL-481 · **Priority:** medium · **Labels:** `turtleos-client`, `phase`, `brief`
**Decision:** [ADR-0023](../../adr/0023-embedded-runtime-desktop-first-turtleos-client.md) §5 · **Plan:** [§3.5, Phase 3](../../plans/horizon-turtleos-client.md)

## Goal

Bring the daily brief into Horizon as the Today lens/sidebar card, reusing `turtle-brief` as the generation engine.

## Scope

- Runtime integration: gather → rubric → LLM → store contract, prompt, and config stay in `turtle-brief`; make paths/notifier/viewer/LLM pluggable.
- LLM: configured CLI command adapter plus HTTP provider path (BYO key or local Ollama endpoint used by `CompanionSidebar`).
- Persist the same hub `Summary(kind: "daily-brief")` with `todosJson`/`todosDone`, plus the Markdown note (`~/library/briefs` or per-OS path) and `latest.json` cache on desktop.
- Schedule: in-app scheduler by default; optional native timer (launchd / Task Scheduler / systemd user timer); manual Regenerate.
- Today lens + sidebar card: section icons/tones like `TodayBriefView`, priority-ordered interactive to-dos whose check-offs write hub-synced `todosDone`, allowlisted link handling (`file://` only on desktop; web maps note links to hub-backed view), copy, regenerate. Native "Brief ready" notification. Read-aloud (TTS) deferred.

## Acceptance criteria

- [ ] `turtle-brief` runs via the embedded runtime on schedule and on demand (Regenerate); LLM supports configured CLI command and HTTP/Ollama provider
- [ ] Brief persists as hub `Summary(kind: "daily-brief")` with `todosJson`/`todosDone`, plus Markdown note and `latest.json` cache on desktop
- [ ] Today lens/sidebar renders brief sections and priority-ordered to-dos; check-offs persist `todosDone` to the hub
- [ ] Allowlisted links only (`file://` on desktop; web maps note links to a hub-backed view); non-allowlisted stay plain text
- [ ] Native "Brief ready" notification is sent when a scheduled brief completes

## Done when

A brief generates on schedule and on demand, appears in Today, check-offs persist to the hub, and agents can read it.

## Links

[[issue:TRL-485]] · [[issue:TRL-481]] · [[file:docs/adr/0023-embedded-runtime-desktop-first-turtleos-client.md]] · [[file:docs/plans/horizon-turtleos-client.md]]
