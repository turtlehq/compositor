<script>
  import Part from '../Part.svelte'

  let { ref = $bindable(null), value = 0, min = 0, max = 100, child = undefined, children = undefined, ...rest } = $props()

  let own = $derived({
    role: 'meter',
    'aria-valuemin': min,
    'aria-valuemax': max,
    'aria-valuenow': value,
    'data-value': value,
    'data-min': min,
    'data-max': max,
    'data-meter-root': '',
    ...rest,
  })
</script>

<Part bind:ref props={own} {child} {children} />
