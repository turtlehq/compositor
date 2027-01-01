<script>
  import { getTheme, onThemeChange, setTheme } from '../../src/theme/theme.js'
  import { Badge, Button, Separator, Sidebar, toast } from '../../src/ui/index.js'

  let { title = 'Documents', totalRows = 68 } = $props()

  let scheme = $state(getTheme().scheme)
  $effect(() => onThemeChange((next) => (scheme = next.scheme)))

  function toggleScheme() {
    const next = scheme === 'dark' ? 'light' : 'dark'
    setTheme({ scheme: next })
    toast(`Switched theme to ${next} mode`)
  }
</script>

<box
  objectName="dash-header"
  class="flex h-14 shrink-0 items-center gap-2 border-b border-border bg-background px-4 lg:px-6">
  <Sidebar.Trigger class="-ms-1" />
  <Separator orientation="vertical" class="mx-2 h-4" />
  <text objectName="dash-header-title" class="text-base font-medium text-foreground truncate">{title}</text>
  <Badge variant="secondary" class="hidden sm:flex">
    <text class="text-xs tabular-nums">{totalRows} sections</text>
  </Badge>
  <box class="ms-auto flex items-center gap-2">
    <Button
      variant="ghost"
      size="sm"
      objectName="dash-theme-toggle"
      aria-label={`Switch to ${scheme === 'dark' ? 'light' : 'dark'} theme`}
      onclick={toggleScheme}>
      <icon name={scheme === 'dark' ? 'sun' : 'moon'} class="size-3.5" />
      <text class="text-xs text-muted-foreground">{scheme === 'dark' ? 'Light' : 'Dark'}</text>
    </Button>
    <Button
      variant="ghost"
      size="sm"
      objectName="dash-header-link"
      aria-label="Upstream shadcn-svelte dashboard-01 block reference"
      onclick={() => toast('Upstream block: shadcn-svelte/dashboard-01 (56/56 src/ui parity)')}>
      <text class="text-sm text-foreground">GitHub</text>
    </Button>
  </box>
</box>
