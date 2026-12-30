<script>
  import Part from '../Part.svelte'

  let { ref = $bindable(null), orientation = 'horizontal', decorative = false, child = undefined, children = undefined, ...rest } = $props()

  let own = $derived({
    role: decorative ? 'none' : 'separator',
    'aria-orientation': decorative ? undefined : orientation,
    'data-orientation': orientation,
    'data-separator-root': '',
    ...rest,
  })
</script>

<Part bind:ref props={own} {child} {children} />
