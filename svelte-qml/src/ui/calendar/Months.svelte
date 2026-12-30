<script>
  // The header and the grids of a calendar, for the parts of the kind it is given.
  import * as Calendar from '../../bits/calendar/index.js'
  import { buttonVariants } from '../button-variants.js'
  import { cn } from '../cn.js'
  import { CELL, DAY, HEAD_CELL, HEADER, HEADING, MONTHS, ROW, STEP } from './look.js'
  import Choose from './Choose.svelte'

  let { months, weekdays, chosen, captionLayout = 'label', buttonVariant = 'ghost', day: dayOf = undefined } = $props()

  const step = $derived(buttonVariants({ variant: buttonVariant, size: 'icon-sm', class: STEP }))
</script>

<Calendar.Header class={HEADER}>
  <Calendar.PrevButton class={step} aria-label="Previous"><icon name="chevron-left" class="size-4" /></Calendar.PrevButton>
  {#if captionLayout === 'label'}
    <Calendar.Heading class={HEADING} />
  {:else}
    <box class="flex items-center gap-1">
      {#if captionLayout !== 'dropdown-years'}<Calendar.MonthSelect>{#snippet children(told)}<Choose {...told} name="Month" />{/snippet}</Calendar.MonthSelect>{/if}
      {#if captionLayout !== 'dropdown-months'}<Calendar.YearSelect>{#snippet children(told)}<Choose {...told} name="Year" />{/snippet}</Calendar.YearSelect>{/if}
    </box>
  {/if}
  <Calendar.NextButton class={step} aria-label="Next"><icon name="chevron-right" class="size-4" /></Calendar.NextButton>
</Calendar.Header>
<box class={MONTHS}>
  {#each months as month (`${month.value.year}-${month.value.month}`)}
    <Calendar.Grid class="flex flex-col">
      <Calendar.GridHead class="flex flex-col">
        <Calendar.GridRow>
          {#each weekdays as weekday, i (i)}<Calendar.HeadCell class={HEAD_CELL}><text>{weekday}</text></Calendar.HeadCell>{/each}
        </Calendar.GridRow>
      </Calendar.GridHead>
      <Calendar.GridBody class="flex flex-col">
        {#each month.weeks as week (week[0].toString())}
          <Calendar.GridRow class={ROW}>
            {#each week as date (date.toString())}
              <Calendar.Cell {date} month={month.value} class={CELL}>
                {#if dayOf}{@render dayOf({ day: date, outsideMonth: date.month !== month.value.month })}{:else}<Calendar.Day class={cn(DAY, chosen)} />{/if}
              </Calendar.Cell>
            {/each}
          </Calendar.GridRow>
        {/each}
      </Calendar.GridBody>
    </Calendar.Grid>
  {/each}
</box>
