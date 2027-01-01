<script>
  // Popover, Tooltip, Command and Slider from src/bits, without a look, and a combobox from
  // src/ui. tst_pickers.qml and e2e/pickers.spec.ts both do the same things to it.
  import { Command, Popover, Slider, Tooltip } from '../../src/bits/index.js'
  import * as UI from '../../src/ui/index.js'

  let pop = $state(false)
  let peek = $state(false)
  let tip = $state('')
  let marked = $state('')
  let cell = $state('')
  let vol = $state(40)
  let span = $state([20, 60])
  let tall = $state(2)
  let size = $state(10)
  let fruit = $state('')
  let choosing = $state(false)
  let fewer = $state(false)
  let more = $state(0)
  let log = $state('')
  let state = $derived(
    `pop=${pop} peek=${peek} tip=${tip} marked=${marked} cell=${cell} vol=${vol} span=${span.join('+')} tall=${tall} size=${size} fruit=${fruit} log=${log}`,
  )
  const say = (what) => (log = log ? `${log},${what}` : what)
  const PANEL = 'flex flex-col gap-1 p-1 bg-background border border-border'
  const ROW = 'flex w-full h-6 data-[selected]:bg-primary'
  const tether = Tooltip.createTether()
  const FRUITS = ['Apple', 'Banana', 'Cherry']
</script>

{#snippet word(text)}<text class="text-foreground text-xs">{text}</text>{/snippet}

<box class="relative w-full h-full p-2 bg-background">
  <text objectName="state" class="text-foreground text-xs">{state}</text>

  <box class="absolute left-2 top-8 flex gap-4">
    <Popover.Root bind:open={pop} onOpenChangeComplete={(now) => say(now ? 'in' : 'out')}>
      <Popover.Trigger objectName="pop" class="flex w-16 h-6">{@render word('Pop')}</Popover.Trigger>
      <Popover.Portal>
        <Popover.Content objectName="panel" class={[PANEL, 'w-40', more && 'min-w-8']} sideOffset={8} align="start">
          <Popover.Arrow objectName="arrow" class="bg-primary" />
          <input objectName="inside" class="h-6 w-full" value="" oninput={() => more++} />
          <Popover.Close objectName="close" class="flex h-6">{@render word('Close')}</Popover.Close>
        </Popover.Content>
      </Popover.Portal>
    </Popover.Root>
    <Popover.Root bind:open={peek}>
      <Popover.Trigger objectName="peek" openOnHover openDelay={80} closeDelay={120} class="flex w-16 h-6">{@render word('Peek')}</Popover.Trigger>
      <Popover.Portal>
        <Popover.Content objectName="peek-panel" class={[PANEL, 'w-32']} sideOffset={4}>
          <button objectName="look" class="flex h-6" onclick={() => say('look')}>{@render word('Look')}</button>
        </Popover.Content>
      </Popover.Portal>
    </Popover.Root>
    <input objectName="field" class="h-6 w-24" value="" />
  </box>

  <Tooltip.Provider delayDuration={400} skipDelayDuration={250}>
    <box class="absolute left-2 top-48 flex gap-1">
      {#each ['one', 'two'] as id (id)}
        <Tooltip.Root onOpenChange={(now) => (tip = now ? id : tip === id ? '' : tip)}>
          <Tooltip.Trigger objectName={id} class="flex w-16 h-6">{@render word(id)}</Tooltip.Trigger>
          <Tooltip.Portal>
            <Tooltip.Content objectName={`${id}-tip`} sideOffset={6} class={[PANEL, 'w-24']}>{@render word(`About ${id}`)}</Tooltip.Content>
          </Tooltip.Portal>
        </Tooltip.Root>
      {/each}
      <!-- Several triggers, one tooltip. -->
      {#each ['x', 'y'] as id (id)}
        <Tooltip.Trigger {tether} id={`t-${id}`} payload={id} objectName={id} class="flex w-10 h-6">{@render word(id)}</Tooltip.Trigger>
      {/each}
      <Tooltip.Root {tether} delayDuration={0} disableHoverableContent>
        {#snippet children({ payload })}
          <Tooltip.Portal>
            <Tooltip.Content objectName="shared" side="bottom" class={PANEL}><text objectName="about" class="text-foreground text-xs">{`${payload}`}</text></Tooltip.Content>
          </Tooltip.Portal>
        {/snippet}
      </Tooltip.Root>
    </box>
  </Tooltip.Provider>

  <Command.Root bind:value={marked} label="Things" class="absolute left-2 top-64 flex flex-col w-48">
    <Command.Input objectName="search" class="h-6 w-full" />
    <Command.List objectName="list" class="h-32 overflow-y-auto">
      <Command.Viewport>
        <Command.Empty objectName="empty" class="flex h-6">{@render word('Nothing')}</Command.Empty>
        <Command.Group objectName="group-a">
          <Command.GroupHeading class="flex h-5">{@render word('Eat')}</Command.GroupHeading>
          <Command.GroupItems>
            <Command.Item objectName="apple" value="Apple" class={ROW} onSelect={() => say('apple')}>{@render word('Apple')}</Command.Item>
            <Command.Item objectName="bread" value="Bread" disabled class={ROW}>{@render word('Bread')}</Command.Item>
            {#if !fewer}<Command.Item objectName="cacao" keywords={['cargo']} class={ROW} onSelect={() => say('cacao')}>{@render word('Cacao')}</Command.Item>{/if}
          </Command.GroupItems>
        </Command.Group>
        <Command.Separator objectName="line" class="h-px w-full bg-border" />
        <Command.Group objectName="group-b">
          <Command.GroupHeading class="flex h-5">{@render word('Use')}</Command.GroupHeading>
          <Command.GroupItems>
            <Command.Item objectName="calendar" value="Calendar" class={ROW}>{@render word('Calendar')}</Command.Item>
            <Command.Item objectName="calculator" value="Calculator" keywords={['sum']} class={ROW} onSelect={() => say('calculator')}>{@render word('Calculator')}</Command.Item>
            <Command.Item objectName="car" value="Car" class={ROW}>{@render word('Car')}</Command.Item>
          </Command.GroupItems>
        </Command.Group>
      </Command.Viewport>
    </Command.List>
  </Command.Root>
  <button objectName="fewer" class="absolute left-2 top-[440px] flex w-16 h-6" onclick={() => (fewer = !fewer)}>{@render word('Fewer')}</button>

  <Command.Root bind:value={cell} columns={3} loop class="absolute left-60 top-64 flex flex-col w-36">
    <Command.Input objectName="grid" class="h-6 w-full" />
    <Command.List>
      <Command.Group>
        <Command.GroupItems class="grid grid-cols-3">
          {#each ['a1', 'b1', 'c1', 'a2', 'b2', 'c2', 'a3'] as id (id)}
            <Command.Item objectName={id} value={id} disabled={id === 'b2'} class="flex h-6 data-[selected]:bg-primary">{@render word(id)}</Command.Item>
          {/each}
        </Command.GroupItems>
      </Command.Group>
    </Command.List>
  </Command.Root>

  <box class="absolute left-[420px] top-64 flex flex-col gap-6 w-[216px]">
    <Slider.Root type="single" bind:value={vol} objectName="vol" onValueCommit={(now) => say(`vol${now}`)} class="w-full h-4">
      <Slider.Range objectName="vol-range" class="h-4 bg-primary" />
      <Slider.Thumb index={0} objectName="vol-thumb" aria-label="Volume" class="size-4 bg-foreground" />
    </Slider.Root>
    <Slider.Root type="multiple" bind:value={span} objectName="span" class="w-full h-4">
      {#snippet children({ thumbs })}
        <Slider.Range objectName="span-range" class="h-4 bg-primary" />
        {#each thumbs as index (index)}<Slider.Thumb {index} objectName={`span-${index}`} class="size-4 bg-foreground" />{/each}
      {/snippet}
    </Slider.Root>
    <Slider.Root type="single" step={[10, 20, 50, 100]} min={10} bind:value={size} objectName="size" class="w-full h-4">
      {#snippet children({ tickItems })}
        <Slider.Thumb index={0} objectName="size-thumb" class="size-4 bg-foreground" />
        {#each tickItems as { value, index } (index)}
          <Slider.Tick {index} objectName={`tick-${value}`} class="w-0.5 h-2 bg-border" />
          <Slider.TickLabel {index} position="bottom" objectName={`label-${value}`} class="flex">{@render word(value)}</Slider.TickLabel>
        {/each}
      {/snippet}
    </Slider.Root>
    <Slider.Root type="single" orientation="vertical" max={4} bind:value={tall} objectName="tall" class="w-4 h-[120px]">
      <Slider.Range objectName="tall-range" class="w-4 bg-primary" />
      <Slider.Thumb index={0} objectName="tall-thumb" class="size-4 bg-foreground" />
    </Slider.Root>
  </box>

  <box class="absolute left-2 top-[480px]">
    <UI.Popover.Root bind:open={choosing}>
      <UI.Popover.Trigger>
        {#snippet child({ props })}
          <UI.Button {...props} objectName="fruit" variant="outline" class="w-40"><text>{fruit || 'Choose'}</text></UI.Button>
        {/snippet}
      </UI.Popover.Trigger>
      <UI.Popover.Content objectName="fruit-panel" align="start" class="w-40 p-0">
        <UI.Command.Root class="bg-transparent h-auto">
          <UI.Command.Input objectName="fruit-search" placeholder="Search" />
          <UI.Command.List>
            <UI.Command.Empty><text>None</text></UI.Command.Empty>
            <UI.Command.Group heading="Fruit">
              {#each FRUITS as name (name)}
                <UI.Command.Item
                  value={name}
                  objectName={`fruit-${name}`}
                  onSelect={() => {
                    fruit = name
                    choosing = false
                  }}><text>{name}</text></UI.Command.Item>
              {/each}
            </UI.Command.Group>
          </UI.Command.List>
        </UI.Command.Root>
      </UI.Popover.Content>
    </UI.Popover.Root>
  </box>
  <button objectName="after" class="absolute left-2 bottom-2 flex w-16 h-6">{@render word('After')}</button>
</box>
