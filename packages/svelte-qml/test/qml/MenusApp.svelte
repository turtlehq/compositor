<script>
  // The menus from src/bits, without a look. tst_menus.qml and e2e/menus.spec.ts both do
  // the same things to it.
  import { ContextMenu, DropdownMenu, Menubar } from '../../src/bits/index.js'

  let open = $state(false)
  let last = $state('')
  let wrap = $state(true)
  let panes = $state(['left'])
  let size = $state('m')
  let outside = $state(0)
  let bar = $state('')
  let sub = $state(false)
  let done = $state('')
  let context = $state(false)
  let itemRef = $state.raw(null)

  let state = $derived(
    [
      `open=${open}`, `last=${last}`, `wrap=${wrap}`, `panes=${panes.join('+')}`, `size=${size}`, `outside=${outside}`,
      `bar=${bar}`, `sub=${sub}`, `done=${done}`, `context=${context}`, `ref=${Boolean(itemRef)}`,
    ].join(' '),
  )
  const PANEL = 'flex flex-col w-40 bg-background border border-border'
  const ITEM = 'flex h-6 px-2 data-[highlighted]:bg-accent'
</script>

{#snippet word(text)}<text class="text-foreground text-xs">{text}</text>{/snippet}

<box class="flex flex-col gap-2 w-full h-full p-2 bg-background">
  <text objectName="state" class="text-foreground text-xs">{state}</text>
  <box class="flex gap-2">
    <DropdownMenu.Root bind:open onOpenChangeComplete={(now) => (done = now ? 'in' : 'out')}>
      <DropdownMenu.Trigger>
        {#snippet child({ props })}<button {...props} objectName="trigger" class="flex px-2 h-6">{@render word('Menu')}</button>{/snippet}
      </DropdownMenu.Trigger>
      <DropdownMenu.Portal>
        <DropdownMenu.Content align="start" sideOffset={4} objectName="panel" class={PANEL}>
          <DropdownMenu.Group>
            <DropdownMenu.GroupHeading>{@render word('Edit')}</DropdownMenu.GroupHeading>
            <DropdownMenu.Item bind:ref={itemRef} onSelect={() => (last = 'copy')} objectName="copy" class={ITEM}>{@render word('Copy')}</DropdownMenu.Item>
            <DropdownMenu.Item disabled onSelect={() => (last = 'cut')} objectName="cut" class={ITEM}>{@render word('Cut')}</DropdownMenu.Item>
            <DropdownMenu.Item onSelect={() => (last = 'paste')} objectName="paste" class={ITEM}>{@render word('Paste')}</DropdownMenu.Item>
          </DropdownMenu.Group>
          <DropdownMenu.Separator class="h-px w-full bg-border" />
          <DropdownMenu.Sub bind:open={sub}>
            <DropdownMenu.SubTrigger objectName="share" class={ITEM}>{@render word('Share')}</DropdownMenu.SubTrigger>
            <DropdownMenu.SubContent align="start" objectName="share-panel" class={PANEL}>
              <DropdownMenu.Item onSelect={() => (last = 'mail')} objectName="mail" class={ITEM}>{@render word('Mail')}</DropdownMenu.Item>
              <DropdownMenu.Item onSelect={() => (last = 'link')} objectName="link" class={ITEM}>{@render word('Link')}</DropdownMenu.Item>
            </DropdownMenu.SubContent>
          </DropdownMenu.Sub>
          <DropdownMenu.CheckboxItem bind:checked={wrap} closeOnSelect={false} objectName="wrap" class={ITEM}>{@render word('Wrap')}</DropdownMenu.CheckboxItem>
          <DropdownMenu.CheckboxGroup bind:value={panes}>
            {#each ['left', 'right'] as pane (pane)}
              <DropdownMenu.CheckboxItem value={pane} closeOnSelect={false} objectName={`pane-${pane}`} class={ITEM}>{@render word(pane)}</DropdownMenu.CheckboxItem>
            {/each}
          </DropdownMenu.CheckboxGroup>
          <DropdownMenu.RadioGroup bind:value={size}>
            {#each ['s', 'm', 'l'] as id (id)}
              <DropdownMenu.RadioItem value={id} onSelect={(e) => e.preventDefault()} objectName={`size-${id}`} class={ITEM}>
                {#snippet children({ checked })}{@render word(checked ? `${id} *` : id)}{/snippet}
              </DropdownMenu.RadioItem>
            {/each}
          </DropdownMenu.RadioGroup>
        </DropdownMenu.Content>
      </DropdownMenu.Portal>
    </DropdownMenu.Root>
    <Menubar.Root bind:value={bar} class="flex gap-2">
      {#each ['file', 'view', 'help'] as id (id)}
        <Menubar.Menu value={id}>
          <Menubar.Trigger objectName={`bar-${id}`} class="flex px-2 h-6">{@render word(id)}</Menubar.Trigger>
          <Menubar.Portal>
            <Menubar.Content align="start" objectName={`${id}-panel`} class={PANEL}>
              <Menubar.Item onSelect={() => (last = `${id}-one`)} objectName={`${id}-one`} class={ITEM}>{@render word(`${id} one`)}</Menubar.Item>
              <Menubar.Item objectName={`${id}-two`} class={ITEM}>{@render word(`${id} two`)}</Menubar.Item>
            </Menubar.Content>
          </Menubar.Portal>
        </Menubar.Menu>
      {/each}
    </Menubar.Root>
    <button objectName="after" class="flex px-2 h-6" onclick={() => outside++}>{@render word('After')}</button>
  </box>
  <ContextMenu.Root bind:open={context}>
    <ContextMenu.Trigger objectName="area" class="flex w-full h-20 mt-80 bg-muted">{@render word('Area')}</ContextMenu.Trigger>
    <ContextMenu.Portal>
      <ContextMenu.Content objectName="context-panel" class={PANEL}>
        <ContextMenu.Item onSelect={() => (last = 'here')} objectName="here" class={ITEM}>{@render word('Here')}</ContextMenu.Item>
      </ContextMenu.Content>
    </ContextMenu.Portal>
  </ContextMenu.Root>
</box>
