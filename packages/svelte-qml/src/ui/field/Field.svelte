<script>
  import Part from '../Part.svelte'

  let { ref = $bindable(null), orientation = 'vertical', invalid = false, class: className = '', ...rest } = $props()
</script>

<Part
  bind:ref
  role="group"
  data-orientation={orientation}
  data-invalid={invalid ? 'true' : undefined}
  base={orientation === 'horizontal' ? 'flex flex-row items-center gap-3 w-full' : 'flex flex-col gap-2 w-full'}
  class={className}
  {...rest} />

