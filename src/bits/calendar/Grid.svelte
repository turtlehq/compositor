<script>
  import { getCalendarContext } from './context.svelte.js'
  import { buildMonthGrid, weekdayLabels } from './date-math.js'
  import HeadCell from './HeadCell.svelte'
  import Cell from './Cell.svelte'

  let { class: className = '', weekStartsOn: weekStartsOnProp = undefined } = $props()

  const ctx = getCalendarContext()
  const weekStartsOn = $derived(weekStartsOnProp ?? ctx.weekStartsOn)
  const weekdays = $derived(weekdayLabels(weekStartsOn))
  const cells = $derived(buildMonthGrid({ year: ctx.placeholder.year, month: ctx.placeholder.month }, weekStartsOn))
  const weeks = $derived(Array.from({ length: 6 }, (_, row) => cells.slice(row * 7, row * 7 + 7)))
</script>

<box role="grid" class={['flex flex-col gap-0.5 p-2 rounded-xl bg-zinc-900 border border-zinc-800', className]}>
  <box role="row" class="flex flex-row w-full">
    {#each weekdays as label}
      <HeadCell {label} />
    {/each}
  </box>
  {#each weeks as week}
    <box role="row" class="flex flex-row w-full">
      {#each week as date}
        <Cell {date} />
      {/each}
    </box>
  {/each}
</box>
