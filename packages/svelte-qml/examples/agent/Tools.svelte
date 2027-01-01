<script>
  // One row per tool call, paired with its result once that arrives.
  let { calls } = $props()
  const icons = { calendar: 'bell', departures: 'search', tickets: 'file', 'buy ticket': 'check', message: 'mail' }
</script>

<box class="flex flex-col rounded-xl border border-border/60 bg-muted/70 px-3.5 py-1">
  {#each calls as call (call.id)}
    <box class="flex items-center gap-3 py-2">
      <icon name={icons[call.toolName] ?? 'terminal'} class={['size-4 shrink-0 text-muted-foreground', call.result == null && 'motion-safe:animate-pulse']} />
      <text class="w-20 shrink-0 text-xs text-muted-foreground">{call.toolName}</text>
      <text class="min-w-0 flex-1 text-xs font-medium text-foreground">{call.result ?? 'Working…'}</text>
    </box>
  {/each}
</box>
