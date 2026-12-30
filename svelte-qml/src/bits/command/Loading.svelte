<script>
  import Part from '../Part.svelte'

  let { ref = $bindable(null), /** In percent. */ progress = 0, class: className = '', child = undefined, children = undefined, ...rest } = $props()

  let own = $derived({
    role: 'progressbar',
    'aria-label': 'Loading',
    'aria-valuemin': 0,
    'aria-valuemax': 100,
    'aria-valuenow': progress,
    'data-command-loading': '',
    ...rest,
    class: ['shrink-0', className],
  })
</script>

<Part bind:ref props={own} {child} {children} />
