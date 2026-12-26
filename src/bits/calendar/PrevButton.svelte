<script>
  import { getCalendarContext } from './context.svelte.js'
  import { addMonths } from './date-math.js'

  let { class: className = '' } = $props()
  const ctx = getCalendarContext()

  function prev() {
    ctx.setPlaceholder(addMonths(ctx.placeholder, -1))
  }
</script>

<button
  type="button"
  aria-label="Previous month"
  class={['flex items-center justify-center size-7 rounded-md hover:bg-zinc-800', className]}
  onclick={prev}>
  <text class="text-zinc-300 text-sm">‹</text>
</button>
