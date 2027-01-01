# TRL-74 journal

## 2027-01-01 — strategist · proposal

Human chose turtle-agent dogfooding: make it good at running isolated Trellis lanes before building a generic cross-harness subagent contract. Opened TRL-73 as the program epic and TRL-74 as the headless lane runner v0 proposal, scoped to the turtle-agent package in turtleos and excluding chat UI, terminal surface, QML parity, and promotion. Handed off to architect with TRL-75.

**Trap:** The turtleui tracker holds cross-repo turtle-agent work (TRL-57 precedent), but the turtleos checkout has unrelated dirty files including `packages/turtle-agent/scripts/qml-chat.sh`; a worker must stay inside the package files it owns and never stage other paths.
**Look at:** TRL-73 (program), TRL-74 (proposal scope), `~/repos/turtlehq/turtleos/packages/turtle-agent/server/patchWorker.ts`

## 2027-01-01 — architect · spec

Wrote TRL-76 as the implementation spec for this proposal: turtleui policy on the patch worker, issue plus lane binding through injectable Trellis seams, opencode-first headless adapter via `LaneWorkerAdapter`, one upfront approval callback, timeout/cancel/step-budget process-group kill, verify and diff capture, and an always-unpromoted `LaneRunEnvelope`. Machine AC: targeted vitest files plus `pnpm eval:lane-runner --fake`.

**Look at:** `docs/issues/TRL-76/summary.md`, `docs/issues/TRL-76/visuals/lane-run-lifecycle.mmd`.

**No new ADR needed:** implements ADR 0054 Phase 1 (opencode variant) and extends ADR 0043 patch worker policy.

**Trap:** turtleos has unrelated dirty paths including `packages/turtle-agent/scripts/qml-chat.sh`; executor stages only package files this issue owns.
