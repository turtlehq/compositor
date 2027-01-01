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
  import GlassPlate from './GlassPlate.svelte'
  import { applySettingsJson, snapshotSettings } from '../settings/settings-json.js'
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
    bounds = { width: 1440, height: 900 },
    size = $bindable({ width: DEFAULT_DIALOG_WIDTH, height: DEFAULT_DIALOG_HEIGHT }),
    material = $bindable('glass'),
    rim = $bindable('hairline'),
    motionTier = $bindable('full'),
    collapseInactiveTabs = $bindable(true),
    collapseAllTabs = $bindable(false),
    wallpaperSrc = '',
    wsName = '',
    wsIcon = 'layers',
    wsIconChoices = [],
    pinLabel = 'Pinned',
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
  const SHORTCUT_DEFAULTS = [
    ['Switch tabs', '⌘,  ⌘.'],
    ['Reorder tab', '⌥,  ⌥.'],
    ['New tab', '⌘Space'],
    ['Pin / unpin tab', '⌘P'],
    ['Pin dialog', '⌘/'],
    ['Activate pane', '⌘←↑↓→'],
    ['Switch workspace', '⌘⌥← →'],
    ['Close tab', '⌥X'],
    ['Toggle left sidebar', '⌘['],
    ['Toggle right sidebar', '⌘]'],
    ['Split pane', '⌥←↑↓→'],
    ['Pane fullscreen', '⌥⇧F']
  ]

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
  const sidebarWidth = $derived(narrow ? 152 : 200)
  const materialLabel = $derived(labelOf(MATERIAL_OPTIONS, material))
  const rimLabel = $derived(labelOf(RIM_OPTIONS, rim))
  const themeLabel = $derived(labelOf(THEME_OPTIONS, extra.themePresetId))
  const wallpaperLabel = $derived(WALLPAPER_OPTIONS.find((option) => option.id === extra.wallpaperId)?.label ?? WALLPAPER_OPTIONS[0].label)
  const motionLabel = $derived(labelOf(MOTION_OPTIONS, motionTier))
  const tabCurveLabel = $derived(labelOf(TAB_CURVE_OPTIONS, extra.tabCurve))
  const slideCurveLabel = $derived(labelOf(SLIDE_CURVE_OPTIONS, extra.slideCurve))
  const activeMeta = $derived(SECTIONS.find((section) => section.id === activeSection) ?? SECTIONS[0])
  // The dialog is centered by the overlay; the frosted plate needs its root-relative origin.
  const dialogX = $derived(Math.max(0, ((bounds?.width || 1440) - dialogWidth) / 2))
  const dialogY = $derived(Math.max(0, ((bounds?.height || 900) - dialogHeight) / 2))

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
      cssVars: extra.cssVars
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
    setViewMode('ui')
  }

  function handleJsonInput(content) {
    jsonDraft = content
    const prevName = wsName
    const prevIcon = wsIcon
    const result = applySettingsJson(
      content,
      {
        workspaceName: prevName,
        workspaceIcon: prevIcon,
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
        cssVars: extra.cssVars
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
    if (next.hideTabBar !== undefined) extra.hideTabBar = next.hideTabBar
    if (next.hideToolbar !== undefined) extra.hideToolbar = next.hideToolbar
    if (next.hideStats !== undefined) extra.hideStats = next.hideStats
    if (next.themePresetId !== undefined) extra.themePresetId = next.themePresetId
    if (next.wallpaperId !== undefined) extra.wallpaperId = next.wallpaperId
    if (next.cssVars !== undefined) extra.cssVars = next.cssVars
    if (next.workspaceIcon !== prevIcon) onChooseIcon(next.workspaceIcon)
    if (next.workspaceName !== prevName) onSetWorkspaceName(next.workspaceName)
    jsonError = ''
  }

  // Reset to the default view after closing, as settings-dialog.svelte does.
  $effect(() => {
    if (!open) {
      viewMode = 'ui'
      activeSection = 'workspace'
      wsIconPickerOpen = false
      jsonError = ''
    }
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
      class="flex w-full h-full items-center justify-center bg-background/60 backdrop-blur-[4px]"
      onclick={() => (open = false)}>
      <Dialog.Content
        objectName="settings-dialog"
        width={dialogWidth}
        height={dialogHeight}
        onclick={(ev) => ev?.stopPropagation?.()}
        class="relative flex flex-col overflow-hidden rounded-[16px] border border-transparent bg-transparent text-foreground shadow-2xl outline-none">
        <GlassPlate
          x={dialogX}
          y={dialogY}
          width={dialogWidth}
          height={dialogHeight}
          rootWidth={bounds?.width || 1440}
          rootHeight={bounds?.height || 900}
          radius="rounded-[16px]"
          tint="bg-popover/76"
          src={wallpaperSrc}
          name="settings-blur" />
        <Dialog.Title objectName="settings-title" class="absolute w-px h-px opacity-0 overflow-hidden pointer-events-none">
          <text>Settings</text>
        </Dialog.Title>

        <box class="flex flex-row flex-1 min-h-0 min-w-0 w-full overflow-hidden rounded-[16px]">
          <!-- Sidebar: section groups + Edit as JSON -->
          <box
            width={sidebarWidth}
            class={`flex flex-col shrink-0 min-h-0 border-r border-border/60 bg-background/40 rounded-l-[16px] ${narrow ? 'p-2' : 'p-3'}`}>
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
              onclick={() => setViewMode(viewMode === 'json' ? 'ui' : 'json')}>
              <icon name="braces" class={`w-3.5 h-3.5 shrink-0 ${viewMode === 'json' ? 'text-foreground' : 'text-muted-foreground'}`} />
              <text class={`text-[13px] leading-[18px] truncate ${viewMode === 'json' ? 'text-foreground font-medium' : 'text-muted-foreground'}`}>Edit as JSON</text>
            </button>
          </box>

          <!-- Main column -->
          <box class="relative flex flex-col flex-1 min-w-0 min-h-0 overflow-hidden rounded-r-[16px]">
            <Dialog.Close
              objectName="settings-close"
              aria-label="Close settings"
              class="absolute top-3 right-3 z-10 flex items-center justify-center w-7 h-7 rounded-md bg-transparent text-muted-foreground hover:text-foreground hover:bg-accent transition-colors duration-120">
              <icon name="x" class="w-3.5 h-3.5" />
            </Dialog.Close>

            {#if viewMode === 'ui'}
              <scroll objectName="settings-scroll" class={`flex flex-col flex-1 min-h-0 mt-[44px] ${narrow ? 'px-4 pb-4' : 'px-8 pb-8'} scrollbar-none`}>
                <box class="flex flex-col shrink-0 mb-4">
                  <text class="text-[14px] font-medium leading-[20px] text-foreground">{activeMeta.label}</text>
                  <text class="mt-0.5 text-[12px] leading-[18px] text-muted-foreground">{activeMeta.description}</text>
                </box>

                <box class="flex flex-col w-full shrink-0 px-4 rounded-[8px] border border-border/60 bg-card/80">
                  {#if activeSection === 'workspace'}
                    <box class="flex flex-row items-center gap-x-6 gap-y-2 py-3 border-b border-border/60">
                      <box class="flex flex-col min-w-0 flex-1">
                        <text class="text-[13px] font-medium leading-[18px] text-foreground">Workspace name</text>
                        <text class="mt-0.5 text-[12px] leading-[19px] text-muted-foreground">Rename the active workspace inline in the status bar.</text>
                      </box>
                      <box class="ml-auto shrink-0">
                        <button
                          objectName="btn-ws-rename"
                          class="flex items-center justify-center h-8 px-3 rounded-md border border-border bg-secondary text-foreground hover:bg-accent hover:border-border transition-colors duration-150 text-[12px] font-medium shrink-0"
                          onclick={() => onRenameWorkspace()}>
                          <text>Rename</text>
                        </button>
                      </box>
                    </box>

                    <box class="flex flex-row items-center gap-x-6 gap-y-2 py-3">
                      <box class="flex flex-col min-w-0 flex-1">
                        <text class="text-[13px] font-medium leading-[18px] text-foreground">Workspace icon</text>
                        <text class="mt-0.5 text-[12px] leading-[19px] text-muted-foreground">Pick the icon shown in the status bar and navigator.</text>
                      </box>
                      <box class="ml-auto shrink-0">
                        <button
                          objectName="btn-ws-icon"
                          aria-expanded={wsIconPickerOpen}
                          class={`flex items-center justify-center gap-1.5 h-8 px-3 rounded-md border bg-secondary text-foreground hover:bg-accent transition-colors duration-150 text-[12px] font-medium shrink-0 ${wsIconPickerOpen ? `border-[${HL.accent}]/60` : 'border-border'}`}
                          onclick={() => (wsIconPickerOpen = !wsIconPickerOpen)}>
                          <icon name={wsIcon} class={`w-3 h-3 text-[${HL.accent}]`} />
                          <text>Icon</text>
                        </button>
                      </box>
                    </box>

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
                  {:else if activeSection === 'layout'}
                    <box class="flex flex-row items-center gap-x-6 gap-y-2 py-3 border-b border-border/60">
                      <box class="flex flex-col min-w-0 flex-1">
                        <text class="text-[13px] font-medium leading-[18px] text-foreground">Pinned overlay</text>
                        <text class="mt-0.5 text-[12px] leading-[19px] text-muted-foreground">Keep a tab pinned above the workspace while switching layouts.</text>
                      </box>
                      <box class="ml-auto shrink-0">
                        <button
                          objectName="btn-pin-toggle"
                          class="flex items-center justify-center h-8 px-3 rounded-md border border-border bg-secondary text-foreground hover:bg-accent hover:border-border transition-colors duration-150 text-[12px] font-medium shrink-0"
                          onclick={() => onTogglePin()}>
                          <text>{pinLabel}</text>
                        </button>
                      </box>
                    </box>

                    <box class="flex flex-row items-center gap-x-6 gap-y-2 py-3 border-b border-border/60">
                      <box class="flex flex-col min-w-0 flex-1">
                        <text class="text-[13px] font-medium leading-[18px] text-foreground">Split root</text>
                        <text class="mt-0.5 text-[12px] leading-[19px] text-muted-foreground">Split the focused workspace root along its main axis.</text>
                      </box>
                      <box class="ml-auto shrink-0">
                        <button
                          objectName="btn-split-root"
                          class="flex items-center justify-center h-8 px-3 rounded-md border border-border bg-secondary text-foreground hover:bg-accent hover:border-border transition-colors duration-150 text-[12px] font-medium shrink-0"
                          onclick={() => onSplitRoot()}>
                          <text>Split root</text>
                        </button>
                      </box>
                    </box>

                    <box class="flex flex-row items-center gap-x-6 gap-y-2 py-3 border-b border-border/60">
                      <box class="flex flex-col min-w-0 flex-1">
                        <text class="text-[13px] font-medium leading-[18px] text-foreground">Move main pane</text>
                        <text class="mt-0.5 text-[12px] leading-[19px] text-muted-foreground">Rotate the main split so the primary pane moves to another side.</text>
                      </box>
                      <box class="ml-auto shrink-0">
                        <button
                          objectName="btn-move-pane"
                          class="flex items-center justify-center h-8 px-3 rounded-md border border-border bg-secondary text-foreground hover:bg-accent hover:border-border transition-colors duration-150 text-[12px] font-medium shrink-0"
                          onclick={() => onMoveMain()}>
                          <text>Move main</text>
                        </button>
                      </box>
                    </box>

                    <box class="flex flex-row items-center gap-x-6 gap-y-2 py-3 border-b border-border/60">
                      <box class="flex flex-col min-w-0 flex-1">
                        <text class="text-[13px] font-medium leading-[18px] text-foreground">Close bottom pane</text>
                        <text class="mt-0.5 text-[12px] leading-[19px] text-muted-foreground">Close the secondary pane to verify single-pane reflow.</text>
                      </box>
                      <box class="ml-auto shrink-0">
                        <button
                          objectName="btn-close-neighbor"
                          class="flex items-center justify-center h-8 px-3 rounded-md border border-border bg-secondary text-foreground hover:bg-accent hover:border-border transition-colors duration-150 text-[12px] font-medium shrink-0"
                          onclick={() => onCloseNeighbor()}>
                          <text>Close bottom</text>
                        </button>
                      </box>
                    </box>

                    <box class="flex flex-row items-center gap-x-6 gap-y-2 py-3 border-b border-border/60">
                      <box class="flex flex-col min-w-0 flex-1">
                        <text class="text-[13px] font-medium leading-[18px] text-foreground">Seven panes</text>
                        <text class="mt-0.5 text-[12px] leading-[19px] text-muted-foreground">Load the seven-pane stress layout in this workspace.</text>
                      </box>
                      <box class="ml-auto shrink-0">
                        <button
                          objectName="btn-7-panes"
                          class="flex items-center justify-center h-8 px-3 rounded-md border border-border bg-secondary text-foreground hover:bg-accent hover:border-border transition-colors duration-150 text-[12px] font-medium shrink-0"
                          onclick={() => onLoadSeven()}>
                          <text>7 panes</text>
                        </button>
                      </box>
                    </box>

                    <box class="flex flex-row items-center gap-x-6 gap-y-2 py-3">
                      <box class="flex flex-col min-w-0 flex-1">
                        <text class="text-[13px] font-medium leading-[18px] text-foreground">Reset workspace</text>
                        <text class="mt-0.5 text-[12px] leading-[19px] text-muted-foreground">Restore the active workspace to its default layout and tabs.</text>
                      </box>
                      <box class="ml-auto shrink-0">
                        <button
                          objectName="btn-reset"
                          class="flex items-center justify-center h-8 px-3 rounded-md border border-border bg-secondary text-foreground hover:bg-accent hover:border-border transition-colors duration-150 text-[12px] font-medium shrink-0"
                          onclick={() => onReset()}>
                          <text>Reset</text>
                        </button>
                      </box>
                    </box>
                  {:else if activeSection === 'tabs'}
                    <box class="flex flex-row items-center gap-x-6 gap-y-2 py-3 border-b border-border/60">
                      <box class="flex flex-col min-w-0 flex-1">
                        <text class="text-[13px] font-medium leading-[18px] text-foreground">Collapse inactive tabs</text>
                        <text class="mt-0.5 text-[12px] leading-[19px] text-muted-foreground">Inactive tabs and workspaces shrink to their icon, like a tab strip.</text>
                      </box>
                      <box class="ml-auto shrink-0">
                        <Switch objectName="btn-collapse-tabs" bind:checked={collapseInactiveTabs} aria-label="Collapse inactive tabs" />
                      </box>
                    </box>
                    <box class="flex flex-row items-center gap-x-6 gap-y-2 py-3 border-b border-border/60">
                      <box class="flex flex-col min-w-0 flex-1">
                        <text class="text-[13px] font-medium leading-[18px] text-foreground">All tabs as icons</text>
                        <text class="mt-0.5 text-[12px] leading-[19px] text-muted-foreground">Every tab, active ones included, collapses to just its icon in every pane.</text>
                      </box>
                      <box class="ml-auto shrink-0">
                        <Switch objectName="btn-collapse-all-tabs" bind:checked={collapseAllTabs} aria-label="All tabs as icons" />
                      </box>
                    </box>
                    <box class="flex flex-row items-center gap-x-6 gap-y-2 py-3 border-b border-border/60">
                      <box class="flex flex-col min-w-0 flex-1">
                        <text class="text-[13px] font-medium leading-[18px] text-foreground">Hide tab bar</text>
                        <text class="mt-0.5 text-[12px] leading-[19px] text-muted-foreground">Hide every pane's tab strip and header controls to give its content the full card.</text>
                      </box>
                      <box class="ml-auto shrink-0">
                        <Switch objectName="btn-hide-tabbar" bind:checked={extra.hideTabBar} aria-label="Hide tab bar" />
                      </box>
                    </box>
                    <box class="flex flex-row items-center gap-x-6 gap-y-2 py-3">
                      <box class="flex flex-col min-w-0 flex-1">
                        <text class="text-[13px] font-medium leading-[18px] text-foreground">Hide toolbar</text>
                        <text class="mt-0.5 text-[12px] leading-[19px] text-muted-foreground">Hide view toolbars beneath the tab bar and reclaim their height.</text>
                      </box>
                      <box class="ml-auto shrink-0">
                        <Switch objectName="btn-hide-toolbar" bind:checked={extra.hideToolbar} aria-label="Hide toolbar" />
                      </box>
                    </box>
                  {:else if activeSection === 'look'}
                    <box class="flex flex-row items-center gap-x-6 gap-y-2 py-3 border-b border-border/60">
                      <box class="flex flex-col min-w-0 flex-1">
                        <text class="text-[13px] font-medium leading-[18px] text-foreground">Theme</text>
                        <text class="mt-0.5 text-[12px] leading-[19px] text-muted-foreground">Turtle uses the brand ladder; Follow desktop derives surfaces and accent from the OS theme.</text>
                      </box>
                      <box class="ml-auto shrink-0">
                        <Select.Root type="single" value={extra.themePresetId} onValueChange={(value) => { if (value) extra.themePresetId = value }}>
                          <Select.Trigger
                            objectName="btn-theme-preset"
                            aria-label="Theme"
                            class="flex items-center justify-end gap-3 h-8 min-w-[160px] rounded-md border border-transparent bg-transparent pl-3 pr-1.5 py-0 text-[13px] text-foreground hover:border-border hover:bg-accent/60 data-[state=open]:border-border data-[state=open]:bg-accent/60 transition-colors duration-150">
                            <text objectName="theme-label" class="text-[13px] text-foreground">{themeLabel}</text>
                            <box class="flex items-center justify-center w-4 h-5 shrink-0 rounded-sm bg-muted">
                              <icon name="chevrons-up-down" class="w-3 h-3 text-muted-foreground" />
                            </box>
                          </Select.Trigger>
                          <Select.Portal>
                            <Select.Content
                              align="end"
                              class="z-50 flex flex-col w-[var(--bits-anchor-width)] max-h-[300px] overflow-hidden p-1 gap-0.5 rounded-lg bg-popover/85 border border-border shadow-2xl outline-none">
                              <Select.Viewport class="flex flex-col gap-0.5">
                                {#each THEME_OPTIONS as option (option.value)}
                                  <Select.Item
                                    objectName={`btn-theme-preset-opt-${option.value}`}
                                    value={option.value}
                                    label={option.label}
                                    class="flex flex-row items-center gap-2 px-2.5 py-1.5 rounded-md text-[12px] text-left text-foreground data-[highlighted]:bg-accent data-[state=open]:bg-accent">
                                    {#snippet children({ selected })}
                                      <text objectName={`btn-theme-preset-opt-${option.value}-label`} class="text-[12px] text-foreground">{option.label}</text>
                                      {#if selected}<icon name="check" class="ml-auto w-3 h-3 text-[${HL.accent}]" />{/if}
                                    {/snippet}
                                  </Select.Item>
                                {/each}
                              </Select.Viewport>
                            </Select.Content>
                          </Select.Portal>
                        </Select.Root>
                      </box>
                    </box>
                    <box class="flex flex-row items-center gap-x-6 gap-y-2 py-3 border-b border-border/60">
                      <box class="flex flex-col min-w-0 flex-1">
                        <text class="text-[13px] font-medium leading-[18px] text-foreground">Wallpaper</text>
                        <text class="mt-0.5 text-[12px] leading-[19px] text-muted-foreground">The L0 bed behind the glass stage and frosted overlays.</text>
                      </box>
                      <box class="ml-auto shrink-0">
                        <Select.Root type="single" value={extra.wallpaperId} onValueChange={(value) => { if (value) extra.wallpaperId = value }}>
                          <Select.Trigger
                            objectName="btn-wallpaper"
                            aria-label="Wallpaper"
                            class="flex items-center justify-end gap-3 h-8 min-w-[160px] rounded-md border border-transparent bg-transparent pl-3 pr-1.5 py-0 text-[13px] text-foreground hover:border-border hover:bg-accent/60 data-[state=open]:border-border data-[state=open]:bg-accent/60 transition-colors duration-150">
                            <text objectName="wallpaper-label" class="text-[13px] text-foreground">{wallpaperLabel}</text>
                            <box class="flex items-center justify-center w-4 h-5 shrink-0 rounded-sm bg-muted">
                              <icon name="chevrons-up-down" class="w-3 h-3 text-muted-foreground" />
                            </box>
                          </Select.Trigger>
                          <Select.Portal>
                            <Select.Content
                              align="end"
                              class="z-50 flex flex-col w-[var(--bits-anchor-width)] max-h-[300px] overflow-hidden p-1 gap-0.5 rounded-lg bg-popover/85 border border-border shadow-2xl outline-none">
                              <Select.Viewport class="flex flex-col gap-0.5">
                                {#each WALLPAPER_OPTIONS as option (option.id)}
                                  <Select.Item
                                    objectName={`btn-wallpaper-opt-${option.id}`}
                                    value={option.id}
                                    label={option.label}
                                    class="flex flex-row items-center gap-2 px-2.5 py-1.5 rounded-md text-[12px] text-left text-foreground data-[highlighted]:bg-accent data-[state=open]:bg-accent">
                                    {#snippet children({ selected })}
                                      <text objectName={`btn-wallpaper-opt-${option.id}-label`} class="text-[12px] text-foreground">{option.label}</text>
                                      {#if selected}<icon name="check" class="ml-auto w-3 h-3 text-[${HL.accent}]" />{/if}
                                    {/snippet}
                                  </Select.Item>
                                {/each}
                              </Select.Viewport>
                            </Select.Content>
                          </Select.Portal>
                        </Select.Root>
                      </box>
                    </box>
                    <box class="flex flex-row items-center gap-x-6 gap-y-2 py-3 border-b border-border/60">
                      <box class="flex flex-col min-w-0 flex-1">
                        <text class="text-[13px] font-medium leading-[18px] text-foreground">Material</text>
                        <text class="mt-0.5 text-[12px] leading-[19px] text-muted-foreground">Glass blurs the wallpaper behind panes; solid uses opaque fixture surfaces.</text>
                      </box>
                      <box class="ml-auto shrink-0">
                        <Select.Root type="single" value={material} onValueChange={(value) => { if (value) material = value }}>
                          <Select.Trigger
                            objectName="btn-material"
                            aria-label="Material"
                            class="flex items-center justify-end gap-3 h-8 min-w-[160px] rounded-md border border-transparent bg-transparent pl-3 pr-1.5 py-0 text-[13px] text-foreground hover:border-border hover:bg-accent/60 data-[state=open]:border-border data-[state=open]:bg-accent/60 transition-colors duration-150">
                            <text objectName="material-label" class="text-[13px] text-foreground">{materialLabel}</text>
                            <box class="flex items-center justify-center w-4 h-5 shrink-0 rounded-sm bg-muted">
                              <icon name="chevrons-up-down" class="w-3 h-3 text-muted-foreground" />
                            </box>
                          </Select.Trigger>
                          <Select.Portal>
                            <Select.Content
                              align="end"
                              class="z-50 flex flex-col w-[var(--bits-anchor-width)] max-h-[300px] overflow-hidden p-1 gap-0.5 rounded-lg bg-popover/85 border border-border shadow-2xl outline-none">
                              <Select.Viewport class="flex flex-col gap-0.5">
                                {#each MATERIAL_OPTIONS as option (option.value)}
                                  <Select.Item
                                    objectName={`btn-material-opt-${option.value}`}
                                    value={option.value}
                                    label={option.label}
                                    class="flex flex-row items-center gap-2 px-2.5 py-1.5 rounded-md text-[12px] text-left text-foreground data-[highlighted]:bg-accent data-[state=open]:bg-accent">
                                    {#snippet children({ selected })}
                                      <text objectName={`btn-material-opt-${option.value}-label`} class="text-[12px] text-foreground">{option.label}</text>
                                      {#if selected}<icon name="check" class="ml-auto w-3 h-3 text-[${HL.accent}]" />{/if}
                                    {/snippet}
                                  </Select.Item>
                                {/each}
                              </Select.Viewport>
                            </Select.Content>
                          </Select.Portal>
                        </Select.Root>
                      </box>
                    </box>

                    <box class="flex flex-row items-center gap-x-6 gap-y-2 py-3">
                      <box class="flex flex-col min-w-0 flex-1">
                        <text class="text-[13px] font-medium leading-[18px] text-foreground">Rim</text>
                        <text class="mt-0.5 text-[12px] leading-[19px] text-muted-foreground">Lit adds the top highlight ring around cards; hairline keeps the thin frame border.</text>
                      </box>
                      <box class="ml-auto shrink-0">
                        <Select.Root type="single" value={rim} onValueChange={(value) => { if (value) rim = value }}>
                          <Select.Trigger
                            objectName="btn-rim"
                            aria-label="Rim"
                            class="flex items-center justify-end gap-3 h-8 min-w-[160px] rounded-md border border-transparent bg-transparent pl-3 pr-1.5 py-0 text-[13px] text-foreground hover:border-border hover:bg-accent/60 data-[state=open]:border-border data-[state=open]:bg-accent/60 transition-colors duration-150">
                            <text objectName="rim-label" class="text-[13px] text-foreground">{rimLabel}</text>
                            <box class="flex items-center justify-center w-4 h-5 shrink-0 rounded-sm bg-muted">
                              <icon name="chevrons-up-down" class="w-3 h-3 text-muted-foreground" />
                            </box>
                          </Select.Trigger>
                          <Select.Portal>
                            <Select.Content
                              align="end"
                              class="z-50 flex flex-col w-[var(--bits-anchor-width)] max-h-[300px] overflow-hidden p-1 gap-0.5 rounded-lg bg-popover/85 border border-border shadow-2xl outline-none">
                              <Select.Viewport class="flex flex-col gap-0.5">
                                {#each RIM_OPTIONS as option (option.value)}
                                  <Select.Item
                                    objectName={`btn-rim-opt-${option.value}`}
                                    value={option.value}
                                    label={option.label}
                                    class="flex flex-row items-center gap-2 px-2.5 py-1.5 rounded-md text-[12px] text-left text-foreground data-[highlighted]:bg-accent data-[state=open]:bg-accent">
                                    {#snippet children({ selected })}
                                      <text objectName={`btn-rim-opt-${option.value}-label`} class="text-[12px] text-foreground">{option.label}</text>
                                      {#if selected}<icon name="check" class="ml-auto w-3 h-3 text-[${HL.accent}]" />{/if}
                                    {/snippet}
                                  </Select.Item>
                                {/each}
                              </Select.Viewport>
                            </Select.Content>
                          </Select.Portal>
                        </Select.Root>
                      </box>
                    </box>
                  {:else if activeSection === 'motion'}
                    <box class="flex flex-row items-center gap-x-6 gap-y-2 py-3">
                      <box class="flex flex-col min-w-0 flex-1">
                        <text class="text-[13px] font-medium leading-[18px] text-foreground">Motion tier</text>
                        <text class="mt-0.5 text-[12px] leading-[19px] text-muted-foreground">Full animates panes, tabs, and workspace switches; reduced keeps only subtle fades; none disables motion.</text>
                      </box>
                      <box class="ml-auto shrink-0">
                        <Select.Root type="single" value={motionTier} onValueChange={(value) => { if (value) motionTier = value }}>
                          <Select.Trigger
                            objectName="btn-motion-tier"
                            aria-label="Motion tier"
                            class="flex items-center justify-end gap-3 h-8 min-w-[160px] rounded-md border border-transparent bg-transparent pl-3 pr-1.5 py-0 text-[13px] text-foreground hover:border-border hover:bg-accent/60 data-[state=open]:border-border data-[state=open]:bg-accent/60 transition-colors duration-150">
                            <text objectName="motion-label" class="text-[13px] text-foreground">{motionLabel}</text>
                            <box class="flex items-center justify-center w-4 h-5 shrink-0 rounded-sm bg-muted">
                              <icon name="chevrons-up-down" class="w-3 h-3 text-muted-foreground" />
                            </box>
                          </Select.Trigger>
                          <Select.Portal>
                            <Select.Content
                              align="end"
                              class="z-50 flex flex-col w-[var(--bits-anchor-width)] max-h-[300px] overflow-hidden p-1 gap-0.5 rounded-lg bg-popover/85 border border-border shadow-2xl outline-none">
                              <Select.Viewport class="flex flex-col gap-0.5">
                                {#each MOTION_OPTIONS as option (option.value)}
                                  <Select.Item
                                    objectName={`btn-motion-tier-opt-${option.value}`}
                                    value={option.value}
                                    label={option.label}
                                    class="flex flex-row items-center gap-2 px-2.5 py-1.5 rounded-md text-[12px] text-left text-foreground data-[highlighted]:bg-accent data-[state=open]:bg-accent">
                                    {#snippet children({ selected })}
                                      <text objectName={`btn-motion-tier-opt-${option.value}-label`} class="text-[12px] text-foreground">{option.label}</text>
                                      {#if selected}<icon name="check" class="ml-auto w-3 h-3 text-[${HL.accent}]" />{/if}
                                    {/snippet}
                                  </Select.Item>
                                {/each}
                              </Select.Viewport>
                            </Select.Content>
                          </Select.Portal>
                        </Select.Root>
                      </box>
                    </box>

                    <box class="flex flex-row items-center gap-x-6 gap-y-2 py-3 border-t border-border/60">
                      <box class="flex flex-col min-w-0 flex-1">
                        <text class="text-[13px] font-medium leading-[18px] text-foreground">Transition duration</text>
                        <text class="mt-0.5 text-[12px] leading-[19px] text-muted-foreground">Shared duration for tab geometry, window/workspace slides, and group slides (ms). Reduced motion clamps tab motion to 80ms; none disables it.</text>
                      </box>
                      <box class="ml-auto shrink-0 w-[96px]">
                        <Input objectName="input-tab-geometry-ms" value={String(extra.tabGeometryMs)} aria-label="Transition duration" class="h-8 text-xs text-right" oninput={(ev) => { const n = Number(ev?.target?.value); if (Number.isFinite(n)) extra.tabGeometryMs = Math.max(0, Math.min(900, n)) }} />
                      </box>
                    </box>
                    <box class="flex flex-row items-center gap-x-6 gap-y-2 py-3 border-b border-border/60">
                      <box class="flex flex-col min-w-0 flex-1">
                        <text class="text-[13px] font-medium leading-[18px] text-foreground">Tab motion curve</text>
                        <text class="mt-0.5 text-[12px] leading-[19px] text-muted-foreground">Easing curve for tab FLIP, active pills, workspace tabs, and tab content slides.</text>
                      </box>
                      <box class="ml-auto shrink-0">
                        <Select.Root type="single" value={extra.tabCurve} onValueChange={(value) => { if (value) extra.tabCurve = value }}>
                          <Select.Trigger
                            objectName="btn-tab-curve"
                            aria-label="Tab motion curve"
                            class="flex items-center justify-end gap-3 h-8 min-w-[160px] rounded-md border border-transparent bg-transparent pl-3 pr-1.5 py-0 text-[13px] text-foreground hover:border-border hover:bg-accent/60 data-[state=open]:border-border data-[state=open]:bg-accent/60 transition-colors duration-150">
                            <text objectName="tab-curve-label" class="text-[13px] text-foreground">{tabCurveLabel}</text>
                            <box class="flex items-center justify-center w-4 h-5 shrink-0 rounded-sm bg-muted">
                              <icon name="chevrons-up-down" class="w-3 h-3 text-muted-foreground" />
                            </box>
                          </Select.Trigger>
                          <Select.Portal>
                            <Select.Content
                              align="end"
                              class="z-50 flex flex-col w-[var(--bits-anchor-width)] max-h-[300px] overflow-hidden p-1 gap-0.5 rounded-lg bg-popover/85 border border-border shadow-2xl outline-none">
                              <Select.Viewport class="flex flex-col gap-0.5">
                                {#each TAB_CURVE_OPTIONS as option (option.value)}
                                  <Select.Item
                                    objectName={`btn-tab-curve-opt-${option.value}`}
                                    value={option.value}
                                    label={option.label}
                                    class="flex flex-row items-center gap-2 px-2.5 py-1.5 rounded-md text-[12px] text-left text-foreground data-[highlighted]:bg-accent data-[state=open]:bg-accent">
                                    {#snippet children({ selected })}
                                      <text objectName={`btn-tab-curve-opt-${option.value}-label`} class="text-[12px] text-foreground">{option.label}</text>
                                      {#if selected}<icon name="check" class="ml-auto w-3 h-3 text-[${HL.accent}]" />{/if}
                                    {/snippet}
                                  </Select.Item>
                                {/each}
                              </Select.Viewport>
                            </Select.Content>
                          </Select.Portal>
                        </Select.Root>
                      </box>
                    </box>
                    <box class="flex flex-row items-center gap-x-6 gap-y-2 py-3 border-b border-border/60">
                      <box class="flex flex-col min-w-0 flex-1">
                        <text class="text-[13px] font-medium leading-[18px] text-foreground">Slide motion curve</text>
                        <text class="mt-0.5 text-[12px] leading-[19px] text-muted-foreground">Easing curve for workspace switches.</text>
                      </box>
                      <box class="ml-auto shrink-0">
                        <Select.Root type="single" value={extra.slideCurve} onValueChange={(value) => { if (value) extra.slideCurve = value }}>
                          <Select.Trigger
                            objectName="btn-slide-curve"
                            aria-label="Slide motion curve"
                            class="flex items-center justify-end gap-3 h-8 min-w-[160px] rounded-md border border-transparent bg-transparent pl-3 pr-1.5 py-0 text-[13px] text-foreground hover:border-border hover:bg-accent/60 data-[state=open]:border-border data-[state=open]:bg-accent/60 transition-colors duration-150">
                            <text objectName="slide-curve-label" class="text-[13px] text-foreground">{slideCurveLabel}</text>
                            <box class="flex items-center justify-center w-4 h-5 shrink-0 rounded-sm bg-muted">
                              <icon name="chevrons-up-down" class="w-3 h-3 text-muted-foreground" />
                            </box>
                          </Select.Trigger>
                          <Select.Portal>
                            <Select.Content
                              align="end"
                              class="z-50 flex flex-col w-[var(--bits-anchor-width)] max-h-[300px] overflow-hidden p-1 gap-0.5 rounded-lg bg-popover/85 border border-border shadow-2xl outline-none">
                              <Select.Viewport class="flex flex-col gap-0.5">
                                {#each SLIDE_CURVE_OPTIONS as option (option.value)}
                                  <Select.Item
                                    objectName={`btn-slide-curve-opt-${option.value}`}
                                    value={option.value}
                                    label={option.label}
                                    class="flex flex-row items-center gap-2 px-2.5 py-1.5 rounded-md text-[12px] text-left text-foreground data-[highlighted]:bg-accent data-[state=open]:bg-accent">
                                    {#snippet children({ selected })}
                                      <text objectName={`btn-slide-curve-opt-${option.value}-label`} class="text-[12px] text-foreground">{option.label}</text>
                                      {#if selected}<icon name="check" class="ml-auto w-3 h-3 text-[${HL.accent}]" />{/if}
                                    {/snippet}
                                  </Select.Item>
                                {/each}
                              </Select.Viewport>
                            </Select.Content>
                          </Select.Portal>
                        </Select.Root>
                      </box>
                    </box>
                    <box class="flex flex-row items-center gap-x-6 gap-y-2 py-3">
                      <box class="flex flex-col min-w-0 flex-1">
                        <text class="text-[13px] font-medium leading-[18px] text-foreground">Hover emphasis duration</text>
                        <text class="mt-0.5 text-[12px] leading-[19px] text-muted-foreground">Inactive tab fade (ms).</text>
                      </box>
                      <box class="ml-auto shrink-0 w-[96px]">
                        <Input objectName="input-hover-ms" value={String(extra.hoverMs)} aria-label="Hover emphasis duration" class="h-8 text-xs text-right" oninput={(ev) => { const n = Number(ev?.target?.value); if (Number.isFinite(n)) extra.hoverMs = Math.max(0, Math.min(300, n)) }} />
                      </box>
                    </box>

                  {:else if activeSection === 'focus'}
                    <box class="flex flex-row items-center gap-x-6 py-3 border-b border-border/60">
                      <box class="flex flex-col min-w-0 flex-1">
                        <text class="text-[13px] font-medium leading-[18px] text-foreground">Dim other panes</text>
                        <text class="mt-0.5 text-[12px] leading-[19px] text-muted-foreground">De-emphasize panes you are not pointing at.</text>
                      </box>
                      <box class="ml-auto shrink-0"><Switch objectName="btn-dim-panes" bind:checked={extra.dimOtherPanes} aria-label="Dim other panes" /></box>
                    </box>
                    <box class="flex flex-row items-center gap-x-6 py-3">
                      <box class="flex flex-col min-w-0 flex-1">
                        <text class="text-[13px] font-medium leading-[18px] text-foreground">Highlight focused pane</text>
                        <text class="mt-0.5 text-[12px] leading-[19px] text-muted-foreground">Use the primary accent on the focused pane border.</text>
                      </box>
                      <box class="ml-auto shrink-0"><Switch objectName="btn-highlight-pane" bind:checked={extra.highlightFocusedPane} aria-label="Highlight focused pane" /></box>
                    </box>
                  {:else if activeSection === 'shell'}
                    <box class="flex flex-row items-center gap-x-6 py-3 border-b border-border/60">
                      <box class="flex flex-col min-w-0 flex-1">
                        <text class="text-[13px] font-medium leading-[18px] text-foreground">Show logo in status row</text>
                        <text class="mt-0.5 text-[12px] leading-[19px] text-muted-foreground">Display the Turtle mark in the top bar.</text>
                      </box>
                      <box class="ml-auto shrink-0"><Switch objectName="btn-topbar-logo" bind:checked={extra.showTopBarLogo} aria-label="Show logo in status row" /></box>
                    </box>
                    <box class="flex flex-row items-center gap-x-6 py-3 border-b border-border/60">
                      <box class="flex flex-col min-w-0 flex-1">
                        <text class="text-[13px] font-medium leading-[18px] text-foreground">Hide stats</text>
                        <text class="mt-0.5 text-[12px] leading-[19px] text-muted-foreground">Hide the telemetry chips (fps, frame time, panes, tabs) in the top bar.</text>
                      </box>
                      <box class="ml-auto shrink-0"><Switch objectName="btn-hide-stats" bind:checked={extra.hideStats} aria-label="Hide stats" /></box>
                    </box>
                    <box class="flex flex-row items-center gap-x-6 py-3 border-b border-border/60">
                      <box class="flex flex-col min-w-0 flex-1">
                        <text class="text-[13px] font-medium leading-[18px] text-foreground">Show left sidebar</text>
                        <text class="mt-0.5 text-[12px] leading-[19px] text-muted-foreground">Keep the navigator visible.</text>
                      </box>
                      <box class="ml-auto shrink-0"><Switch objectName="btn-left-sidebar" bind:checked={extra.showLeftSidebar} aria-label="Show left sidebar" /></box>
                    </box>
                    <box class="flex flex-row items-center gap-x-6 py-3">
                      <box class="flex flex-col min-w-0 flex-1">
                        <text class="text-[13px] font-medium leading-[18px] text-foreground">Show right sidebar</text>
                        <text class="mt-0.5 text-[12px] leading-[19px] text-muted-foreground">Keep the inspector visible.</text>
                      </box>
                      <box class="ml-auto shrink-0"><Switch objectName="btn-right-sidebar" bind:checked={extra.showRightSidebar} aria-label="Show right sidebar" /></box>
                    </box>
                  {:else if activeSection === 'dots'}
                    <box class="flex flex-row items-center gap-x-6 py-3 border-b border-border/60">
                      <box class="flex flex-col min-w-0 flex-1">
                        <text class="text-[13px] font-medium leading-[18px] text-foreground">Workspace bar style</text>
                        <text class="mt-0.5 text-[12px] leading-[19px] text-muted-foreground">Tabs or compact dots strip.</text>
                      </box>
                      <box class="ml-auto shrink-0">
                        <button objectName="btn-workspace-bar-style" class="h-8 px-3 rounded-md border border-border bg-secondary text-[12px] font-medium text-foreground hover:bg-accent" onclick={() => (extra.workspaceBarStyle = extra.workspaceBarStyle === 'tabs' ? 'dots' : 'tabs')}>
                          <text>{extra.workspaceBarStyle === 'tabs' ? 'Tabs' : 'Dots'}</text>
                        </button>
                      </box>
                    </box>
                    <box class="flex flex-row items-center gap-x-6 py-3">
                      <box class="flex flex-col min-w-0 flex-1">
                        <text class="text-[13px] font-medium leading-[18px] text-foreground">Workspace dot shape</text>
                        <text class="mt-0.5 text-[12px] leading-[19px] text-muted-foreground">Square or round indicators.</text>
                      </box>
                      <box class="ml-auto shrink-0">
                        <button objectName="btn-workspace-dot-shape" class="h-8 px-3 rounded-md border border-border bg-secondary text-[12px] font-medium text-foreground hover:bg-accent" onclick={() => (extra.workspaceDotShape = extra.workspaceDotShape === 'square' ? 'round' : 'square')}>
                          <text>{extra.workspaceDotShape === 'square' ? 'Square' : 'Round'}</text>
                        </button>
                      </box>
                    </box>
                  {:else if activeSection === 'shortcuts'}
                    <box class="flex flex-row items-center gap-x-6 py-3 border-b border-border/60">
                      <box class="flex flex-col min-w-0 flex-1">
                        <text class="text-[13px] font-medium leading-[18px] text-foreground">Search shortcuts</text>
                        <text class="mt-0.5 text-[12px] leading-[19px] text-muted-foreground">Filter the action list by name or chord.</text>
                      </box>
                      <box class="ml-auto shrink-0 w-[180px]">
                        <Input bind:value={extra.shortcutFilter} placeholder="Search shortcuts" aria-label="Search shortcuts" class="h-8 text-xs" />
                      </box>
                    </box>
                    {#each SHORTCUT_DEFAULTS.filter(([label]) => label.toLowerCase().includes(extra.shortcutFilter.toLowerCase())) as [label, chord] (label)}
                      <box class="flex flex-row items-center gap-x-6 py-2.5 border-b border-border/60 last:border-b-0">
                        <text class="text-[13px] text-foreground flex-1">{label}</text>
                        <text class="text-[11px] font-mono text-muted-foreground">{chord}</text>
                        <box class="w-4" />
                      </box>
                    {/each}
                  {:else}
                    {#each activeContributedFields as field (field.key)}
                      <box class="flex flex-row items-center gap-x-6 py-3 border-b border-border/60 last:border-b-0">
                        <box class="flex flex-col min-w-0 flex-1">
                          <text class="text-[13px] font-medium leading-[18px] text-foreground">{field.label ?? field.key}</text>
                          {#if field.description}
                            <text class="mt-0.5 text-[12px] leading-[19px] text-muted-foreground">{field.description}</text>
                          {/if}
                        </box>
                        <box class="ml-auto shrink-0">
                          {#if field.type === 'boolean'}
                            <Switch
                              objectName={`settings-field-${field.key}`}
                              checked={Boolean(contributedValues[field.key])}
                              onchange={(v) => setContributedValue(field.key, v)} />
                          {:else if field.type === 'select'}
                            <Select.Root
                              type="single"
                              value={contributedValues[field.key]}
                              onValueChange={(v) => setContributedValue(field.key, v)}>
                              <Select.Trigger
                                objectName={`settings-field-${field.key}`}
                                class="flex flex-row items-center justify-between gap-2 h-8 min-w-[140px] px-2.5 rounded-md border border-border bg-secondary text-[12px] text-foreground">
                                <text class="truncate">{labelOf(fieldSelectOptions(field), contributedValues[field.key]) || String(contributedValues[field.key] ?? '')}</text>
                                <icon name="chevron-down" class="w-3.5 h-3.5 text-muted-foreground shrink-0" />
                              </Select.Trigger>
                              <Select.Content class="z-[9500] rounded-md border border-border bg-popover p-1 shadow-xl">
                                {#each fieldSelectOptions(field) as opt (opt.value)}
                                  <Select.Item value={opt.value} label={opt.label} class="flex flex-row items-center h-7 px-2 rounded text-[12px] text-foreground hover:bg-accent">
                                    <text>{opt.label}</text>
                                  </Select.Item>
                                {/each}
                              </Select.Content>
                            </Select.Root>
                          {:else if field.type === 'number'}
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
                          {:else if field.type === 'string'}
                            <box class="w-[180px]">
                              <Input
                                objectName={`settings-field-${field.key}`}
                                value={String(contributedValues[field.key] ?? '')}
                                oninput={(ev) => setContributedValue(field.key, ev?.target?.value ?? '')}
                                class="h-8 text-xs" />
                            </box>
                          {:else if field.type === 'action'}
                            <button
                              objectName={`settings-field-${field.key}`}
                              class="h-8 px-3 rounded-md border border-border bg-secondary text-[12px] font-medium text-foreground hover:bg-accent"
                              onclick={() => field.onAction?.()}>
                              <text>{field.actionLabel ?? field.label ?? 'Run'}</text>
                            </button>
                          {/if}
                        </box>
                      </box>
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
