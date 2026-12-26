<script>
  import { Button, Input, Separator, Sheet, Sidebar, Skeleton } from '../src/ui/index.js'

  let { title } = $props()
  let name = $state('')
</script>

<box class="flex h-12 shrink-0 items-center gap-2 px-3">
  <Sidebar.Trigger />
  <Separator orientation="vertical" class="h-4 self-center" />
  <text objectName="title" class="text-sm font-medium text-foreground truncate">{title}</text>
</box>
<Separator />
<box class="flex flex-1 min-h-0 flex-col gap-4 p-4 overflow-y-auto">
  <box class="flex flex-wrap items-center gap-2">
    <Button><text>Default</text></Button>
    <Button variant="secondary"><text>Secondary</text></Button>
    <Button variant="outline"><icon name="plus" class="size-4" /><text>Outline</text></Button>
    <Button variant="ghost"><text>Ghost</text></Button>
    <Button variant="destructive" size="sm"><text>Delete</text></Button>
    <Button disabled><text>Disabled</text></Button>
  </box>
  <Input bind:value={name} placeholder="Your name" aria-label="Your name" />
  <box class="flex items-center gap-3">
    <Skeleton class="size-10 rounded-full" />
    <box class="flex flex-1 flex-col gap-2">
      <Skeleton class="h-4 w-40" />
      <Skeleton class="h-4 w-24" />
    </box>
  </box>
  <box class="flex gap-2">
    {#each ['left', 'right', 'top', 'bottom'] as side (side)}
      <Sheet.Root>
        <Sheet.Trigger>
          {#snippet child({ props, attach })}
            <box {@attach attach}>
              <Button {...props} variant="outline" size="sm"><text>{`Sheet ${side}`}</text></Button>
            </box>
          {/snippet}
        </Sheet.Trigger>
        <Sheet.Content {side}>
          <Sheet.Header>
            <Sheet.Title><text class="text-sm font-semibold text-foreground">Sheet</text></Sheet.Title>
            <Sheet.Description><text class="text-xs text-muted-foreground w-full">It slides in from this side.</text></Sheet.Description>
          </Sheet.Header>
        </Sheet.Content>
      </Sheet.Root>
    {/each}
  </box>
</box>
