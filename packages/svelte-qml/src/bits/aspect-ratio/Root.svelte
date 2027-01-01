<script>
  // As wide as it can be, and as high as `ratio` makes it: `ratio={16 / 9}`.
  import Part from '../Part.svelte'

  let { ref = $bindable(null), ratio = 1, class: className = '', child = undefined, children = undefined, ...rest } = $props()

  // Tailwind reads the class as text, so no 1e-7 in it.
  let own = $derived({
    'data-aspect-ratio-root': '',
    ...rest,
    class: ['relative w-full', `aspect-[${Number(ratio.toFixed(4))}/1]`, className],
  })
</script>

<Part bind:ref props={own} {child} {children} />
