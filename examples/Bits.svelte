<script>
  import {
    Command,
    Dialog,
    Popover,
    Slider,
    Splitter,
    Tooltip,
    Toast,
    Calendar,
    DatePicker,
  } from '../src/bits/index.js'
  import { Checkbox, ContextMenu, DropdownMenu, Switch, Tabs } from '../src/ui/index.js'
  import { formatPlain } from '../src/bits/calendar/date-math.js'
  import { SURFACE_BODY } from '../src/bits/surface-layout.js'

  let dialogOpen = $state(false)
  let popoverOpen = $state(false)
  let pinned = $state(true)
  let menuOpen = $state(false)

  let notifications = $state(true)
  let autoSave = $state(false)
  let volume = $state(64)
  let splitSize = $state(42)
  let subTab = $state('controls')
  let lastCommand = $state('None')
  /** @type {{ year: number, month: number, day: number } | null} */
  let calendarValue = $state(null)

  const subTabs = [
    { id: 'controls', label: 'Controls' },
    { id: 'command', label: 'Command' },
    { id: 'calendar', label: 'Calendar' },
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
    <Popover.Root bind:open={popoverOpen} side="bottom" align="end">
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
                {#snippet child({ props, attachTrigger })}
                  <button
                    {...props}
                    {@attach attachTrigger}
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
                  <Slider bind:value={volume} min={0} max={100} label="Volume" />
                  <text class="text-foreground text-xs font-mono w-8 text-right">{volume}%</text>
                </box>
              </box>
            </box>
          {:else if subTab === 'calendar'}
            <box class="flex flex-col gap-3 items-start">
              <DatePicker.Root bind:value={calendarValue}>
                <DatePicker.Trigger>
                  {#snippet child({ props, attachTrigger, placeholderLabel })}
                    <button
                      {...props}
                      {@attach attachTrigger}
                      class="flex items-center gap-2 px-2.5 py-1.5 rounded-lg bg-secondary hover:bg-secondary/80 border border-border transition duration-150 motion-safe:active:scale-[0.97]">
                      <icon name="calendar" class="size-3.5 text-foreground" />
                      <text class="text-foreground text-xs font-medium">
                        {calendarValue ? formatPlain(calendarValue) : placeholderLabel}
                      </text>
                    </button>
                  {/snippet}
                </DatePicker.Trigger>
                <DatePicker.Portal>
                  <DatePicker.Content />
                </DatePicker.Portal>
              </DatePicker.Root>

              <Calendar.Root bind:value={calendarValue}>
                <Calendar.Header />
                <Calendar.Grid class="w-full max-w-xs" />
              </Calendar.Root>
              <text class="text-muted-foreground text-xs font-mono">
                Selected:
                {calendarValue
                  ? `${calendarValue.year}-${String(calendarValue.month).padStart(2, '0')}-${String(calendarValue.day).padStart(2, '0')}`
                  : 'none'}
              </text>
            </box>
          {:else if subTab === 'command'}
            <box class="flex flex-col gap-2">
              <Command
                items={commands}
                placeholder="Filter commands (↑/↓ + Enter)…"
                onSelect={(item) => (lastCommand = item.label)} />
              <box class="flex items-center justify-between px-1">
                <text class="text-muted-foreground text-xs">Last selected:</text>
                <text class="text-primary text-xs font-mono">{lastCommand}</text>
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

                  <Tooltip.Root side="top" delayDuration={250}>
                    <Tooltip.Trigger>
                      {#snippet child({ props, attachTrigger })}
                        <box
                          {...props}
                          {@attach attachTrigger}
                          class="px-2.5 py-1 rounded-lg bg-card border border-border">
                          <text class="text-muted-foreground text-xs">Hover me</text>
                        </box>
                      {/snippet}
                    </Tooltip.Trigger>
                    <Tooltip.Portal>
                      <Tooltip.Content>
                        <text class="text-popover-foreground text-xs">Hover or focus (Esc closes)</text>
                      </Tooltip.Content>
                    </Tooltip.Portal>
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

          <Popover.Portal>
            <Popover.Content class="w-52">
              {#snippet children({ close })}
                <text class="text-popover-foreground text-xs font-semibold">Floating Popover</text>
                <text class={SURFACE_BODY}>Compound Trigger + spread props + attachTrigger.</text>
                <button
                  class="flex items-center justify-center py-1 rounded-md bg-secondary hover:bg-secondary/80 transition duration-150 motion-safe:active:scale-[0.97]"
                  onclick={close}>
                  <text class="text-foreground text-xs">Close</text>
                </button>
              {/snippet}
            </Popover.Content>
          </Popover.Portal>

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

          <Dialog.Portal>
            <Dialog.Overlay>
              <Dialog.Content>
                <Dialog.Title>
                  <text class="text-popover-foreground text-sm font-semibold">Bits Dialog</text>
                  <Dialog.Close />
                </Dialog.Title>
                <Dialog.Description>
                  <text class={SURFACE_BODY}>Mounted in portal with Tab trap, Escape, and outside click.</text>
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
            </Dialog.Overlay>
          </Dialog.Portal>
        </box>
      </DropdownMenu.Root>
    </Popover.Root>
  </Dialog.Root>

  <Toast.Viewport />
</Toast.Provider>
