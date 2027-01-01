<script>
  // The 10 Batch 1 Bits-backed components from src/ui, exercised identically by
  // test/qml/tst_ui_bits.qml (Qt) and e2e/ui-bits.spec.ts (Chromium).
  import {
    Accordion,
    AspectRatio,
    Avatar,
    Checkbox,
    Collapsible,
    Label,
    Progress,
    RadioGroup,
    Textarea,
    Toggle,
    ToggleGroup,
  } from '../../src/ui/index.js'

  let acc = $state('')
  let open = $state(false)
  let plan = $state('b')
  let bold = $state(false)
  let align = $state('left')
  let marks = $state([])
  let chk = $state(false)
  let note = $state('')
  let progress = $state(60)
  let good = $state('loading')
  let bad = $state('loading')

  const picture =
    'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg=='

  let state = $derived(
    [
      `acc=${acc}`,
      `open=${open}`,
      `plan=${plan}`,
      `bold=${bold}`,
      `align=${align}`,
      `marks=${marks.join('+')}`,
      `chk=${chk}`,
      `note=${note}`,
      `progress=${progress}`,
      `good=${good}`,
      `bad=${bad}`,
    ].join(' '),
  )
</script>

<box class="flex flex-col gap-2 w-full h-full p-2 bg-background">
  <text objectName="state" class="text-foreground text-xs">{state}</text>

  <Accordion.Root type="single" bind:value={acc} class="w-80">
    {#each ['p', 'q'] as id (id)}
      <Accordion.Item value={id}>
        <Accordion.Trigger objectName={`acc-${id}`}>
          <text>{`Section ${id}`}</text>
        </Accordion.Trigger>
        <Accordion.Content objectName={`acc-body-${id}`}>
          <text>{`Body ${id}`}</text>
        </Accordion.Content>
      </Accordion.Item>
    {/each}
  </Accordion.Root>

  <Collapsible.Root bind:open class="w-80 gap-1">
    <Collapsible.Trigger objectName="coll-trig" class="flex px-2 py-1 rounded-md border border-border bg-secondary">
      <text class="text-xs text-foreground">Details</text>
    </Collapsible.Trigger>
    <Collapsible.Content objectName="coll-body" class="p-2 rounded-md border border-border">
      <text class="text-xs text-foreground">More info</text>
    </Collapsible.Content>
  </Collapsible.Root>

  <RadioGroup.Root bind:value={plan} class="flex-row gap-3">
    {#each ['a', 'b', 'c'] as id (id)}
      <box class="flex items-center gap-1.5">
        <RadioGroup.Item value={id} objectName={`radio-${id}`} />
        <text class="text-xs text-foreground">{id}</text>
      </box>
    {/each}
  </RadioGroup.Root>

  <box class="flex items-center gap-2">
    <Toggle bind:pressed={bold} variant="outline" objectName="toggle-bold">
      <text>B</text>
    </Toggle>

    <ToggleGroup.Root type="single" bind:value={align} variant="outline">
      {#each ['left', 'mid', 'right'] as id (id)}
        <ToggleGroup.Item value={id} objectName={`tg-${id}`}>
          <text>{id}</text>
        </ToggleGroup.Item>
      {/each}
    </ToggleGroup.Root>

    <ToggleGroup.Root type="multiple" bind:value={marks}>
      {#each ['u', 's'] as id (id)}
        <ToggleGroup.Item value={id} objectName={`tgm-${id}`}>
          <text>{id}</text>
        </ToggleGroup.Item>
      {/each}
    </ToggleGroup.Root>
  </box>

  <box class="flex items-center gap-2">
    <Checkbox id="ui-chk" bind:checked={chk} objectName="ui-chk" />
    <Label for="ui-chk" objectName="lbl-chk"><text>Accept</text></Label>
    <Label for="ui-note" objectName="lbl-note"><text>Note</text></Label>
  </box>

  <Textarea id="ui-note" bind:value={note} objectName="ui-note" class="h-12 w-48" />

  <box class="flex flex-col gap-1 w-40">
    <Progress value={progress} objectName="prog-det" />
    <Progress value={null} objectName="prog-indet" />
  </box>

  <box class="flex items-center gap-3">
    <box class="w-32">
      <AspectRatio ratio={16 / 9} objectName="ui-wide" class="bg-muted" />
    </box>

    <Avatar.Root bind:loadingStatus={good} objectName="av-good">
      <Avatar.Image src={picture} alt="Good avatar" objectName="av-good-img" />
      <Avatar.Fallback objectName="av-good-fb"><text>OK</text></Avatar.Fallback>
    </Avatar.Root>

    <Avatar.Root bind:loadingStatus={bad} objectName="av-bad">
      <Avatar.Image src="data:image/png;base64,AAAA" alt="Bad avatar" objectName="av-bad-img" />
      <Avatar.Fallback objectName="av-bad-fb"><text>NO</text></Avatar.Fallback>
    </Avatar.Root>
  </box>
</box>

