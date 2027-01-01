# TRL-76 journal

## 2027-01-01 — architect · spec

Turned TRL-74 into an implementation contract for the headless lane runner v0. Chose an opencode-first `LaneWorkerAdapter`, injectable Trellis binder, one upfront approval callback reusing `confirmToolAction` semantics, process-group termination on cancel/timeout/step budget, verify in the lane worktree, and a literal `promoted: false` envelope. Machine AC split into targeted vitest files plus a hermetic `pnpm eval:lane-runner --fake` command run from the turtleui repo root.

**Look at:** `server/patchWorker.ts` (policy and diff/verify capture to reuse), `server/chat/gated.ts` (approval contract), `docs/issues/TRL-76/summary.md`.

**Trap:** turtleos has unrelated dirty files including `packages/turtle-agent/scripts/qml-chat.sh`; implementation stages only package files this issue owns. `trellis issue check` runs from the turtleui root, so the cross-repo AC commands use `cd ../turtleos/packages/turtle-agent`.

**Teach:** keep the runner seam-driven (`worker`, `binder`, `approval`, `now`) so tests and the fake eval never touch a live model or the real tracker, and so the chat visibility wedge can subscribe to the same `LaneRunEvent` stream later.

**AC attach note (TRL-68 precedent):** graph AC at spec handoff carry the existing patchWorker test command plus prose criteria so `trellis issue check TRL-76` is green on static AC. Executor attaches the laneRunner test and fake-eval commands from `summary.md` before review.
