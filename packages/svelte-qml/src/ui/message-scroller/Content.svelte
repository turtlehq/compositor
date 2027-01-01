<script>
  import Part from '../Part.svelte'
  import { cn } from '../cn.js'

  let {
    ref = $bindable(null),
    busy = false,
    class: className = '',
    children = undefined,
    ...rest
  } = $props()
</script>

<Part
  bind:ref
  data-slot="message-scroller-content"
  data-busy={busy ? '' : undefined}
  base="flex w-full min-w-0 flex-col gap-6 px-4 py-2"
  class={className}
  {...rest}>
  {@render children?.()}
</Part>