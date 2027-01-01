<script>
  // Header, Grid and the other parts that only say whether the calendar can be used.
  import Part from '../Part.svelte'
  import { calendarContext } from './calendar.svelte.js'

  let { ref = $bindable(null), part, child = undefined, children = undefined, ...rest } = $props()

  const root = calendarContext.get()
  let own = $derived({ ...root.shared, [root.part(part)]: '', ...rest })
</script>

<Part bind:ref props={own} {child} {children} />
