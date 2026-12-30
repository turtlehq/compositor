<script>
  // The final 6 shadcn-svelte components in src/ui (Drawer, Carousel, DataTable, Chart, Form, NativeSelect).
  // Exercised identically by test/qml/tst_ui_extra.qml (Qt) and e2e/ui-extra.spec.ts (Chromium).
  import {
    Button,
    Carousel,
    Chart,
    DataTable,
    Drawer,
    Form,
    Input,
    NativeSelect,
    createForm,
  } from '../../src/ui/index.js'

  let drawerOpen = $state(false)
  let carouselApi = $state(null)
  let slideIdx = $derived(carouselApi?.selectedScrollSnap ?? 0)

  const rows = [
    { id: '1', name: 'Charlie', role: 'Dev' },
    { id: '2', name: 'Ada', role: 'Admin' },
    { id: '3', name: 'Bob', role: 'Ops' },
    { id: '4', name: 'Dana', role: 'Lead' },
  ]
  const columns = [
    { accessorKey: 'name', header: 'Name' },
    { accessorKey: 'role', header: 'Role' },
  ]
  let selectedRows = $state([])

  const chartData = [
    { label: 'Mon', views: 20, clicks: 8 },
    { label: 'Tue', views: 50, clicks: 22 },
    { label: 'Wed', views: 35, clicks: 15 },
  ]
  const chartConfig = {
    views: { label: 'Views', color: '#2563eb' },
    clicks: { label: 'Clicks', color: '#16a34a' },
  }
  const series = [{ key: 'views' }, { key: 'clicks' }]

  let submitted = $state(0)
  const form = createForm({
    initialValues: { email: '' },
    validate(values) {
      if (!values.email.trim()) return { email: 'Email is required' }
      return {}
    },
    onSubmit() {
      submitted += 1
    },
  })

  let fruit = $state('')

  let state = $derived(
    [
      `drawer=${drawerOpen}`,
      `slide=${slideIdx}`,
      `sel=${selectedRows.join('+')}`,
      `submitted=${submitted}`,
      `fruit=${fruit}`,
    ].join(' '),
  )
</script>

<box class="flex flex-col gap-3 w-full h-full p-2 bg-background">
  <text objectName="state" class="text-foreground text-xs">{state}</text>

  <box class="flex items-center gap-3">
    <Drawer.Root bind:open={drawerOpen} direction="bottom">
      <Drawer.Trigger>
        {#snippet child({ props })}
          <Button {...props} variant="outline" size="sm" objectName="drawer-open">
            <text>Open Drawer</text>
          </Button>
        {/snippet}
      </Drawer.Trigger>
      <Drawer.Content objectName="drawer-content">
        <Drawer.Header>
          <Drawer.Title><text>Sheet Drawer</text></Drawer.Title>
          <Drawer.Description><text>Drag down or close</text></Drawer.Description>
        </Drawer.Header>
        <Drawer.Footer>
          <Drawer.Close>
            {#snippet child({ props })}
              <Button {...props} variant="outline" objectName="drawer-close">
                <text>Close Drawer</text>
              </Button>
            {/snippet}
          </Drawer.Close>
        </Drawer.Footer>
      </Drawer.Content>
    </Drawer.Root>

    <NativeSelect.Root bind:value={fruit} placeholder="Pick fruit" objectName="fruit-select" class="w-40">
      <NativeSelect.Option value="apple" label="Apple" />
      <NativeSelect.OptGroup label="Tropical">
        <NativeSelect.Option value="banana" label="Banana" />
        <NativeSelect.Option value="mango" label="Mango" />
      </NativeSelect.OptGroup>
    </NativeSelect.Root>
  </box>

  <box class="flex items-center gap-2 w-full">
    <Carousel.Root setApi={(api) => (carouselApi = api)} objectName="ui-carousel" class="flex-row items-center gap-2">
      <Carousel.Previous objectName="car-prev" />
      <box class="w-[240px]">
        <Carousel.Content objectName="car-viewport">
          <Carousel.Item class="h-12 items-center justify-center bg-muted rounded-md">
            <text class="text-sm text-foreground">Slide 1</text>
          </Carousel.Item>
          <Carousel.Item class="h-12 items-center justify-center bg-secondary rounded-md">
            <text class="text-sm text-foreground">Slide 2</text>
          </Carousel.Item>
          <Carousel.Item class="h-12 items-center justify-center bg-accent rounded-md">
            <text class="text-sm text-foreground">Slide 3</text>
          </Carousel.Item>
        </Carousel.Content>
      </box>
      <Carousel.Next objectName="car-next" />
    </Carousel.Root>
  </box>

  <DataTable
    data={rows}
    {columns}
    filterPlaceholder="Filter people"
    enableSelection={true}
    bind:selected={selectedRows}
    pageSize={2} />

  <box class="flex gap-3 w-full">
    <Chart.Container config={chartConfig} objectName="chart-bar" class="flex-1">
      <Chart.BarChart data={chartData} {series} height={60} />
      <Chart.Tooltip />
    </Chart.Container>

    <Chart.Container config={chartConfig} objectName="chart-area" class="flex-1">
      <Chart.AreaChart data={chartData} {series} width={200} height={60} />
    </Chart.Container>
  </box>

  <Form.Fieldset class="w-80">
    <Form.Legend><text>Subscribe</text></Form.Legend>
    <Form.Field {form} name="email">
      <Form.Label objectName="form-email-label"><text>Email</text></Form.Label>
      <Form.Control>
        {#snippet children({ props })}
          <Input
            {...props}
            objectName="form-email"
            value={form.values.email}
            oninput={(e) => form.setValue('email', e.target.value)} />
        {/snippet}
      </Form.Control>
      <Form.Description><text>We never spam</text></Form.Description>
      <Form.FieldErrors objectName="form-email-error" />
    </Form.Field>
    <Form.Button {form} objectName="form-submit" size="sm" class="self-start">
      <text>Submit</text>
    </Form.Button>
  </Form.Fieldset>
</box>

