<script>
  import { getCalendarContext } from './context.svelte.js'
  import { formatMonthYear } from './date-math.js'
  import PrevButton from './PrevButton.svelte'
  import NextButton from './NextButton.svelte'

  let { class: className = '' } = $props()
  const ctx = getCalendarContext()
  const title = $derived(formatMonthYear(ctx.placeholder))
</script>

<box class={['flex flex-row items-center justify-between px-1 pb-1', className]}>
  <PrevButton />
  <text class="text-foreground text-xs font-semibold">{title}</text>
  <NextButton />
</box>
