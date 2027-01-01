<script>
  import SidebarHeader from '@turtle/svelte-qml/ui/sidebar/Header.svelte'
  import SidebarContent from '@turtle/svelte-qml/ui/sidebar/Content.svelte'
  import { AGENT_LENS } from '../model/lenses.js'

  let { width } = $props()
</script>

<box {width} class="relative flex flex-col h-full overflow-hidden">
  <SidebarHeader class="flex flex-row items-center justify-between gap-2 px-3 py-0 h-9 shrink-0">
    <text objectName="sidebar-right-title" class="text-[10px] font-semibold uppercase tracking-wide text-[var(--hl-muted)]">Turtle</text>
    <text class="text-[10px] text-[var(--hl-muted)]">Agent</text>
  </SidebarHeader>
  <SidebarContent class="items-center justify-center gap-2 px-4 text-center overflow-hidden">
    <box objectName="agent-panel" class="relative flex flex-col flex-1 min-h-0 min-w-0 items-center justify-center gap-2 text-center">
      <icon name={AGENT_LENS.icon} class="w-5 h-5 text-[var(--hl-accent)]" />
      <text objectName="agent-panel-label" class="text-sm font-medium text-[var(--hl-fg)]">Turtle agent</text>
      <text class="text-xs text-[var(--hl-muted)]">Ask anything about your workspace.</text>
    </box>
  </SidebarContent>
</box>
