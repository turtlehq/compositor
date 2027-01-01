<script>
  import { Trace } from '../../src/ui/index.js'

  let { calls } = $props()
  const icons = { calendar: 'bell', departures: 'search', tickets: 'file', 'buy ticket': 'check', message: 'mail' }
</script>

<Trace.Root class="w-full rounded-xl border border-border/60 bg-muted/70 px-1 py-1" objectName="agent-tools">
  {#each calls as call (call.id)}
    <Trace.Line status={call.result == null ? 'running' : call.result === 'Stopped' ? 'error' : undefined} objectName="agent-tool-row">
      <Trace.Icon>
        <icon
          name={icons[call.toolName] ?? 'terminal'}
          class={['size-4 shrink-0 text-muted-foreground', call.result == null && 'motion-safe:animate-pulse']} />
      </Trace.Icon>
      <Trace.Title class="min-w-0 flex-1 flex-row items-center gap-3">
        <text class="w-20 shrink-0 text-xs text-muted-foreground">{call.toolName}</text>
        <text class="min-w-0 flex-1 text-xs font-medium text-foreground">{call.result ?? 'Working…'}</text>
      </Trace.Title>
    </Trace.Line>
  {/each}
</Trace.Root>