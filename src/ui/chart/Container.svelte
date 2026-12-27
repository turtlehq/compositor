<script>
  import Part from '../Part.svelte'
  import { chartContext } from './context.js'

  const PALETTE = ['#2563eb', '#16a34a', '#ea580c', '#9333ea', '#e11d48']

  let { ref = $bindable(null), config = {}, class: className = '', children = undefined, ...rest } = $props()

  let hovered = $state(null)

  chartContext.set({
    get config() {
      return config
    },
    get hovered() {
      return hovered
    },
    setHovered(next) {
      hovered = next
    },
    colorOf(key, i = 0) {
      return config?.[key]?.color ?? PALETTE[i % PALETTE.length]
    },
    labelOf(key) {
      return config?.[key]?.label ?? key
    },
  })
</script>

<Part bind:ref base="relative flex flex-col gap-2 w-full" class={className} {...rest}>
  {@render children?.()}
</Part>

