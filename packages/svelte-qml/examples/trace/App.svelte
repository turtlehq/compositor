<script>
  import { getLaunchArgs } from '#platform'
  import { Button, Trace } from '../../src/ui/index.js'
  import { traceServerUrl } from './config.js'
  import { TracePlayback } from './playback.svelte.js'
  import { SCENARIOS } from './scenarios.js'

  const args = getLaunchArgs()
  const hasLocation = typeof location !== 'undefined'
  const server = traceServerUrl({
    args,
    search: hasLocation ? location.search : '',
    location: hasLocation ? location : undefined
  })
  const playback = new TracePlayback({ server });
  const statuses = ['pending', 'running', 'success', 'error', 'warning', 'waiting', 'cancelled', 'rejected'];
  const toolInput = '{\n  "path": "packages/svelte-qml/src/ui/trace/model.js"\n}';
  const toolOutput = '295 lines read\nstatus: ok';

  let modeLabel = $derived(
    playback.mode === 'stream'
      ? 'Live stream'
      : playback.mode === 'connecting'
        ? 'Connecting'
        : playback.mode === 'error'
          ? 'Stream interrupted'
          : 'Scripted playback'
  )

  $effect(() => {
    playback.begin();
    return () => playback.stop();
  })
</script>

<box class="flex flex-col w-full h-full min-h-0 bg-background text-foreground" objectName="trace-demo">
  <box class="flex flex-col gap-2 px-4 pt-4 pb-3 border-b border-border/60">
    <box class="flex flex-row items-center gap-2">
      <icon name="activity" class="size-4 shrink-0 text-muted-foreground" />
      <text class="min-w-0 flex-1 text-base font-semibold text-foreground" objectName="trace-demo-title">Subagent trace</text>
      <text class="shrink-0 text-xs text-muted-foreground" objectName="trace-mode">{modeLabel}</text>
      {#if playback.running}
        <Button variant="outline" size="sm" objectName="trace-cancel" onclick={() => playback.cancel()}><text>Cancel</text></Button>
      {/if}
    </box>
    <text class="text-xs text-muted-foreground">LaneRunEvent streams folded into nested runs, output, approval gates, cancellations, and result metadata.</text>
    {#if playback.note}
      <text class="text-xs text-muted-foreground" objectName="trace-note">{playback.note}</text>
    {/if}
    <box class="flex flex-row flex-wrap items-center gap-2 pt-1">
      {#each SCENARIOS as item (item.id)}
        <Button
          variant={playback.scenario === item.id ? 'default' : 'outline'}
          size="sm"
          objectName={`scenario-${item.id}`}
          onclick={() => playback.reset(item.id)}><text>{item.label}</text></Button>
      {/each}
      <Button
        variant="ghost"
        size="sm"
        objectName="trace-replay"
        onclick={() => playback.reset(playback.scenario)}><text>Replay</text></Button>
    </box>
  </box>

  <scroll class="flex-1 min-h-0 w-full overflow-y-auto" objectName="trace-scroll">
    <box class="flex w-full max-w-[720px] mx-auto flex-col gap-5 px-4 py-4">
      <Trace.Root objectName="trace-root">
        <Trace.RunTree
          objectName="trace-run-tree"
          node={playback.node}
          busy={playback.busy}
          onapprove={() => playback.approve()}
          ondecline={() => playback.decline()}
          approveObjectName="trace-approve"
          declineObjectName="trace-decline" />
      </Trace.Root>

      <box class="flex flex-col gap-2">
        <text class="text-xs font-medium text-muted-foreground">Composable primitives</text>
        <Trace.Root class="w-full rounded-xl border border-border/60 bg-muted/40 px-1 py-1" objectName="trace-primitives">
          <Trace.Collapsible open={true}>
            <Trace.CollapsibleTrigger objectName="trace-primitive-trigger">
              <Trace.Line status="running">
                <Trace.Icon>
                  <icon name="loader" class="size-4 animate-spin text-blue" />
                </Trace.Icon>
                <Trace.Title>
                  <text class="min-w-0 flex-1 truncate text-sm font-medium text-foreground">Planning next tool call</text>
                </Trace.Title>
                <Trace.Status status="running" />
              </Trace.Line>
            </Trace.CollapsibleTrigger>
            <Trace.CollapsibleContent class="px-2 pb-2">
              <Trace.Meta
                class="pl-8 pt-1"
                durationMs={420}
                steps={1}
                tokens={{ input: 640, output: 120 }} />
            </Trace.CollapsibleContent>
          </Trace.Collapsible>
        </Trace.Root>
      </box>

      <box class="flex flex-col gap-2">
        <text class="text-xs font-medium text-muted-foreground">Status marks</text>
        <box class="flex flex-row flex-wrap items-center gap-x-4 gap-y-2" objectName="trace-status-marks">
          {#each statuses as sample (sample)}
            <Trace.Status status={sample} />
          {/each}
        </box>
      </box>

      <box class="flex flex-col gap-2">
        <text class="text-xs font-medium text-muted-foreground">Tool call</text>
        <Trace.Tool
          objectName="trace-tool"
          name="read_file"
          summary="src/ui/trace/model.js"
          status="success"
          open={true}
          input={toolInput}
          output={toolOutput} />
      </box>
    </box>
  </scroll>
</box>
