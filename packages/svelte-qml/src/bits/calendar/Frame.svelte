<script>
  // What Calendar.Root and RangeCalendar.Root both draw.
  import Part from '../Part.svelte'
  import { flag } from '../context.js'

  let { ref = $bindable(null), root, initialFocus = false, child = undefined, children = undefined, ...rest } = $props()

  $effect(() => {
    if (initialFocus) root.focusDay()
  })

  let own = $derived({
    role: 'application',
    'aria-label': root.label,
    'data-invalid': flag(root.choice.isInvalid),
    ...root.shared,
    [root.part('root')]: '',
    ...rest,
  })
</script>

<Part bind:ref props={own} told={{ months: root.months, weekdays: root.weekdays }} {child} {children} />
