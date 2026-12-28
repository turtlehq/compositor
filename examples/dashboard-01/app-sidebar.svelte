<script>
  import { Collapsible } from '../../src/bits/index.js'
  import { Avatar, DropdownMenu, Sidebar } from '../../src/ui/index.js'

  let active = $state('Dashboard')
  let search = $state('')

  const navMain = [
    { title: 'Dashboard', icon: 'layers' },
    { title: 'Analytics', icon: 'sliders' },
    { title: 'Projects', icon: 'folder' },
    { title: 'Team', icon: 'user' },
  ]
  const documents = [
    { title: 'Data Library', icon: 'layers' },
    { title: 'Reports', icon: 'file' },
    { title: 'Word Assistant', icon: 'file' },
  ]
  const navSecondary = [
    { title: 'Settings', icon: 'settings' },
    { title: 'Get Help', icon: 'info' },
    { title: 'Search', icon: 'search' },
  ]
  let found = $derived(documents.filter((d) => d.title.toLowerCase().includes(search.trim().toLowerCase())))
  let docsOpen = $state(true)
</script>

<Sidebar.Root collapsible="icon" variant="inset" label="Application" objectName="dash-sidebar">
  <Sidebar.Header>
    <Sidebar.Menu>
      <Sidebar.MenuItem>
        <Sidebar.MenuButton tooltip="Acme Inc." class="data-[slot=sidebar-menu-button]:p-1.5">
          <icon name="panel-left" class="size-5 shrink-0" />
          <text class="text-base font-semibold text-foreground">Acme Inc.</text>
        </Sidebar.MenuButton>
      </Sidebar.MenuItem>
    </Sidebar.Menu>
  </Sidebar.Header>

  <Sidebar.Content>
    <Sidebar.Group>
      <Sidebar.Menu>
        {#each navMain as item (item.title)}
          <Sidebar.MenuItem>
            <Sidebar.MenuButton
              isActive={active === item.title}
              tooltip={item.title}
              onclick={() => (active = item.title)}>
              <icon name={item.icon} class="size-4 shrink-0" />
              <text class="truncate">{item.title}</text>
            </Sidebar.MenuButton>
          </Sidebar.MenuItem>
        {/each}
      </Sidebar.Menu>
    </Sidebar.Group>

    <Collapsible.Root bind:open={docsOpen} class="w-full">
      <Sidebar.Group class="py-1">
        <Collapsible.Trigger>
          {#snippet child({ props, open })}
            <Sidebar.GroupLabel>
              {#snippet child({ props: label })}
                <button {...label} {...props} class={[label.class, 'justify-between hover:bg-sidebar-accent']}>
                  <text>Documents</text>
                  <icon name={open ? 'chevron-down' : 'chevron-right'} class="size-3.5" />
                </button>
              {/snippet}
            </Sidebar.GroupLabel>
          {/snippet}
        </Collapsible.Trigger>
        <Collapsible.Content>
          <box class="group-data-[collapsible=icon]:hidden">
            <Sidebar.Input bind:value={search} placeholder="Search..." aria-label="Search documents" />
          </box>
          <Sidebar.Menu>
            {#each found as doc (doc.title)}
              <Sidebar.MenuItem>
                <Sidebar.MenuButton
                  isActive={active === doc.title}
                  tooltip={doc.title}
                  onclick={() => (active = doc.title)}>
                  <icon name={doc.icon} class="size-4 shrink-0" />
                  <text class="truncate">{doc.title}</text>
                </Sidebar.MenuButton>
                <Sidebar.MenuAction showOnHover aria-label={`More on ${doc.title}`}>
                  <icon name="more-horizontal" class="size-3.5" />
                </Sidebar.MenuAction>
              </Sidebar.MenuItem>
            {:else}
              <Sidebar.Group>
                <text class="text-xs text-muted-foreground px-2">No docs found</text>
              </Sidebar.Group>
            {/each}
          </Sidebar.Menu>
        </Collapsible.Content>
      </Sidebar.Group>
    </Collapsible.Root>

    <Sidebar.Group class="mt-auto">
      <Sidebar.Menu>
        {#each navSecondary as item (item.title)}
          <Sidebar.MenuItem>
            <Sidebar.MenuButton tooltip={item.title} onclick={() => (active = item.title)}>
              <icon name={item.icon} class="size-4 shrink-0" />
              <text class="truncate">{item.title}</text>
            </Sidebar.MenuButton>
          </Sidebar.MenuItem>
        {/each}
      </Sidebar.Menu>
    </Sidebar.Group>
  </Sidebar.Content>

  <Sidebar.Footer>
    <Sidebar.Menu>
      <Sidebar.MenuItem>
        <DropdownMenu.Root>
          <DropdownMenu.Trigger>
            {#snippet child({ props })}
              <Sidebar.MenuButton {...props} tooltip="shadcn" class="data-[slot=sidebar-menu-button]:p-1.5">
                <Avatar.Root class="size-8 shrink-0 rounded-lg">
                  <Avatar.Fallback><text class="text-xs font-semibold">SL</text></Avatar.Fallback>
                </Avatar.Root>
                <box class="flex flex-col min-w-0 group-data-[collapsible=icon]:hidden">
                  <text class="truncate text-sm font-medium text-foreground">shadcn</text>
                  <text class="truncate text-xs text-muted-foreground">m@example.com</text>
                </box>
              </Sidebar.MenuButton>
            {/snippet}
          </DropdownMenu.Trigger>
          <DropdownMenu.Content align="start" class="w-48 p-1 bg-popover border border-border rounded-md">
            <DropdownMenu.Label><text class="text-xs text-muted-foreground">My Account</text></DropdownMenu.Label>
            <DropdownMenu.Item class="flex h-7 items-center gap-2 px-2 data-[highlighted]:bg-accent">
              <icon name="user" class="size-3.5" />
              <text class="text-xs">Profile</text>
            </DropdownMenu.Item>
            <DropdownMenu.Item class="flex h-7 items-center gap-2 px-2 data-[highlighted]:bg-accent">
              <icon name="settings" class="size-3.5" />
              <text class="text-xs">Settings</text>
            </DropdownMenu.Item>
            <DropdownMenu.Separator class="my-1 h-px bg-border" />
            <DropdownMenu.Item class="flex h-7 items-center gap-2 px-2 data-[highlighted]:bg-accent">
              <icon name="arrow-right" class="size-3.5" />
              <text class="text-xs">Log out</text>
            </DropdownMenu.Item>
          </DropdownMenu.Content>
        </DropdownMenu.Root>
      </Sidebar.MenuItem>
    </Sidebar.Menu>
  </Sidebar.Footer>
</Sidebar.Root>
