<script>
  import Part from '../Part.svelte'
  import TurtleLoader from '../TurtleLoader.svelte'
  import { cn } from '../cn.js'
  import { normalizeStatus, statusInfo, statusLabel } from './model.js'

  let {
    ref = $bindable(null),
    status = 'pending',
    label = undefined,
    showLabel = true,
    class: className = '',
    ...rest
  } = $props()

  let key = $derived(normalizeStatus(status))
  let info = $derived(statusInfo(key))
  let text = $derived(label ?? statusLabel(key))
</script>

<Part
  bind:ref
  data-slot="trace-status"
  data-status={key}
  base="inline-flex shrink-0 flex-row items-center gap-1.5"
  class={className}
  {...rest}>
  {#if key === 'running'}
    <TurtleLoader class="size-3.5 shrink-0" label={text} />
  {:else}
    <icon name={info.icon} class={cn('size-3.5 shrink-0', info.mark)} />
  {/if}
  {#if showLabel}
    <text class="text-xs font-medium text-muted-foreground">{text}</text>
  {/if}
</Part>
