<script>
  import {
    Badge,
    Button,
    DataTable,
    DropdownMenu,
    Drawer,
    Input,
    Label,
    Tabs,
    renderSnippet,
    toast,
  } from '../../src/ui/index.js'

  let { rows = $bindable([]), externalFilter = $bindable('') } = $props()

  let tab = $state('Outline')
  let shown = $state(['header', 'type', 'status', 'target', 'limit', 'reviewer'])
  let selectedRows = $state([])
  let tablePage = $state(0)
  let detail = $state(null)
  let drawerMode = $state('view')
  let drawerOpen = $state(false)
  let draftTarget = $state('')
  let draftLimit = $state('')
  let draftReviewer = $state('')

  const ALL = [
    { key: 'header', label: 'Header', headerClass: 'flex-[2] min-w-[160px]', cellClass: 'flex-[2] min-w-[160px]' },
    { key: 'type', label: 'Section Type', headerClass: 'w-40 flex-none', cellClass: 'w-40 flex-none' },
    { key: 'status', label: 'Status', headerClass: 'w-28 flex-none', cellClass: 'w-28 flex-none' },
    { key: 'target', label: 'Target', headerClass: 'w-16 flex-none justify-end', cellClass: 'w-16 flex-none justify-end' },
    { key: 'limit', label: 'Limit', headerClass: 'w-16 flex-none justify-end', cellClass: 'w-16 flex-none justify-end' },
    { key: 'reviewer', label: 'Reviewer', headerClass: 'w-36 flex-none', cellClass: 'w-36 flex-none' },
  ]
  const TABS = ['Outline', 'In Process', 'Done']

  let filtered = $derived(tab === 'Outline' ? rows : rows.filter((r) => r.status === tab))

  function countFor(name) {
    return name === 'Outline' ? rows.length : rows.filter((r) => r.status === name).length
  }

  function onTabChange(next) {
    if (next === tab) return
    tab = next
    tablePage = 0
    selectedRows = []
  }

  function buildColumns() {
    const base = ALL.filter((c) => shown.includes(c.key)).map((c) => ({
      accessorKey: c.key,
      header: c.label,
      headerClass: c.headerClass,
      cellClass: c.cellClass,
      ...(c.key === 'status' ? { cell: (ctx) => renderSnippet(statusCell, ctx) } : {}),
      ...(c.key === 'type' ? { cell: (ctx) => renderSnippet(typeCell, ctx) } : {}),
      ...(c.key === 'reviewer' ? { cell: (ctx) => renderSnippet(reviewerCell, ctx) } : {}),
      ...(c.key === 'header' ? { cell: (ctx) => renderSnippet(headerCell, ctx) } : {}),
      ...(c.key === 'target' || c.key === 'limit' ? { cell: (ctx) => renderSnippet(numericCell, ctx) } : {}),
    }))
    return [
      ...base,
      {
        id: 'actions',
        header: '',
        sortable: false,
        headerClass: 'w-10 flex-none justify-end',
        cellClass: 'w-10 flex-none justify-end',
        cell: (ctx) => renderSnippet(actionCell, ctx),
      },
    ]
  }
  let columns = $derived(buildColumns())

  function toggleColumn(key) {
    if (shown.includes(key)) {
      if (shown.length <= 1) {
        toast('Keep at least one data column visible')
        return
      }
      shown = shown.filter((k) => k !== key)
    } else {
      shown = ALL.map((c) => c.key).filter((k) => shown.includes(k) || k === key)
    }
  }

  function openDetail(row, mode = 'view') {
    detail = row
    drawerMode = mode
    draftTarget = String(row?.target ?? '')
    draftLimit = String(row?.limit ?? '')
    draftReviewer = String(row?.reviewer ?? '')
    drawerOpen = true
  }

  function saveDetail() {
    if (!detail) return
    rows = rows.map((r) =>
      r.id === detail.id
        ? {
            ...r,
            target: draftTarget.trim() || r.target,
            limit: draftLimit.trim() || r.limit,
            reviewer: draftReviewer.trim() || r.reviewer,
          }
        : r,
    )
    detail = rows.find((r) => r.id === detail.id) ?? detail
    drawerOpen = false
    toast(`Saved targets for "${detail.header}"`)
  }

  function flipRowStatus(row) {
    const nextStatus = row.status === 'Done' ? 'In Process' : 'Done'
    rows = rows.map((r) => (r.id === row.id ? { ...r, status: nextStatus } : r))
    toast(`Marked "${row.header}" as ${nextStatus}`)
  }

  function markSelectedDone() {
    const ids = new Set(selectedRows)
    const count = ids.size
    if (count === 0) return
    rows = rows.map((r) => (ids.has(String(r.id)) ? { ...r, status: 'Done' } : r))
    selectedRows = []
    toast(`Marked ${count} section${count === 1 ? '' : 's'} Done`)
  }
</script>

{#snippet statusCell({ value })}
  <Badge variant={value === 'Done' ? 'default' : 'secondary'} class="max-w-full overflow-hidden">
    <text class="text-xs truncate">{String(value ?? '')}</text>
  </Badge>
{/snippet}

{#snippet typeCell({ value })}
  <Badge variant="outline" class="max-w-full overflow-hidden">
    <text class="text-xs truncate">{String(value ?? '')}</text>
  </Badge>
{/snippet}

{#snippet headerCell({ row, value })}
  <button
    type="button"
    class="flex min-w-0 max-w-full bg-transparent border-0 p-0 text-left cursor-pointer hover:underline outline-none focus-visible:underline"
    onclick={() => openDetail(row, 'view')}>
    <text class="text-sm font-medium text-foreground truncate">{String(value ?? '')}</text>
  </button>
{/snippet}

{#snippet numericCell({ value })}
  <text class="text-xs tabular-nums text-foreground">{String(value ?? '')}</text>
{/snippet}

{#snippet reviewerCell({ value })}
  <box class="flex items-center gap-2 min-w-0 max-w-full">
    <icon name="user" class="size-3.5 shrink-0 text-muted-foreground" />
    <text class="text-xs text-foreground truncate">{String(value ?? '')}</text>
  </box>
{/snippet}

{#snippet actionCell({ row })}
  <DropdownMenu.Root>
    <DropdownMenu.Trigger>
      {#snippet child({ props })}
        <Button
          {...props}
          variant="ghost"
          size="icon-sm"
          aria-label={`Actions for ${row.header}`}
          objectName={`row-menu-${row.id}`}>
          <icon name="more-vertical" class="size-4" />
        </Button>
      {/snippet}
    </DropdownMenu.Trigger>
    <DropdownMenu.Content align="end" class="w-44 p-1 bg-popover border border-border rounded-md">
      <DropdownMenu.Item
        class="flex h-7 items-center gap-2 px-2 data-[highlighted]:bg-accent"
        onclick={() => openDetail(row, 'view')}>
        <icon name="eye" class="size-3.5" />
        <text class="text-xs">View details</text>
      </DropdownMenu.Item>
      <DropdownMenu.Item
        class="flex h-7 items-center gap-2 px-2 data-[highlighted]:bg-accent"
        onclick={() => openDetail(row, 'edit')}>
        <icon name="edit" class="size-3.5" />
        <text class="text-xs">Edit targets</text>
      </DropdownMenu.Item>
      <DropdownMenu.Separator class="my-1 h-px bg-border" />
      <DropdownMenu.Item
        class="flex h-7 items-center gap-2 px-2 data-[highlighted]:bg-accent"
        onclick={() => flipRowStatus(row)}>
        <icon name="check" class="size-3.5" />
        <text class="text-xs">{row.status === 'Done' ? 'Move to In Process' : 'Mark Done'}</text>
      </DropdownMenu.Item>
    </DropdownMenu.Content>
  </DropdownMenu.Root>
{/snippet}

<box class="flex flex-col gap-3 w-full" objectName="dash-table">
  <box class="flex flex-wrap items-center justify-between gap-2">
    <Tabs.Root value={tab} onValueChange={onTabChange}>
      <Tabs.List aria-label="Filter sections by status">
        {#each TABS as name (name)}
          <Tabs.Trigger value={name} objectName={`dash-tab-${name}`} class="gap-1.5">
            <text class="text-xs">{name}</text>
            <text class="text-xs tabular-nums text-muted-foreground">{countFor(name)}</text>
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
      <DropdownMenu.Content align="end" class="w-48 p-1 bg-popover border border-border rounded-md">
        {#each ALL as col (col.key)}
          <DropdownMenu.Item
            disabled={shown.length <= 1 && shown.includes(col.key)}
            class="flex h-7 items-center gap-2 px-2 data-[highlighted]:bg-accent data-[disabled]:opacity-40"
            onclick={() => toggleColumn(col.key)}>
            <icon name="check" class={['size-3.5', !shown.includes(col.key) && 'opacity-0']} />
            <text class="text-xs">{col.label}</text>
          </DropdownMenu.Item>
        {/each}
        {#if shown.length < ALL.length}
          <DropdownMenu.Separator class="my-1 h-px bg-border" />
          <DropdownMenu.Item
            objectName="dash-columns-reset"
            class="flex h-7 items-center gap-2 px-2 data-[highlighted]:bg-accent"
            onclick={() => (shown = ALL.map((c) => c.key))}>
            <icon name="layers" class="size-3.5" />
            <text class="text-xs">Show all columns</text>
          </DropdownMenu.Item>
        {/if}
      </DropdownMenu.Content>
    </DropdownMenu.Root>
  </box>

  {#if selectedRows.length > 0}
    <box
      objectName="dash-bulk-bar"
      role="region"
      aria-label="Selected section actions"
      class="flex flex-wrap items-center justify-between gap-2 rounded-md border border-border bg-muted/40 px-3 py-2">
      <text class="text-xs font-medium text-foreground tabular-nums">
        {selectedRows.length} of {filtered.length} section{selectedRows.length === 1 ? '' : 's'} selected
      </text>
      <box class="flex items-center gap-2">
        <Button variant="default" size="sm" objectName="dash-bulk-done" onclick={markSelectedDone}>
          <icon name="check" class="size-3.5" />
          <text class="text-xs">Mark Done</text>
        </Button>
        <Button variant="ghost" size="sm" objectName="dash-bulk-clear" onclick={() => (selectedRows = [])}>
          <text class="text-xs">Clear</text>
        </Button>
      </box>
    </box>
  {/if}

  <DataTable
    objectName="dash-data-table"
    data={filtered}
    {columns}
    filterPlaceholder="Filter sections..."
    bind:filter={externalFilter}
    enableSelection={true}
    bind:selected={selectedRows}
    bind:page={tablePage}
    emptyText="No sections match your current filter."
    pageSize={10} />

  <Drawer.Root bind:open={drawerOpen} direction="right">
    <Drawer.Content objectName="dash-drawer">
      <Drawer.Header>
        <Drawer.Title><text class="text-base font-semibold">{detail?.header ?? 'Section'}</text></Drawer.Title>
        <Drawer.Description>
          <text class="text-sm text-muted-foreground">{detail?.type ?? ''} · {detail?.status ?? ''}</text>
        </Drawer.Description>
      </Drawer.Header>

      {#if drawerMode === 'edit'}
        <box class="flex flex-col gap-3 px-4 py-2">
          <box class="flex flex-col gap-1.5">
            <Label for="dash-edit-target"><text class="text-xs">Target</text></Label>
            <Input id="dash-edit-target" objectName="dash-edit-target" bind:value={draftTarget} aria-label="Target" />
          </box>
          <box class="flex flex-col gap-1.5">
            <Label for="dash-edit-limit"><text class="text-xs">Limit</text></Label>
            <Input id="dash-edit-limit" objectName="dash-edit-limit" bind:value={draftLimit} aria-label="Limit" />
          </box>
          <box class="flex flex-col gap-1.5">
            <Label for="dash-edit-reviewer"><text class="text-xs">Reviewer</text></Label>
            <Input id="dash-edit-reviewer" objectName="dash-edit-reviewer" bind:value={draftReviewer} aria-label="Reviewer" />
          </box>
        </box>
        <Drawer.Footer class="flex-row justify-end gap-2">
          <Button variant="default" size="sm" objectName="dash-edit-save" onclick={saveDetail}>
            <text>Save changes</text>
          </Button>
          <Drawer.Close>
            {#snippet child({ props })}
              <Button {...props} variant="outline" size="sm"><text>Cancel</text></Button>
            {/snippet}
          </Drawer.Close>
        </Drawer.Footer>
      {:else}
        <box class="flex flex-col gap-2 px-4 py-2 text-sm">
          <text class="text-foreground">Target: {detail?.target ?? '-'} · Limit: {detail?.limit ?? '-'}</text>
          <text class="text-muted-foreground">Reviewer: {detail?.reviewer ?? '-'}</text>
        </box>
        <Drawer.Footer class="flex-row justify-end gap-2">
          <Button variant="secondary" size="sm" onclick={() => (drawerMode = 'edit')}>
            <text>Edit targets</text>
          </Button>
          <Drawer.Close>
            {#snippet child({ props })}
              <Button {...props} variant="outline" size="sm"><text>Close</text></Button>
            {/snippet}
          </Drawer.Close>
        </Drawer.Footer>
      {/if}
    </Drawer.Content>
  </Drawer.Root>
</box>
