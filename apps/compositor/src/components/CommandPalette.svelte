<script>
  // Searchable Command Palette backed directly by STAGE_COMMAND_DESCRIPTORS and resolveKeymap.
  // Qt + Web parity, zero hardcoded hex, zero a11y warnings.
  import { focus } from '#platform'
  import Input from '@turtle/svelte-qml/ui/Input.svelte'
  import { HL_GLASS } from '../theme/palette.js'

  let {
    commands = [],
    keymapEntries = [],
    undoEntry = null,
    isGlass = true,
    onRun = () => {},
    onClose = () => {}
  } = $props()

  let query = $state('')
  let selectedIndex = $state(0)
  let inputEl = $state(null)

  const RUNNABLE_IDS = [
    'workspace.create',
    'workspace.reset',
    'pane.split',
    'pane.close',
    'pane.toggleFullscreen',
    'pane.toggleGroup',
    'pane.leaveGroup',
    'tab.new',
    'tab.close',
    'tab.reopenClosed',
    'tab.toggleFullscreen',
    'tab.togglePin',
    'pin.toggle',
    'problems.toggle',
    'shell.toggleZoom',
    'stage.redo',
    'trellis.disconnect'
  ]

  const PRESET_ITEMS = [
    { key: 'sidebar-both', command: 'sidebar.toggle', args: { side: 'both' }, title: 'Toggle both sidebars' },
    { key: 'sidebar-left', command: 'sidebar.toggle', args: { side: 'left' }, title: 'Toggle left sidebar' },
    { key: 'sidebar-right', command: 'sidebar.toggle', args: { side: 'right' }, title: 'Toggle right sidebar' },
    { key: 'ws-prev', command: 'workspace.switch', args: { delta: -1 }, title: 'Switch to previous workspace' },
    { key: 'ws-next', command: 'workspace.switch', args: { delta: 1 }, title: 'Switch to next workspace' },
    { key: 'lens-prev', command: 'lens.step', args: { delta: -1 }, title: 'Previous lens' },
    { key: 'lens-next', command: 'lens.step', args: { delta: 1 }, title: 'Next lens' }
  ]

  function shortcutFor(command, args) {
    const targetArgs = JSON.stringify(args || {})
    for (let i = 0; i < keymapEntries.length; i++) {
      const k = keymapEntries[i]
      if (k.command !== command) continue
      if (JSON.stringify(k.args || {}) === targetArgs) return k.display || ''
    }
    for (let i = 0; i < keymapEntries.length; i++) {
      const k = keymapEntries[i]
      if (k.command === command && k.display) return k.display
    }
    return ''
  }

  const allItems = $derived.by(() => {
    const out = []
    if (undoEntry) {
      out.push({
        key: 'undo',
        objectName: 'command-palette-undo',
        command: 'stage.undo',
        args: {},
        title: `Undo: ${undoEntry.title || undoEntry.command}`,
        subtitle: `stage.undo · ${undoEntry.actor || 'user'}`,
        shortcut: ''
      })
    }
    out.push({
      key: 'settings.open',
      objectName: 'command-palette-settings',
      command: 'settings.open',
      args: {},
      title: 'Open settings',
      subtitle: 'settings.open',
      shortcut: shortcutFor('settings.open', {})
    })
    for (let i = 0; i < commands.length; i++) {
      const c = commands[i]
      if (RUNNABLE_IDS.indexOf(c.id) === -1) continue
      out.push({
        key: c.id,
        objectName: `command-palette-item-${c.id.replace(/\./g, '-')}`,
        command: c.id,
        args: {},
        title: c.title || c.id,
        subtitle: c.id,
        shortcut: shortcutFor(c.id, {})
      })
    }
    for (let i = 0; i < PRESET_ITEMS.length; i++) {
      const p = PRESET_ITEMS[i]
      out.push({
        key: p.key,
        objectName: `command-palette-item-${p.key}`,
        command: p.command,
        args: p.args,
        title: p.title,
        subtitle: p.command,
        shortcut: shortcutFor(p.command, p.args)
      })
    }
    return out
  })

  const filteredItems = $derived.by(() => {
    const q = String(query || '').trim().toLowerCase()
    if (!q) return allItems
    return allItems.filter((item) => {
      return (
        item.title.toLowerCase().includes(q) ||
        item.command.toLowerCase().includes(q) ||
        item.subtitle.toLowerCase().includes(q) ||
        item.shortcut.toLowerCase().includes(q)
      )
    })
  })

  const activeIndex = $derived(
    filteredItems.length === 0 ? 0 : Math.max(0, Math.min(selectedIndex, filteredItems.length - 1))
  )

  function runItem(item) {
    if (!item) return
    onRun(item.command, item.args)
  }

  function handleKeyDown(ev) {
    if (ev.key === 'Escape') {
      ev.preventDefault?.()
      onClose()
      return
    }
    if (ev.key === 'ArrowDown') {
      ev.preventDefault?.()
      if (filteredItems.length > 0) {
        selectedIndex = (activeIndex + 1) % filteredItems.length
      }
      return
    }
    if (ev.key === 'ArrowUp') {
      ev.preventDefault?.()
      if (filteredItems.length > 0) {
        selectedIndex = (activeIndex - 1 + filteredItems.length) % filteredItems.length
      }
      return
    }
    if (ev.key === 'Enter') {
      ev.preventDefault?.()
      runItem(filteredItems[activeIndex])
    }
  }

  $effect(() => {
    const t = setTimeout(() => {
      if (inputEl) focus(inputEl)
    }, 0)
    return () => clearTimeout(t)
  })

  const cardClass = $derived(
    `fixed left-1/2 -translate-x-1/2 top-[12vh] z-[60] flex flex-col w-[min(460px,92vw)] max-h-[min(420px,70vh)] rounded-lg border overflow-hidden ${
      isGlass
        ? `border-[${HL_GLASS.borderHover}] bg-[var(--hl-popover)]`
        : 'border-[var(--hl-frame)]/65 bg-[var(--hl-popover)]'
    }`
  )
</script>

<box objectName="command-palette" role="dialog" aria-label="Command palette" class={cardClass}>
  <box class="flex flex-row items-center gap-2 p-2 border-b border-[var(--hl-border-subtle)] shrink-0">
    <box class="flex-1 min-w-0">
      <Input
        bind:ref={inputEl}
        objectName="command-palette-input"
        bind:value={query}
        placeholder="Type a command…"
        aria-label="Search commands"
        class="h-8 text-xs"
        onkeydown={handleKeyDown} />
    </box>
    <button
      objectName="command-palette-close"
      aria-label="Close command palette"
      class="flex items-center justify-center w-7 h-7 rounded shrink-0 hover:bg-[var(--hl-layer3hover)]"
      onclick={() => onClose()}>
      <icon name="x" class="w-3 h-3 text-[var(--hl-muted)]"></icon>
    </button>
  </box>
  <box class="flex flex-col flex-1 min-h-0 overflow-y-auto p-1.5 gap-0.5">
    {#if filteredItems.length === 0}
      <box objectName="command-palette-empty" class="flex items-center justify-center py-6 px-3">
        <text class="text-[11px] text-[var(--hl-muted)]">No matching commands</text>
      </box>
    {:else}
      {#each filteredItems as item, idx (item.key)}
        <button
          objectName={item.objectName}
          aria-current={idx === activeIndex ? 'true' : undefined}
          class={`flex flex-row items-center gap-2 h-8 px-2.5 rounded text-left shrink-0 ${
            idx === activeIndex
              ? 'bg-[var(--hl-layer3hover)] text-[var(--hl-fg)]'
              : 'text-[var(--hl-muted)] hover:bg-[var(--hl-layer3hover)] hover:text-[var(--hl-fg)]'
          }`}
          onclick={() => runItem(item)}>
          <text class="text-[12px] flex-1 truncate">{item.title}</text>
          <text class="text-[10px] font-mono text-[var(--hl-muted)] shrink-0">{item.subtitle}</text>
          {#if item.shortcut}
            <text class="text-[10px] font-mono text-[var(--hl-muted)] shrink-0 pl-1">{item.shortcut}</text>
          {/if}
        </button>
      {/each}
    {/if}
  </box>
</box>
