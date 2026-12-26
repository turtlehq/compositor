<script>
  // One row per tool call, paired with its result once that arrives.
  let { calls } = $props()
  const icons = { calendar: 'bell', departures: 'search', tickets: 'file', 'buy ticket': 'check', message: 'mail' }
</script>

<box class="flex flex-col rounded-2xl bg-[#dcdfd5] px-4 py-1">
  {#each calls as call (call.id)}
    <box class="flex items-center gap-3 py-2.5">
      <icon name={icons[call.toolName] ?? 'terminal'} class={['size-4 shrink-0 text-[#5b6357]', call.result == null && 'animate-pulse']} />
      <text class="w-20 shrink-0 text-sm text-[#5b6357]">{call.toolName}</text>
      <text class="min-w-0 flex-1 text-sm font-medium text-[#171a16]">{call.result ?? 'Working…'}</text>
    </box>
  {/each}
</box>
