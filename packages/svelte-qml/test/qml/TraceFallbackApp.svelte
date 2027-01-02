<script>
  import { Trace } from '../../src/ui/index.js'
  import { TracePlayback } from '../../examples/trace/playback.svelte.js'

  const playback = new TracePlayback({ server: 'http://127.0.0.1:4184' });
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

<box class="flex flex-col w-full h-full min-h-0 p-3 gap-2" objectName="trace-fallback-root">
  <box class="flex flex-row items-center gap-2">
    <text class="min-w-0 flex-1 text-sm font-medium text-foreground" objectName="trace-fallback-mode">{modeLabel}</text>
    <text class="text-xs text-muted-foreground" objectName="trace-fallback-note">{playback.note}</text>
  </box>
  <scroll class="flex-1 min-h-0 w-full overflow-y-auto">
    <Trace.Root>
      <Trace.RunTree
        objectName="trace-fallback-tree"
        node={playback.node}
        busy={playback.busy}
        onapprove={() => playback.approve()}
        ondecline={() => playback.decline()}
        approveObjectName="trace-approve"
        declineObjectName="trace-decline" />
    </Trace.Root>
  </scroll>
</box>
