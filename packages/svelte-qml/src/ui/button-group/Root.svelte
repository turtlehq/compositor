<script>
  import Part from '../Part.svelte'

  let { ref = $bindable(null), orientation = 'horizontal', class: className = '', ...rest } = $props()
</script>

<Part
  bind:ref
  role="group"
  data-orientation={orientation}
  base={orientation === 'vertical' ? 'flex flex-col items-stretch gap-1 w-fit' : 'flex flex-row items-center gap-1 w-fit'}
  class={className}
  {...rest} />

