<script>
  import Part from '../Part.svelte'
  import { chartContext } from './context.js'

  let { ref = $bindable(null), class: className = '', ...rest } = $props()

  const chart = chartContext.find()
  let hovered = $derived(chart?.hovered ?? null)
</script>

{#if hovered}
  <Part
    bind:ref
    role="status"
    base="flex flex-col gap-1 rounded-lg border border-border bg-popover px-2.5 py-1.5 shadow-md w-fit"
    class={className}
    {...rest}>
    {#if hovered.label}
      <text class="text-xs font-medium text-popover-foreground">{hovered.label}</text>
    {/if}
    {#each hovered.values ?? [] as entry (entry.key)}
      <box class="flex items-center justify-between gap-3">
        <box class="flex items-center gap-1.5">
          <box class={`size-2 rounded-sm bg-[${entry.color}]`} />
          <text class="text-xs text-muted-foreground">{entry.label}</text>
        </box>
        <text class="text-xs font-medium tabular-nums text-popover-foreground">{String(entry.value)}</text>
      </box>
    {/each}
  </Part>
{/if}

