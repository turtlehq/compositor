<script>
  // Select and Combobox from src/bits, without a look. tst_lists.qml and e2e/lists.spec.ts
  // both do the same things to it.
  import { Combobox, Select } from '../../src/bits/index.js'

  const FRUIT = ['Apple', 'Apricot', 'Banana', 'Cherry', 'Date', 'Elderberry', 'Fig', 'Grape', 'Honeydew', 'Kiwi', 'Lemon', 'Mango']
  const items = FRUIT.map((label) => ({ value: label.toLowerCase(), label, disabled: label === 'Cherry' }))

  let fruit = $state('')
  let open = $state(false)
  let many = $state(['mon'])
  let late = $state('fig')
  let pick = $state('')
  let picking = $state(false)
  let typed = $state('')
  let search = $state('')
  let marked = $state('')
  let shown = $derived(items.filter((item) => item.label.toLowerCase().includes(search.toLowerCase())))

  let state = $derived(
    [
      `fruit=${fruit}`, `open=${open}`, `many=${many.join('+')}`, `late=${late}`, `pick=${pick}`, `picking=${picking}`,
      `typed=${typed}`, `marked=${marked}`,
    ].join(' '),
  )
  const PANEL = 'w-40 bg-background border border-border'
  const ITEM = 'flex h-6 px-2 data-[highlighted]:bg-accent'
</script>

{#snippet word(text)}<text class="text-foreground text-xs">{text}</text>{/snippet}

<box class="flex flex-col gap-2 w-full h-full p-2 bg-background">
  <text objectName="state" class="text-foreground text-xs">{state}</text>
  <box class="flex gap-2">
    <Select.Root type="single" bind:value={fruit} bind:open {items}>
      <Select.Trigger objectName="trigger" aria-label="Fruit" class="flex w-32 h-6"><Select.Value objectName="value" placeholder="Pick one" /></Select.Trigger>
      <Select.Portal>
        <Select.Content align="start" objectName="panel" class={[PANEL, 'max-h-32']}>
          <Select.ScrollUpButton objectName="up" class="flex w-full h-4">{@render word('up')}</Select.ScrollUpButton>
          <Select.Viewport objectName="viewport">
            <Select.Group>
              <Select.GroupHeading>{@render word('Fruit')}</Select.GroupHeading>
              {#each items as item (item.value)}
                <Select.Item {...item} objectName={item.value} class={ITEM} onHighlight={() => (marked = item.value)}>
                  {#snippet children({ selected })}{@render word(selected ? `${item.label} *` : item.label)}{/snippet}
                </Select.Item>
              {/each}
            </Select.Group>
          </Select.Viewport>
          <Select.ScrollDownButton objectName="down" class="flex w-full h-4">{@render word('down')}</Select.ScrollDownButton>
        </Select.Content>
      </Select.Portal>
    </Select.Root>
    <Select.Root type="multiple" bind:value={many}>
      <Select.Trigger objectName="many" aria-label="Days" class="flex w-32 h-6">{@render word(many.length)}</Select.Trigger>
      <Select.Portal>
        <Select.Content align="start" objectName="many-panel" class={PANEL}>
          <Select.Viewport>
            {#each ['mon', 'tue', 'wed'] as day (day)}<Select.Item value={day} objectName={day} class={ITEM}>{@render word(day)}</Select.Item>{/each}
          </Select.Viewport>
        </Select.Content>
      </Select.Portal>
    </Select.Root>
    <Select.Root type="single" bind:value={late} {items}>
      <Select.Trigger objectName="late" aria-label="Late" class="flex w-32 h-6"><Select.Value objectName="late-value" /></Select.Trigger>
      <Select.Portal>
        <Select.Content align="start" objectName="late-panel" class={[PANEL, 'max-h-32']}>
          <Select.Viewport>
            {#each items as item (item.value)}<Select.Item value={item.value} objectName={`late-${item.value}`} class={ITEM}>{@render word(item.label)}</Select.Item>{/each}
          </Select.Viewport>
        </Select.Content>
      </Select.Portal>
    </Select.Root>
  </box>
  <Combobox.Root type="single" bind:value={pick} bind:open={picking} bind:inputValue={typed} onOpenChange={(now) => now || (search = '')}>
    <box class="flex gap-1">
      <Combobox.Input objectName="input" aria-label="Search fruit" oninput={(e) => (search = e.currentTarget.value)} class="w-40 h-6 bg-muted text-foreground text-xs" />
      <Combobox.Trigger objectName="button" class="flex w-6 h-6">{@render word('v')}</Combobox.Trigger>
    </box>
    <Combobox.Portal>
      <Combobox.Content align="start" objectName="picks" class={[PANEL, 'max-h-40']}>
        <Combobox.Viewport>
          {#each shown as item (item.value)}
            <Combobox.Item {...item} objectName={`pick-${item.value}`} class={ITEM}>{@render word(item.label)}</Combobox.Item>
          {:else}
            <box objectName="none">{@render word('Nothing')}</box>
          {/each}
          <Combobox.Separator objectName="pick-line" class="h-px w-full bg-border" />
        </Combobox.Viewport>
      </Combobox.Content>
    </Combobox.Portal>
  </Combobox.Root>
  <button objectName="after" class="flex px-2 h-6">{@render word('After')}</button>
</box>
