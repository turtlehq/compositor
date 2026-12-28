<script>
  import { Card, Chart, Select, ToggleGroup } from '../../src/ui/index.js'
  import { chartData } from './chart-data.js'

  // Date-scaled labels from the upstream sample data.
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
  // Sample to ~10 points so x-axis labels stay readable, with unique keys.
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

  const chartConfig = {
    desktop: { label: 'Desktop', color: '#2563eb' },
    mobile: { label: 'Mobile', color: '#16a34a' },
  }
</script>

<Card.Root class="gap-3 py-4" objectName="dash-chart-card">
  <Card.Header class="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
    <box class="flex flex-col gap-1">
      <Card.Title><text class="text-base font-semibold text-foreground">Total Visitors</text></Card.Title>
      <Card.Description><text class="text-sm text-muted-foreground">For the last {period === '7d' ? '7' : period === '30d' ? '30' : '90'} days</text></Card.Description>
    </box>
    <box class="flex flex-wrap items-center gap-2">
      <ToggleGroup.Root type="multiple" bind:value={seriesSelection} variant="outline" class="gap-1">
        <ToggleGroup.Item value="desktop" class="h-8 px-3"><text class="text-xs">Desktop</text></ToggleGroup.Item>
        <ToggleGroup.Item value="mobile" class="h-8 px-3"><text class="text-xs">Mobile</text></ToggleGroup.Item>
      </ToggleGroup.Root>
      <Select.Root type="single" bind:value={period} items={PERIODS}>
        <Select.Trigger objectName="dash-chart-period" aria-label="Select period" class="flex h-8 w-36 items-center justify-between rounded-md border border-border px-3">
          <Select.Value placeholder="Last 30 days" />
          <icon name="chevron-down" class="size-3.5" />
        </Select.Trigger>
        <Select.Content align="end" class="w-40 bg-popover border border-border rounded-md p-1">
          {#each PERIODS as item (item.value)}
            <Select.Item value={item.value} objectName={`dash-period-${item.value}`} class="flex h-7 items-center px-2 data-[highlighted]:bg-accent">
              {#snippet children({ selected })}
                <text class="text-xs">{item.label}{selected ? ' *' : ''}</text>
              {/snippet}
            </Select.Item>
          {/each}
        </Select.Content>
      </Select.Root>
    </box>
  </Card.Header>
  <Card.Content>
    <Chart.Container config={chartConfig} objectName="dash-area-chart">
      <Chart.AreaChart data={chartRows} {series} width={640} height={220} />
      <Chart.Tooltip />
    </Chart.Container>
  </Card.Content>
</Card.Root>
