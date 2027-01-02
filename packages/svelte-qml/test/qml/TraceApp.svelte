<script>
  import { Trace, Button } from '../../src/ui/index.js'
  import { activeRunIndex, sessionRunNodes } from '../../src/ui/trace/session.js'

  const initial = {
    title: 'TRL-41: trace fixture',
    subtitle: 'turtleui · main',
    status: 'pending',
  }

  const passEvents = [
    { type: 'approval-needed', preview: ['Repo: turtleui', 'Issue: TRL-41'] },
    { type: 'run-started', runId: 'fixture-pass', repo: 'turtleui', issueId: 'TRL-41', laneId: 'agent:trace' },
    { type: 'worker-started', adapter: 'codex', command: ['codex', 'exec'] },
    { type: 'worker-output', stream: 'stdout', text: 'Reading files\n' },
    { type: 'worker-step', step: 1 },
    { type: 'worker-output', stream: 'stderr', text: 'warning: loose type\n' },
    { type: 'worker-exit', ok: true, exitCode: 0, durationMs: 1200 },
    { type: 'verify-started', profile: 'test', command: 'node --test' },
    { type: 'verify-output', stream: 'stdout', text: 'ok 1 - trace\n' },
    { type: 'verify-result', result: { profile: 'test', ok: true, exitCode: 0, output: 'ok 1 - trace\n', durationMs: 40 } },
    {
      type: 'run-finished',
      envelope: {
        version: 1,
        runId: 'fixture-pass',
        repo: 'turtleui',
        issueId: 'TRL-41',
        laneId: 'agent:trace',
        worktreePath: '/tmp/lane',
        baseRef: 'main',
        goal: 'Add trace components',
        verifyProfile: 'test',
        worker: { adapter: 'codex', command: ['codex', 'exec'], exitCode: 0, signal: null, ok: true, durationMs: 1200, steps: 1, tokens: { input: 1280, output: 420, total: 1700 } },
        changedFiles: ['src/a.js'],
        diffstat: { filesChanged: 1, insertions: 8, deletions: 2, files: [{ path: 'src/a.js', additions: 8, deletions: 2 }] },
        verify: [{ profile: 'test', command: 'node --test', ok: true, exitCode: 0, output: 'ok 1 - trace\n', durationMs: 40 }],
        elapsedMs: 1300,
        tokens: { input: 1280, output: 420, total: 1700 },
        nextBaton: 'ready-for-review',
        reason: 'passed',
        error: null,
      },
    },
  ]

  const timeoutEvents = [
    { type: 'run-started', runId: 'fixture-timeout', repo: 'turtleui', issueId: 'TRL-41' },
    { type: 'worker-started', adapter: 'codex', command: ['codex', 'exec'] },
    { type: 'worker-output', stream: 'stdout', text: 'Working...\n' },
    { type: 'worker-exit', ok: false, exitCode: null, signal: 'SIGTERM', durationMs: 2400 },
    { type: 'run-cancelled', reason: 'timeout' },
  ]

  let approvalState = $state('waiting')
  let approvalClicks = $state(0)
  let toolOpen = $state(false)

  const sessionMessages = [
    { id: 'u0', role: 'user', parts: [{ type: 'text', text: 'Inspect the stage' }] },
    {
      id: 'a0',
      role: 'assistant',
      parts: [
        { type: 'tool-call', id: 'tc-0', toolName: 'stage_snapshot', args: {} },
        { type: 'tool-result', id: 'tc-0', result: 'history done' },
      ],
    },
    { id: 'u1', role: 'user', parts: [{ type: 'text', text: 'Read a file' }] },
    {
      id: 'a1',
      role: 'assistant',
      parts: [
        { type: 'tool-call', id: 'tc-1', toolName: 'read_file', args: { path: 'a.js' } },
        {
          type: 'questionnaire',
          id: 'q-1',
          status: 'pending',
          items: [
            {
              name: 'decision',
              prompt: 'Approve read file?',
              description: 'read a.js',
              choices: [{ label: 'Approve', value: 'approve' }],
            },
          ],
        },
      ],
    },
  ]
  const sessionNodes = sessionRunNodes(sessionMessages, { status: 'streaming' })
  const sessionActive = activeRunIndex(sessionMessages, { status: 'streaming' })
</script>

{#snippet approvalCard()}
  <Trace.Root objectName="trace-approval-root">
    <Trace.Approval
      status={approvalState}
      title="Approval required"
      description="Nothing runs until approved."
      preview={['Repo: turtleui', 'Issue: TRL-41']}
      onapprove={() => {
        approvalState = 'granted'
        approvalClicks += 1
      }}
      ondecline={() => {
        approvalState = 'declined'
        approvalClicks += 1
      }}
      approveObjectName="trace-approve"
      declineObjectName="trace-decline"
      objectName="trace-approval" />
  </Trace.Root>
{/snippet}

<box class="flex flex-col gap-3 w-full h-full p-3" objectName="trace-fixture-root">
  <text class="text-sm font-medium" objectName="trace-fixture-title">Trace fixture</text>

  <Trace.Root objectName="trace-pass-root">
    <Trace.RunTree
      objectName="trace-pass-tree"
      events={passEvents}
      initial={initial} />
  </Trace.Root>

  <Trace.Root objectName="trace-timeout-root">
    <Trace.RunTree
      objectName="trace-timeout-tree"
      events={timeoutEvents}
      initial={{ title: 'Timeout fixture' }} />
  </Trace.Root>

  <Trace.Root objectName="trace-session-root">
    {#each sessionMessages as message, mi (message.id)}
      {#if sessionNodes[mi]}
        <Trace.RunTree
          objectName={`trace-session-${message.id}`}
          node={sessionNodes[mi]}
          open={mi === sessionActive}
          showStatus={false}
          showPendingApproval={false} />
      {/if}
    {/each}
  </Trace.Root>

  {#if approvalClicks >= 0}
    {@render approvalCard()}
  {/if}

  <Trace.Root objectName="trace-primitives-root">
    <Trace.Run title="Primitive run" status="running" durationMs={420} steps={1} tokens={{ input: 640, output: 120 }} collapsible open={true} objectName="trace-run">
      <Trace.Status status="running" label="Planning" objectName="trace-status" />
      <Trace.Meta durationMs={420} steps={1} tokens={{ input: 640, output: 120 }} objectName="trace-meta" />
      <Trace.Output text={'line one\nline two'} title="stdout" streaming objectName="trace-output" />
      <Trace.Failure title="Failure card" message="Something broke." detail="stack line 1" objectName="trace-failure" />
      <Trace.Cancelled reason="step-budget" objectName="trace-cancelled" />
      <Trace.Tool
        name="read_file"
        summary="src/a.js"
        status="success"
        input={'{"path":"src/a.js"}'}
        output="8 lines"
        bind:open={toolOpen}
        objectName="trace-tool" />
      <Trace.Result
        title="Primitive result"
        status="success"
        durationMs={900}
        steps={2}
        tokens={{ input: 300, output: 90 }}
        diffstat={{ filesChanged: 1, insertions: 4, deletions: 1 }}
        objectName="trace-result" />
    </Trace.Run>
    <Trace.Result
      envelope={{
        goal: 'Fallback envelope in the fixture',
        reason: 'verify-failed',
        nextBaton: 'blocked',
        elapsedMs: 900,
        error: 'Verification failed (exit 1).',
        verify: [{ profile: 'test', ok: false, exitCode: 1 }],
        diffstat: { filesChanged: 1, insertions: 4, deletions: 1, files: [{ path: 'src/a.js', additions: 4, deletions: 1 }] },
      }}
      objectName="trace-envelope-result" />
  </Trace.Root>

  <Button objectName="trace-approve-alt" size="sm" onclick={() => (approvalState = 'waiting')}>Reset approval</Button>
</box>
