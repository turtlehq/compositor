<script>
  import Button from '../Button.svelte'
  import Checkbox from '../Checkbox.svelte'
  import Input from '../Input.svelte'
  import * as Table from '../table/index.js'
  import { cn } from '../cn.js'
  import FlexRender from './FlexRender.svelte'
  import { createSvelteTable } from './table.svelte.js'

  let {
    data = [],
    columns = [],
    rowKey = (row, i) => row?.id ?? String(i),
    filterPlaceholder = '',
    filter = $bindable(''),
    enableSelection = false,
    selected = $bindable([]),
    page = $bindable(0),
    pageSize = 0,
    emptyText = 'No results.',
    class: className = '',
    ...rest
  } = $props()

  const table = createSvelteTable({
    data: () => data,
    columns: () => columns,
    // svelte-ignore state_referenced_locally
    pageSize,
    // svelte-ignore state_referenced_locally
    rowKey,
    filter: () => filter,
    onFilterChange: (next) => (filter = next),
    selected: () => selected,
    onSelectedChange: (next) => (selected = next),
    page: () => page,
    onPageChange: (next) => (page = next),
  })

  let allVisibleSelected = $derived(
    table.pageRows.length > 0 && table.pageRows.every((entry) => table.selected.includes(entry.key)),
  )
</script>

<box {...rest} class={cn('flex flex-col gap-3 w-full', className)}>
  {#if filterPlaceholder}
    <Input
      objectName="dt-filter"
      bind:value={table.filter}
      placeholder={filterPlaceholder}
      aria-label={filterPlaceholder}
      class="max-w-sm" />
  {/if}

  <box class="flex flex-col w-full rounded-md border border-border overflow-hidden">
    <Table.Root>
      <Table.Header>
        <Table.Row>
          {#if enableSelection}
            <Table.Head class="w-10 flex-none justify-center">
              <Checkbox
                objectName="dt-select-all"
                checked={allVisibleSelected}
                aria-label="Select all"
                onclick={() => table.toggleAll()} />
            </Table.Head>
          {/if}
          {#each columns as col (col.id ?? col.accessorKey)}
            {const colId = $derived(col.id ?? col.accessorKey)}
            <Table.Head class={col.headerClass ?? ''}>
              {#if col.enableSorting !== false && col.sortable !== false}
                <button
                  type="button"
                  objectName={`dt-sort-${colId}`}
                  class="flex items-center gap-1 hover:text-foreground"
                  onclick={() => table.toggleSort(colId)}>
                  <FlexRender content={col.header ?? colId} context={{ column: col }} />
                  {#if table.sortKey === colId}
                    <icon name={table.sortDir === 'desc' ? 'arrow-down' : 'arrow-up'} class="size-3.5" />
                  {/if}
                </button>
              {:else}
                <FlexRender content={col.header ?? colId} context={{ column: col }} />
              {/if}
            </Table.Head>
          {/each}
        </Table.Row>
      </Table.Header>

      <Table.Body>
        {#each table.pageRows as entry (entry.key)}
          <Table.Row
            objectName={`dt-row-${entry.key}`}
            data-state={table.selected.includes(entry.key) ? 'selected' : undefined}>
            {#if enableSelection}
              <Table.Cell class="w-10 flex-none justify-center">
                <Checkbox
                  objectName={`dt-select-${entry.key}`}
                  checked={table.selected.includes(entry.key)}
                  aria-label={`Select row ${entry.key}`}
                  onclick={() => table.toggleRow(entry.key)} />
              </Table.Cell>
            {/if}
            {#each columns as col (col.id ?? col.accessorKey)}
              <Table.Cell class={col.cellClass ?? ''}>
                {#if col.cell}
                  <FlexRender content={col.cell} context={{ row: entry.row, value: table.cellValue(entry.row, col) }} />
                {:else}
                  <text>{String(table.cellValue(entry.row, col) ?? '')}</text>
                {/if}
              </Table.Cell>
            {/each}
          </Table.Row>
        {:else}
          <Table.Row>
            <Table.Cell class="justify-center py-6 text-muted-foreground">
              <text>{emptyText}</text>
            </Table.Cell>
          </Table.Row>
        {/each}
      </Table.Body>
    </Table.Root>
  </box>

  {#if pageSize > 0}
    <box class="flex items-center justify-between gap-2 w-full">
      <text objectName="dt-page-info" class="text-xs text-muted-foreground">
        {`Page ${table.page + 1} of ${table.pageCount}`}
      </text>
      <box class="flex items-center gap-2">
        <Button
          variant="outline"
          size="sm"
          objectName="dt-prev"
          disabled={!table.canPrev}
          onclick={() => table.prevPage()}>
          <text>Previous</text>
        </Button>
        <Button
          variant="outline"
          size="sm"
          objectName="dt-next"
          disabled={!table.canNext}
          onclick={() => table.nextPage()}>
          <text>Next</text>
        </Button>
      </box>
    </box>
  {/if}
</box>

