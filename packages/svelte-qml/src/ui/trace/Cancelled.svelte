<script>
  import Part from '../Part.svelte'
  import { cn } from '../cn.js'
  import { cancellationInfo } from './model.js'

  let {
    ref = $bindable(null),
    reason = 'cancel',
    title = undefined,
    message = undefined,
    class: className = '',
    children = undefined,
    ...rest
  } = $props()

  let info = $derived(cancellationInfo(reason))
  let heading = $derived(title ?? info.title)
  let body = $derived(message ?? info.message)
</script>

<Part
  bind:ref
  data-slot="trace-cancelled"
  data-reason={info.key}
  base="flex w-full min-w-0 flex-row items-start gap-2 rounded-lg border border-border bg-muted/30 px-3 py-2.5"
  class={className}
  {...rest}>
  <icon name="square" class={cn('mt-0.5 size-4 shrink-0 text-muted-foreground')} />
  <box class="flex min-w-0 flex-1 flex-col gap-0.5">
    <text class="text-sm font-medium text-foreground">{heading}</text>
    {#if body}
      <text class="text-xs leading-relaxed text-muted-foreground">{body}</text>
    {/if}
    {@render children?.()}
  </box>
</Part>
