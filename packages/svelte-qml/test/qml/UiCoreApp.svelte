<script>
  // The 14 Batch 2 standalone & composed components from src/ui, exercised identically by
  // test/qml/tst_ui_core.qml (Qt) and e2e/ui-core.spec.ts (Chromium).
  import {
    Alert,
    Badge,
    Breadcrumb,
    Button,
    ButtonGroup,
    Card,
    Empty,
    Field,
    Input,
    InputGroup,
    Item,
    Kbd,
    Resizable,
    Spinner,
    Table,
    Toaster,
    toast,
  } from '../../src/ui/index.js'

  let crumbs = $state(0)
  let query = $state('')
  let email = $state('')
  let showErr = $state(false)
  let itemClicks = $state(0)
  let undone = $state(0)
  let paneSize = $state(50)

  let state = $derived(
    [
      `crumbs=${crumbs}`,
      `query=${query}`,
      `email=${email}`,
      `err=${showErr}`,
      `items=${itemClicks}`,
      `undone=${undone}`,
      `pane=${paneSize}`,
    ].join(' '),
  )

  function openToast() {
    toast.success('Saved', {
      description: 'All good',
      duration: 0,
      action: { label: 'Undo', onClick: () => (undone += 1) },
    })
  }
</script>

<box class="flex flex-col gap-2 w-full h-full p-2 bg-background">
  <text objectName="state" class="text-foreground text-xs">{state}</text>

  <box class="flex items-center gap-2">
    <Badge objectName="badge-def"><text>New</text></Badge>
    <Badge variant="outline" objectName="badge-out"><text>Beta</text></Badge>
    <Spinner objectName="ui-spinner" />
    <Kbd.Group objectName="ui-kbd">
      <Kbd.Root><text>⌘</text></Kbd.Root>
      <Kbd.Root><text>K</text></Kbd.Root>
    </Kbd.Group>
    <ButtonGroup.Root objectName="ui-bg">
      <Button size="sm" variant="outline" onclick={openToast} objectName="toast-btn"><text>Notify</text></Button>
      <ButtonGroup.Separator />
      <ButtonGroup.Text><text>v1</text></ButtonGroup.Text>
    </ButtonGroup.Root>
  </box>

  <box class="flex gap-2 w-full">
    <Alert.Root objectName="alert-def" class="flex-1 py-2">
      <Alert.Title><text>Heads up</text></Alert.Title>
      <Alert.Description><text>Default alert</text></Alert.Description>
    </Alert.Root>
    <Alert.Root variant="destructive" objectName="alert-dest" class="flex-1 py-2">
      <Alert.Title><text>Error</text></Alert.Title>
      <Alert.Description><text>Destructive alert</text></Alert.Description>
    </Alert.Root>
  </box>

  <Breadcrumb.Root objectName="ui-breadcrumb">
    <Breadcrumb.List>
      <Breadcrumb.Item>
        <Breadcrumb.Link objectName="bc-home" onclick={() => (crumbs += 1)}><text>Home</text></Breadcrumb.Link>
      </Breadcrumb.Item>
      <Breadcrumb.Separator />
      <Breadcrumb.Item>
        <Breadcrumb.Ellipsis />
      </Breadcrumb.Item>
      <Breadcrumb.Separator />
      <Breadcrumb.Item>
        <Breadcrumb.Page><text>Docs</text></Breadcrumb.Page>
      </Breadcrumb.Item>
    </Breadcrumb.List>
  </Breadcrumb.Root>

  <Card.Root objectName="ui-card" class="gap-2 py-2">
    <Card.Header class="px-3">
      <Card.Title><text>Summary</text></Card.Title>
      <Card.Description><text>Card description</text></Card.Description>
    </Card.Header>
    <Card.Content class="px-3">
      <Table.Root objectName="ui-table">
        <Table.Header>
          <Table.Row>
            <Table.Head objectName="th-a"><text>Name</text></Table.Head>
            <Table.Head objectName="th-b"><text>Role</text></Table.Head>
          </Table.Row>
        </Table.Header>
        <Table.Body>
          <Table.Row objectName="tr-1">
            <Table.Cell><text>Ada</text></Table.Cell>
            <Table.Cell><text>Admin</text></Table.Cell>
          </Table.Row>
          <Table.Row objectName="tr-2">
            <Table.Cell><text>Linus</text></Table.Cell>
            <Table.Cell><text>Owner</text></Table.Cell>
          </Table.Row>
        </Table.Body>
        <Table.Footer>
          <Table.Row>
            <Table.Cell><text>Total</text></Table.Cell>
            <Table.Cell><text>2</text></Table.Cell>
          </Table.Row>
        </Table.Footer>
        <Table.Caption><text>Members</text></Table.Caption>
      </Table.Root>
    </Card.Content>
    <Card.Footer class="px-3">
      <InputGroup.Root class="flex-1">
        <InputGroup.Addon><text>Q</text></InputGroup.Addon>
        <InputGroup.Input bind:value={query} objectName="ig-input" placeholder="Search" />
        <InputGroup.Button objectName="ig-clear" onclick={() => (query = '')}><text>Clear</text></InputGroup.Button>
      </InputGroup.Root>
    </Card.Footer>
  </Card.Root>

  <box class="flex gap-2 w-full">
    <Field.Set class="flex-1 gap-2">
      <Field.Legend><text>Account</text></Field.Legend>
      <Field.Group class="gap-1">
        <Field.Field invalid={showErr}>
          <Field.Label for="fld-email" objectName="fld-label"><text>Email</text></Field.Label>
          <Input id="fld-email" bind:value={email} objectName="fld-email" />
          <Field.Description><text>Used for alerts</text></Field.Description>
          <Field.Error objectName="fld-error" errors={showErr ? ['Invalid email'] : []} />
        </Field.Field>
        <Button size="sm" variant="outline" objectName="err-btn" onclick={() => (showErr = !showErr)}>
          <text>Toggle error</text>
        </Button>
      </Field.Group>
    </Field.Set>

    <Empty.Root objectName="ui-empty" class="flex-1 gap-2 p-2">
      <Empty.Header class="gap-1">
        <Empty.Media variant="icon" class="size-7 mb-0"><icon name="info" class="size-4" /></Empty.Media>
        <Empty.Title class="text-sm"><text>No items</text></Empty.Title>
        <Empty.Description class="text-xs"><text>Nothing here yet</text></Empty.Description>
      </Empty.Header>
    </Empty.Root>
  </box>

  <Item.Group objectName="ui-items">
    <Item.Root variant="outline" size="sm">
      <Item.Media variant="icon"><icon name="check" class="size-4" /></Item.Media>
      <Item.Content>
        <Item.Title><text>Release</text></Item.Title>
        <Item.Description><text>Ready to ship</text></Item.Description>
      </Item.Content>
      <Item.Actions>
        <Button size="sm" objectName="item-act" onclick={() => (itemClicks += 1)}><text>Run</text></Button>
      </Item.Actions>
    </Item.Root>
  </Item.Group>

  <box class="w-[400px] h-14 border border-border rounded-md overflow-hidden">
    <Resizable.PaneGroup direction="horizontal" onLayout={(sizes) => (paneSize = sizes[0])}>
      <Resizable.Pane defaultSize={50} minSize={20} maxSize={80} objectName="pane-a" class="items-center justify-center bg-muted">
        <text class="text-xs text-foreground">A</text>
      </Resizable.Pane>
      <Resizable.Handle withHandle objectName="pane-handle" />
      <Resizable.Pane defaultSize={50} minSize={20} maxSize={80} objectName="pane-b" class="items-center justify-center bg-card">
        <text class="text-xs text-foreground">B</text>
      </Resizable.Pane>
    </Resizable.PaneGroup>
  </box>

  <Toaster closeButton />
</box>

