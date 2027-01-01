<script>
  import { Button, Card, Chart, Select, ToggleGroup } from '../../src/ui/index.js'
  import { chartData } from './chart-data.js'

  const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec']
  const ALL = chartData.map((row) => {
    const d = row.date
    return {
      label: `${MONTHS[d.getMonth()]} ${d.getDate()}`,
      desktop: row.desktop,
      mobile: row.mobile,
    }
  })

  const PERIODS = [
    { value: '7d', label: 'Last 7 days' },
    { value: '30d', label: 'Last 30 days' },
    { value: '90d', label: 'Last 90 days' },
  ]

  let period = $state('30d')
  let seriesSelection = $state(['desktop', 'mobile'])

  let rows = $derived(ALL.slice(-(period === '7d' ? 7 : period === '30d' ? 30 : 90)))
  // Sample to ~11 unique-keyed points; LineChart thins axis ticks to maxTicks=7.
  let chartRows = $derived.by(() => {
    const step = Math.max(1, Math.ceil(rows.length / 10))
    const picked = rows.filter((_, i) => i % step === 0)
    if (picked[picked.length - 1] !== rows[rows.length - 1]) picked.push(rows[rows.length - 1])
    return picked
  })
  let series = $derived(
    ['desktop', 'mobile']
      .filter((key) => seriesSelection.includes(key))
      .map((key) => ({ key, label: key === 'desktop' ? 'Desktop' : 'Mobile' })),
  )

  // Derived from active theme tokens (--color-blue, --color-green) via Chart.Container.
  const chartConfig = {
    desktop: { label: 'Desktop', token: 'blue' },
    mobile: { label: 'Mobile', token: 'green' },
  }
</script>

<Card.Root class="gap-3 py-4" objectName="dash-chart-card">
  <Card.Header class="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
    <box class="flex flex-col gap-1">
      <Card.Title><text class="text-base font-semibold text-foreground">Total Visitors</text></Card.Title>
      <Card.Description>
        <text class="text-sm text-muted-foreground">
          For the last {period === '7d' ? '7' : period === '30d' ? '30' : '90'} days
        </text>
      </Card.Description>
    </box>
    <box class="flex flex-wrap items-center gap-2">
      <ToggleGroup.Root
        type="multiple"
        bind:value={seriesSelection}
        variant="outline"
        aria-label="Visible visitor series"
        class="gap-1">
        <ToggleGroup.Item value="desktop" aria-label="Toggle Desktop series" class="h-8 px-3">
          <text class="text-xs">Desktop</text>
        </ToggleGroup.Item>
        <ToggleGroup.Item value="mobile" aria-label="Toggle Mobile series" class="h-8 px-3">
          <text class="text-xs">Mobile</text>
        </ToggleGroup.Item>
      </ToggleGroup.Root>
      <Select.Root type="single" bind:value={period} items={PERIODS}>
        <Select.Trigger
          size="sm"
          objectName="dash-chart-period"
          aria-label="Select period"
          class="w-40">
          <Select.Value placeholder="Last 30 days" />
        </Select.Trigger>
        <Select.Content align="end" class="w-40">
          {#each PERIODS as item (item.value)}
            <Select.Item
              value={item.value}
              label={item.label}
              objectName={`dash-period-${item.value}`} />
          {/each}
        </Select.Content>
      </Select.Root>
    </box>
  </Card.Header>
  <Card.Content>
    <Chart.Container config={chartConfig} objectName="dash-area-chart">
      {#if series.length === 0}
        <box
          objectName="dash-chart-empty"
          role="status"
          class="flex flex-col items-center justify-center gap-2 rounded-md border border-border bg-muted/20 py-14 px-4">
          <text class="text-sm font-medium text-foreground">No visitor series selected</text>
          <text class="text-xs text-muted-foreground">Enable Desktop or Mobile above to plot visitor counts.</text>
          <Button
            variant="outline"
            size="sm"
            objectName="dash-chart-reset"
            onclick={() => (seriesSelection = ['desktop', 'mobile'])}>
            <text class="text-xs">Show both series</text>
          </Button>
        </box>
      {:else}
        <Chart.AreaChart data={chartRows} {series} width={640} height={220} maxTicks={7} />
        <Chart.Tooltip class="absolute top-2 left-3 z-10 pointer-events-none" />
      {/if}
    </Chart.Container>
  </Card.Content>
</Card.Root>
