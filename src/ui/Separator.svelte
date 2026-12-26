<script>
  import Part from './Part.svelte'

  let { ref = $bindable(null), orientation = 'horizontal', decorative = false, ...rest } = $props()
</script>

<Part
  bind:ref
  role={decorative ? undefined : 'separator'}
  aria-orientation={decorative ? undefined : orientation}
  data-orientation={orientation}
  base={['shrink-0 bg-border', orientation === 'vertical' ? 'w-px self-stretch' : 'h-px w-full']}
  {...rest} />
