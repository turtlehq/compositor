<script>
  // The `glass` class: Liquid Glass on a Mac that has it, a plain panel elsewhere.
  // The built-in menu, popover and dialog use it by themselves.
  import { Dialog, Popover } from '../src/bits/index.js'
  import { DropdownMenu } from '../src/ui/index.js'
  import { SURFACE_BODY } from '../src/bits/surface-layout.js'

  const colors = ['bg-red-500', 'bg-amber-400', 'bg-emerald-500', 'bg-blue-500', 'bg-violet-500', 'bg-pink-500', 'bg-cyan-400', 'bg-orange-500']
  const places = [
    { id: 'library', label: 'Library', icon: 'home' },
    { id: 'search', label: 'Search', icon: 'search' },
    { id: 'settings', label: 'Settings', icon: 'settings' },
  ]
  let place = $state('library')
  let query = $state('')
  let asking = $state(false)
  let last = $state('')
</script>

<box class="relative flex flex-1 min-h-0 w-full rounded-xl overflow-hidden">
  <scroll class="flex flex-col flex-1 h-full gap-3 pt-16 pb-4 px-4">
    {#each [...colors, ...colors] as color, i}
      <box class={['flex items-center shrink-0 h-16 pl-40 pr-5 rounded-xl', color]}>
        <text class="text-white text-lg font-bold">Row {i + 1}</text>
      </box>
    {/each}
  </scroll>

  <box class="absolute left-2 top-2 bottom-2 flex flex-col w-36 p-2 gap-1 rounded-2xl glass">
    {#each places as { id, label, icon } (id)}
      <button
        class={['flex items-center gap-2 px-3 h-8 rounded-lg', place === id ? 'bg-foreground/15' : 'hover:bg-foreground/10']}
        aria-label={label}
        onclick={() => (place = id)}
      >
        <icon name={icon} class="size-4 text-foreground" />
        <text class="text-foreground text-sm font-medium">{label}</text>
      </button>
    {/each}
  </box>

  <box class="absolute left-40 right-4 top-2 flex items-center h-11 px-2 gap-2 rounded-full glass">
    <input class="flex-1 h-8 px-3 rounded-full bg-foreground/10 text-sm" placeholder="Type here" value={query} oninput={(e) => (query = e.target.value)} />
    <Popover.Root>
      <Popover.Trigger>
        {#snippet child({ props, attachTrigger })}
          <button {...props} {@attach attachTrigger} class="flex items-center h-8 px-3 rounded-full hover:bg-foreground/10">
            <text class="text-foreground text-sm font-medium">About</text>
          </button>
        {/snippet}
      </Popover.Trigger>
      <Popover.Portal>
        <Popover.Content class="w-56">
          <text class="text-foreground text-sm font-semibold">In {place}</text>
          <text class={SURFACE_BODY}>{query ? `You typed “${query}”.` : 'This panel is glass, like the sidebar and toolbar.'}</text>
        </Popover.Content>
      </Popover.Portal>
    </Popover.Root>
    <DropdownMenu.Root>
      <DropdownMenu.Trigger>
        {#snippet child({ props })}
          <button {...props} class="flex items-center h-8 px-3 rounded-full hover:bg-foreground/10">
            <text class="text-foreground text-sm font-medium">{last || 'Edit'}</text>
          </button>
        {/snippet}
      </DropdownMenu.Trigger>
      <DropdownMenu.Content align="end">
        <DropdownMenu.Item onSelect={() => (last = 'Duplicate')}>
          <icon name="copy" class="size-3.5" /><text>Duplicate</text>
          <DropdownMenu.Shortcut><text>⌘D</text></DropdownMenu.Shortcut>
        </DropdownMenu.Item>
        <DropdownMenu.Item onSelect={() => (last = 'Rename')}>
          <icon name="edit" class="size-3.5" /><text>Rename</text>
          <DropdownMenu.Shortcut><text>F2</text></DropdownMenu.Shortcut>
        </DropdownMenu.Item>
        <DropdownMenu.Separator />
        <DropdownMenu.Item variant="destructive" onSelect={() => (asking = true)}>
          <icon name="trash" class="size-3.5" /><text>Delete</text>
          <DropdownMenu.Shortcut><text>⌫</text></DropdownMenu.Shortcut>
        </DropdownMenu.Item>
      </DropdownMenu.Content>
    </DropdownMenu.Root>
  </box>

  <Dialog.Root bind:open={asking}>
    <Dialog.Portal>
      <Dialog.Overlay>
        <Dialog.Content>
          <Dialog.Title>
            <text class="text-popover-foreground text-sm font-semibold">Delete the row?</text>
            <Dialog.Close />
          </Dialog.Title>
          <Dialog.Description>
            <text class={SURFACE_BODY}>The dark layer covers the glass toolbar too, and stops clicks on it.</text>
          </Dialog.Description>
          <box class="flex items-center justify-end gap-2">
            <button class="px-3 py-1.5 rounded-lg bg-foreground/10 hover:bg-foreground/20" onclick={() => (asking = false)}>
              <text class="text-foreground text-xs font-medium">Cancel</text>
            </button>
            <button class="px-3 py-1.5 rounded-lg bg-primary hover:bg-primary/90" onclick={() => (asking = false)}>
              <text class="text-primary-foreground text-xs font-semibold">Delete</text>
            </button>
          </box>
        </Dialog.Content>
      </Dialog.Overlay>
    </Dialog.Portal>
  </Dialog.Root>
</box>
