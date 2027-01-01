<script>
  // Calendar and Range calendar. tst_calendar.qml and e2e/calendar.spec.ts press the same things on it.
  import { CalendarDate, CalendarDateTime } from '@internationalized/date'
  import * as Bits from '../../src/bits/calendar/index.js'
  import * as Range from '../../src/bits/range-calendar/index.js'
  import { Calendar, RangeCalendar } from '../../src/ui/index.js'

  const day = (d, m = 3) => new CalendarDate(2026, m, d)
  let one = $state.raw()
  let onePlace = $state.raw(day(10))
  let many = $state.raw()
  let timed = $state.raw(new CalendarDateTime(2026, 3, 10, 14, 30))
  let span = $state.raw()
  let changes = $state(0)
  let locked = $state(false)
  let german = $state(false)

  const list = (value) => (value ? value.map((date) => date.day).join('+') : '')
  let state = $derived(
    [`one=${one ?? ''}`, `at=${onePlace}`, `many=${list(many)}`, `timed=${timed ?? ''}`, `span=${span?.start ?? ''}/${span?.end ?? ''}`, `changes=${changes}`].join(' '),
  )
  // Weekends can't be chosen, and the 18th is taken.
  const weekend = (date) => [0, 6].includes(new Date(Date.UTC(date.year, date.month - 1, date.day)).getUTCDay())
</script>

{#snippet grid(Parts, name, months, weekdays)}
  <Parts.Header class="flex items-center justify-between">
    <Parts.PrevButton objectName={`${name}-prev`} class="px-2 bg-secondary"><text class="text-foreground text-xs">Back</text></Parts.PrevButton>
    <Parts.Heading>{#snippet children({ headingValue })}<text objectName={`${name}-heading`} class="text-foreground text-xs">{headingValue}</text>{/snippet}</Parts.Heading>
    <Parts.NextButton objectName={`${name}-next`} class="px-2 bg-secondary"><text class="text-foreground text-xs">Next</text></Parts.NextButton>
  </Parts.Header>
  {#each months as month (month.value.month)}
    <Parts.Grid class="flex flex-col">
      <Parts.GridHead class="flex flex-col"><Parts.GridRow>{#each weekdays as weekday, i (i)}<Parts.HeadCell class="flex w-7"><text objectName={`${name}-weekday-${i}`} class="text-foreground text-xs">{weekday}</text></Parts.HeadCell>{/each}</Parts.GridRow></Parts.GridHead>
      <Parts.GridBody class="flex flex-col">
        {#each month.weeks as week (week[0].toString())}
          <Parts.GridRow>
            {#each week as date (date.toString())}
              <Parts.Cell {date} month={month.value} class="flex size-7">
                <Parts.Day
                  objectName={`${name}-${date.month === month.value.month ? '' : 'out-'}${date.month}-${date.day}`}
                  class="flex items-center justify-center size-7 text-xs text-foreground focus:bg-accent data-[selected]:bg-primary data-[highlighted]:bg-secondary data-[disabled]:opacity-40" />
              </Parts.Cell>
            {/each}
          </Parts.GridRow>
        {/each}
      </Parts.GridBody>
    </Parts.Grid>
  {/each}
{/snippet}

<box class="flex flex-col gap-3 p-3 w-full h-full bg-background">
  <text objectName="state" class="text-foreground text-xs">{state}</text>
  <box class="flex gap-2">
    <button objectName="lock" class="px-2 bg-secondary" onclick={() => (locked = !locked)}><text class="text-foreground text-xs">Lock</text></button>
    <button objectName="german" class="px-2 bg-secondary" onclick={() => (german = !german)}><text class="text-foreground text-xs">German</text></button>
    <button objectName="set" class="px-2 bg-secondary" onclick={() => (one = day(20, 7))}><text class="text-foreground text-xs">Set</text></button>
  </box>
  <box class="flex gap-6">
    <Bits.Root bind:value={one} bind:placeholder={onePlace} onValueChange={() => changes++} locale={german ? 'de-DE' : 'en-US'} disabled={locked}
      minValue={day(2, 2)} maxValue={day(20, 7)} isDateUnavailable={(date) => date.month === 3 && date.day === 18} isDateDisabled={weekend} objectName="one" class="flex flex-col">
      {#snippet children({ months, weekdays })}{@render grid(Bits, 'one', months, weekdays)}{/snippet}
    </Bits.Root>
    <Bits.Root type="multiple" bind:value={many} placeholder={day(10)} maxDays={3} locale="en-US" class="flex flex-col">
      {#snippet children({ months, weekdays })}{@render grid(Bits, 'many', months, weekdays)}{/snippet}
    </Bits.Root>
    <Range.Root bind:value={span} placeholder={day(10)} maxDays={10} locale="en-US" class="flex flex-col">
      {#snippet children({ months, weekdays })}{@render grid(Range, 'span', months, weekdays)}{/snippet}
    </Range.Root>
  </box>
  <box objectName="lower" class="flex gap-6 items-start">
    <Bits.Root bind:value={timed} preventDeselect objectName="timed" locale="en-US" numberOfMonths={2} pagedNavigation fixedWeeks class="flex flex-col">
      {#snippet children({ months, weekdays })}{@render grid(Bits, 'timed', months, weekdays)}{/snippet}
    </Bits.Root>
    <Calendar objectName="styled" value={day(10)} locale="en-US" captionLayout="dropdown" class="border border-border" />
    <RangeCalendar objectName="styled-range" value={{ start: day(10), end: day(18) }} locale="en-US" class="border border-border" />
  </box>
</box>
