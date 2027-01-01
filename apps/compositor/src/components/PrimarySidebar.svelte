<script>
  import Input from '@turtle/svelte-qml/ui/Input.svelte'
  import SidebarHeader from '@turtle/svelte-qml/ui/sidebar/Header.svelte'
  import SidebarContent from '@turtle/svelte-qml/ui/sidebar/Content.svelte'
  import SidebarGroup from '@turtle/svelte-qml/ui/sidebar/Group.svelte'
  import SidebarGroupLabel from '@turtle/svelte-qml/ui/sidebar/GroupLabel.svelte'
  import SidebarMenu from '@turtle/svelte-qml/ui/sidebar/Menu.svelte'
  import SidebarMenuItem from '@turtle/svelte-qml/ui/sidebar/MenuItem.svelte'
  import SidebarSeparator from '@turtle/svelte-qml/ui/sidebar/Separator.svelte'
  import { AGENT_CONVERSATIONS, AGENT_LENS } from '../model/lenses.js'
  import { HL, HL_GLASS } from '../theme/palette.js'
  import { NAV_INDENT, navSectionBg } from '../layout/nav-tree.js'

  let {
    width,
    sidebarLens,
    sidebarLensDef,
    stageLens = 'workbench',
    onExpandLens = () => {},
    isGlass,
    sideHoverLook,
    navSearch = $bindable(''),
    pinnedNavRows,
    navRows,
    navSelectedId,
    navActionsLook,
    getSkipNextNavClick = () => false,
    selectPinnedView,
    onNavRowDown,
    onNavRowMove,
    onNavRowUp,
    onNavRowCancel,
    contextPinnedNavMenu,
    navReveal,
    navHideReveal,
    toggleNav,
    activateViewFromNav,
    navRowMenu,
    pinNavView
  } = $props()
</script>

<box {width} class="relative flex flex-col h-full overflow-hidden">
  {#if sidebarLens === 'workbench'}
  <!-- Search is the top of the pane: no Navigator header above it; matches tab-row inset and height. -->
  <SidebarHeader class="flex flex-row items-center gap-0 px-[6px] py-0 h-9 shrink-0">
    <box class="relative flex flex-row flex-1 min-w-0">
      <icon objectName="nav-search-icon" name="search" class="absolute left-2 top-[6px] w-3 h-3 text-[var(--hl-muted)] pointer-events-none" />
      <Input
        objectName="nav-search"
        bind:value={navSearch}
        placeholder="Search navigator..."
        class={`h-6 w-full text-xs rounded pl-7 pr-2 text-[var(--hl-fg)] placeholder-[var(--hl-muted)] ${isGlass ? `bg-[${HL_GLASS.layer3muted}] border-[${HL_GLASS.borderSubtle}]` : 'bg-[var(--hl-layer3muted)] border-[var(--hl-frame)]/35'}`} />
    </box>
  </SidebarHeader>
  <SidebarContent class="gap-0 px-[6px] pb-2 scrollbar-none">
    {#if pinnedNavRows.length > 0}
    <SidebarGroup objectName="nav-pinned-section" class="p-0">
      <SidebarGroupLabel class="justify-between px-1 h-5 rounded-none">
        <box class="flex flex-row items-center gap-1.5 min-w-0">
          <icon objectName="nav-pinned-icon" name="pin" class="w-3 h-3 shrink-0 text-[var(--hl-muted)]" />
          <text class="text-[10px] font-semibold uppercase tracking-wide text-[var(--hl-muted)]">Pinned</text>
        </box>
        <text class="text-[10px] text-[var(--hl-muted)]">{`${pinnedNavRows.length}`}</text>
      </SidebarGroupLabel>
      <SidebarMenu class="gap-0">
      {#each pinnedNavRows as row (row.viewId)}
        {const navActive = $derived(navSelectedId === row.viewId)}
        <SidebarMenuItem class="px-1 py-0.5">
        <box
          objectName={`nav-row-${row.viewId}`}
          class={`group flex flex-row items-center w-full h-7 shrink-0 rounded border ${navActive ? `border-[${isGlass ? HL_GLASS.borderHover : 'var(--hl-frame)'}] bg-[${isGlass ? HL_GLASS.tabActiveBg : HL.tabActiveBg}]` : `border-transparent ${sideHoverLook}`}`}>
          <button
            objectName={`nav-pin-view-${row.viewId}`}
            aria-label={row.label}
            class="flex flex-row items-center gap-2 flex-1 min-w-0 h-full px-[6px] bg-transparent cursor-grab"
            onclick={() => {
              if (getSkipNextNavClick()) return
              selectPinnedView(row.viewId)
            }}
            onpointerdown={(ev) => onNavRowDown(ev, row.viewId, 'pinned')}
            onpointermove={onNavRowMove}
            onpointerup={onNavRowUp}
            onpointercancel={onNavRowCancel}
            oncontextmenu={(ev) => contextPinnedNavMenu(ev, row.viewId)}>
            <icon name="pin" class="w-3 h-3 shrink-0 text-[var(--hl-muted)]" />
            <text class={`text-xs truncate ${navActive ? 'text-[var(--hl-fg)] font-medium' : 'text-[var(--hl-muted)]'}`}>{row.label}</text>
          </button>
          <button
            objectName={`nav-more-${row.viewId}`}
            aria-label={`Actions for ${row.label}`}
            class={`flex items-center justify-center w-5 h-full rounded shrink-0 bg-transparent ${navActionsLook(row.viewId)}`}
            onfocus={() => navReveal(row.viewId)}
            onblur={() => navHideReveal(row.viewId)}
            onclick={(ev) => contextPinnedNavMenu(ev, row.viewId)}>
            <icon name="more-horizontal" class="w-3 h-3 text-[var(--hl-muted)]" />
          </button>
        </box>
        </SidebarMenuItem>
      {/each}
      </SidebarMenu>
    </SidebarGroup>
    <SidebarSeparator class={`mx-1 my-1 shrink-0 ${isGlass ? `bg-[${HL_GLASS.borderSubtle}]` : 'bg-[var(--hl-frame)]/35'}`} />
    {/if}
    {#each navRows as node (node.id)}
      {#if node.kind === 'pane'}
        <box class={`flex flex-col ${navSectionBg(node)}`}>
          <box class="flex flex-row items-center justify-between px-1 h-5 shrink-0">
            <button objectName={`nav-toggle-${node.id}`} class="flex flex-row items-center gap-1" onclick={() => toggleNav(node.id)}>
              <icon name={node.collapsed ? 'chevron-right' : 'chevron-down'} class="w-2.5 h-2.5 text-[var(--hl-muted)]" />
              <text class="text-[10px] font-semibold uppercase tracking-wide text-[var(--hl-muted)]">{node.label}</text>
            </button>
            {#if node.collapsed}
              <text class="text-[10px] text-[var(--hl-muted)]">{`${node.tabs}`}</text>
            {/if}
          </box>
        </box>
      {:else}
        {const navActive = $derived(navSelectedId === node.viewId)}
        <SidebarMenuItem class={`px-1 py-0.5 ${navSectionBg(node)}`}>
          <box
            objectName={`nav-row-${node.viewId}`}
            class={`group flex flex-row items-center w-full h-7 shrink-0 rounded border ${navActive ? `border-[${isGlass ? HL_GLASS.borderHover : 'var(--hl-frame)'}] bg-[${isGlass ? HL_GLASS.tabActiveBg : HL.tabActiveBg}]` : `border-transparent ${sideHoverLook}`}`}>
          <button
            objectName={node.kind === 'group' ? `nav-group-${node.viewId}` : `nav-view-${node.viewId}`}
            aria-label={node.label}
            class="flex flex-row items-center gap-1.5 flex-1 min-w-0 h-full px-[6px] bg-transparent cursor-grab"
            onclick={() => {
              if (getSkipNextNavClick()) return
              if (node.kind === 'group') toggleNav(node.id)
              else activateViewFromNav(node.viewId)
            }}
            onpointerdown={(ev) => onNavRowDown(ev, node.viewId, 'tree')}
            onpointermove={onNavRowMove}
            onpointerup={onNavRowUp}
            onpointercancel={onNavRowCancel}
            oncontextmenu={(ev) => navRowMenu(ev, node)}>
            <box class="shrink-0" width={Math.max(0, node.depth ?? 1) * NAV_INDENT} height={1} />
            {#if node.hasChildren}
              <icon name={node.collapsed ? 'chevron-right' : 'chevron-down'} class="w-3 h-3 shrink-0 text-[var(--hl-muted)]" />
            {/if}
            <icon name={node.icon} class={`w-3 h-3 shrink-0 text-[${node.color}]`} />
            <text class={`text-xs truncate ${navActive ? 'text-[var(--hl-fg)] font-medium' : 'text-[var(--hl-muted)]'}`}>{node.label}</text>
            {#if node.ungrouped}
              <text class="text-[9px] uppercase tracking-wide text-[var(--hl-muted)] shrink-0">ungrouped</text>
            {:else if node.tabBarSuppressed}
              <text class="text-[9px] uppercase tracking-wide text-[var(--hl-muted)] shrink-0">bar hidden</text>
            {/if}
          </button>
          <button
            objectName={`nav-pin-${node.viewId}`}
            aria-label={`Pin ${node.label}`}
            class={`flex items-center justify-center w-5 h-full rounded shrink-0 bg-transparent ${navActionsLook(node.viewId)}`}
            onfocus={() => navReveal(node.viewId)}
            onblur={() => navHideReveal(node.viewId)}
            onclick={(ev) => {
              ev.stopPropagation?.()
              pinNavView(node.viewId)
            }}>
            <icon name="pin" class="w-3 h-3 text-[var(--hl-muted)]" />
          </button>
          <button
            objectName={`nav-more-${node.viewId}`}
            aria-label={`Actions for ${node.label}`}
            class={`flex items-center justify-center w-5 h-full rounded shrink-0 bg-transparent ${navActionsLook(node.viewId)}`}
            onfocus={() => navReveal(node.viewId)}
            onblur={() => navHideReveal(node.viewId)}
            onclick={(ev) => navRowMenu(ev, node)}>
            <icon name="more-horizontal" class="w-3 h-3 text-[var(--hl-muted)]" />
          </button>
        </box>
        </SidebarMenuItem>
      {/if}
    {/each}
  </SidebarContent>
  {:else if sidebarLens === 'agent'}
  <box objectName="agent-history" class="relative flex flex-col flex-1 min-h-0">
    <SidebarHeader class="flex flex-row items-center justify-between h-9 px-3 py-0 gap-0 shrink-0">
      <text objectName="agent-history-title" class="text-[10px] font-semibold uppercase tracking-wide text-[var(--hl-muted)]">History</text>
    </SidebarHeader>
    <SidebarContent class="gap-0.5 px-2 pb-2 scrollbar-none">
      <SidebarMenu class="gap-0.5">
      {#each AGENT_CONVERSATIONS as title, i (title)}
        <SidebarMenuItem>
        <button
          objectName={`agent-history-item-${i + 1}`}
          aria-label={`Conversation: ${title}`}
          class={`flex flex-row items-center gap-2 w-full h-8 px-2 rounded-[6px] shrink-0 ${i === 0 ? (isGlass ? `bg-[${HL_GLASS.layer3muted}]` : 'bg-[var(--hl-layer3muted)]') : isGlass ? `hover:bg-[${HL_GLASS.layer3hover}]` : 'hover:bg-[var(--hl-layer3hover)]'}`}>
          <icon name={AGENT_LENS.icon} class="w-3 h-3 shrink-0 text-[var(--hl-muted)]" />
          <text class={`text-[11px] truncate ${i === 0 ? 'text-[var(--hl-fg)] font-medium' : 'text-[var(--hl-muted)]'}`}>{title}</text>
        </button>
        </SidebarMenuItem>
      {/each}
      </SidebarMenu>
    </SidebarContent>
  </box>
  {:else}
  <SidebarHeader class="flex flex-row items-center justify-between h-9 px-3 py-0 gap-2 shrink-0">
    <text class="text-[10px] font-semibold uppercase tracking-wide text-[var(--hl-muted)] truncate">{sidebarLensDef.label}</text>
    <button
      objectName="btn-sidebar-expand-lens"
      aria-label={stageLens === sidebarLens ? 'Return to workbench' : 'Expand lens to stage'}
      class={`flex items-center justify-center w-6 h-6 rounded shrink-0 bg-transparent ${isGlass ? `hover:bg-[${HL_GLASS.layer3hover}]` : 'hover:bg-[var(--hl-layer3hover)]'}`}
      onclick={onExpandLens}>
      <icon name={stageLens === sidebarLens ? 'minimize' : 'maximize'} class="w-3 h-3 text-[var(--hl-muted)]" />
    </button>
  </SidebarHeader>
  <box
    objectName="lens-sidebar-placeholder"
    class="relative flex flex-col flex-1 items-center justify-center min-h-0 px-3">
    <text
      objectName="lens-sidebar-label"
      class="text-xs font-medium text-[var(--hl-fg)]">{sidebarLensDef.label}</text>
  </box>
  {/if}
</box>
