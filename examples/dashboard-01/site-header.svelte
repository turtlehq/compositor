<script>
  import { Button, Separator, Sidebar } from '../../src/ui/index.js'
</script>

<box
  objectName="dash-header"
  class="flex h-14 shrink-0 items-center gap-2 border-b border-border bg-background px-4 lg:px-6">
  <Sidebar.Trigger class="-ms-1" />
  <Separator orientation="vertical" class="mx-2 h-4" />
  <text class="text-base font-medium text-foreground">Documents</text>
  <box class="ms-auto flex items-center gap-2">
    <Button variant="ghost" size="sm" objectName="dash-header-link">
      <text class="text-sm text-foreground">GitHub</text>
    </Button>
  </box>
</box>
