<script>
  // Settings dialog. Layout follows webcontainer-client's settings-dialog.svelte
  // (floating pane, section sidebar, JSON view), but styling uses the Horizon
  // semantic theme contract: HORIZON_THEME names
  // (popover/card/foreground/muted/border/accent...) plus HL accent tokens.
  import { pointOf, releasePointerCapture, setPointerCapture } from '#platform'
  import { Dialog, Select } from '@turtle/svelte-qml/bits/index.js'
  import Input from '@turtle/svelte-qml/ui/Input.svelte'
  import Switch from '@turtle/svelte-qml/ui/Switch.svelte'
  import Textarea from '@turtle/svelte-qml/ui/Textarea.svelte'
  import { applySettingsJson, EXTRA_SYNC_KEYS, snapshotSettings } from '../settings/settings-json.js'
  import { resolveKeymap } from '../model/keymap.js'
  import { SETTINGS_BRAND } from '../settings/settings-schema.js'
  import { settingsRegistry, BUILTIN_SETTING_SECTION_IDS } from '../contributions/index.js'
  import { loadExtraSettings, saveExtraSettings, normalizeExtraSettings } from '../settings/settings-extra.js'
  import { untrack } from 'svelte'
  import { HL, WALLPAPER_OPTIONS } from '../theme/palette.js'

  const DEFAULT_DIALOG_WIDTH = 960
  const DEFAULT_DIALOG_HEIGHT = 680
  const MIN_DIALOG_WIDTH = 352
  const MIN_DIALOG_HEIGHT = 288
  const DIALOG_MARGIN = 32

  const MATERIAL_OPTIONS = [
    { value: 'glass', label: 'Glass' },
    { value: 'solid', label: 'Solid' }
  ]
  const THEME_OPTIONS = [
    { value: 'turtle', label: 'Turtle' },
    { value: 'system', label: 'Follow desktop' },
    { value: 'darkmatter', label: 'Horizon Dusk' }
  ]
  const RIM_OPTIONS = [
    { value: 'lit', label: 'Lit' },
    { value: 'hairline', label: 'Hairline' }
  ]
  const MOTION_OPTIONS = [
    { value: 'full', label: 'Full' },
    { value: 'reduced', label: 'Reduced' },
    { value: 'none', label: 'None' }
  ]
  const TAB_CURVE_OPTIONS = [
    { value: 'snappy', label: 'Snappy' },
    { value: 'outExpo', label: 'Out Expo' },
    { value: 'easeOutCirc', label: 'Ease out circ' },
    { value: 'softEaseOut', label: 'Soft ease out' },
    { value: 'easeOutQuint', label: 'Ease out quint' },
    { value: 'easeInOutCubic', label: 'Ease in-out cubic' },
    { value: 'quick', label: 'Quick' }
  ]
  const SLIDE_CURVE_OPTIONS = TAB_CURVE_OPTIONS
  const RAIL_POSITION_OPTIONS = [
    { value: 'left', label: 'Left' },
    { value: 'bottom', label: 'Bottom' },
    { value: 'right', label: 'Right' }
  ]
  const WALLPAPER_SELECT_OPTIONS = WALLPAPER_OPTIONS.map((option) => ({ value: option.id, label: option.label }))

  let registryVersion = $state(0)
  $effect(() => settingsRegistry.subscribe(() => { registryVersion += 1 }))
  const SECTIONS = $derived.by(() => {
    registryVersion
    return settingsRegistry.getSections()
  })
  const SECTION_GROUPS = $derived.by(() => {
    registryVersion
    return settingsRegistry.getSectionGroups()
  })
  const activeContributedFields = $derived.by(() => {
    registryVersion
    if (BUILTIN_SETTING_SECTION_IDS.has(activeSection)) return []
    return settingsRegistry.getFieldsForSection(activeSection)
  })
  let contributedValues = $state(settingsRegistry.getDefaults())
  $effect(() => {
    registryVersion
    untrack(() => {
      const defaults = settingsRegistry.getDefaults()
      let changed = false
      const next = { ...contributedValues }
      for (const k of Object.keys(defaults)) {
        if (!(k in next)) {
          next[k] = defaults[k]
          changed = true
        }
      }
      if (changed) contributedValues = next
    })
  })

  let {
    open = $bindable(false),
    initialSection = 'workspace',
    bounds = { width: 1440, height: 900 },
    size = $bindable({ width: DEFAULT_DIALOG_WIDTH, height: DEFAULT_DIALOG_HEIGHT }),
    material = $bindable('glass'),
    rim = $bindable('hairline'),
    motionTier = $bindable('full'),
    collapseInactiveTabs = $bindable(true),
    collapseAllTabs = $bindable(false),
    wsName = '',
    wsIcon = 'layers',
    wsIconChoices = [],
    pinLabel = 'Pinned',
    runtimeStatus = {
      available: false,
      title: 'TurtleOS runtime',
      description: 'Embedded runtime unavailable in this build.',
      buttonLabel: 'Desktop only',
      buttonEnabled: false
    },
    onReopenOnboarding = () => {},
    onExtraChange = () => {},
    onContributedChange = () => {},
    onRenameWorkspace = () => {},
    onSetWorkspaceName = () => {},
    onChooseIcon = () => {},
    onTogglePin = () => {},
    onSplitRoot = () => {},
    onMoveMain = () => {},
    onCloseNeighbor = () => {},
    onLoadSeven = () => {},
    onReset = () => {}
  } = $props()

  let viewMode = $state('ui')
  let activeSection = $state('workspace')
  let jsonDraft = $state('')
  let jsonError = $state('')
  let wsIconPickerOpen = $state(false)
  let extra = $state(loadExtraSettings())
  function persistExtra() { saveExtraSettings(extra) }
  const resolvedShortcuts = $derived(resolveKeymap(extra.shortcutOverrides).entries)
  const filteredShortcuts = $derived(
    resolvedShortcuts.filter((entry) => {
      const q = String(extra.shortcutFilter || '').trim().toLowerCase()
      if (!q) return true
      return (
        entry.label.toLowerCase().includes(q) ||
        entry.id.toLowerCase().includes(q) ||
        entry.display.toLowerCase().includes(q)
      )
    })
  )

  function clampDialogSize(width, height) {
    const maxWidth = Math.max(1, (bounds?.width || 1440) - DIALOG_MARGIN)
    const maxHeight = Math.max(1, (bounds?.height || 900) - DIALOG_MARGIN)
    const minWidth = Math.min(MIN_DIALOG_WIDTH, maxWidth)
    const minHeight = Math.min(MIN_DIALOG_HEIGHT, maxHeight)
    return {
      width: Math.min(Math.max(Number.isFinite(width) ? width : DEFAULT_DIALOG_WIDTH, minWidth), maxWidth),
      height: Math.min(Math.max(Number.isFinite(height) ? height : DEFAULT_DIALOG_HEIGHT, minHeight), maxHeight)
    }
  }

  const dialogWidth = $derived(Number.isFinite(size?.width) ? size.width : DEFAULT_DIALOG_WIDTH)
  const dialogHeight = $derived(Number.isFinite(size?.height) ? size.height : DEFAULT_DIALOG_HEIGHT)
  let resizeDrag = null

  function applyDialogSize(width, height) {
    const next = clampDialogSize(width, height)
    if (Math.abs(next.width - dialogWidth) > 0.01 || Math.abs(next.height - dialogHeight) > 0.01) {
      size = { ...next }
    }
  }

  function onResizeDown(ev) {
    ev?.preventDefault?.()
    if (!ev?.currentTarget) return
    const pt = pointOf(ev)
    resizeDrag = {
      node: ev.currentTarget,
      pointerId: ev.pointerId,
      startX: pt.x,
      startY: pt.y,
      startWidth: dialogWidth,
      startHeight: dialogHeight
    }
    setPointerCapture(ev.currentTarget, ev.pointerId)
  }

  function onResizeMove(ev) {
    if (!resizeDrag) return
    const pt = pointOf(ev)
    applyDialogSize(
      resizeDrag.startWidth + (pt.x - resizeDrag.startX),
      resizeDrag.startHeight + (pt.y - resizeDrag.startY)
    )
  }

  function onResizeUp() {
    if (!resizeDrag) return
    const { node, pointerId } = resizeDrag
    resizeDrag = null
    releasePointerCapture(node, pointerId)
  }

  function onResizeKeyDown(ev) {
    const step = ev.shiftKey ? 64 : 16
    let nextWidth = dialogWidth
    let nextHeight = dialogHeight
    if (ev.key === 'ArrowLeft') nextWidth -= step
    else if (ev.key === 'ArrowRight') nextWidth += step
    else if (ev.key === 'ArrowUp') nextHeight -= step
    else if (ev.key === 'ArrowDown') nextHeight += step
    else return
    ev.preventDefault?.()
    applyDialogSize(nextWidth, nextHeight)
  }

  const narrow = $derived(dialogWidth <= 576)
  const narrowDialog = $derived(dialogWidth < 600)
  let mobileShowDetail = $state(false)
  const sidebarWidth = $derived(narrowDialog ? dialogWidth : 200)
  const materialLabel = $derived(labelOf(MATERIAL_OPTIONS, material))
  const rimLabel = $derived(labelOf(RIM_OPTIONS, rim))
  const themeLabel = $derived(labelOf(THEME_OPTIONS, extra.themePresetId))
  const wallpaperLabel = $derived(WALLPAPER_OPTIONS.find((option) => option.id === extra.wallpaperId)?.label ?? WALLPAPER_OPTIONS[0].label)
  const motionLabel = $derived(labelOf(MOTION_OPTIONS, motionTier))
  const tabCurveLabel = $derived(labelOf(TAB_CURVE_OPTIONS, extra.tabCurve))
  const slideCurveLabel = $derived(labelOf(SLIDE_CURVE_OPTIONS, extra.slideCurve))
  const railPositionLabel = $derived(labelOf(RAIL_POSITION_OPTIONS, extra.railPosition))
  const activeMeta = $derived(SECTIONS.find((section) => section.id === activeSection) ?? SECTIONS[0])

  function labelOf(options, value) {
    return options.find((option) => option.value === value)?.label ?? ''
  }

  function fieldSelectOptions(field) {
    return (field.options || []).map((o) => (o && typeof o === 'object' ? o : { value: o, label: String(o) }))
  }
  function setContributedValue(key, value) {
    contributedValues[key] = value
    onContributedChange(key, value)
  }
  function stepContributedNumber(field, dir) {
    const step = field.step ?? 1
    const cur = Number(contributedValues[field.key] ?? field.default ?? 0)
    let next = cur + dir * step
    if (field.min !== undefined) next = Math.max(field.min, next)
    if (field.max !== undefined) next = Math.min(field.max, next)
    setContributedValue(field.key, next)
  }

  function snapshotJson() {
    return snapshotSettings({
      workspaceName: wsName,
      workspaceIcon: wsIcon,
      material,
      rim,
      motionTier,
      collapseInactiveTabs,
      collapseAllTabs,
      hideTabBar: extra.hideTabBar,
      hideToolbar: extra.hideToolbar,
      hideStats: extra.hideStats,
      themePresetId: extra.themePresetId,
      wallpaperId: extra.wallpaperId,
      cssVars: extra.cssVars,
      shortcutOverrides: extra.shortcutOverrides
    })
  }

  $effect(() => {
    JSON.stringify(extra)
    untrack(() => {
      saveExtraSettings(extra)
      onExtraChange?.(normalizeExtraSettings(extra))
    })
  })

  function setViewMode(mode) {
    if (mode === 'json') {
      jsonDraft = snapshotJson()
      jsonError = ''
    }
    viewMode = mode
  }

  function selectSection(sectionId) {
    activeSection = sectionId
    mobileShowDetail = true
    setViewMode('ui')
  }

  function handleJsonInput(content) {
    jsonDraft = content
    const prevName = wsName
    const prevIcon = wsIcon
    const result = applySettingsJson(
      content,
      {
        ...extra,
        workspaceName: prevName,
        workspaceIcon: prevIcon,
        material,
        rim,
        motionTier,
        collapseInactiveTabs,
        collapseAllTabs
      },
      wsIconChoices
    )
    if (!result.ok) {
      jsonError = result.error
      return
    }
    const next = result.next
    material = next.material
    rim = next.rim
    motionTier = next.motionTier
    collapseInactiveTabs = next.collapseInactiveTabs
    collapseAllTabs = next.collapseAllTabs
    for (let i = 0; i < EXTRA_SYNC_KEYS.length; i++) {
      const k = EXTRA_SYNC_KEYS[i]
      if (next[k] !== undefined) extra[k] = next[k]
    }
    if (next.workspaceIcon !== prevIcon) onChooseIcon(next.workspaceIcon)
    if (next.workspaceName !== prevName) onSetWorkspaceName(next.workspaceName)
    jsonError = ''
  }

  // Sync initial section and refresh persisted extras on open; reset after closing.
  let wasOpen = false
  $effect(() => {
    const isOpen = open
    if (isOpen && !wasOpen) {
      untrack(() => {
        activeSection = initialSection || 'workspace'
        mobileShowDetail = Boolean(initialSection && initialSection !== 'workspace')
        viewMode = 'ui'
        extra = loadExtraSettings()
      })
    } else if (!isOpen && wasOpen) {
      viewMode = 'ui'
      activeSection = 'workspace'
      mobileShowDetail = false
      wsIconPickerOpen = false
      jsonError = ''
    }
    wasOpen = isOpen
  })

  // Keep the pane inside the window when it opens or the stage resizes.
  $effect(() => {
    const w = bounds?.width
    const h = bounds?.height
    void w
    void h
    if (!open) return
    const next = clampDialogSize(dialogWidth, dialogHeight)
    if (Math.abs(next.width - dialogWidth) > 0.5 || Math.abs(next.height - dialogHeight) > 0.5) {
      size = { ...next }
    }
  })

  // In the visual editor, keep the JSON draft in step with the live settings.
  $effect(() => {
    const draft = snapshotJson()
    if (viewMode === 'ui') {
      jsonDraft = draft
      jsonError = ''
    }
  })
</script>

<Dialog.Root bind:open>
  <Dialog.Portal>
    <Dialog.Overlay
      objectName="settings-catcher"
      class="flex w-full h-full items-center justify-center bg-background/60"
      onclick={() => (open = false)}>
      <Dialog.Content
        objectName="settings-dialog"
        width={dialogWidth}
        height={dialogHeight}
        onclick={(ev) => ev?.stopPropagation?.()}
        class="relative flex flex-col overflow-hidden rounded-[16px] border border-border bg-popover text-foreground shadow-2xl outline-none">
        <Dialog.Title objectName="settings-title" class="absolute w-px h-px opacity-0 overflow-hidden pointer-events-none">
          <text>Settings</text>
        </Dialog.Title>
        <Dialog.Close
          objectName="settings-close"
          aria-label="Close settings"
          class="absolute top-3 right-3 z-20 flex items-center justify-center w-7 h-7 rounded-md bg-transparent text-muted-foreground hover:text-foreground hover:bg-accent transition-colors duration-120">
          <icon name="x" class="w-3.5 h-3.5" />
        </Dialog.Close>

        <box class="flex flex-row flex-1 min-h-0 min-w-0 w-full overflow-hidden rounded-[16px]">
          <!-- Sidebar: section groups + Edit as JSON -->
          {#if !narrowDialog || !mobileShowDetail}
          <box
            width={narrowDialog ? undefined : sidebarWidth}
            class={`flex flex-col ${narrowDialog ? 'flex-1 min-w-0' : 'shrink-0 border-r border-border/60 rounded-l-[16px]'} min-h-0 bg-background ${narrow ? 'p-2' : 'p-3'}`}>
            <scroll class="flex flex-col flex-1 min-h-0 gap-0.5 scrollbar-none">
              {#each SECTION_GROUPS as group, gi (group)}
                <text class={`px-2 text-[12px] leading-[18px] text-muted-foreground ${gi === 0 ? 'mt-1 mb-1' : 'mt-3.5 mb-1'}`}>{group}</text>
                {#each SECTIONS.filter((entry) => entry.group === group) as section (section.id)}
                  {const active = $derived(viewMode === 'ui' && activeSection === section.id)}
                  <button
                    objectName={`settings-nav-${section.id}`}
                    aria-current={active ? 'page' : undefined}
                    class={`flex flex-row items-center gap-2 w-full shrink-0 rounded-md px-2 py-1.5 text-left transition-colors duration-120 ${active ? 'bg-accent' : 'bg-transparent hover:bg-accent/60'}`}
                    onclick={() => selectSection(section.id)}>
                    <icon name={section.icon} class={`w-3.5 h-3.5 shrink-0 ${active ? 'text-foreground' : 'text-muted-foreground'}`} />
                    <text class={`text-[13px] leading-[18px] truncate ${active ? 'text-foreground font-medium' : 'text-muted-foreground'}`}>{section.label}</text>
                  </button>
                {/each}
              {/each}
            </scroll>

            <button
              objectName="settings-json-toggle"
              aria-pressed={viewMode === 'json'}
              class={`flex flex-row items-center gap-2 w-full shrink-0 mt-2 rounded-md px-2 py-1.5 text-left transition-colors duration-120 ${viewMode === 'json' ? 'bg-accent' : 'bg-transparent hover:bg-accent/60'}`}
              onclick={() => { mobileShowDetail = true; setViewMode(viewMode === 'json' ? 'ui' : 'json') }}>
              <icon name="braces" class={`w-3.5 h-3.5 shrink-0 ${viewMode === 'json' ? 'text-foreground' : 'text-muted-foreground'}`} />
              <text class={`text-[13px] leading-[18px] truncate ${viewMode === 'json' ? 'text-foreground font-medium' : 'text-muted-foreground'}`}>Edit as JSON</text>
            </button>
          </box>
          {/if}

          <!-- Main column -->
          {#if !narrowDialog || mobileShowDetail}
          <box class={`relative flex flex-col flex-1 min-w-0 min-h-0 overflow-hidden ${narrowDialog ? 'rounded-[16px]' : 'rounded-r-[16px]'}`}>
            {#if narrowDialog && mobileShowDetail}
              <button
                objectName="btn-settings-back"
                aria-label="Back to sections"
                class="absolute top-3 left-3 z-10 flex flex-row items-center gap-1 h-7 px-2 rounded-md bg-transparent text-muted-foreground hover:text-foreground hover:bg-accent transition-colors duration-120"
                onclick={() => { mobileShowDetail = false }}>
                <icon name="chevron-left" class="w-3.5 h-3.5" />
                <text class="text-[12px] font-medium">Sections</text>
              </button>
            {/if}
            {#if viewMode === 'ui'}
              <scroll objectName="settings-scroll" class={`flex flex-col flex-1 min-h-0 mt-[44px] ${narrow ? 'px-4 pb-4' : 'px-8 pb-8'} scrollbar-none`}>
                <box class="flex flex-col shrink-0 mb-4">
                  <text class="text-[14px] font-medium leading-[20px] text-foreground">{activeMeta.label}</text>
                  <text class="mt-0.5 text-[12px] leading-[18px] text-muted-foreground">{activeMeta.description}</text>
                </box>

                <box class="flex flex-col w-full shrink-0 px-4 rounded-[8px] border border-border/60 bg-card/80">
                  {#snippet settingRow(title, description, last, control)}
                    <box class={`flex flex-row items-center gap-x-6 gap-y-2 py-3 ${last ? '' : 'border-b border-border/60'}`}>
                      <box class="flex flex-col min-w-0 flex-1">
                        <text class="text-[13px] font-medium leading-[18px] text-foreground">{title}</text>
                        {#if description}
                          <text class="mt-0.5 text-[12px] leading-[19px] text-muted-foreground">{description}</text>
                        {/if}
                      </box>
                      <box class="ml-auto shrink-0">{@render control()}</box>
                    </box>
                  {/snippet}

                  {#snippet settingAction(title, description, buttonLabel, objectName, onClick, last = false)}
                    {#snippet ctrl()}
                      <button
                        {objectName}
                        class="flex items-center justify-center h-8 px-3 rounded-md border border-border bg-secondary text-foreground hover:bg-accent hover:border-border transition-colors duration-150 text-[12px] font-medium shrink-0"
                        onclick={onClick}>
                        <text>{buttonLabel}</text>
                      </button>
                    {/snippet}
                    {@render settingRow(title, description, last, ctrl)}
                  {/snippet}

                  {#snippet settingSwitch(title, description, objectName, checked, onChange, last = false)}
                    {#snippet ctrl()}
                      <Switch {objectName} {checked} aria-label={title} onCheckedChange={onChange} />
                    {/snippet}
                    {@render settingRow(title, description, last, ctrl)}
                  {/snippet}

                  {#snippet settingSelect(cfg)}
                    {#snippet ctrl()}
                      <Select.Root type="single" value={cfg.value} onValueChange={(value) => { if (value) cfg.onChange(value) }}>
                        <Select.Trigger
                          objectName={cfg.objectName}
                          aria-label={cfg.title}
                          class="flex items-center justify-end gap-3 h-8 min-w-[160px] rounded-md border border-transparent bg-transparent pl-3 pr-1.5 py-0 text-[13px] text-foreground hover:border-border hover:bg-accent/60 data-[state=open]:border-border data-[state=open]:bg-accent/60 transition-colors duration-150">
                          <text objectName={cfg.labelObjectName} class="text-[13px] text-foreground">{cfg.displayLabel}</text>
                          <box class="flex items-center justify-center w-4 h-5 shrink-0 rounded-sm bg-muted">
                            <icon name="chevrons-up-down" class="w-3 h-3 text-muted-foreground" />
                          </box>
                        </Select.Trigger>
                        <Select.Portal>
                          <Select.Content
                            align="end"
                            class="z-50 flex flex-col w-[var(--bits-anchor-width)] max-h-[300px] overflow-hidden p-1 gap-0.5 rounded-lg bg-popover/85 border border-border shadow-2xl outline-none">
                            <Select.Viewport class="flex flex-col gap-0.5">
                              {#each cfg.options as option (option.value)}
                                <Select.Item
                                  objectName={`${cfg.objectName}-opt-${option.value}`}
                                  value={option.value}
                                  label={option.label}
                                  class="flex flex-row items-center gap-2 px-2.5 py-1.5 rounded-md text-[12px] text-left text-foreground data-[highlighted]:bg-accent data-[state=open]:bg-accent">
                                  {#snippet children({ selected })}
                                    <text objectName={`${cfg.objectName}-opt-${option.value}-label`} class="text-[12px] text-foreground">{option.label}</text>
                                    {#if selected}<icon name="check" class="ml-auto w-3 h-3 text-[${HL.accent}]" />{/if}
                                  {/snippet}
                                </Select.Item>
                              {/each}
                            </Select.Viewport>
                          </Select.Content>
                        </Select.Portal>
                      </Select.Root>
                    {/snippet}
                    {@render settingRow(cfg.title, cfg.description, Boolean(cfg.last), ctrl)}
                  {/snippet}

                  {#if activeSection === 'workspace'}
                    {@render settingAction('Workspace name', 'Rename the active workspace inline in the status bar.', 'Rename', 'btn-ws-rename', () => onRenameWorkspace())}

                    {#snippet wsIconCtrl()}
                      <button
                        objectName="btn-ws-icon"
                        aria-expanded={wsIconPickerOpen}
                        class={`flex items-center justify-center gap-1.5 h-8 px-3 rounded-md border bg-secondary text-foreground hover:bg-accent transition-colors duration-150 text-[12px] font-medium shrink-0 ${wsIconPickerOpen ? `border-[${HL.accent}]/60` : 'border-border'}`}
                        onclick={() => (wsIconPickerOpen = !wsIconPickerOpen)}>
                        <icon name={wsIcon} class={`w-3 h-3 text-[${HL.accent}]`} />
                        <text>Icon</text>
                      </button>
                    {/snippet}
                    {@render settingRow('Workspace icon', 'Pick the icon shown in the status bar and navigator.', false, wsIconCtrl)}

                    {#if wsIconPickerOpen}
                      <box
                        objectName="ws-icon-picker"
                        class="flex flex-row flex-wrap items-center gap-1 p-1.5 mb-3 rounded-md border border-border/60 bg-background/40">
                        {#each wsIconChoices as ic (ic)}
                          <button
                            objectName={`ws-icon-${ic}`}
                            aria-label={ic}
                            aria-pressed={wsIcon === ic}
                            class={`flex items-center justify-center w-7 h-7 rounded border shrink-0 ${wsIcon === ic ? `border-[${HL.accent}]/60 bg-[${HL.tabActiveBg}]` : 'border-transparent hover:bg-accent'}`}
                            onclick={() => onChooseIcon(ic)}>
                            <icon name={ic} class={`w-3 h-3 ${wsIcon === ic ? `text-[${HL.accent}]` : 'text-muted-foreground'}`} />
                          </button>
                        {/each}
                      </box>
                    {/if}

                    {#snippet runtimeCtrl()}
                      <button
                        objectName={runtimeStatus.buttonEnabled ? 'btn-runtime-onboarding' : 'btn-runtime-unavailable'}
                        disabled={!runtimeStatus.buttonEnabled}
                        class="flex items-center justify-center h-8 px-3 rounded-md border border-border bg-secondary text-foreground hover:bg-accent hover:border-border transition-colors duration-150 text-[12px] font-medium shrink-0 disabled:opacity-50"
                        onclick={() => { if (runtimeStatus.buttonEnabled) onReopenOnboarding() }}>
                        <text objectName="runtime-status-label">{runtimeStatus.buttonLabel || 'Desktop only'}</text>
                      </button>
                    {/snippet}
                    {@render settingRow(runtimeStatus.title || 'TurtleOS runtime', runtimeStatus.description || '', true, runtimeCtrl)}
                  {:else if activeSection === 'layout'}
                    {@render settingAction('Pinned overlay', 'Keep a tab pinned above the workspace while switching layouts.', pinLabel, 'btn-pin-toggle', () => onTogglePin())}
                    {@render settingAction('Split root', 'Split the focused workspace root along its main axis.', 'Split root', 'btn-split-root', () => onSplitRoot())}
                    {@render settingAction('Move main pane', 'Rotate the main split so the primary pane moves to another side.', 'Move main', 'btn-move-pane', () => onMoveMain())}
                    {@render settingAction('Close bottom pane', 'Close the secondary pane to verify single-pane reflow.', 'Close bottom', 'btn-close-neighbor', () => onCloseNeighbor())}
                    {@render settingAction('Seven panes', 'Load the seven-pane stress layout in this workspace.', '7 panes', 'btn-7-panes', () => onLoadSeven())}
                    {@render settingAction('Reset workspace', 'Restore the active workspace to its default layout and tabs.', 'Reset', 'btn-reset', () => onReset(), true)}
                  {:else if activeSection === 'tabs'}
                    {@render settingSwitch('Collapse inactive tabs', 'Inactive tabs and workspaces shrink to their icon, like a tab strip.', 'btn-collapse-tabs', collapseInactiveTabs, (v) => { collapseInactiveTabs = v })}
                    {@render settingSwitch('All tabs as icons', 'Every tab, active ones included, collapses to just its icon in every pane.', 'btn-collapse-all-tabs', collapseAllTabs, (v) => { collapseAllTabs = v })}
                    {@render settingSwitch('Hide tab bar', "Hide every pane's tab strip and header controls to give its content the full card.", 'btn-hide-tabbar', extra.hideTabBar, (v) => { extra.hideTabBar = v })}
                    {@render settingSwitch('Hide toolbar', 'Hide view toolbars beneath the tab bar and reclaim their height.', 'btn-hide-toolbar', extra.hideToolbar, (v) => { extra.hideToolbar = v }, true)}
                  {:else if activeSection === 'look'}
                    {@render settingSelect({
                      title: 'Theme',
                      description: 'Turtle uses the brand ladder; Follow desktop derives surfaces and accent from the OS theme.',
                      objectName: 'btn-theme-preset',
                      labelObjectName: 'theme-label',
                      value: extra.themePresetId,
                      displayLabel: themeLabel,
                      options: THEME_OPTIONS,
                      onChange: (value) => { extra.themePresetId = value }
                    })}
                    {@render settingSelect({
                      title: 'Wallpaper',
                      description: 'The L0 bed behind the glass stage and frosted overlays.',
                      objectName: 'btn-wallpaper',
                      labelObjectName: 'wallpaper-label',
                      value: extra.wallpaperId,
                      displayLabel: wallpaperLabel,
                      options: WALLPAPER_SELECT_OPTIONS,
                      onChange: (value) => { extra.wallpaperId = value }
                    })}
                    {@render settingSelect({
                      title: 'Material',
                      description: 'Glass blurs the wallpaper behind panes; solid uses opaque fixture surfaces.',
                      objectName: 'btn-material',
                      labelObjectName: 'material-label',
                      value: material,
                      displayLabel: materialLabel,
                      options: MATERIAL_OPTIONS,
                      onChange: (value) => { material = value }
                    })}
                    {@render settingSelect({
                      title: 'Rim',
                      description: 'Lit adds the top highlight ring around cards; hairline keeps the thin frame border.',
                      objectName: 'btn-rim',
                      labelObjectName: 'rim-label',
                      value: rim,
                      displayLabel: rimLabel,
                      options: RIM_OPTIONS,
                      onChange: (value) => { rim = value },
                      last: true
                    })}
                  {:else if activeSection === 'motion'}
                    {@render settingSelect({
                      title: 'Motion tier',
                      description: 'Full animates panes, tabs, and workspace switches; reduced keeps only subtle fades; none disables motion.',
                      objectName: 'btn-motion-tier',
                      labelObjectName: 'motion-label',
                      value: motionTier,
                      displayLabel: motionLabel,
                      options: MOTION_OPTIONS,
                      onChange: (value) => { motionTier = value }
                    })}
                    {#snippet tabGeomCtrl()}
                      <box class="w-[96px]">
                        <Input objectName="input-tab-geometry-ms" value={String(extra.tabGeometryMs)} aria-label="Transition duration" class="h-8 text-xs text-right" oninput={(ev) => { const n = Number(ev?.target?.value); if (Number.isFinite(n)) extra.tabGeometryMs = Math.max(0, Math.min(900, n)) }} />
                      </box>
                    {/snippet}
                    {@render settingRow('Transition duration', 'Shared duration for tab geometry, window/workspace slides, and group slides (ms). Reduced motion clamps tab motion to 80ms; none disables it.', false, tabGeomCtrl)}
                    {@render settingSelect({
                      title: 'Tab motion curve',
                      description: 'Easing curve for tab FLIP, active pills, workspace tabs, and tab content slides.',
                      objectName: 'btn-tab-curve',
                      labelObjectName: 'tab-curve-label',
                      value: extra.tabCurve,
                      displayLabel: tabCurveLabel,
                      options: TAB_CURVE_OPTIONS,
                      onChange: (value) => { extra.tabCurve = value }
                    })}
                    {@render settingSelect({
                      title: 'Slide motion curve',
                      description: 'Easing curve for workspace switches.',
                      objectName: 'btn-slide-curve',
                      labelObjectName: 'slide-curve-label',
                      value: extra.slideCurve,
                      displayLabel: slideCurveLabel,
                      options: SLIDE_CURVE_OPTIONS,
                      onChange: (value) => { extra.slideCurve = value }
                    })}
                    {#snippet hoverMsCtrl()}
                      <box class="w-[96px]">
                        <Input objectName="input-hover-ms" value={String(extra.hoverMs)} aria-label="Hover emphasis duration" class="h-8 text-xs text-right" oninput={(ev) => { const n = Number(ev?.target?.value); if (Number.isFinite(n)) extra.hoverMs = Math.max(0, Math.min(300, n)) }} />
                      </box>
                    {/snippet}
                    {@render settingRow('Hover emphasis duration', 'Inactive tab fade (ms).', true, hoverMsCtrl)}
                  {:else if activeSection === 'focus'}
                    {@render settingSwitch('Dim other panes', 'De-emphasize panes you are not pointing at.', 'btn-dim-panes', extra.dimOtherPanes, (v) => { extra.dimOtherPanes = v })}
                    {@render settingSwitch('Highlight focused pane', 'Use the primary accent on the focused pane border.', 'btn-highlight-pane', extra.highlightFocusedPane, (v) => { extra.highlightFocusedPane = v }, true)}
                  {:else if activeSection === 'shell'}
                    {@render settingSwitch('Show logo in status row', 'Display the Turtle mark in the top bar.', 'btn-topbar-logo', extra.showTopBarLogo, (v) => { extra.showTopBarLogo = v })}
                    {@render settingSwitch('Hide stats', 'Hide the telemetry chips (fps, frame time, panes, tabs) in the top bar.', 'btn-hide-stats', extra.hideStats, (v) => { extra.hideStats = v })}
                    {@render settingSwitch('Show left sidebar', 'Keep the navigator visible.', 'btn-left-sidebar', extra.showLeftSidebar, (v) => { extra.showLeftSidebar = v })}
                    {@render settingSwitch('Show right sidebar', 'Keep the inspector visible.', 'btn-right-sidebar', extra.showRightSidebar, (v) => { extra.showRightSidebar = v })}
                    {@render settingSelect({
                      title: 'Icon rail position',
                      description: 'Place the lens icon rail on the left, bottom, or right of the workbench card.',
                      objectName: 'btn-rail-position',
                      labelObjectName: 'rail-position-label',
                      value: extra.railPosition,
                      displayLabel: railPositionLabel,
                      options: RAIL_POSITION_OPTIONS,
                      onChange: (value) => { extra.railPosition = value }
                    })}
                    {@render settingSwitch('Mirror sidebars on right', 'Swap navigator and agent sidebars when the icon rail is docked on the right.', 'btn-mirror-sidebars', extra.mirrorSidebarsWithRail, (v) => { extra.mirrorSidebarsWithRail = v }, true)}
                  {:else if activeSection === 'dots'}
                    {@render settingAction('Workspace bar style', 'Tabs or compact dots strip.', extra.workspaceBarStyle === 'tabs' ? 'Tabs' : 'Dots', 'btn-workspace-bar-style', () => (extra.workspaceBarStyle = extra.workspaceBarStyle === 'tabs' ? 'dots' : 'tabs'))}
                    {@render settingAction('Workspace dot shape', 'Square or round indicators.', extra.workspaceDotShape === 'square' ? 'Square' : 'Round', 'btn-workspace-dot-shape', () => (extra.workspaceDotShape = extra.workspaceDotShape === 'square' ? 'round' : 'square'), true)}
                  {:else if activeSection === 'shortcuts'}
                    {#snippet shortcutSearchCtrl()}
                      <box class="w-[180px]">
                        <Input bind:value={extra.shortcutFilter} placeholder="Search shortcuts" aria-label="Search shortcuts" class="h-8 text-xs" />
                      </box>
                    {/snippet}
                    {@render settingRow('Search shortcuts', 'Filter the action list by name or chord.', false, shortcutSearchCtrl)}
                    {#each filteredShortcuts as entry (entry.id)}
                      <box class="flex flex-row items-center gap-x-6 py-2.5 border-b border-border/60 last:border-b-0">
                        <text class="text-[13px] text-foreground flex-1">{entry.label}{entry.overridden ? ' (custom)' : ''}</text>
                        <text class={`text-[11px] font-mono ${entry.overridden ? 'text-[var(--hl-accent)]' : 'text-muted-foreground'}`}>{entry.display || 'Unbound'}</text>
                        <box class="w-4" />
                      </box>
                    {/each}
                  {:else}
                    {#each activeContributedFields as field, fi (field.key)}
                      {#if field.type === 'boolean'}
                        {@render settingSwitch(field.label ?? field.key, field.description, `settings-field-${field.key}`, Boolean(contributedValues[field.key]), (v) => setContributedValue(field.key, v), fi === activeContributedFields.length - 1)}
                      {:else if field.type === 'select'}
                        {@render settingSelect({
                          title: field.label ?? field.key,
                          description: field.description,
                          objectName: `settings-field-${field.key}`,
                          labelObjectName: `settings-field-${field.key}-label`,
                          value: contributedValues[field.key],
                          displayLabel: labelOf(fieldSelectOptions(field), contributedValues[field.key]) || String(contributedValues[field.key] ?? ''),
                          options: fieldSelectOptions(field),
                          onChange: (v) => setContributedValue(field.key, v),
                          last: fi === activeContributedFields.length - 1
                        })}
                      {:else if field.type === 'action'}
                        {@render settingAction(field.label ?? field.key, field.description, field.actionLabel ?? field.label ?? 'Run', `settings-field-${field.key}`, () => field.onAction?.(), fi === activeContributedFields.length - 1)}
                      {:else if field.type === 'number'}
                        {#snippet numCtrl()}
                          <box objectName={`settings-field-${field.key}`} class="flex flex-row items-center gap-1.5">
                            <button
                              class="w-7 h-7 flex items-center justify-center rounded-md border border-border bg-secondary text-[12px] text-foreground hover:bg-accent"
                              onclick={() => stepContributedNumber(field, -1)}>
                              <text>-</text>
                            </button>
                            <text class="min-w-[44px] text-center text-[12px] font-mono text-foreground">{String(Number(contributedValues[field.key] ?? field.default ?? 0))}</text>
                            <button
                              class="w-7 h-7 flex items-center justify-center rounded-md border border-border bg-secondary text-[12px] text-foreground hover:bg-accent"
                              onclick={() => stepContributedNumber(field, 1)}>
                              <text>+</text>
                            </button>
                          </box>
                        {/snippet}
                        {@render settingRow(field.label ?? field.key, field.description, fi === activeContributedFields.length - 1, numCtrl)}
                      {:else if field.type === 'string'}
                        {#snippet strCtrl()}
                          <box class="w-[180px]">
                            <Input
                              objectName={`settings-field-${field.key}`}
                              value={String(contributedValues[field.key] ?? '')}
                              oninput={(ev) => setContributedValue(field.key, ev?.target?.value ?? '')}
                              class="h-8 text-xs" />
                          </box>
                        {/snippet}
                        {@render settingRow(field.label ?? field.key, field.description, fi === activeContributedFields.length - 1, strCtrl)}
                      {/if}
                    {/each}
                  {/if}
                </box>
              </scroll>
            {:else}
              <box objectName="settings-json" class="flex flex-col flex-1 min-h-0 overflow-hidden">
                <box class="shrink-0 px-5 pt-4 pb-3 border-b border-border/60">
                  <text class="block text-[13px] text-foreground">settings.json</text>
                  <text class="block mt-0.5 text-[11px] leading-[16px] text-muted-foreground">Override any theme token under cssVars, e.g. --hl-accent: #ff8800.</text>
                </box>
                {#if jsonError}
                  <box id="settings-json-error" objectName="settings-json-error" role="alert" class="shrink-0 px-3 py-2 border-b border-destructive/35 bg-destructive/12">
                    <text class="text-[12px] leading-[18px] text-destructive">{jsonError}</text>
                  </box>
                {/if}
                <box class="flex flex-col flex-1 min-h-0 overflow-hidden">
                  <Textarea
                    objectName="settings-json-editor"
                    aria-label="settings.json"
                    aria-invalid={jsonError ? true : false}
                    aria-describedby={jsonError ? 'settings-json-error' : undefined}
                    bind:value={jsonDraft}
                    oninput={(ev) => handleJsonInput(ev?.target?.value ?? jsonDraft)}
                    class="flex-1 w-full h-full min-h-0 rounded-none border-0 bg-transparent px-4 py-3 font-mono text-[12px] leading-[19px] text-foreground placeholder-muted-foreground" />
                </box>
              </box>
            {/if}
          </box>
          {/if}
        </box>

        <text id="settings-resize-hint" class="absolute w-px h-px opacity-0 overflow-hidden pointer-events-none">
          Use arrow keys to resize. Hold Shift for larger steps.
        </text>
        <box
          objectName="settings-resize-handle"
          role="button"
          aria-label="Resize settings window"
          aria-valuetext={`${Math.round(dialogWidth)} by ${Math.round(dialogHeight)}`}
          aria-describedby="settings-resize-hint"
          tabindex={0}
          class="absolute right-0 bottom-0 z-10 w-5 h-5 cursor-nwse-resize"
          onpointerdown={onResizeDown}
          onpointermove={onResizeMove}
          onpointerup={onResizeUp}
          onpointercancel={onResizeUp}
          onkeydown={onResizeKeyDown}>
          <box class="absolute right-[3px] bottom-[3px] w-[10px] h-[10px] border-r-2 border-b-2 border-muted-foreground/55 pointer-events-none" />
        </box>
      </Dialog.Content>
    </Dialog.Overlay>
  </Dialog.Portal>
</Dialog.Root>
