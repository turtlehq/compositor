<script>
  import { Badge, Card } from '../../src/ui/index.js'

  const CARDS = [
    {
      title: 'Total Revenue',
      value: '$1,250.00',
      delta: '+12.5%',
      up: true,
      note: 'Trending up this month',
      detail: 'Visitors for the last 6 months',
    },
    {
      title: 'New Customers',
      value: '1,234',
      delta: '-20%',
      up: false,
      note: 'Down 20% this period',
      detail: 'Acquisition needs attention',
    },
    {
      title: 'Active Accounts',
      value: '45,678',
      delta: '+12.5%',
      up: true,
      note: 'Strong user retention',
      detail: 'Engagement exceeds targets',
    },
    {
      title: 'Growth Rate',
      value: '4.5%',
      delta: '+4.5%',
      up: true,
      note: 'Steady performance increase',
      detail: 'Meets growth projections',
    },
  ]
</script>

<box class="grid grid-cols-1 gap-4 md:grid-cols-2 lg:grid-cols-4" objectName="dash-cards">
  {#each CARDS as card (card.title)}
    <Card.Root class="gap-3 py-4">
      <Card.Header>
        <Card.Description><text class="text-xs text-muted-foreground">{card.title}</text></Card.Description>
        <box class="flex items-center justify-between gap-2">
          <Card.Title><text class="text-2xl font-semibold tabular-nums text-foreground">{card.value}</text></Card.Title>
          <Card.Action>
            <Badge variant="outline" aria-label={`${card.title} change ${card.delta}`}>
              <icon name={card.up ? 'arrow-up' : 'arrow-down'} class="size-3.5" />
              <text class="text-xs tabular-nums">{card.delta}</text>
            </Badge>
          </Card.Action>
        </box>
      </Card.Header>
      <Card.Footer class="flex-col items-start gap-1 text-xs">
        <box class="flex items-center gap-1.5 font-medium text-foreground">
          <text>{card.note}</text>
          <icon name={card.up ? 'arrow-up' : 'arrow-down'} class="size-3.5" />
        </box>
        <text class="text-muted-foreground">{card.detail}</text>
      </Card.Footer>
    </Card.Root>
  {/each}
</box>
