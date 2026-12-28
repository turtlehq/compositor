<script>
  import { Sidebar, Toaster, toast } from '../../src/ui/index.js'
  import AppSidebar from './app-sidebar.svelte'
  import ChartAreaInteractive from './chart-area-interactive.svelte'
  import DashboardTable from './data-table.svelte'
  import SectionCards from './section-cards.svelte'
  import SiteHeader from './site-header.svelte'
  import initialRows from './data.js'

  let open = $state(true)
  let activeSection = $state('Documents')
  let rows = $state(initialRows.map((r) => ({ ...r })))
  let filterQuery = $state('')

  function handleFilterSection(query) {
    activeSection = 'Documents'
    filterQuery = query
    toast(`Filtered table by "${query}"`)
  }
</script>

<Sidebar.Provider bind:open width={288} mobileBelow={720}>
  <AppSidebar bind:active={activeSection} onFilterSection={handleFilterSection} />
  <Sidebar.Inset class="bg-background">
    <SiteHeader title={activeSection} totalRows={rows.length} />
    <box class="flex flex-col flex-1 min-h-0 overflow-y-auto">
      <box class="flex flex-col gap-4 lg:gap-6 py-4 lg:py-6 px-4 lg:px-6">
        <SectionCards />
        <ChartAreaInteractive />
        <DashboardTable bind:rows bind:externalFilter={filterQuery} />
      </box>
    </box>
  </Sidebar.Inset>
</Sidebar.Provider>
<Toaster position="bottom-right" closeButton />
