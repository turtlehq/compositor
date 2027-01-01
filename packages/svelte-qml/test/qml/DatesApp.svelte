<script>
  // Date and Time field, their ranges, and the pickers. tst_dates.qml and e2e/dates.spec.ts press the same things on it.
  import { CalendarDate, CalendarDateTime, Time } from '@internationalized/date'
  import { DateField, DatePicker, DateRangeField, DateRangePicker, TimeField, TimeRangeField } from '../../src/bits/index.js'

  let day = $state.raw()
  let german = $state.raw(new CalendarDate(2026, 3, 9))
  let moment = $state.raw(new CalendarDateTime(2026, 3, 9, 15, 4))
  let time = $state.raw()
  let span = $state.raw()
  let hours = $state.raw()
  let pick = $state.raw()
  let picks = $state.raw()
  let open = $state(false)
  let wrong = $state('')
  let changes = $state(0)

  const both = (value) => `${value?.start ?? ''}/${value?.end ?? ''}`
  let state = $derived(
    [`day=${day ?? ''}`, `german=${german ?? ''}`, `moment=${moment ?? ''}`, `time=${time ?? ''}`, `span=${both(span)}`, `hours=${both(hours)}`,
      `pick=${pick ?? ''}`, `picks=${both(picks)}`, `open=${open}`, `wrong=${wrong}`, `changes=${changes}`].join(' '),
  )
</script>

{#snippet input(Parts, name, type)}
  <Parts.Input {type} objectName={`${name}-input`} class="flex items-center h-8 px-2 border border-border data-[invalid]:border-destructive">
    {#snippet children({ segments })}
      {#each segments as { part, value }, i (part + i)}
        <Parts.Segment {part} objectName={part === 'literal' ? undefined : `${name}-${part}`} class="flex px-0.5 text-sm text-foreground focus:bg-accent">
          <text objectName={part === 'literal' ? undefined : `${name}-${part}-text`}>{value}</text>
        </Parts.Segment>
      {/each}
    {/snippet}
  </Parts.Input>
{/snippet}

{#snippet month(Parts, name, months)}
  <Parts.Header class="flex justify-between"><Parts.PrevButton><text>Back</text></Parts.PrevButton><Parts.Heading /><Parts.NextButton><text>Next</text></Parts.NextButton></Parts.Header>
  {#each months as month (month.value.month)}
    <Parts.Grid class="flex flex-col"><Parts.GridBody class="flex flex-col">
      {#each month.weeks as week (week[0].toString())}
        <Parts.GridRow>{#each week as date (date.toString())}
          <Parts.Cell {date} month={month.value} class="flex size-7"><Parts.Day objectName={date.month === month.value.month ? `${name}-day-${date.day}` : undefined} class="flex items-center justify-center size-7 text-xs text-foreground data-[selected]:bg-primary" /></Parts.Cell>
        {/each}</Parts.GridRow>
      {/each}
    </Parts.GridBody></Parts.Grid>
  {/each}
{/snippet}

<box class="flex flex-col gap-3 p-3 w-full h-full bg-background items-start">
  <text objectName="state" class="text-foreground text-xs">{state}</text>
  <button objectName="clear" class="px-2 bg-secondary" onclick={() => (day = undefined)}><text class="text-foreground text-xs">Clear</text></button>
  <DateField.Root bind:value={day} placeholder={new CalendarDate(2026, 11, 10)} locale="en-US" minValue={new CalendarDate(2000, 1, 1)} onInvalid={(reason) => (wrong = reason)} onValueChange={() => changes++}>
    <DateField.Label objectName="day-label"><text class="text-foreground text-xs">Day</text></DateField.Label>
    {@render input(DateField, 'day')}
  </DateField.Root>
  <DateField.Root bind:value={german} locale="de-DE" readonlySegments={['year']}>{@render input(DateField, 'german')}</DateField.Root>
  <DateField.Root bind:value={moment} locale="en-US">{@render input(DateField, 'moment')}</DateField.Root>
  <TimeField.Root bind:value={time} hourCycle={24} granularity="second" locale="en-US">{@render input(TimeField, 'time')}</TimeField.Root>
  <DateRangeField.Root bind:value={span} placeholder={new CalendarDate(2026, 11, 10)} locale="en-US" class="flex gap-2">{@render input(DateRangeField, 'span-start', 'start')}{@render input(DateRangeField, 'span-end', 'end')}</DateRangeField.Root>
  <TimeRangeField.Root bind:value={hours} placeholder={new Time(9, 0)} locale="en-US" class="flex gap-2">{@render input(TimeRangeField, 'hours-start', 'start')}{@render input(TimeRangeField, 'hours-end', 'end')}</TimeRangeField.Root>
  <box class="flex gap-6">
    <DatePicker.Root bind:value={pick} bind:open placeholder={new CalendarDate(2026, 11, 10)} locale="en-US">
      <box class="flex items-center">
        {@render input(DatePicker, 'pick')}
        <DatePicker.Trigger objectName="pick-trigger" class="px-2 h-8 bg-secondary"><text class="text-foreground text-xs">Open</text></DatePicker.Trigger>
      </box>
      <DatePicker.Portal><DatePicker.Content objectName="pick-content" class="absolute p-2 bg-popover border border-border">
        <DatePicker.Calendar class="flex flex-col">{#snippet children({ months })}{@render month(DatePicker, 'pick', months)}{/snippet}</DatePicker.Calendar>
      </DatePicker.Content></DatePicker.Portal>
    </DatePicker.Root>
    <DateRangePicker.Root bind:value={picks} placeholder={new CalendarDate(2026, 11, 10)} locale="en-US" class="flex items-center gap-1">
      {@render input(DateRangePicker, 'picks-start', 'start')}{@render input(DateRangePicker, 'picks-end', 'end')}
      <DateRangePicker.Trigger objectName="picks-trigger" class="px-2 h-8 bg-secondary"><text class="text-foreground text-xs">Open</text></DateRangePicker.Trigger>
      <DateRangePicker.Portal><DateRangePicker.Content class="absolute p-2 bg-popover border border-border">
        <DateRangePicker.Calendar class="flex flex-col">{#snippet children({ months })}{@render month(DateRangePicker, 'picks', months)}{/snippet}</DateRangePicker.Calendar>
      </DateRangePicker.Content></DateRangePicker.Portal>
    </DateRangePicker.Root>
  </box>
</box>
