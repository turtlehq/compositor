<script>
  import { Collapsible } from '../src/bits/index.js'
  import { Sidebar } from '../src/ui/index.js'
  import SidebarPage from './SidebarPage.svelte'

  let { collapsible = 'icon', variant = 'sidebar', side = 'left', mobileBelow = 480, open = $bindable(true) } = $props()

  let chats = $state([
    { id: 1, title: 'Markdown in Qt', day: 'Today' },
    { id: 2, title: 'Why the header moved by three pixels', day: 'Today' },
    { id: 3, title: 'Snowboard wax for spring', day: 'Yesterday' },
    { id: 4, title: 'Reading list', day: 'Yesterday' },
  ])
  let current = $state(1)
  let search = $state('')

  let found = $derived(chats.filter((chat) => chat.title.toLowerCase().includes(search.trim().toLowerCase())))
  let days = $derived([...new Set(found.map((chat) => chat.day))])
  let title = $derived(chats.find((chat) => chat.id === current)?.title ?? 'New chat')

  function add() {
    const id = Math.max(0, ...chats.map((chat) => chat.id)) + 1
    chats = [{ id, title: `Chat ${id}`, day: 'Today' }, ...chats]
    current = id
  }
</script>

<Sidebar.Provider bind:open {mobileBelow} width={224}>
  <Sidebar.Root {collapsible} {variant} {side} label="Chats">
    <Sidebar.Header>
      <Sidebar.Menu>
        <Sidebar.MenuItem>
          <Sidebar.MenuButton tooltip="New chat" onclick={add}>
            <icon name="plus" class="size-4 shrink-0" />
            <text class="truncate">New chat</text>
          </Sidebar.MenuButton>
        </Sidebar.MenuItem>
      </Sidebar.Menu>
      <box class="group-data-[collapsible=icon]:hidden">
        <Sidebar.Input bind:value={search} placeholder="Search chats" aria-label="Search chats" />
      </box>
    </Sidebar.Header>

    <Sidebar.Content>
      {#each days as day (day)}
        <Collapsible.Root open class="flex flex-col w-full">
          <Sidebar.Group class="py-1">
            <Collapsible.Trigger>
              {#snippet child({ props, open, attach })}
                <Sidebar.GroupLabel>
                  {#snippet child({ props: label })}
                    <button {...label} {...props} {@attach attach} class={[label.class, 'justify-between hover:bg-sidebar-accent']}>
                      <text>{day}</text>
                      <icon name={open ? 'chevron-down' : 'chevron-right'} class="size-3.5" />
                    </button>
                  {/snippet}
                </Sidebar.GroupLabel>
              {/snippet}
            </Collapsible.Trigger>
            <Collapsible.Content>
              <Sidebar.Menu>
                {#each found.filter((chat) => chat.day === day) as chat (chat.id)}
                  <Sidebar.MenuItem>
                    <Sidebar.MenuButton isActive={chat.id === current} tooltip={chat.title} onclick={() => (current = chat.id)}>
                      <icon name="message-square" class="size-4 shrink-0" />
                      <text class="truncate">{chat.title}</text>
                    </Sidebar.MenuButton>
                    <Sidebar.MenuAction
                      showOnHover
                      aria-label={`Delete ${chat.title}`}
                      onclick={() => (chats = chats.filter((other) => other.id !== chat.id))}>
                      <icon name="trash" class="size-3.5" />
                    </Sidebar.MenuAction>
                  </Sidebar.MenuItem>
                {/each}
              </Sidebar.Menu>
            </Collapsible.Content>
          </Sidebar.Group>
        </Collapsible.Root>
      {:else}
        <Sidebar.Group>
          <text class="text-xs text-muted-foreground px-2">No chats found</text>
        </Sidebar.Group>
      {/each}
    </Sidebar.Content>

    <Sidebar.Footer>
      <Sidebar.Menu>
        <Sidebar.MenuItem>
          <Sidebar.MenuButton tooltip="Settings">
            <icon name="settings" class="size-4 shrink-0" />
            <text class="truncate">Settings</text>
          </Sidebar.MenuButton>
        </Sidebar.MenuItem>
      </Sidebar.Menu>
    </Sidebar.Footer>
    <Sidebar.Rail />
  </Sidebar.Root>

  <Sidebar.Inset>
    <SidebarPage {title} />
  </Sidebar.Inset>
</Sidebar.Provider>
