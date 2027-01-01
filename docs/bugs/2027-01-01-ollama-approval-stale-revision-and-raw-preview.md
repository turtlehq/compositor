# Ollama approvals ran on stale stage state and showed raw arguments

## Symptom

- The agent approval card showed a JSON blob for the tool arguments, so a user could not tell what "Preset coding" would do.
- If the stage changed while the card was open, approving the call applied the recipe to the newer state with no conflict check.
- Every gated call prompted again, even when the user wanted one turn to run unattended.

## Root cause

- `createOllamaTransport` built the description from `JSON.stringify(args)` and never ran the command's `dryRun` path.
- `stageBus.runCommand` was called without `expectedRevision`, even though StageCommands already enforces it for mutating commands.
- There was no turn-scoped allow flag; the transport only knew `approve` and `deny`.

## Fix

- `apps/compositor/src/model/agent-client.svelte.js`: gated tools are previewed with `dryRun` before prompting; validation failures return to the model without a card; the card description is a human summary; the preview's stage revision is captured and passed as `expectedRevision` on apply; `Allow all this turn` sets a flag on the turn object only and resets on the next `send`.
- `apps/compositor/src/components/AgentApprovalCard.svelte`: approval cards can carry an extra choice below the Approve/Deny row.

## Verification

- `node --test packages/svelte-qml/test/horizon-agent-client.test.mjs` (dryRun preview, stale revision conflict, allow-all scope and reset, validation failure bypass).
- `just verify-static --with-build`, `just test-compositor-web --grep "in-shell agent pane"`.

## Lesson

Preview and apply should share the same validation path; pass the revision captured at preview time into the mutation so a stale card fails as a conflict instead of clobbering newer stage state. Derive the actionable card text from the dryRun result, not raw tool JSON.
