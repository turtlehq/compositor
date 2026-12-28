<script>
  import {
    Badge,
    Button,
    DataTable,
    DropdownMenu,
    Drawer,
    Tabs,
    renderSnippet,
  } from '../../src/ui/index.js'

  let { rows = [] } = $props()

  let tab = $state('Outline')
  let shown = $state(['header', 'type', 'status', 'target', 'limit', 'reviewer'])
  let selectedRows = $state([])
  let detail = $state(null)
  let drawerOpen = $state(false)

  const ALL = [
    { key: 'header', label: 'Header' },
    { key: 'type', label: 'Section Type' },
    { key: 'status', label: 'Status' },
    { key: 'target', label: 'Target' },
    { key: 'limit', label: 'Limit' },
    { key: 'reviewer', label: 'Reviewer' },
  ]
  const TABS = ['Outline', 'In Process', 'Done']

  let filtered = $derived(tab === 'Outline' ? rows : rows.filter((r) => r.status === tab))
  function buildColumns() {
    const base = ALL.filter((c) => shown.includes(c.key)).map((c) => ({
      accessorKey: c.key,
      header: c.label,
      ...(c.key === 'status' ? { cell: (ctx) => renderSnippet(statusCell, ctx) } : {}),
      ...(c.key === 'type' ? { cell: (ctx) => renderSnippet(typeCell, ctx) } : {}),
      ...(c.key === 'reviewer' ? { cell: (ctx) => renderSnippet(reviewerCell, ctx) } : {}),
      ...(c.key === 'header' ? { cell: (ctx) => renderSnippet(headerCell, ctx) } : {}),
    }))
    return [
      ...base,
      {
        id: 'actions',
        header: '',
        sortable: false,
        cell: (ctx) => renderSnippet(actionCell, ctx),
      },
    ]
  }
  let columns = $derived(buildColumns())

  function toggleColumn(key) {
    shown = shown.includes(key) ? shown.filter((k) => k !== key) : ALL.map((c) => c.key).filter((k) => shown.includes(k) || k === key)
  }
  function openDetail(row) {
    detail = row
    drawerOpen = true
  }
</script>

{#snippet statusCell({ value })}
  <Badge variant={value === 'Done' ? 'default' : 'secondary'}>
    <text class="text-xs">{String(value ?? '')}</text>
  </Badge>
{/snippet}

{#snippet typeCell({ value })}
  <Badge variant="outline">
    <text class="text-xs">{String(value ?? '')}</text>
  </Badge>
{/snippet}

{#snippet headerCell({ value })}
  <text class="text-sm font-medium text-foreground">{String(value ?? '')}</text>
{/snippet}

{#snippet reviewerCell({ value })}
  <box class="flex items-center gap-2">
    <icon name="user" class="size-3.5 shrink-0 text-muted-foreground" />
    <text class="text-xs text-foreground">{String(value ?? '')}</text>
  </box>
{/snippet}

{#snippet actionCell({ row })}
  <DropdownMenu.Root>
    <DropdownMenu.Trigger>
      {#snippet child({ props })}
        <Button {...props} variant="ghost" size="icon-sm" objectName={`row-menu-${row.id}`}>
          <icon name="more-vertical" class="size-4" />
        </Button>
      {/snippet}
    </DropdownMenu.Trigger>
    <DropdownMenu.Content align="end" class="w-44 p-1 bg-popover border border-border rounded-md">
      <DropdownMenu.Item class="flex h-7 items-center gap-2 px-2 data-[highlighted]:bg-accent" onclick={() => openDetail(row)}>
        <icon name="eye" class="size-3.5" />
        <text class="text-xs">View details</text>
      </DropdownMenu.Item>
      <DropdownMenu.Item class="flex h-7 items-center gap-2 px-2 data-[highlighted]:bg-accent" onclick={() => openDetail(row)}>
        <icon name="edit" class="size-3.5" />
        <text class="text-xs">Open in drawer</text>
      </DropdownMenu.Item>
    </DropdownMenu.Content>
  </DropdownMenu.Root>
{/snippet}

<box class="flex flex-col gap-3 w-full" objectName="dash-table">
  <box class="flex flex-wrap items-center justify-between gap-2">
    <Tabs.Root bind:value={tab}>
      <Tabs.List>
        {#each TABS as name (name)}
          <Tabs.Trigger value={name} objectName={`dash-tab-${name}`}>
            <text class="text-xs">{name}</text>
          </Tabs.Trigger>
        {/each}
      </Tabs.List>
    </Tabs.Root>
    <DropdownMenu.Root>
      <DropdownMenu.Trigger>
        {#snippet child({ props })}
          <Button {...props} variant="outline" size="sm" objectName="dash-columns">
            <icon name="sliders" class="size-3.5" />
            <text class="text-xs">Customize Columns</text>
          </Button>
        {/snippet}
      </DropdownMenu.Trigger>
      <DropdownMenu.Content align="end" class="w-44 p-1 bg-popover border border-border rounded-md">
        {#each ALL as col (col.key)}
          <DropdownMenu.Item
            class="flex h-7 items-center gap-2 px-2 data-[highlighted]:bg-accent"
            onclick={() => toggleColumn(col.key)}>
            <icon name="check" class={['size-3.5', !shown.includes(col.key) && 'opacity-0']} />
            <text class="text-xs">{col.label}</text>
          </DropdownMenu.Item>
        {/each}
      </DropdownMenu.Content>
    </DropdownMenu.Root>
  </box>

  <box objectName="dash-data-table" class="flex flex-col gap-3 w-full">
    <DataTable
      data={filtered}
      {columns}
      filterPlaceholder="Filter sections..."
      enableSelection={true}
      bind:selected={selectedRows}
      pageSize={10} />
  </box>

  <Drawer.Root bind:open={drawerOpen} direction="right">
    <Drawer.Content objectName="dash-drawer">
      <Drawer.Header>
        <Drawer.Title><text class="text-base font-semibold">{detail?.header ?? 'Section'}</text></Drawer.Title>
        <Drawer.Description><text class="text-sm text-muted-foreground">{detail?.type ?? ''} · {detail?.status ?? ''}</text></Drawer.Description>
      </Drawer.Header>
      <box class="flex flex-col gap-2 px-4 py-2 text-sm">
        <text class="text-foreground">Target: {detail?.target ?? '-'} · Limit: {detail?.limit ?? '-'}</text>
        <text class="text-muted-foreground">Reviewer: {detail?.reviewer ?? '-'}</text>
      </box>
      <Drawer.Footer>
        <Drawer.Close>
          {#snippet child({ props })}
            <Button {...props} variant="outline" size="sm"><text>Close</text></Button>
          {/snippet}
        </Drawer.Close>
      </Drawer.Footer>
    </Drawer.Content>
  </Drawer.Root>
</box>
