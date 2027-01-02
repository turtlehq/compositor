<script>
  import { Button, Trace } from '../../src/ui/index.js'
  import { TracePlayback } from '../../examples/trace/playback.svelte.js'

  const playback = new TracePlayback({ server: 'http://127.0.0.1:4183' });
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

<box class="flex flex-col w-full h-full min-h-0 p-3 gap-2" objectName="trace-live-root">
  <box class="flex flex-row flex-wrap items-center gap-2">
    <text class="min-w-0 flex-1 text-sm font-medium text-foreground" objectName="trace-live-mode">{modeLabel}</text>
    <Button size="sm" objectName="live-pass" onclick={() => playback.reset('pass')}><text>Passing run</text></Button>
    <Button size="sm" objectName="live-verify-fail" onclick={() => playback.reset('verify-fail')}><text>Verify fails</text></Button>
    <Button size="sm" objectName="live-timeout" onclick={() => playback.reset('timeout')}><text>Timed out</text></Button>
    {#if playback.running}
      <Button variant="outline" size="sm" objectName="trace-cancel" busy={playback.busy} onclick={() => playback.cancel()}><text>Cancel</text></Button>
    {/if}
  </box>
  <scroll class="flex-1 min-h-0 w-full overflow-y-auto">
    <Trace.Root>
      <Trace.RunTree
        objectName="trace-live-tree"
        node={playback.node}
        busy={playback.busy}
        onapprove={() => playback.approve()}
        ondecline={() => playback.decline()}
        approveObjectName="trace-approve"
        declineObjectName="trace-decline" />
    </Trace.Root>
  </scroll>
</box>
