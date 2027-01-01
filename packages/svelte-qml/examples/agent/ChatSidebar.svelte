<script>
  import { Collapsible, Sidebar, useSidebar } from '../../src/ui/index.js'
  import { dayBucket } from './history.js'

  let { chat } = $props()
  const sidebar = useSidebar()

  let search = $state('')

  let filtered = $derived.by(() => {
    const q = search.trim().toLowerCase()
    if (!q) return chat.chats
    return chat.chats.filter((c) => (c.title || 'New chat').toLowerCase().includes(q))
  })

  let groups = $derived.by(() => {
    const byDay = new Map()
    for (const item of filtered) {
      const day = dayBucket(item.updatedAt)
      if (!byDay.has(day)) byDay.set(day, [])
      byDay.get(day).push(item)
    }
    return ['Today', 'Yesterday', 'Earlier']
      .filter((day) => byDay.has(day))
      .map((day) => ({ day, items: byDay.get(day) }))
  })

  function choose(id) {
    chat.open(id)
    if (sidebar.isMobile) sidebar.setOpenMobile(false)
  }

  function startNew() {
    chat.create()
    if (sidebar.isMobile) sidebar.setOpenMobile(false)
  }
</script>

<Sidebar.Root collapsible="offcanvas" label="Chats">
  <Sidebar.Header>
    <Sidebar.Menu>
      <Sidebar.MenuItem>
        <Sidebar.MenuButton objectName="new-chat" onclick={startNew}>
          <icon name="plus" class="size-4 shrink-0" />
          <text class="truncate">New chat</text>
        </Sidebar.MenuButton>
      </Sidebar.MenuItem>
    </Sidebar.Menu>
    <Sidebar.Input
      objectName="chat-search"
      bind:value={search}
      placeholder="Search chats"
      aria-label="Search chats" />
  </Sidebar.Header>

  <Sidebar.Content>
    {#each groups as group (group.day)}
      <Collapsible.Root open class="flex flex-col w-full">
        <Sidebar.Group class="py-1">
          <Collapsible.Trigger>
            {#snippet child({ props, open })}
              <Sidebar.GroupLabel>
                {#snippet child({ props: label })}
                  <button {...label} {...props} class={[label.class, 'justify-between hover:bg-sidebar-accent']}>
                    <text>{group.day}</text>
                    <icon name={open ? 'chevron-down' : 'chevron-right'} class="size-3.5" />
                  </button>
                {/snippet}
              </Sidebar.GroupLabel>
            {/snippet}
          </Collapsible.Trigger>
          <Collapsible.Content>
            <Sidebar.Menu>
              {#each group.items as item (item.id)}
                <Sidebar.MenuItem>
                  <Sidebar.MenuButton
                    isActive={item.id === chat.activeId}
                    objectName={`chat-${item.id}`}
                    onclick={() => choose(item.id)}>
                    <icon name="message-square" class="size-4 shrink-0" />
                    <text class="truncate">{item.title || 'New chat'}</text>
                  </Sidebar.MenuButton>
                  <Sidebar.MenuAction
                    showOnHover
                    objectName={`delete-${item.id}`}
                    aria-label={`Delete ${item.title || 'New chat'}`}
                    onclick={() => chat.remove(item.id)}>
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
        <text class="px-2 text-xs text-muted-foreground">No chats found</text>
      </Sidebar.Group>
    {/each}
  </Sidebar.Content>
</Sidebar.Root>
