<script>
  import Part from '../Part.svelte'

  let { ref = $bindable(null), /** Null while it isn't known. */ value = 0, min = 0, max = 100, child = undefined, children = undefined, ...rest } = $props()

  let own = $derived({
    role: 'progressbar',
    'aria-valuemin': min,
    'aria-valuemax': max,
    'aria-valuenow': value ?? undefined,
    'data-value': value ?? undefined,
    'data-state': value === null ? 'indeterminate' : value >= max ? 'loaded' : 'loading',
    'data-min': min,
    'data-max': max,
    'data-indeterminate': value === null ? '' : undefined,
    'data-progress-root': '',
    ...rest,
  })
</script>

<Part bind:ref props={own} {child} {children} />
