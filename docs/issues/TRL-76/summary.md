# TRL-76: turtle-agent lane runner v0 (headless, one turtleui issue)

**Parent:** TRL-74 · **Program:** TRL-73 · **Implements:** ADR 0054 Phase 1 (opencode variant), extends ADR 0043 patch worker policy
**Implementation location:** `~/repos/turtlehq/turtleos/packages/turtle-agent` (turtleos repo, on `main`, package files only)

## Goal

Run one small queued `turtleui` issue headless in an isolated Trellis lane through `turtle-agent`, with no terminal window and no hand-edited lane files. The run starts from an explicit approval, streams structured events, executes the repo verify profile in the lane worktree, and returns one structured unpromoted result envelope. Failing verify or failed/cancelled work returns a blocked/cancelled envelope with evidence instead of claiming success.

## Scope

1. Extend the patch worker repo policy to `turtleui` without dropping or changing existing `turtle-agent` or `turtleos` policy behavior.
2. Resolve the Trellis issue and bind the run to an isolated lane worktree (existing active lane for the issue or a new lane), then target that worktree as the worker cwd and env.
3. One headless CLI worker adapter (`opencode run`), behind a small `LaneWorkerAdapter` interface so another CLI can slot in later. Stream stdout/stderr and adapter events as structured run events while the worker runs.
4. One upfront approval gate using the same `confirmToolAction` contract as gated tools. Refusal or abort before approval spawns nothing and creates no lane.
5. Enforce wall-clock timeout, cancel (`AbortSignal`), and step budget. Kill the whole worker process group, not only the direct child.
6. After worker exit, run the requested verify profile inside the lane worktree and capture exit code, bounded output, and duration. Collect changed files, diffstat, and diff metadata.
7. Return a structured result envelope that is always unpromoted. The runner never commits, merges, or promotes.
8. Tests plus a hermetic fake-harness eval path (`pnpm eval:lane-runner --fake`) that verifies pass and verify-fail scenarios without a live model.

## Out of scope

- Chat and web UI progress rows or result cards (next wedge).
- Terminal emulator or PTY surface; xterm.js reuse is a later wedge.
- QML parity for any runner surface.
- Migrating turtle-agent to a shared AI kit.
- A generic cross-harness subagent contract or claude adapter.
- Automatic issue close, lane promotion, or lane cleanup.
- Staging or touching any unrelated turtleos dirty path (notably `packages/turtle-agent/scripts/qml-chat.sh`).

## Contract

### 1. Repo policy (`server/patchWorker.ts`, `src/lib/webmcp/builtinTools.ts`, `server/chat/gated.ts`)

- `PatchRepoId` becomes `'turtle-agent' | 'turtleos' | 'turtleui'`.
- `resolveDefaultRepoPolicies` adds `turtleui`:
  - `rootPath`: `env.TURTLEUI_REPO_ROOT?.trim() || path.join(os.homedir(), 'repos', 'turtlehq', 'turtleui')`.
  - `allowedPrefixes`: include `apps/`, `packages/`, `docs/`, `scripts/`, `justfile`, `package.json` (a lane change under any allowlisted path is accepted; paths outside are policy violations).
  - `allowedVerifyProfiles`: `['none', 'test', 'check']`.
  - `postPromoteHint`: mentions `pnpm check` and `bun run test` (or `just test`) for turtleui.
- `verifyCommandForProfile('turtleui', profile)`:
  - `test` -> `['bun', 'run', 'test']` run in the lane worktree.
  - `check` -> `['pnpm', 'check']` run in the lane worktree.
  - `none` -> `null`.
- Existing `turtle-agent` and `turtleos` policies, allowed prefixes, and verify commands stay intact.
- `spawn_patch_worker` tool schema enum accepts `turtleui`, and `server/chat/gated.ts` no longer coerces every repo to `turtleos | turtle-agent`. Existing gated preview behavior stays.

### 2. Issue and lane binding (`server/laneRunner.ts` or `server/lane/`)

Define small injectable seams so tests run without a real tracker or git:

- `TrellisIssue`: `{ id, title, description, status, labels, acceptanceCriteria: Array<{ description, command?: string }> }`.
- `TrellisLane`: `{ id, issueId: string | null, worktreePath: string }`.
- `LaneBinder` interface:
  - `getIssue(repoRoot, issueId)`: resolves via the `trellis` CLI (`trellis issue show <ID>` for description/criteria, `trellis issue list --json -p <repoRoot>` when useful). Fails with a clear error when the issue is missing or closed. A `backlog` or `queue` or `in_progress` issue is eligible.
  - `ensureLane(repoRoot, issueId, requestedLaneId?)`: if `requestedLaneId` is given, verify it is linked to the issue and has a worktree; else reuse an active lane already linked to `issue:<ID>` with a worktree when one exists; else create a lane with `trellis lane create --issue <ID> -p <repoRoot>` and ensure the worktree with `trellis lane worktree <laneId> -p <repoRoot>`. Returns lane id and absolute worktree path. Never edits the live checkout. Fails clearly if no worktree can be provisioned.
- Production implementation invokes the installed `trellis` binary without a shell (`execFile`), never string-interpolates issue ids, and never passes `--confirm`/promote flags.
- Worker env includes `TRELLIS_LANE_ID=<laneId>`. Worker cwd is the lane worktree path.

### 3. Request, events, and result envelope

`runLaneIssue(request, deps?)` (exported from `server/laneRunner.ts`) accepts:

```ts
{
  repo: PatchRepoId;                 // v0 dogfood target: 'turtleui'
  issueId: string;                   // e.g. 'TRL-3'
  goal?: string;                     // optional extra instruction appended to the issue prompt
  laneId?: string;                   // optional existing lane
  baseRef?: string;
  paths?: string[];                  // optional allowlisted target paths
  verifyScript?: PatchVerifyProfile; // default 'test'
  approval: (preview: string[]) => Promise<boolean> | boolean;
  signal?: AbortSignal;
  timeoutMs?: number;                // default bounded, e.g. 600_000
  maxSteps?: number;                 // default bounded, e.g. 40
  onEvent?: (event: LaneRunEvent) => void;
  worker?: LaneWorkerAdapter;        // default opencode adapter
  binder?: LaneBinder;               // default trellis CLI binder
}
```

`LaneRunEvent` union (names stable for the next chat wedge):

- `run-started`: `{ runId, repo, issueId, laneId, worktreePath, startedAt }`
- `approval-needed`: `{ preview: string[] }`
- `approval-declined`: `{ reason }`
- `worker-started`: `{ adapter, command, cwd }` (command string list, no secrets)
- `worker-output`: `{ stream: 'stdout' | 'stderr', text }` emitted as chunks arrive, not buffered until exit
- `worker-step`: `{ step: number }` counted toward `maxSteps`
- `worker-exit`: `{ exitCode, signal, durationMs, ok }`
- `verify-started`: `{ profile, command }`
- `verify-output`: `{ stream: 'stdout' | 'stderr', text }`
- `verify-result`: `{ result: PatchVerifyResult }`
- `run-cancelled`: `{ reason: 'cancel' | 'timeout' | 'step-budget' }`
- `run-finished`: `{ envelope: LaneRunEnvelope }`

`LaneRunEnvelope` fields:

- `version: 1`, `runId`, `repo`, `issueId`, `laneId: string | null`, `worktreePath: string | null`, `baseRef`, `goal`, `verifyProfile`
- `worker`: `null` or `{ adapter, command, exitCode, signal, ok, durationMs, steps, tokens: { input?, output?, total? } | null }`
- `changedFiles: string[]` and `diffstat: { filesChanged, insertions, deletions, files: Array<{ path, additions, deletions }> }`
- `diff`: `{ bytes, hash, truncated, text? }` (bounded, e.g. 256 KB cap like patchWorker)
- `verify`: `PatchVerifyResult[]` (0 or 1 result in v0; array keeps room for multi-command later)
- `elapsedMs`, `tokens: null | { input?, output?, total? }`
- `nextBaton: 'ready-for-review' | 'blocked' | 'rejected' | 'cancelled'`
- `reason: 'passed' | 'verify-failed' | 'worker-failed' | 'policy-violation' | 'timeout' | 'step-budget' | 'cancelled' | 'approval-declined' | 'bind-failed'`
- `error: string | null`
- `promoted: false` (literal type)
- `manualCommands: { inspect, diff, promote, drop }` with the lane worktree path and branch when known

Rules:

- `nextBaton === 'ready-for-review'` requires: worker exited 0, request approved, no policy violations, and every verify result ok (or `verifyScript === 'none'`). Reason `passed`.
- Verify failure yields `nextBaton: 'blocked'`, `reason: 'verify-failed'`, with the verify result and diffstat preserved.
- Worker nonzero exit yields `blocked` + `worker-failed`.
- Timeout, step budget overflow, or cancellation yields `blocked` (timeout/step-budget) or `cancelled` (cancel) with the last available evidence. Never `ready-for-review`.
- Policy violations (path outside allowlist, diff cap exceeded) yield `blocked` + `policy-violation` and skip verify in favor of reporting violations, matching patch worker behavior.
- Approval declined or aborted before approval yields `rejected` + `approval-declined`, and no lane creation, worktree provisioning, or worker spawn happens.
- Bind failure yields `rejected` + `bind-failed` with error text, no worker spawn.
- The runner never runs `git commit`, `git merge`, `trellis lane promote`, or `trellis issue close`. The worktree HEAD stays at the base commit after a run.

### 4. Approval gate

- Exactly one approval step, up front, after issue resolution and before lane provisioning or worker spawn.
- Preview lines mirror patch worker preview style: repo, issue id/title, base ref, lane id when known, target paths or `(repo allowlist)`, verify profile and command, timeout/step budget, and goal. Build it from resolved values, not raw model text.
- Adapter reuses the `confirmToolAction` approval semantics from `server/chat/gated.ts`: anything other than an explicit approve, or an aborted signal, refuses. The runner accepts a headless approval callback; the CLI maps `--approve` to it. The callback is the integration point the later chat wedge wires to `GateContext.ask`.

### 5. Headless worker adapter (`opencode` first)

- Interface: `LaneWorkerAdapter { id; run(input: { prompt, cwd, env, maxSteps, signal, onEvent }, hooks): Promise<{ exitCode, signal }> }`.
- Production adapter `opencode` spawns `opencode run --format json ...` with the issue prompt passed as an argument without a shell (or via stdin if argument length requires), cwd = lane worktree, env = process.env plus `TRELLIS_LANE_ID`. It parses JSON lines as they arrive: text/output lines become `worker-output` events, CLI step/tool markers increment `worker-step`, token stats populate `worker.tokens` when present (else null). Unknown event shapes do not crash the run.
- Spawn detached on POSIX so the child is a process group leader. On cancel, timeout, or step-budget overflow, send SIGTERM to the whole group (`-pid`), then SIGKILL the group after a short grace (e.g. 5 s). Wait for exit before resolving so no orphan keeps running.
- A fake adapter is available for tests and the eval script. It never calls a real model.

### 6. Verify and diff capture

- Verify runs only after a clean approved worker exit and only inside the lane worktree, using the policy's verify command for the requested profile and env with `TRELLIS_LANE_ID`.
- Capture verify `exitCode`, `ok`, `output` (bounded, e.g. 32k chars with truncation noted), `durationMs`.
- Compute changed files, diffstat, and bounded diff from `git -C <worktree> diff` plus untracked files in the lane worktree. Do not pollute the live checkout.
- Prompt sent to the worker includes issue id, title, description, all acceptance criteria (including prose criteria), `docs/issues/<ID>/summary.md` when present, the lane id and worktree path, and instructions to edit only inside the worktree, not commit or promote, and leave the result for review.

## Lifecycle

```mermaid
stateDiagram-v2
    [*] --> Binding: runLaneIssue(request)
    Binding --> Rejected: issue/lane bind failed
    Binding --> Approval: issue + lane resolved
    Approval --> Rejected: declined or aborted
    Approval --> Running: approved
    Running --> Cancelled: cancel / timeout / step-budget
    Running --> PolicyCheck: worker exited
    PolicyCheck --> Blocked: policy violations
    PolicyCheck --> Verifying: clean exit + changes
    PolicyCheck --> Blocked: worker nonzero exit
    Verifying --> ReadyForReview: verify ok
    Verifying --> Blocked: verify failed
    ReadyForReview --> [*]: unpromoted envelope
    Blocked --> [*]: unpromoted envelope
    Cancelled --> [*]: unpromoted envelope
    Rejected --> [*]: no lane or worker
```

Source: [lane-run-lifecycle.mmd](visuals/lane-run-lifecycle.mmd)

## Acceptance criteria

- [ ] Lane runner contract tests pass (`test:cd ../turtleos/packages/turtle-agent && pnpm exec vitest run server/laneRunner.test.ts`).
- [ ] Patch worker policy tests pass for turtleui alongside existing repos (`test:cd ../turtleos/packages/turtle-agent && pnpm exec vitest run server/patchWorker.test.ts`).
- [ ] Fake-harness eval passes without a live model (`test:cd ../turtleos/packages/turtle-agent && bun run server/evals/laneRunner.ts --fake`).
- [ ] Approval is requested once up front; declining or aborting spawns no worker process and creates or modifies no lane.
- [ ] Every envelope has `promoted: false`; worktree HEAD equals base commit after a run.
- [ ] Worker failure, timeout, cancel, step-budget overflow, or failing verify yields blocked/cancelled with evidence, never ready-for-review.

## Implementation notes (Executor)

Files to add or touch in `~/repos/turtlehq/turtleos/packages/turtle-agent`:

- `server/patchWorker.ts` + `server/patchWorker.test.ts`: add `turtleui` policy, verify commands, input validation.
- `src/lib/webmcp/builtinTools.ts` + `server/chat/gated.ts`: accept `turtleui` in `spawn_patch_worker` schema/handler.
- `server/laneRunner.ts` (new) + `server/laneRunner.test.ts` (new): run orchestration, events, envelope, approval, budgets, process-group kill, diff/verify.
- `server/lane/opencode.ts` or `server/workers/opencode.ts` (new): headless adapter; trellis CLI binder may live here or in `server/lane/trellis.ts`.
- `server/laneRunnerCli.ts` (new): `bun run server/laneRunnerCli.ts --repo turtleui --issue TRL-3 --verify test --approve [--json]`; without `--approve` emit approval preview and a rejected envelope, exit nonzero. `--json` prints JSONL events plus final envelope.
- `server/evals/laneRunner.ts` (new): fake-harness eval path. `package.json` adds `"eval:lane-runner": "bun run server/evals/laneRunner.ts"`. `--fake` uses temp git repos, a fake worker adapter, and a fake binder (no live model, no real tracker mutation). It asserts: pass scenario yields ready-for-review with diffstat and verify evidence and unchanged HEAD; verify-fail scenario yields blocked + verify-failed; approval decline yields rejected with no worker spawn; timeout/cancel kills a child process group. Exits 0 only when all assertions pass and prints the envelopes as JSON.
- Optional docs: short note in `packages/turtle-agent` docs describing the CLI and eval, only if the package already has a docs entry point.

**AC attach note (TRL-68 precedent):** the graph currently carries only the existing patchWorker test command plus prose criteria so the spec check can be green at handoff. Executor must attach the two implementation test commands from `## Acceptance criteria` to TRL-76 (`trellis issue ac TRL-76 "<desc>" --test "<cmd>"`) before handing off to review.

**Trap:** `trellis issue check` runs commands from the `turtleui` repo root, so cross-repo test AC use `cd ../turtleos/packages/turtle-agent`. Run targeted vitest files with `pnpm exec vitest run <file>`; `pnpm test -- <file>` runs the whole suite and picks up unrelated failures. Do not hardcode absolute home paths in tests or scripts. The turtleos checkout has unrelated dirty files including `packages/turtle-agent/scripts/qml-chat.sh`; stage only files owned by this issue.

**No new ADR needed:** this spec implements ADR 0054 Phase 1 (with the opencode adapter) and extends the existing ADR 0043 patch worker policy. If implementation diverges from ADR 0054's lane/permission posture, stop and report rather than writing a new ADR.
