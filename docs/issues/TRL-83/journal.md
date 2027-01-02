# TRL-83 journal

## 2027-01-01 - designer · design

Artifacts (turtleos, committed on `main` at `1ff4508c`):

- [chat-lane-run-visibility_design.md](../../../turtleos/docs/artifacts/chat-lane-run-visibility_design.md)
- [chat-lane-run-visibility_mockup.html](../../../turtleos/docs/artifacts/chat-lane-run-visibility_mockup.html)

Designed the minimal chat visibility wedge against the fixed `LaneRunEvent` and `LaneRunEnvelope` shapes in `packages/turtle-agent/server/laneRunner.ts`. The design reuses the existing write-gate `QuestionnaireCard` (pressed choices, default Deny, Previous/Cancel/Submit footer, freehand answer counts as declined), renders one inline `LaneRunCard` keyed by `runId`, and keeps worker and verify output behind Activity disclosures.

Decisions:

- Timeout and step-budget finish as `blocked` (not `cancelled`); only user cancel maps to `Cancelled`.
- Badge labels and diffstat numerals use `{colors.text}` on tone tints because raw tone colors fail WCAG AA at caption size in both themes.
- Error rows render `envelope.error` verbatim only for blocked reasons and bind-failed; role `alert` applies only there.
- Verify output has one home in Activity; result rows stay summaries. Commands are copy-only on every finished card with a lane.
- Elapsed mirrors `startedAt` and `elapsedMs`, including the approval wait. Unpromoted notice lands on every finished card.
- Per-run cancel needs a server-side `AbortController` registry keyed by `runId`; the current turn-level `GateContext.signal` is not the transport.

**Design verification:** refs read `laneRunner.ts`, `server/chat/gated.ts`, `writeGate.ts`, `QuestionnaireCard.svelte`, `app.css`, `docs/design/tokens.css`, sibling `chat-shell-inset-stage` artifact. Interaction matrix 19 rows, 0 empty cells. Token parity 36 tokens, 0 mismatches. `npx @google/design.md lint` exit 0 with 0 errors. Design critic 2 rounds: round 1 REJECT (2 blockers, 7 majors) all resolved; round 2 REJECT (0 blockers, 1 major diffstat contrast) plus minors resolved after the round. 0 blockers remaining.

**Open for Architect:** per-run cancel contract, chat part shape (persisted vs ephemeral keyed by `runId`), exact gated lane-run tool name, elapsed origin including approval wait, QML parity for `qml/Chat.qml`, clipboard failure copy behavior.

**Teach:** the runner owns the terminal state; the card must map `nextBaton` and `reason` literally instead of inferring from events. `run-cancelled` is emitted for timeout and step-budget too, so `nextBaton` is the source of truth for the badge.
