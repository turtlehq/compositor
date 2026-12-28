<script>
  import { Sidebar } from '../../src/ui/index.js'
  import AppSidebar from './app-sidebar.svelte'
  import ChartAreaInteractive from './chart-area-interactive.svelte'
  import DashboardTable from './data-table.svelte'
  import SectionCards from './section-cards.svelte'
  import SiteHeader from './site-header.svelte'
  import rows from './data.js'

  let open = $state(true)
</script>

<Sidebar.Provider bind:open width={288} mobileBelow={720}>
  <AppSidebar />
  <Sidebar.Inset class="bg-background">
    <SiteHeader />
    <box class="flex flex-col flex-1 min-h-0 overflow-y-auto">
      <box class="flex flex-col gap-4 lg:gap-6 py-4 lg:py-6 px-4 lg:px-6">
        <SectionCards />
        <ChartAreaInteractive />
        <DashboardTable {rows} />
      </box>
    </box>
  </Sidebar.Inset>
</Sidebar.Provider>
