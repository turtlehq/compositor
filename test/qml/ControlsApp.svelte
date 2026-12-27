<script>
  // Every small component from src/bits, without a look. tst_controls.qml and
  // e2e/controls.spec.ts both press the same things on it.
  import {
    Accordion, AspectRatio, Avatar, Button, Checkbox, Collapsible, Input, Label, Meter, Progress, RadioGroup, Separator, Switch,
    Tabs, Textarea, Toggle, ToggleGroup,
  } from '../../src/bits/index.js'

  let wifi = $state(false)
  let agree = $state(false)
  let some = $state(true)
  let days = $state(['mon'])
  let plan = $state('b')
  let bold = $state(false)
  let align = $state('left')
  let marks = $state([])
  let tab = $state('one')
  let early = $state(false)
  let open = $state('')
  let many = $state(['x'])
  let more = $state(false)
  let told = $state('')
  let name = $state('')
  let note = $state('')
  let clicks = $state(0)
  let loading = $state(null)
  let good = $state('loading')
  let bad = $state('loading')
  let wifiRef = $state.raw(null)
  let labelRef = $state.raw(null)
  let boldRef = $state.raw(null)

  const picture =
    'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg=='
  let state = $derived(
    [
      `wifi=${wifi}`, `agree=${agree}`, `some=${some}`, `days=${days.join('+')}`, `plan=${plan}`, `bold=${bold}`,
      `align=${align}`, `marks=${marks.join('+')}`, `tab=${tab}`, `open=${open}`, `many=${many.join("+")}`, `more=${more}`, `told=${told}`,
      `name=${name}`, `note=${note}`, `clicks=${clicks}`, `good=${good}`, `bad=${bad}`,
      `refs=${[wifiRef, labelRef, boldRef].filter(Boolean).length}`,
    ].join(' '),
  )
</script>

{#snippet key(name, text)}<text class="text-foreground text-xs">{text ?? name}</text>{/snippet}

<box class="flex flex-col gap-1 w-full h-full p-2 bg-background">
  <text objectName="state" class="text-foreground text-xs">{state}</text>
  <box class="flex gap-2">
    <Switch.Root bind:ref={wifiRef} bind:checked={wifi} objectName="wifi" id="wifi" class="flex w-10 h-5 bg-input"><Switch.Thumb class="size-4 bg-primary data-[state=checked]:translate-x-5" /></Switch.Root>
    <Label.Root bind:ref={labelRef} for="wifi" objectName="wifi-label">{@render key('Wi-Fi')}</Label.Root>
    <Checkbox.Root bind:checked={agree} objectName="agree" class="flex size-5 border border-input">
      {#snippet children({ checked })}{#if checked}{@render key('v')}{/if}{/snippet}
    </Checkbox.Root>
    <Checkbox.Root bind:indeterminate={some} objectName="some" class="flex size-5 border border-input" />
    <Checkbox.Root disabled objectName="never" class="flex size-5 border border-input" onCheckedChange={() => clicks++} />
    <!-- As shadcn-svelte writes it: only `props`, which has to bring everything. -->
    <Toggle.Root bind:ref={boldRef} bind:pressed={bold}>
      {#snippet child({ props })}<button {...props} objectName="bold" class="flex px-1">{@render key('Bold')}</button>{/snippet}
    </Toggle.Root>
    <Button.Root objectName="button" class="flex px-1" onclick={() => clicks++}>{@render key('Button')}</Button.Root>
  </box>
  <Checkbox.Group bind:value={days} class="flex gap-2">
    <Checkbox.GroupLabel>{@render key('Days')}</Checkbox.GroupLabel>
    <Checkbox.Root value="mon" objectName="mon" class="flex size-5 border border-input" />
    <Checkbox.Root value="tue" objectName="tue" class="flex size-5 border border-input" />
  </Checkbox.Group>
  <RadioGroup.Root bind:value={plan} class="flex gap-2">
    {#each ['a', 'b', 'off', 'c'] as id (id)}
      <RadioGroup.Item value={id} disabled={id === 'off'} objectName={`plan-${id}`} class="flex px-1">{@render key(id)}</RadioGroup.Item>
    {/each}
  </RadioGroup.Root>
  <box class="flex gap-2">
    <ToggleGroup.Root type="single" bind:value={align} class="flex gap-1">
      {#each ['left', 'mid', 'right'] as id (id)}
        <ToggleGroup.Item value={id}>
          {#snippet child({ props })}<button {...props} objectName={id} class="flex px-1">{@render key(id)}</button>{/snippet}
        </ToggleGroup.Item>
      {/each}
    </ToggleGroup.Root>
    <ToggleGroup.Root type="multiple" bind:value={marks} class="flex gap-1">
      {#each ['b', 'i'] as id (id)}
        <ToggleGroup.Item value={id} objectName={`mark-${id}`} class="flex px-1">{@render key(id)}</ToggleGroup.Item>
      {/each}
    </ToggleGroup.Root>
  </box>
  <Tabs.Root bind:value={tab} class="flex flex-col">
    <Tabs.List class="flex gap-1">
      <!-- Made last, but first on the page: the arrow keys go by the page. -->
      {#if early}<Tabs.Trigger value="zero" objectName="tab-zero" class="flex px-1">{@render key('Zero')}</Tabs.Trigger>{/if}
      <Tabs.Trigger value="one" objectName="tab-one" class="flex px-1">{@render key('One')}</Tabs.Trigger>
      <Tabs.Trigger value="two" objectName="tab-two" class="flex px-1">{@render key('Two')}</Tabs.Trigger>
    </Tabs.List>
    <Tabs.Content value="one" objectName="content-one" class="flex"><Input.Root bind:value={name} objectName="name" class="h-6 w-40" /></Tabs.Content>
    <Tabs.Content value="two" objectName="content-two" class="flex">{@render key('Second')}</Tabs.Content>
  </Tabs.Root>
  <button objectName="early" class="flex" onclick={() => (early = true)}>{@render key('Add a tab')}</button>
  <Accordion.Root type="single" bind:value={open} class="flex flex-col">
    {#each ['p', 'q'] as id (id)}
      <Accordion.Item value={id}>
        <Accordion.Header><Accordion.Trigger objectName={`item-${id}`} class="flex">{@render key(id)}</Accordion.Trigger></Accordion.Header>
        <Accordion.Content objectName={`body-${id}`}>{@render key(`Body ${id}`)}</Accordion.Content>
      </Accordion.Item>
    {/each}
  </Accordion.Root>
  <Accordion.Root type="multiple" bind:value={many} class="flex gap-2">
    {#each ['x', 'y'] as id (id)}
      <Accordion.Item value={id}><Accordion.Trigger objectName={`item-${id}`} class="flex">{@render key(id)}</Accordion.Trigger></Accordion.Item>
    {/each}
  </Accordion.Root>
  <Collapsible.Root bind:open={more} onOpenChange={(open) => (told += open ? 'o' : 'c')} onOpenChangeComplete={() => (told += '!')} class="flex flex-col">
    <Collapsible.Trigger objectName="more" class="flex">{@render key('More')}</Collapsible.Trigger>
    <Collapsible.Content objectName="more-body">{@render key('The rest')}</Collapsible.Content>
  </Collapsible.Root>
  <Collapsible.Root disabled><Collapsible.Trigger objectName="fixed" class="flex">{@render key('Fixed')}</Collapsible.Trigger><Collapsible.Content objectName="fixed-body">{@render key('No')}</Collapsible.Content></Collapsible.Root>
  <Textarea.Root bind:value={note} objectName="note" class="h-10 w-40" />
  <Separator.Root objectName="line" class="h-px w-full bg-border" />
  <Progress.Root value={loading} objectName="progress" class="h-1 w-40 bg-muted data-[indeterminate]:w-20" />
  <button objectName="progress-start" class="flex" onclick={() => (loading = 40)}>{@render key('Start')}</button>
  <Meter.Root value={3} max={4} objectName="meter" class="h-1 w-40 bg-muted" />
  <box class="w-32"><AspectRatio.Root ratio={16 / 9} objectName="wide" class="bg-muted" /></box>
  <box class="flex gap-2">
    <Avatar.Root bind:loadingStatus={good} class="flex size-8"><Avatar.Image src={picture} alt="A person" objectName="good-image" class="size-8" /><Avatar.Fallback objectName="good-fallback">{@render key('AP')}</Avatar.Fallback></Avatar.Root>
    <Avatar.Root bind:loadingStatus={bad} class="flex size-8"><Avatar.Image src="data:image/png;base64,AAAA" objectName="bad-image" class="size-8" /><Avatar.Fallback objectName="bad-fallback">{@render key('NO')}</Avatar.Fallback></Avatar.Root>
  </box>
</box>
