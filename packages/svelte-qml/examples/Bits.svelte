<script>
  import { Splitter, Toast } from '../src/bits/index.js'
  import { Button, Calendar, Checkbox, Command, ContextMenu, Dialog, DropdownMenu, Popover, Slider, Switch, Tabs, Tooltip } from '../src/ui/index.js'
  import { Collapsible, Input, Label, Progress, RadioGroup, Textarea, Toggle, ToggleGroup } from '../src/ui/index.js'
  import { dateFormat } from '#platform'
  import { SURFACE_BODY } from '../src/bits/surface-layout.js'

  let dialogOpen = $state(false)
  let popoverOpen = $state(false)
  let pinned = $state(true)
  let menuOpen = $state(false)

  let fullName = $state('Ada Lovelace')
  let bio = $state('')
  let plan = $state('pro')
  let bold = $state(false)
  let align = $state('left')
  let progress = $state(62)
  let detailsOpen = $state(false)

  let notifications = $state(true)
  let autoSave = $state(false)
  let volume = $state(64)
  let splitSize = $state(42)
  let subTab = $state('controls')
  let lastCommand = $state('None')
  let calendarValue = $state.raw()
  let dateOpen = $state(false)
  const dates = dateFormat('en-US')

  const subTabs = [
    { id: 'controls', label: 'Controls' },
    { id: 'command', label: 'Command' },
    { id: 'calendar', label: 'Calendar' },
    { id: 'inputs', label: 'Inputs' },
    { id: 'menus', label: 'Menus & Split' },
  ]

  const menuItems = [
    { id: 'dup', label: 'Duplicate', icon: 'copy', shortcut: '⌘D' },
    { id: 'rename', label: 'Rename', icon: 'edit', shortcut: 'F2' },
    { id: 'sep1', separator: true },
    { id: 'delete', label: 'Delete', icon: 'trash', danger: true, shortcut: '⌫' },
  ]

  const commands = [
    { id: 'new-file', label: 'New File', icon: 'file', shortcut: '⌘N' },
    { id: 'open-settings', label: 'Open Settings', icon: 'settings', shortcut: '⌘,' },
    { id: 'search', label: 'Search Workspace', icon: 'search', shortcut: '⌘K' },
    { id: 'terminal', label: 'Toggle Terminal', icon: 'terminal', shortcut: '⌘`' },
    { id: 'reload', label: 'Reload Window', icon: 'refresh-cw', shortcut: '⌘R' },
  ]
</script>

<Toast.Provider duration={4000}>
  <Dialog.Root bind:open={dialogOpen}>
    <Popover.Root bind:open={popoverOpen}>
      <DropdownMenu.Root bind:open={menuOpen}>
        <box class="flex flex-col flex-1 min-h-0 gap-3">
          <box class="flex items-center justify-between">
            <Tabs.Root bind:value={subTab}>
              <Tabs.List>
                {#each subTabs as tab (tab.id)}
                  <Tabs.Trigger value={tab.id}><text>{tab.label}</text></Tabs.Trigger>
                {/each}
              </Tabs.List>
            </Tabs.Root>

            <box class="flex items-center gap-2">
              <Popover.Trigger>
                {#snippet child({ props })}
                  <button
                    {...props}
                    class="flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg bg-secondary hover:bg-secondary/80 border border-border transition duration-150 motion-safe:active:scale-[0.97]">
                    <icon name="sliders" class="size-3.5 text-foreground" />
                    <text class="text-foreground text-xs font-medium">Popover</text>
                  </button>
                {/snippet}
              </Popover.Trigger>

              <Dialog.Trigger>
                {#snippet child({ props })}
                  <button
                    {...props}
                    class="flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg bg-primary hover:bg-primary/90 transition duration-150 motion-safe:active:scale-[0.97]">
                    <icon name="layers" class="size-3.5 text-primary-foreground" />
                    <text class="text-primary-foreground text-xs font-semibold">Dialog</text>
                  </button>
                {/snippet}
              </Dialog.Trigger>
            </box>
          </box>

          {#if subTab === 'controls'}
            <box class="flex flex-col gap-2.5 p-3.5 rounded-xl bg-card border border-border">
              <box class="flex items-center justify-between gap-2">
                <box class="flex flex-col gap-0.5">
                  <text class="text-card-foreground text-xs font-medium">Notifications</text>
                  <text class="text-muted-foreground text-xs">Switch with data-[state] & keyboard</text>
                </box>
                <box class="flex items-center gap-2">
                  <Toast.Publish
                    title="Settings saved"
                    description="Toast.Provider + Viewport via portal."
                    class="px-2 py-1 rounded-lg bg-secondary hover:bg-secondary/80 border border-border transition duration-150 motion-safe:active:scale-[0.97]">
                    <text class="text-foreground text-xs">Toast</text>
                  </Toast.Publish>
                  <Switch bind:checked={notifications} aria-label="Notifications" />
                </box>
              </box>

              <divider />

              <box class="flex items-center justify-between">
                <box class="flex items-center gap-2.5">
                  <Checkbox bind:checked={autoSave} aria-label="Auto-save" />
                  <text class="text-foreground text-xs">Auto-save on edit ({autoSave ? 'on' : 'off'})</text>
                </box>
                <text class="text-muted-foreground text-xs font-mono">{autoSave ? 'checked' : 'unchecked'}</text>
              </box>

              <divider />

              <box class="flex items-center justify-between gap-3">
                <text class="text-foreground text-xs font-medium">Volume</text>
                <box class="flex items-center gap-2.5">
                  <Slider bind:value={volume} aria-label="Volume" class="w-40" />
                  <text class="text-foreground text-xs font-mono w-8 text-right">{volume}%</text>
                </box>
              </box>
            </box>
          {:else if subTab === 'calendar'}
            <box class="flex flex-col gap-3 items-start">
              <Popover.Root bind:open={dateOpen}>
                <Popover.Trigger>
                  {#snippet child({ props })}
                    <Button {...props} variant="outline" size="sm" class="gap-2">
                      <icon name="calendar" class="size-3.5" />
                      <text>{calendarValue ? dates.long(calendarValue) : 'Pick a date'}</text>
                    </Button>
                  {/snippet}
                </Popover.Trigger>
                <Popover.Content class="w-auto p-0" align="start">
                  <Calendar bind:value={calendarValue} locale="en-US" onValueChange={() => (dateOpen = false)} />
                </Popover.Content>
              </Popover.Root>

              <Calendar bind:value={calendarValue} locale="en-US" class="border border-border" />
              <text class="text-muted-foreground text-xs font-mono">Selected: {calendarValue ?? 'none'}</text>
            </box>
          {:else if subTab === 'command'}
            <box class="flex flex-col gap-2">
              <Command.Root class="h-auto rounded-xl border border-border">
                <Command.Input placeholder="Filter commands (↑/↓ + Enter)…" />
                <Command.List class="h-32">
                  <Command.Empty><text>No matches</text></Command.Empty>
                  <Command.Group>
                    {#each commands as item (item.id)}
                      <Command.Item value={item.label} onSelect={() => (lastCommand = item.label)}>
                        <icon name={item.icon} class="size-3.5 text-muted-foreground" />
                        <text>{item.label}</text>
                        <Command.Shortcut><text>{item.shortcut}</text></Command.Shortcut>
                      </Command.Item>
                    {/each}
                  </Command.Group>
                </Command.List>
              </Command.Root>
              <box class="flex items-center justify-between px-1">
                <text class="text-muted-foreground text-xs">Last selected:</text>
                <text class="text-primary text-xs font-mono">{lastCommand}</text>
              </box>
            </box>
          {:else if subTab === 'inputs'}
            <box class="flex flex-col gap-2.5 overflow-y-auto">
              <box class="flex flex-col gap-2 p-3.5 rounded-xl bg-card border border-border">
                <box class="flex flex-col gap-1">
                  <Label for="demo-name"><text class="text-card-foreground text-xs font-medium">Name</text></Label>
                  <Input id="demo-name" bind:value={fullName} placeholder="Your name" class="h-8 text-xs" />
                </box>
                <box class="flex flex-col gap-1">
                  <Label for="demo-bio"><text class="text-card-foreground text-xs font-medium">Bio</text></Label>
                  <Textarea id="demo-bio" bind:value={bio} placeholder="Write something…" class="min-h-14 text-xs" />
                </box>
                <box class="flex flex-col gap-1">
                  <text class="text-card-foreground text-xs font-medium">Progress ({progress}%)</text>
                  <Progress value={progress} aria-label="Progress" />
                </box>
              </box>

              <box class="flex flex-col gap-2 p-3.5 rounded-xl bg-card border border-border">
                <box class="flex items-center justify-between gap-2">
                  <text class="text-card-foreground text-xs font-medium">Plan</text>
                  <RadioGroup.Root bind:value={plan} class="flex-row gap-3">
                    {#each ['free', 'pro'] as id (id)}
                      <box class="flex items-center gap-1.5">
                        <RadioGroup.Item value={id} aria-label={id} />
                        <text class="text-foreground text-xs">{id}</text>
                      </box>
                    {/each}
                  </RadioGroup.Root>
                </box>
                <divider />
                <box class="flex items-center justify-between gap-2">
                  <Toggle bind:pressed={bold} variant="outline" size="sm" aria-label="Bold">
                    <text>B</text>
                  </Toggle>
                  <ToggleGroup.Root type="single" bind:value={align} variant="outline" size="sm">
                    {#each ['left', 'center', 'right'] as id (id)}
                      <ToggleGroup.Item value={id} aria-label={id}><text>{id}</text></ToggleGroup.Item>
                    {/each}
                  </ToggleGroup.Root>
                </box>
                <divider />
                <Collapsible.Root bind:open={detailsOpen} class="gap-1">
                  <Collapsible.Trigger class="flex items-center gap-1.5 px-2 py-1 rounded-md bg-secondary border border-border w-fit">
                    <icon name="chevron-right" class="size-3 text-muted-foreground" />
                    <text class="text-foreground text-xs">Details</text>
                  </Collapsible.Trigger>
                  <Collapsible.Content class="p-2 rounded-md border border-border">
                    <text class="text-muted-foreground text-xs">Collapsible content</text>
                  </Collapsible.Content>
                </Collapsible.Root>
              </box>
            </box>
          {:else}
            <box class="flex flex-col flex-1 min-h-0 gap-2.5">
              <box class="flex items-center justify-between">
                <box class="flex items-center gap-2">
                  <DropdownMenu.Trigger>
                    {#snippet child({ props })}
                      <button
                        {...props}
                        class="flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-secondary hover:bg-secondary/80 border border-border transition duration-150 motion-safe:active:scale-[0.97]">
                        <text class="text-foreground text-xs font-medium">Dropdown</text>
                        <icon name="chevron-down" class="size-3 text-muted-foreground" />
                      </button>
                    {/snippet}
                  </DropdownMenu.Trigger>

                  <Tooltip.Root delayDuration={250}>
                    <Tooltip.Trigger class="flex px-2.5 py-1 rounded-lg bg-card border border-border">
                      <text class="text-muted-foreground text-xs">Hover me</text>
                    </Tooltip.Trigger>
                    <Tooltip.Content><text>Hover or focus (Esc closes)</text></Tooltip.Content>
                  </Tooltip.Root>
                </box>

                <text class="text-muted-foreground text-xs font-mono">Split: {splitSize}%</text>
              </box>

              <Splitter bind:size={splitSize} class="flex-1 rounded-xl border border-border bg-card">
                {#snippet first()}
                  <ContextMenu.Root>
                    <ContextMenu.Trigger class="flex flex-col flex-1 items-center justify-center p-3 gap-1">
                      <text class="text-foreground text-xs font-semibold">Left Pane</text>
                      <text class="text-muted-foreground text-xs">Right-click for menu</text>
                    </ContextMenu.Trigger>
                    <ContextMenu.Content>
                      {#each menuItems as item (item.id)}
                        {#if item.separator}
                          <ContextMenu.Separator />
                        {:else}
                          <ContextMenu.Item disabled={item.disabled} variant={item.danger ? 'destructive' : 'default'} onSelect={() => (lastCommand = item.label)}>
                            {#if item.icon}<icon name={item.icon} class="size-3.5" />{/if}
                            <text>{item.label}</text>
                            {#if item.shortcut}<ContextMenu.Shortcut><text>{item.shortcut}</text></ContextMenu.Shortcut>{/if}
                          </ContextMenu.Item>
                        {/if}
                      {/each}
                    </ContextMenu.Content>
                  </ContextMenu.Root>
                {/snippet}
                {#snippet second()}
                  <box class="flex flex-col flex-1 items-center justify-center p-3 gap-1 bg-background/50">
                    <text class="text-foreground text-xs font-semibold">Right Pane</text>
                    <text class="text-primary text-xs font-mono">{lastCommand}</text>
                  </box>
                {/snippet}
              </Splitter>
            </box>
          {/if}

          <Popover.Content align="end" class="w-52">
            <text class="text-popover-foreground text-xs font-semibold">Floating Popover</text>
            <text class={SURFACE_BODY}>It takes the focus, and gives it back.</text>
            <Popover.Close
              class="flex items-center justify-center py-1 rounded-md bg-secondary hover:bg-secondary/80 transition duration-150 motion-safe:active:scale-[0.97]">
              <text class="text-foreground text-xs">Close</text>
            </Popover.Close>
          </Popover.Content>

          <DropdownMenu.Content>
            <DropdownMenu.Item onSelect={() => (lastCommand = 'Duplicate')}>
              <icon name="copy" class="size-3.5" /><text>Duplicate</text>
              <DropdownMenu.Shortcut><text>⌘D</text></DropdownMenu.Shortcut>
            </DropdownMenu.Item>
            <DropdownMenu.Item onSelect={() => (lastCommand = 'Rename')}>
              <icon name="edit" class="size-3.5" /><text>Rename</text>
              <DropdownMenu.Shortcut><text>F2</text></DropdownMenu.Shortcut>
            </DropdownMenu.Item>
            <DropdownMenu.Sub>
              <DropdownMenu.SubTrigger><icon name="folder" class="size-3.5" /><text>Move to</text></DropdownMenu.SubTrigger>
              <DropdownMenu.SubContent>
                {#each ['Inbox', 'Archive'] as place (place)}
                  <DropdownMenu.Item onSelect={() => (lastCommand = `Move to ${place}`)}><text>{place}</text></DropdownMenu.Item>
                {/each}
              </DropdownMenu.SubContent>
            </DropdownMenu.Sub>
            <DropdownMenu.Separator />
            <DropdownMenu.CheckboxItem bind:checked={pinned}><text>Pinned</text></DropdownMenu.CheckboxItem>
            <DropdownMenu.Separator />
            <DropdownMenu.Item variant="destructive" onSelect={() => (lastCommand = 'Delete')}>
              <icon name="trash" class="size-3.5" /><text>Delete</text>
              <DropdownMenu.Shortcut><text>⌫</text></DropdownMenu.Shortcut>
            </DropdownMenu.Item>
          </DropdownMenu.Content>

              <Dialog.Content>
                <Dialog.Title>
                  <text>Bits Dialog</text>
                </Dialog.Title>
                <Dialog.Description>
                  <text>Mounted in portal with Tab trap, Escape, and outside click.</text>
                </Dialog.Description>
                <box class="flex items-center justify-end gap-2">
                  <button
                    class="px-3 py-1.5 rounded-lg bg-secondary hover:bg-secondary/80 border border-border transition duration-150 motion-safe:active:scale-[0.97]"
                    onclick={() => (dialogOpen = false)}>
                    <text class="text-foreground text-xs font-medium">Cancel</text>
                  </button>
                  <button
                    class="px-3 py-1.5 rounded-lg bg-primary hover:bg-primary/90 transition duration-150 motion-safe:active:scale-[0.97]"
                    onclick={() => (dialogOpen = false)}>
                    <text class="text-primary-foreground text-xs font-semibold">Confirm</text>
                  </button>
                </box>
              </Dialog.Content>
        </box>
      </DropdownMenu.Root>
    </Popover.Root>
  </Dialog.Root>

  <Toast.Viewport />
</Toast.Provider>
