<script>
  import { untrack } from 'svelte'
  import {
    focus,
    getActiveNode,
    getIntrinsicWidth,
    getLaunchArgs,
    getRect,
    onMoved,
    onViewportResize,
    onWheelOver,
    onWindowKeyDown,
    pointOf,
    releasePointerCapture,
    setPointerCapture,
    getSystemTheme,
    getTheme,
    onThemeChange,
    setTheme,
    getTitlebarOverlay,
    startWindowDrag,
    toggleWindowZoom
  } from '#platform'
  import {
    cloneConfig,
    collectTabViewIds,
    computeLayoutRects,
    ensureTabGroupIds,
    findFirstTabGroup,
    findTabGroupForViewId,
    isMaximizedForView,
    isPaneGrouped,
    leavePaneGroup,
    togglePaneGrouping,
    removeViewFromLayout,
    resolveEffectiveMotion,
    splitNewPaneInLayout,
    toggleMaximizedView
  } from '@turtle.tech/compositor'
  import {
    easeLayout,
    formulaSheetRevision,
    resetFormulas,
    sampleNamedCurve,
    setFormula,
    subscribeFormulaSheet
  } from './motion/formula-sheet.js'
  import { installHorizonFormulaDevtools } from '#horizon-formula-devtools'
  import { installHorizonStageDevtools } from '#horizon-stage-devtools'
  import { createStageCommandBus } from './commands/stage-commands.js'
  import { createTrellisSyncController } from './controllers/trellis-sync-controller.js'
  import ProblemsPanel from './components/ProblemsPanel.svelte'
  import CommandPalette from './components/CommandPalette.svelte'
  import { resolveKeymap } from './model/keymap.js'
  import Stage from './components/Stage.svelte'
  import SettingsDialog from './components/SettingsDialog.svelte'
  import ConfirmDialog from './components/ConfirmDialog.svelte'
  import WorkspaceSnapshot from './components/WorkspaceSnapshot.svelte'
  import { slideFrame, slidePlan } from './motion/workspace-motion.js'
  import { resolveTabMotion, TAB_CLOSE_REVEAL_MS } from './motion/tab-motion.js'
  import { createPinController } from './controllers/pin-controller.svelte.js'
  import { createRailMotionController } from './controllers/rail-motion-controller.svelte.js'
  import { createWorkspaceStripController } from './controllers/workspace-strip-controller.svelte.js'
  import GlassPlate from './components/GlassPlate.svelte'
  import PrimarySidebar from './components/PrimarySidebar.svelte'
  import CompanionSidebar from './components/CompanionSidebar.svelte'
  import Input from '@turtle/svelte-qml/ui/Input.svelte'
  import Grip from '@turtle/svelte-qml/ui/resizable/Grip.svelte'
  import PopupMenu from '@turtle/svelte-qml/ui/menu/PopupMenu.svelte'
  import { menuRegistry } from './contributions/index.js'
  import { onMotionChange, prefersReducedMotion } from '@turtle/svelte-qml/theme/motion.js'
  import { tick as hapticTick } from '@turtle/svelte-qml/haptics.js'
  import { insertPaneAtGutter } from './layout/insert-affordance.js'
  import { loadExtraSettings, saveExtraSettings } from './settings/settings-extra.js'
  import {
    DEFAULT_RAIL_LENSES,
    canRemoveLens,
    lensById,
    moveRailLens,
    removeRailLens,
    reorderRailLenses
  } from './model/lenses.js'
  import { createLocalStageStore, nextSeqFromSnapshot } from './model/stage-store.js'
  import {
    applyHorizonPalette,
    applyHorizonCssVars,
    sanitizeCssVars,
    horizonDuskPalette,
    paletteFromSystem,
    turtlePalette,
    wallpaperSource,
    HL,
    HL_GLASS,
    HORIZON_METRICS,
    TURTLE_MARK_SRC
  } from './theme/palette.js'

  import { createClock } from './model/clock-helpers.js'
  import {
    DESK_COUNT,
    DESK_ICONS,
    INITIAL_FAVICONS,
    INITIAL_ICONS,
    INITIAL_TITLES,
    MOTION_TIERS,
    OVERFLOW_ICONS,
    OVERFLOW_TITLES,
    VIEW_SIDEBARS,
    VIEW_TOOLBARS,
    WS_ICON_CHOICES,
    generatedDeskIcons,
    generatedDeskTitles,
    makeDeskConfig as makeDeskConfigBase,
    makeSevenPaneConfig,
    parseStartupFlags
  } from './model/app-fixtures.js'
  import {
    collectGroupSubtreeIds as collectGroupSubtreeIdsBase,
    findPaneById,
    insertTabsIntoConfig,
    locateView as locateViewBase
  } from './layout/layout-ops.js'
  import { capturePinRestoreSlot, restorePinnedViewAtSlot } from './layout/pin-restore.js'
  import {
    buildNavTree,
    collectPinnedViewIds,
    filterPinnedNavRows,
    flattenNavRows
  } from './layout/nav-tree.js'
  import { createClosedTabStack } from './layout/closed-tab-stack.js'
  import { handleShellWindowKeyDown } from './controllers/shell-window-chords.js'

  let { clock = null } = $props()

  // Optional virtual clock (deterministic keyframe capture); browser/Qt default to real time.
  const {
    nowMs,
    requestFrame,
    cancelFrame,
    setTimeout: clockSetTimeout,
    clearTimeout: clockClearTimeout
  } = createClock(() => clock)

  // Default material/backdrop: glass over solid black (WALLPAPER_SRC in tokens.js).
  // Panes use the hairline rim by default; the lit highlight ring is opt-in from
  // the status bar / Settings > Look.

  // Sidebar widths
  const LEFT_SIDEBAR_W = 220
  const RIGHT_SIDEBAR_W = 240
  const SIDEBAR_GUTTER = 6
  const SIDEBAR_MIN_W = 180
  const SIDEBAR_MAX_W = 560
  const RAIL_FRAME_W = 38
  const ROOT_PAD = 6
  const SHELL_CARD_PAD = 6
  const SHELL_CARD_BORDER = 1
  const SHELL_CARD_INSET = SHELL_CARD_PAD + SHELL_CARD_BORDER

  // Status-bar mini-card control (mockup .ctrl-btn): 28px tall, radius 4, subtle plate.
  const STATUS_BTN_LABEL =
    'text-[11px] font-medium text-[var(--hl-muted)] group-hover:text-[var(--hl-fg)]'

  const startupArgs = getLaunchArgs()
  const { startSeven, startOverflow, startPinMode, startSidebars, startGroup, startSettings } =
    parseStartupFlags(startupArgs)
  const makeDeskConfig = (index) => makeDeskConfigBase(index, { startSeven, startOverflow })
  const skipStagePersistence =
    startSeven ||
    startOverflow ||
    Boolean(startPinMode) ||
    startSidebars ||
    startGroup ||
    startSettings ||
    startupArgs.includes('--bench') ||
    startupArgs.includes('--no-persist')
  const stageStore = createLocalStageStore()
  const savedStage = skipStagePersistence ? null : stageStore.load()

  let seq = nextSeqFromSnapshot(savedStage, 100)
  function nextId(prefix = 'v') {
    let id = `${prefix}-${++seq}`
    while (Object.prototype.hasOwnProperty.call(viewTitles, id) || Object.prototype.hasOwnProperty.call(groupLayouts, id)) {
      id = `${prefix}-${++seq}`
    }
    return id
  }
  let desks = $state(savedStage ? savedStage.desks : Array.from({ length: DESK_COUNT }, (_, i) => makeDeskConfig(i)))
  let activeDesk = $state(savedStage ? savedStage.activeDesk : 0)
  let config = $state(savedStage ? savedStage.desks[savedStage.activeDesk] : makeDeskConfig(0))
  let viewTitles = $state(
    savedStage?.viewTitles ?? (startOverflow ? { ...INITIAL_TITLES, ...OVERFLOW_TITLES } : { ...INITIAL_TITLES })
  )
  let viewIcons = $state(
    savedStage?.viewIcons ?? (startOverflow ? { ...INITIAL_ICONS, ...OVERFLOW_ICONS } : { ...INITIAL_ICONS })
  )
  let viewFavicons = $state(savedStage?.viewFavicons ?? { ...INITIAL_FAVICONS })
  let motionTier = $state(savedStage ? savedStage.motionTier : 'full')
  const bootExtra = loadExtraSettings()
  let extraSettings = $state(bootExtra)
  let themePresetId = $state(['turtle', 'darkmatter', 'system'].includes(bootExtra.themePresetId) ? bootExtra.themePresetId : 'turtle')
  let cssVarOverrides = $state.raw(sanitizeCssVars(bootExtra.cssVars))
  let wallpaperId = $state(bootExtra.wallpaperId ?? 'black')
  let toolbarH = $state(bootExtra.toolbarH)
  let hideTabBar = $state(Boolean(bootExtra.hideTabBar))
  let hideToolbar = $state(Boolean(bootExtra.hideToolbar))
  let hideStats = $state(Boolean(bootExtra.hideStats))
  let wallpaperSrc = $state(wallpaperSource(wallpaperId, null))

  function refreshThemePalette() {
    if (themePresetId === 'darkmatter') {
      applyHorizonPalette(horizonDuskPalette())
    } else if (themePresetId === 'turtle') {
      const current = getTheme()
      applyHorizonPalette(turtlePalette(current.scheme))
    } else {
      const current = getTheme()
      applyHorizonPalette(paletteFromSystem(current.scheme, current.colors))
    }
    applyHorizonCssVars(cssVarOverrides)
  }

  function refreshWallpaper() {
    wallpaperSrc = wallpaperSource(wallpaperId, getSystemTheme().background || null, getTheme().scheme)
  }

  setTheme({ system: true })
  refreshThemePalette()
  refreshWallpaper()
  onThemeChange(() => {
    refreshThemePalette()
    refreshWallpaper()
  })
  let motionOptions = $state({
    tabGeometryMs: bootExtra.tabGeometryMs,
    tabCurve: bootExtra.tabCurve,
    slideCurve: bootExtra.slideCurve,
    hoverMs: bootExtra.hoverMs
  })
  function handleExtraChange(next) {
    if (!next) return
    extraSettings = next
    motionOptions = {
      tabGeometryMs: next.tabGeometryMs,
      tabCurve: next.tabCurve,
      slideCurve: next.slideCurve,
      hoverMs: next.hoverMs
    }
    if (Number.isFinite(Number(next.toolbarH))) toolbarH = Number(next.toolbarH)
    hideTabBar = Boolean(next.hideTabBar)
    hideToolbar = Boolean(next.hideToolbar)
    hideStats = Boolean(next.hideStats)
    const nextPreset = ['turtle', 'darkmatter', 'system'].includes(next.themePresetId) ? next.themePresetId : 'turtle'
    let paletteDirty = false
    if (nextPreset !== themePresetId) {
      themePresetId = nextPreset
      paletteDirty = true
    }
    const nextCssVars = sanitizeCssVars(next.cssVars)
    if (JSON.stringify(nextCssVars) !== JSON.stringify(cssVarOverrides)) {
      cssVarOverrides = nextCssVars
      paletteDirty = true
    }
    if (paletteDirty) refreshThemePalette()
    if (next.wallpaperId && next.wallpaperId !== wallpaperId) {
      wallpaperId = next.wallpaperId
      refreshWallpaper()
    }
    if (Number.isFinite(Number(next.leftSidebarWidth))) {
      const w = clampSidebarWidth(next.leftSidebarWidth, primaryPanelW)
      if (w !== primaryPanelW) {
        primaryPanelW = w
        if (primaryOpen) {
          if (primarySlot === 'left') leftW = w + SIDEBAR_GUTTER
          else rightW = w + SIDEBAR_GUTTER
        }
      }
    }
    if (Number.isFinite(Number(next.rightSidebarWidth))) {
      const w = clampSidebarWidth(next.rightSidebarWidth, companionPanelW)
      if (w !== companionPanelW) {
        companionPanelW = w
        if (companionOpen && activeLens !== 'agent') {
          if (companionSlot === 'left') leftW = w + SIDEBAR_GUTTER
          else rightW = w + SIDEBAR_GUTTER
        }
      }
    }
    if (['left', 'bottom', 'right'].includes(next.railPosition) && next.railPosition !== railPosition) railPosition = next.railPosition
    if (next.mirrorSidebarsWithRail !== undefined) mirrorSidebarsWithRail = next.mirrorSidebarsWithRail !== false
  }
  let material = $state(savedStage ? savedStage.material : 'glass')
  let rim = $state(savedStage ? savedStage.rim : 'hairline')
  let collapseInactiveTabs = $state(savedStage ? savedStage.collapseInactiveTabs : !startOverflow)
  let collapseAllTabs = $state(savedStage ? savedStage.collapseAllTabs : false)
  let settingsOpen = $state(startSettings)
  let commandPaletteOpen = $state(false)
  let problemsOpen = $state(false)
  let problemList = $state([])
  let stageBusRev = $state(0)
  let trellisStatus = $state({ connected: false, url: null, profile: 'default', lane: null, lastSyncAt: null, lastError: null, pendingWrites: 0 })
  let shellUiZoom = $state(1)
  const closedTabs = createClosedTabStack()
  /** @type {Record<string, { paneId: string, groupId: string | null, tabIndex: number }>} */
  let pinRestoreByViewId = $state({})
  let settingsSection = $state('workspace')
  function openSettings(section = 'workspace') {
    settingsSection = typeof section === 'string' && section ? section : 'workspace'
    settingsOpen = true
  }
  let settingsSize = $state({ width: 960, height: 680 })
  // Pending multi-tab pane close awaiting confirmation: { count, apply }.
  let pendingPaneClose = $state(null)

  function requestClosePane(tabIds, apply) {
    if (!tabIds || tabIds.length === 0) return
    if (tabIds.length <= 1) {
      apply()
      return
    }
    pendingPaneClose = { count: tabIds.length, apply }
  }
  let contextMenu = $state(null)
  let deskIcons = $state(savedStage?.deskIcons ?? [...DESK_ICONS])
  let deskNames = $state(savedStage?.deskNames ?? ['Workspace 1', 'Workspace 2', 'Workspace 3', 'Workspace 4', 'Workspace 5'])
  let wsRenaming = $state(null)
  let wsRenameDraft = $state('')
  let wsRenameInputEl = $state(null)
  const sidebarToggleNodes = { left: null, right: null }
  const sidebarNodes = { left: null, right: null }
  const sidebarMeasures = { left: null, right: null }
  let navSearch = $state('')
  let activeLens = $state(savedStage ? savedStage.activeLens : 'workbench')
  let sidebarLens = $state(savedStage?.sidebarLens ?? (savedStage ? savedStage.activeLens : 'workbench'))
  let railLenses = $state(savedStage ? savedStage.railLenses : DEFAULT_RAIL_LENSES.map((l) => ({ ...l })))
  let customLensSeq = 0
  const bootRailPos = ['left', 'bottom', 'right'].includes(bootExtra.railPosition) ? bootExtra.railPosition : 'left'
  const bootMirror = bootRailPos === 'right' && bootExtra.mirrorSidebarsWithRail !== false
  let railPosition = $state(bootRailPos)
  let mirrorSidebarsWithRail = $state(bootExtra.mirrorSidebarsWithRail !== false)
  const effectiveRailPosition = $derived(mobileShell ? 'bottom' : railPosition)
  const railHorizontal = $derived(effectiveRailPosition === 'bottom')
  const mirrorSidebars = $derived(effectiveRailPosition === 'right' && mirrorSidebarsWithRail)
  const primarySlot = $derived(mirrorSidebars ? 'right' : 'left')
  const companionSlot = $derived(mirrorSidebars ? 'left' : 'right')
  const activeLensDef = $derived(lensById(activeLens, railLenses))
  const sidebarLensDef = $derived(lensById(sidebarLens, railLenses))
  let lastRailClick = { id: null, at: 0 }
  let railCollapseTimer = 0
  function cancelRailCollapseTimer() {
    if (railCollapseTimer) {
      clockClearTimeout(railCollapseTimer)
      railCollapseTimer = 0
    }
  }
  let railDrag = $state(null)
  let skipNextRailClick = false
  let navCollapsed = $state(new Set())
  let navSelectedId = $state('v-main')
  // Keyboard focus reveals the row actions that hover reveals with the pointer.
  let navRevealId = $state(null)
  let navDrag = $state(null)
  let skipNextNavClick = false
  const clampSidebarWidth = (value, fallback) => {
    const n = Number(value)
    if (!Number.isFinite(n)) return fallback
    return Math.max(SIDEBAR_MIN_W, Math.min(SIDEBAR_MAX_W, Math.round(n)))
  }
  const initPrimaryW = clampSidebarWidth(bootExtra.leftSidebarWidth, LEFT_SIDEBAR_W)
  const initCompanionW = clampSidebarWidth(bootExtra.rightSidebarWidth, RIGHT_SIDEBAR_W)
  let primaryPanelW = $state(initPrimaryW)
  let companionPanelW = $state(initCompanionW)
  const slotPanelW = (slot) => (slot === primarySlot ? primaryPanelW : companionPanelW)
  let leftOpen = $state(startSidebars)
  let rightOpen = $state(startSidebars)
  const primaryOpen = $derived(primarySlot === 'left' ? leftOpen : rightOpen)
  const companionOpen = $derived(companionSlot === 'left' ? leftOpen : rightOpen)
  let leftW = $state(startSidebars ? (bootMirror ? initCompanionW : initPrimaryW) + SIDEBAR_GUTTER : 0)
  let rightW = $state(startSidebars ? (bootMirror ? initPrimaryW : initCompanionW) + SIDEBAR_GUTTER : 0)
  let sidebarResize = $state(null)
  const sidebarAnims = { left: 0, right: 0 }
  let stageApi = null
  let pinStageApi = null
  let systemReduced = $state(prefersReducedMotion())
  const effectiveMotion = $derived(resolveEffectiveMotion(motionTier, systemReduced))
  const effectiveHoverMs = $derived(effectiveMotion === 'full' ? motionOptions.hoverMs : 0)
  // Workspace tab-row motion follows the resolved content-slide duration/curve.
  let formulaRev = $state(formulaSheetRevision())
  const tabMotion = $derived.by(() => {
    formulaRev
    return resolveTabMotion(effectiveMotion, motionOptions, { curveName: motionOptions.tabCurve })
  })
  const formulaProbeSnappy = $derived.by(() => {
    formulaRev
    return sampleNamedCurve('snappy', 0.5)
  })
  const structuralSnap = $derived(effectiveMotion !== 'full' || systemReduced)

  // Bottom-center debug stats.
  let fpsStats = $state({ fps: 0, frameMs: 0 })

  // Lens switch transition: vertical slide in the main lens area.
  let lensOutgoing = $state(null)
  let lensIncomingY = $state(0)
  let lensOutgoingY = $state(0)
  let lensAnimRaf = 0
  let lensWheelAccum = 0
  let lensWheelAt = 0
  let lensWheelTimer = 0

  // Persistent pinned overlay (modal ↔ dock) with its own full layout stage.
  let pinConfig = $state(savedStage?.pinConfig ?? { root: null })
  const pin = createPinController({
    getWsRect: () => wsRect,
    isMobileShell: () => mobileShell,
    getMotionTier: () => motionTier,
    isSystemReduced: () => systemReduced,
    getStageApi: () => stageApi,
    ensurePinConfig: () => ensurePinConfig(),
    finishPendingUnpin: () => finishPendingUnpin(),
    hapticTick
  })

  // Group tabs: group view id -> nested LayoutConfig.
  let groupLayouts = $state(savedStage?.groupLayouts ?? {})

  let stageSaveTimer = 0
  $effect(() => {
    if (skipStagePersistence) return
    const nextDesks = desks.slice()
    nextDesks[activeDesk] = config
    const snap = {
      activeDesk,
      desks: nextDesks,
      deskNames,
      deskIcons,
      groupLayouts,
      pinConfig,
      viewTitles,
      viewIcons,
      viewFavicons,
      railLenses,
      activeLens,
      sidebarLens,
      material,
      rim,
      motionTier,
      collapseInactiveTabs,
      collapseAllTabs
    }
    if (stageSaveTimer) clockClearTimeout(stageSaveTimer)
    stageSaveTimer = clockSetTimeout(() => {
      stageSaveTimer = 0
      trellis.save(snap)
    }, 250)
    return () => {
      if (stageSaveTimer) {
        clockClearTimeout(stageSaveTimer)
        stageSaveTimer = 0
      }
    }
  })
  let groupSeq = savedStage?.groupLayouts ? Object.keys(savedStage.groupLayouts).length : 0
  let groupBootstrapped = false

  // Shell geometry for the glass backdrop: the blurred wallpaper copy inside the
  // The workspace area is aligned 1:1 with the sharp L0 wallpaper behind it.
  let rootNode = null
  let wsNode = null
  let workbenchMainNode = null
  let workbenchMainW = $state(0)
  let rootSize = $state({ width: 1440, height: 900 })
  let wsRect = $state({ x: 6, y: 40, w: 1428, h: 830 })
  let pinGlassRoot = $state({ x: 0, y: 0 })
  let leftRect = $state({ x: 6, y: 40, w: 220, h: 830 })
  let rightRect = $state({ x: 1214, y: 40, w: 240, h: 830 })

  const wsWidthPx = $derived(Math.max(0, wsRect.w))
  const ws = createWorkspaceStripController({
    nowMs,
    requestFrame,
    cancelFrame,
    setTimeout: clockSetTimeout,
    clearTimeout: clockClearTimeout,
    getTabMotion: () => tabMotion,
    getStructuralSnap: () => structuralSnap,
    getCollapseInactiveTabs: () => collapseInactiveTabs,
    getActiveDesk: () => activeDesk,
    getDeskCount: () => desks.length,
    getDeskNames: () => deskNames,
    getRenamingIndex: () => wsRenaming,
    isMobileShell: () => mobileShell,
    getBarWidthPx: () => Math.max(200, rootSize.width - 240),
    getWsWidthPx: () => wsWidthPx,
    getIntrinsicWidth,
    getRect,
    focus
  })
  const rail = createRailMotionController({
    nowMs,
    requestFrame,
    cancelFrame,
    getTabMotion: () => tabMotion,
    getStructuralSnap: () => structuralSnap,
    getLenses: () => railLenses,
    getActiveLens: () => activeLens,
    getSidebarLens: () => sidebarLens,
    isPrimaryOpen: () => primaryOpen,
    isHorizontal: () => railHorizontal
  })
  const incomingX = $derived(Math.abs(ws.wsIncomingX) > 0.0001 ? Math.round(ws.wsIncomingX * wsWidthPx * 1000) / 1000 : 0)
  const outgoingX = $derived(Math.abs(ws.wsOutgoingX) > 0.0001 ? Math.round(ws.wsOutgoingX * wsWidthPx * 1000) / 1000 : 0)
  const lensHeightPx = $derived(Math.max(1, wsRect.h))
  const lensIncomingPx = $derived(Math.abs(lensIncomingY) > 0.0001 ? Math.round(lensIncomingY * 100) / 100 : 0)
  const lensOutgoingPx = $derived(Math.abs(lensOutgoingY) > 0.0001 ? Math.round(lensOutgoingY * 100) / 100 : 0)
  const agentFullscreenSlotW = $derived(
    Math.max(
      companionPanelW + SIDEBAR_GUTTER,
      (workbenchMainW > 0 ? workbenchMainW : rootSize.width - 2 * ROOT_PAD - 2 * SHELL_CARD_INSET - (railHorizontal ? 0 : RAIL_FRAME_W)) -
        (primaryOpen ? primaryPanelW + SIDEBAR_GUTTER : 0)
    )
  )
  function sidebarContentW(slot, slotW) {
    let w = primaryPanelW
    if (slot === companionSlot) {
      w = activeLens === 'agent'
        ? Math.max(0, slotW)
        : slotW > companionPanelW + SIDEBAR_GUTTER + 0.5
          ? Math.max(0, slotW - SIDEBAR_GUTTER)
          : companionPanelW
    }
    return mobileShell ? Math.min(w, Math.max(220, rootSize.width - 24)) : w
  }
  const leftSidebarW = $derived(sidebarContentW('left', leftW))
  const rightSidebarW = $derived(sidebarContentW('right', rightW))

  const isGlass = $derived(material === 'glass')
  let titlebarOverlay = $state(getTitlebarOverlay())
  const inTitlebar = $derived(Boolean(titlebarOverlay && titlebarOverlay.height > 0))
  const titlebarBarClass = $derived(
    inTitlebar
      ? `pl-[${Math.max(0, titlebarOverlay.left - ROOT_PAD)}px]`
      : ''
  )
  const mobileShell = $derived(rootSize.width < 640)
  const compactShell = $derived(rootSize.width < 1024)
  const hasPanes = $derived(Boolean(config?.root))
  const statusBtnClass = $derived(
    isGlass
      ? `group flex flex-row items-center gap-[5px] h-7 px-[7px] rounded border border-[${HL_GLASS.borderSubtle}] bg-[${HL_GLASS.layer3muted}] hover:bg-[${HL_GLASS.layer3hover}] hover:border-[${HL_GLASS.borderHover}] shrink-0`
      : 'group flex flex-row items-center gap-[5px] h-7 px-[7px] rounded border border-[var(--hl-frame)]/35 bg-[var(--hl-layer3muted)] hover:bg-[var(--hl-layer3hover)] hover:border-[var(--hl-frame)]/65 shrink-0'
  )
  const cornerBtnClass = $derived(
    isGlass
      ? `flex items-center justify-center w-7 h-7 rounded border border-[${HL_GLASS.borderSubtle}] bg-[${HL_GLASS.layer3muted}] hover:bg-[${HL_GLASS.layer3hover}] hover:border-[${HL_GLASS.borderHover}] shrink-0`
      : 'flex items-center justify-center w-7 h-7 rounded border border-[var(--hl-frame)]/35 bg-[var(--hl-layer3muted)] hover:bg-[var(--hl-layer3hover)] hover:border-[var(--hl-frame)]/65 shrink-0'
  )
  // Top bar sidebar toggles are ghost buttons: no plate or border at rest.
  const ghostToggleClass = $derived(
    isGlass
      ? `flex items-center justify-center ${mobileShell ? 'w-8 h-8' : 'w-6 h-6'} rounded bg-transparent hover:bg-[${HL_GLASS.layer3hover}] shrink-0`
      : `flex items-center justify-center ${mobileShell ? 'w-8 h-8' : 'w-6 h-6'} rounded bg-transparent hover:bg-[var(--hl-layer3hover)] shrink-0`
  )
  // Status stats borrow the workspace-tab mini-card shape: transparent bg, subtle border.
  const statChipClass = $derived(
    isGlass
      ? `flex flex-row items-center gap-1 h-6 px-2 rounded border border-[${HL_GLASS.borderSubtle}] bg-transparent shrink-0`
      : 'flex flex-row items-center gap-1 h-6 px-2 rounded border border-[var(--hl-frame)]/35 bg-transparent shrink-0'
  )
  const shellCardLook = $derived(
    isGlass
      ? `border-[${HL_GLASS.borderLayer1}] bg-[${HL_GLASS.layer2}] backdrop-blur-2xl backdrop-saturate-150`
      : `border-[var(--hl-frame)]/45 bg-[${HL.layer1}]`
  )
  const lensCardLook = $derived(
    isGlass
      ? `border-[${HL_GLASS.borderLayer2}] bg-[${HL_GLASS.layer2}]`
      : `border-[var(--hl-frame)]/45 bg-[${HL.layer2}]`
  )
  const activeChromePillLook = $derived(
    isGlass
      ? `border-[${HL_GLASS.borderHover}] bg-[${HL_GLASS.tabActiveBg}]`
      : 'border-[var(--hl-frame)]/65 bg-[var(--hl-tab-active-bg)]'
  )
  const sidebarLook = $derived(
    isGlass
      ? ''
      : `border border-[var(--hl-frame)]/45 bg-[${HL.layer2}]`
  )
  const sideBtnLook = $derived(
    isGlass
      ? `border-[${HL_GLASS.borderSubtle}] bg-[${HL_GLASS.layer3muted}] hover:bg-[${HL_GLASS.layer3hover}] hover:border-[${HL_GLASS.borderHover}]`
      : 'border-[var(--hl-frame)]/35 bg-[var(--hl-layer3muted)] hover:bg-[var(--hl-layer3hover)] hover:border-[var(--hl-frame)]/65'
  )
  const sideHoverLook = $derived(
    isGlass ? `hover:bg-[${HL_GLASS.layer3hover}]` : 'hover:bg-[var(--hl-layer3hover)]'
  )
  const pinTabCount = $derived(pinConfig?.root ? (findFirstTabGroup(pinConfig.root)?.tabs?.length ?? 0) : 0)
  const pinDockInset = $derived(pin.dockInset(wsRect.w))

  function measureShell() {
    if (rootNode) {
      const r = getRect(rootNode)
      if (r.width > 0 && r.height > 0) {
        if (Math.abs(r.width - rootSize.width) > 0.5 || Math.abs(r.height - rootSize.height) > 0.5) {
          rootSize = { width: r.width, height: r.height }
        }
      }
    }
    if (workbenchMainNode) {
      const m = getRect(workbenchMainNode)
      if (m.width > 0 && Math.abs(m.width - workbenchMainW) > 0.5) workbenchMainW = m.width
    }
    if (wsNode) {
      const w = getRect(wsNode)
      if (w.width > 0 && w.height > 0) {
        let changed = false
        if (
          Math.abs(w.x - wsRect.x) > 0.5 ||
          Math.abs(w.y - wsRect.y) > 0.5 ||
          Math.abs(w.width - wsRect.w) > 0.5 ||
          Math.abs(w.height - wsRect.h) > 0.5
        ) {
          wsRect = { x: w.x, y: w.y, w: w.width, h: w.height }
          changed = true
        }
        if (!pin.bootstrapFromWorkspace(startPinMode) && changed) {
          pin.syncRectIfOpen()
        }
      }
    }
  }

  function refreshTitlebar() {
    const next = getTitlebarOverlay()
    const cur = titlebarOverlay
    if (!next && !cur) return
    if (next && cur && next.left === cur.left && next.height === cur.height) return
    if (!next && cur) { titlebarOverlay = null; return }
    titlebarOverlay = next
  }

  const TITLEBAR_DRAG_THRESHOLD = 4
  let titlebarDrag = null

  function titlebarPointerDown(ev) {
    if (!inTitlebar || ev.button !== 0) return
    const pt = pointOf(ev)
    titlebarDrag = { x: pt.x, y: pt.y, target: ev.currentTarget }
    setPointerCapture(ev.currentTarget)
  }

  function titlebarPointerMove(ev) {
    if (!titlebarDrag) return
    const pt = pointOf(ev)
    const dx = pt.x - titlebarDrag.x
    const dy = pt.y - titlebarDrag.y
    if (dx * dx + dy * dy < TITLEBAR_DRAG_THRESHOLD * TITLEBAR_DRAG_THRESHOLD) return
    const target = titlebarDrag.target
    titlebarDrag = null
    releasePointerCapture(target)
    startWindowDrag()
  }

  function titlebarPointerUp() {
    if (!titlebarDrag) return
    releasePointerCapture(titlebarDrag.target)
    titlebarDrag = null
  }

  function titlebarDoubleClick(ev) {
    if (!inTitlebar) return
    const name = ev.target?.objectName || ''
    if (name !== 'telemetry-bar' && name !== 'top-bar-fill') return
    toggleWindowZoom()
  }

  $effect(() => {
    const off = onViewportResize(() => {
      measureShell()
      refreshTitlebar()
    })
    return () => off?.()
  })

  $effect(() => subscribeFormulaSheet((rev) => {
    formulaRev = rev
  }))

  installHorizonFormulaDevtools()

  const applySettingsFromHost = (next, changedKeys = []) => {
    if (next.material !== undefined) material = next.material
    if (next.rim !== undefined) rim = next.rim
    if (next.motionTier !== undefined) motionTier = next.motionTier
    if (next.collapseInactiveTabs !== undefined) collapseInactiveTabs = next.collapseInactiveTabs
    if (next.collapseAllTabs !== undefined) collapseAllTabs = next.collapseAllTabs
    if (changedKeys.indexOf('workspaceName') !== -1) setWorkspaceName(next.workspaceName)
    if (changedKeys.indexOf('workspaceIcon') !== -1) chooseDeskIcon(next.workspaceIcon)
    const merged = { ...extraSettings }
    for (const k of Object.keys(extraSettings)) { if (next[k] !== undefined) merged[k] = next[k] }
    saveExtraSettings(merged); handleExtraChange(merged)
    trellis.schedulePushSettings(getSettingsFromHost())
  }
  const applySnapshotFromHost = (snap) => {
    seq = Math.max(seq, nextSeqFromSnapshot(snap, 100))
    desks = snap.desks; activeDesk = snap.activeDesk; config = snap.desks[snap.activeDesk]
    if (snap.deskNames) deskNames = snap.deskNames; if (snap.deskIcons) deskIcons = snap.deskIcons
    if (snap.groupLayouts) groupLayouts = snap.groupLayouts; if (snap.pinConfig) pinConfig = snap.pinConfig
    if (snap.viewTitles) viewTitles = snap.viewTitles; if (snap.viewIcons) viewIcons = snap.viewIcons; if (snap.viewFavicons) viewFavicons = snap.viewFavicons
    if (snap.railLenses) railLenses = snap.railLenses; activeLens = snap.activeLens; sidebarLens = snap.sidebarLens
    material = snap.material; rim = snap.rim; motionTier = snap.motionTier; collapseInactiveTabs = snap.collapseInactiveTabs; collapseAllTabs = snap.collapseAllTabs
  }
  const getStageSnapshotFromHost = () => {
    const nextDesks = desks.slice(); nextDesks[activeDesk] = config
    return { activeDesk, desks: nextDesks, deskNames, deskIcons, groupLayouts, pinConfig, viewTitles, viewIcons, viewFavicons, railLenses, activeLens, sidebarLens, material, rim, motionTier, collapseInactiveTabs, collapseAllTabs }
  }
  const getSettingsFromHost = () => ({ ...extraSettings, workspaceName: deskNames[activeDesk] ?? '', workspaceIcon: deskIcons[activeDesk] ?? 'layers', material, rim, motionTier, collapseInactiveTabs, collapseAllTabs })

  const trellis = createTrellisSyncController({
    localStore: stageStore, computeLayoutRects, metrics: HORIZON_METRICS, skipAutoConnect: skipStagePersistence,
    getIconChoices: () => WS_ICON_CHOICES, getLocalStage: getStageSnapshotFromHost, getSettings: getSettingsFromHost,
    onRemoteSettings: applySettingsFromHost, onRemoteStage: applySnapshotFromHost
  })
  problemList = trellis.problems.list()
  trellisStatus = trellis.getStatus()
  $effect(() => {
    const offP = trellis.problems.subscribe((next) => { problemList = next })
    const offS = trellis.subscribeStatus((next) => { trellisStatus = next })
    return () => { offP(); offS() }
  })

  const stageBus = createStageCommandBus({
    computeLayoutRects, metrics: HORIZON_METRICS, problems: trellis.problems, trellis,
    getIconChoices: () => WS_ICON_CHOICES, getDeskCount: () => desks.length, getActiveDesk: () => activeDesk, getLenses: () => railLenses,
    getStageApi: () => stageApi, getPinStageApi: () => pinStageApi, isPinOpen: () => pin.pinOpen, isCommandPaletteOpen: () => commandPaletteOpen,
    isProblemsOpen: () => problemsOpen, setProblemsOpen: (v) => { problemsOpen = v },
    getSnapshot: getStageSnapshotFromHost, getSettings: getSettingsFromHost,
    applySettings: applySettingsFromHost, applySnapshot: applySnapshotFromHost,
    setShortcutOverrides: (overrides) => { const merged = { ...extraSettings, shortcutOverrides: overrides }; saveExtraSettings(merged); handleExtraChange(merged); trellis.schedulePushSettings(getSettingsFromHost()) },
    allocId: (prefix) => nextId(prefix),
    applyDeskRecipe: (compiled, recipeOpts = {}) => {
      if (recipeOpts.createWorkspace) addWorkspace()
      viewTitles = { ...viewTitles, ...compiled.viewTitles }
      viewIcons = { ...viewIcons, ...compiled.viewIcons }
      config = compiled.config
      desks[activeDesk] = config
      if (compiled.name) setWorkspaceName(compiled.name)
      if (compiled.icon) chooseDeskIcon(compiled.icon)
    },
    createWorkspace: (name, icon) => { addWorkspace(); if (name !== undefined) setWorkspaceName(name); if (icon !== undefined) chooseDeskIcon(icon); return { activeDesk, name: deskNames[activeDesk], icon: deskIcons[activeDesk] } },
    switchDesk,
    renameWorkspace: (name, idx) => { const i = idx === undefined ? activeDesk : idx; if (i === activeDesk) setWorkspaceName(name); else if (i >= 0 && i < deskNames.length) { const n = [...deskNames]; n[i] = name; deskNames = n } },
    setWorkspaceIcon: (icon, idx) => { const i = idx === undefined ? activeDesk : idx; if (i === activeDesk) chooseDeskIcon(icon); else if (i >= 0 && i < deskIcons.length) { const n = [...deskIcons]; n[i] = icon; deskIcons = n } },
    resetWorkspace: reset, splitPane: () => splitRoot(), togglePaneGroup: handleTogglePaneGroup, leavePaneGroup: handleLeavePaneGroup,
    reopenClosedTab, unpinFocusedPinTab, pinFocusedWorkspaceTab, togglePinOpen: () => pin.togglePinOpen(),
    toggleSidebar, toggleBothSidebars, stepLens, selectLens, openSettings,
    setCommandPaletteOpen: (v) => { commandPaletteOpen = v },
    toggleShellUiZoom: () => { shellUiZoom = shellUiZoom >= 1.25 ? 1 : 1.25 }
  })
  installHorizonStageDevtools(stageBus)
  $effect(() => stageBus.subscribe(() => { stageBusRev += 1 }))
  const paletteCommands = stageBus.listCommands()
  const paletteKeymap = $derived(resolveKeymap(extraSettings.shortcutOverrides).entries)
  const undoTop = $derived.by(() => { stageBusRev; return stageBus.getHistory(1).undo[0] ?? null })

  function applyFormulaSnappyLinear() {
    setFormula('curves.snappy', '$t')
  }
  function applyFormulaInvalid() {
    setFormula('curves.snappy', '$unknown($t)')
  }
  function applyFormulaDuration() {
    setFormula('tree.tabsMove.durationMs', '240')
  }
  function applyFormulaReset() {
    resetFormulas()
  }

  function onFormulaCmdKey(ev) {
    const key = String(ev.key || '').toLowerCase()
    if (key === 'l') applyFormulaSnappyLinear()
    else if (key === 'i') applyFormulaInvalid()
    else if (key === 'd') applyFormulaDuration()
    else if (key === 'r') applyFormulaReset()
  }

  function attachRoot(node) {
    rootNode = node
    measureShell()
    const off = onMoved(node, measureShell)
    const offWheel = onWheelOver(node, onLensWheel)
    return () => {
      off?.()
      offWheel?.()
      if (rootNode === node) rootNode = null
    }
  }

  function attachPinChassis(node) {
    const measure = () => {
      const r = getRect(node)
      if (
        r.width > 0 &&
        r.height > 0 &&
        (Math.abs(pinGlassRoot.x - r.x) > 0.5 || Math.abs(pinGlassRoot.y - r.y) > 0.5)
      ) {
        pinGlassRoot = { x: r.x, y: r.y }
      }
    }
    queueMicrotask(measure)
    const off = onMoved(node, measure)
    return () => off?.()
  }

  function attachWorkspace(node) {
    wsNode = node
    measureShell()
    const off = onMoved(node, measureShell)
    return () => {
      off?.()
      if (wsNode === node) wsNode = null
    }
  }

  function attachWorkbenchMain(node) {
    workbenchMainNode = node
    measureShell()
    const off = onMoved(node, measureShell)
    return () => {
      off?.()
      if (workbenchMainNode === node) workbenchMainNode = null
    }
  }

  function attachSidebar(side) {
    return (node) => {
      sidebarNodes[side] = node
      const measure = () => {
        const r = getRect(node)
        if (r.width > 0.5 && r.height > 0.5) {
          const prev = side === 'left' ? leftRect : rightRect
          if (
            Math.abs(prev.x - r.x) > 0.5 ||
            Math.abs(prev.y - r.y) > 0.5 ||
            Math.abs(prev.w - r.width) > 0.5 ||
            Math.abs(prev.h - r.height) > 0.5
          ) {
            const next = { x: r.x, y: r.y, w: r.width, h: r.height }
            if (side === 'left') leftRect = next
            else rightRect = next
          }
        }
      }
      sidebarMeasures[side] = measure
      measure()
      const off = onMoved(node, measure)
      return () => {
        off?.()
        if (sidebarNodes[side] === node) sidebarNodes[side] = null
        if (sidebarMeasures[side] === measure) sidebarMeasures[side] = null
      }
    }
  }

  function attachSidebarToggle(side) {
    return (node) => {
      sidebarToggleNodes[side] = node
      return () => { if (sidebarToggleNodes[side] === node) sidebarToggleNodes[side] = null }
    }
  }

  function cycleMaterial() {
    material = material === 'glass' ? 'solid' : 'glass'
  }

  function cycleRim() {
    rim = rim === 'lit' ? 'hairline' : 'lit'
  }

  function animateSidebar(side, to) {
    if (sidebarAnims[side]) {
      cancelFrame(sidebarAnims[side])
      sidebarAnims[side] = 0
    }
    const from = side === 'left' ? leftW : rightW
    if (motionTier !== 'full' || Math.abs(to - from) < 0.5) {
      if (side === 'left') leftW = to
      else rightW = to
      return
    }
    const startedAt = nowMs()
    const dur = 220
    const step = () => {
      const raw = Math.min(1, (nowMs() - startedAt) / dur)
      const v = from + (to - from) * easeLayout(raw)
      if (side === 'left') leftW = v
      else rightW = v
      if (raw < 1) {
        sidebarAnims[side] = requestFrame(step)
      } else {
        sidebarAnims[side] = 0
        if (side === 'left') leftW = to
        else rightW = to
      }
    }
    step()
  }

  function syncMirrorTransition(prevMirror, nextMirror) {
    if (prevMirror === nextMirror) return
    for (const s of ['left', 'right']) {
      if (sidebarAnims[s]) {
        cancelAnimationFrame(sidebarAnims[s])
        sidebarAnims[s] = 0
      }
    }
    const prevL = leftOpen
    leftOpen = rightOpen
    rightOpen = prevL
    const nextPrimarySlot = nextMirror ? 'right' : 'left'
    const nextCompanionSlot = nextMirror ? 'left' : 'right'
    const nextPrimaryOpen = nextPrimarySlot === 'left' ? leftOpen : rightOpen
    const nextAgentW = Math.max(
      companionPanelW + SIDEBAR_GUTTER,
      (workbenchMainW > 0 ? workbenchMainW : rootSize.width - 2 * ROOT_PAD - 2 * SHELL_CARD_INSET - (railHorizontal ? 0 : RAIL_FRAME_W)) -
        (nextPrimaryOpen ? primaryPanelW + SIDEBAR_GUTTER : 0)
    )
    leftW = !leftOpen ? 0 : activeLens === 'agent' && nextCompanionSlot === 'left' ? nextAgentW : (nextPrimarySlot === 'left' ? primaryPanelW : companionPanelW) + SIDEBAR_GUTTER
    rightW = !rightOpen ? 0 : activeLens === 'agent' && nextCompanionSlot === 'right' ? nextAgentW : (nextPrimarySlot === 'right' ? primaryPanelW : companionPanelW) + SIDEBAR_GUTTER
  }

  let lastMirrorState = bootMirror
  $effect(() => {
    const nextMirror = mirrorSidebars
    untrack(() => {
      if (nextMirror !== lastMirrorState) {
        const prev = lastMirrorState
        lastMirrorState = nextMirror
        syncMirrorTransition(prev, nextMirror)
      }
    })
  })

  function toggleSidebar(side) {
    const willOpen = side === 'left' ? !leftOpen : !rightOpen
    if (side === 'left') leftOpen = willOpen
    else rightOpen = willOpen
    if (compactShell && willOpen) {
      const other = side === 'left' ? 'right' : 'left'
      if (other === 'left' ? leftOpen : rightOpen) {
        if (other === 'left') leftOpen = false
        else rightOpen = false
        animateSidebar(other, 0)
      }
    }
    if (side === companionSlot && activeLens === 'agent' && !willOpen) {
      activeLens = 'workbench'
      navSearch = ''
      stopLensTransition()
    }
    const targetW = !willOpen
      ? 0
      : side === companionSlot && activeLens === 'agent'
        ? agentFullscreenSlotW
        : slotPanelW(side) + SIDEBAR_GUTTER
    animateSidebar(side, targetW)
    if (side === primarySlot && activeLens === 'agent' && companionOpen) {
      animateSidebar(companionSlot, agentFullscreenSlotW)
    }
    if (compactShell) {
      if (willOpen) queueMicrotask(() => { const n = sidebarNodes[side]; if (n) focus(n) })
      else { const t = sidebarToggleNodes[side]; if (t) focus(t) }
    }
  }

  function toggleBothSidebars() {
    if (!leftOpen && !rightOpen) {
      leftOpen = true
      rightOpen = true
      animateSidebar('left', primaryPanelW + SIDEBAR_GUTTER)
      animateSidebar('right', slotPanelW(companionSlot) + SIDEBAR_GUTTER)
      return
    }
    if (leftOpen && !rightOpen) toggleSidebar('right')
    else if (!leftOpen && rightOpen) toggleSidebar('left')
    else {
      leftOpen = false
      rightOpen = false
      animateSidebar('left', 0)
      animateSidebar('right', 0)
    }
  }

  function stopLensTransition() {
    if (lensAnimRaf) {
      cancelFrame(lensAnimRaf)
      lensAnimRaf = 0
    }
    lensOutgoing = null
    lensIncomingY = 0
    lensOutgoingY = 0
  }

  function selectLens(id, list = railLenses, opts = { syncSidebar: true }) {
    if (!id || !list.some((lens) => lens.id === id)) return
    if (opts.syncSidebar !== false) sidebarLens = id
    if (activeLens === id) return
    const oldId = activeLens
    const oldIdx = list.findIndex((lens) => lens.id === oldId)
    const nextIdx = list.findIndex((lens) => lens.id === id)
    const outgoingDef = activeLensDef
    const prevIncoming = lensHeightPx > 0 ? lensIncomingY / lensHeightPx : 0
    activeLens = id
    navSearch = ''
    if (id === 'agent') {
      if (companionSlot === 'left') leftOpen = true
      else rightOpen = true
      const pOpen = primarySlot === 'left' ? leftOpen : rightOpen
      if (!pOpen) {
        if (primarySlot === 'left') leftOpen = true
        else rightOpen = true
        animateSidebar(primarySlot, primaryPanelW + SIDEBAR_GUTTER)
      }
      animateSidebar(companionSlot, agentFullscreenSlotW)
    } else if (companionOpen) {
      animateSidebar(companionSlot, companionPanelW + SIDEBAR_GUTTER)
    }
    const animated =
      !tabMotion.snap &&
      effectiveMotion === 'full' &&
      oldId !== 'agent' &&
      id !== 'agent' &&
      oldIdx >= 0 &&
      nextIdx >= 0 &&
      lensHeightPx > 0
    if (!animated) {
      stopLensTransition()
      return
    }
    if (lensAnimRaf) {
      cancelFrame(lensAnimRaf)
      lensAnimRaf = 0
    }
    const plan = slidePlan({ activeIndex: oldIdx, incomingX: prevIncoming, nextIndex: nextIdx })
    lensOutgoing = {
      id: oldId,
      label: outgoingDef.label,
      workbench: oldId === 'workbench',
      config: oldId === 'workbench' && config?.root ? cloneConfig(config) : null
    }
    lensIncomingY = plan.incomingStartX * lensHeightPx
    lensOutgoingY = plan.outgoingStartX * lensHeightPx
    const startedAt = nowMs()
    const durationMs = tabMotion.durationMs
    const curve = tabMotion.curve
    const step = () => {
      const frame = slideFrame({
        startIncomingX: plan.incomingStartX,
        startOutgoingX: plan.outgoingStartX,
        endOutgoingX: plan.outgoingEndX,
        elapsedMs: nowMs() - startedAt,
        durationMs,
        curve
      })
      lensIncomingY = frame.incomingX * lensHeightPx
      lensOutgoingY = frame.outgoingX * lensHeightPx
      if (!frame.done) {
        lensAnimRaf = requestFrame(step)
      } else {
        lensAnimRaf = 0
        lensIncomingY = 0
        lensOutgoingY = 0
        lensOutgoing = null
      }
    }
    step()
  }

  function stepLens(delta) {
    const list = railLenses
    const idx = list.findIndex((lens) => lens.id === activeLens)
    if (idx < 0) return
    const next = Math.max(0, Math.min(list.length - 1, idx + delta))
    if (next === idx) return
    selectLens(list[next].id)
  }

  function createCustomLens() {
    const existing = railLenses
    customLensSeq += 1
    while (existing.some((l) => l.id === `custom-${customLensSeq}`)) customLensSeq += 1
    const id = `custom-${customLensSeq}`
    const lens = {
      id,
      label: customLensSeq === 1 ? 'New lens' : `New lens ${customLensSeq}`,
      icon: 'search',
      custom: true
    }
    railLenses = [...existing, lens]
    selectLens(id, railLenses)
  }

  function persistExtraField(key, value) {
    const persisted = loadExtraSettings()
    persisted[key] = value
    saveExtraSettings(persisted)
    bootExtra[key] = value
  }
  function selectSidebarLens(id, list = railLenses) {
    if (!id || !list.some((l) => l.id === id)) return
    if (id === 'agent') { selectLens('agent', list); return }
    if (activeLens === 'agent') { selectLens(id, list); return }
    if (id === 'workbench') {
      if (activeLens !== 'workbench') selectLens('workbench', list)
      else if (sidebarLens !== 'workbench') {
        sidebarLens = 'workbench'
        if (!primaryOpen) toggleSidebar(primarySlot)
      } else toggleSidebar(primarySlot)
      return
    }
    if (sidebarLens === id && primaryOpen && activeLens !== id) toggleSidebar(primarySlot)
    else {
      sidebarLens = id
      if (!primaryOpen) toggleSidebar(primarySlot)
    }
  }

  function expandSidebarLens(id = sidebarLens, list = railLenses) {
    if (!id || !list.some((l) => l.id === id)) return
    if (id === activeLens && id !== 'workbench') selectLens('workbench', list, { syncSidebar: false })
    else {
      sidebarLens = id
      selectLens(id, list, { syncSidebar: true })
    }
  }

  function setRailPosition(pos) {
    if (!['left', 'bottom', 'right'].includes(pos)) return
    railPosition = pos
    persistExtraField('railPosition', pos)
  }
  function getContextSetting(key) {
    if (key === 'collapseInactiveTabs') return collapseInactiveTabs
    if (key === 'collapseAllTabs') return collapseAllTabs
    if (key === 'hideTabBar') return hideTabBar
    if (key === 'hideToolbar') return hideToolbar
    if (key === 'railPosition') return railPosition
    if (key === 'mirrorSidebarsWithRail') return mirrorSidebarsWithRail
    return undefined
  }
  function setContextSetting(key, value) {
    if (key === 'collapseInactiveTabs') collapseInactiveTabs = Boolean(value)
    else if (key === 'collapseAllTabs') collapseAllTabs = Boolean(value)
    else if (key === 'hideTabBar') { hideTabBar = Boolean(value); persistExtraField('hideTabBar', hideTabBar) }
    else if (key === 'hideToolbar') { hideToolbar = Boolean(value); persistExtraField('hideToolbar', hideToolbar) }
    else if (key === 'railPosition') setRailPosition(value)
    else if (key === 'mirrorSidebarsWithRail') {
      mirrorSidebarsWithRail = Boolean(value)
      persistExtraField('mirrorSidebarsWithRail', mirrorSidebarsWithRail)
    }
  }

  function onRailPointerDown(ev, lens, idx) {
    if (ev?.button !== undefined && ev.button !== 0) return
    const pt = pointOf(ev)
    railDrag = {
      id: lens.id,
      node: ev.currentTarget,
      pointerId: ev.pointerId,
      startPos: railHorizontal ? pt.x : pt.y,
      startIdx: idx,
      active: false
    }
    skipNextRailClick = false
    setPointerCapture(ev.currentTarget, ev.pointerId)
  }

  function onRailPointerMove(ev) {
    if (!railDrag) return
    const pt = pointOf(ev)
    const curPos = railHorizontal ? pt.x : pt.y
    const delta = curPos - railDrag.startPos
    if (!railDrag.active && Math.abs(delta) < 6) return
    if (!railDrag.active) {
      railDrag = { ...railDrag, active: true }
      skipNextRailClick = true
    }
    const targetIdx = Math.max(0, Math.min(railLenses.length - 1, railDrag.startIdx + Math.round(delta / 36)))
    const currentIdx = railLenses.findIndex((l) => l.id === railDrag.id)
    if (currentIdx !== -1 && targetIdx !== currentIdx) {
      railLenses = reorderRailLenses(railLenses, railDrag.id, targetIdx)
    }
  }

  function onRailPointerUp() {
    if (!railDrag) return
    const { node, pointerId } = railDrag
    railDrag = null
    if (node) releasePointerCapture(node, pointerId)
  }

  function onRailPointerCancel() {
    onRailPointerUp()
    skipNextRailClick = false
  }

  function isDefaultRailOrder() {
    return railLenses.length === DEFAULT_RAIL_LENSES.length && railLenses.every((l, i) => l.id === DEFAULT_RAIL_LENSES[i].id)
  }
  function restoreRailLenses() { railLenses = DEFAULT_RAIL_LENSES.map((l) => ({ ...l })) }
  function contextRailBarMenu(ev) {
    ev?.stopPropagation?.()
    openContributedMenu('rail.bar', contextPoint(ev), { canRestore: !isDefaultRailOrder(), restoreLenses: restoreRailLenses })
  }
  function contextRailLensMenu(ev, lens) {
    ev?.stopPropagation?.()
    const idx = railLenses.findIndex((l) => l.id === lens.id)
    openContributedMenu(['rail.lens', 'rail.bar'], contextPoint(ev), {
      lens,
      isHorizontal: railHorizontal,
      canMovePrev: idx > 0,
      canMoveNext: idx >= 0 && idx < railLenses.length - 1,
      canRemove: canRemoveLens(railLenses, lens.id),
      canRestore: !isDefaultRailOrder(),
      movePrev: () => { railLenses = moveRailLens(railLenses, lens.id, -1) },
      moveNext: () => { railLenses = moveRailLens(railLenses, lens.id, 1) },
      removeLens: () => {
        const res = removeRailLens(railLenses, lens.id, activeLens)
        if (!res.removed) return
        railLenses = res.lenses
        if (sidebarLens === lens.id) sidebarLens = res.nextActiveId
        if (res.nextActiveId !== activeLens) selectLens(res.nextActiveId, railLenses)
      },
      restoreLenses: restoreRailLenses
    })
  }

  let lensWheelSwitchAt = 0
  function onLensWheel(ev) {
    const cmdMod = ev.metaKey || ev.ctrlKey
    if (!cmdMod || ev.altKey) return
    const dy = ev.deltaY || 0
    if (Math.abs(dy) < 0.5) return
    ev.preventDefault?.()
    const now = nowMs()
    if (now - lensWheelAt > 180) lensWheelAccum = 0
    lensWheelAt = now
    lensWheelAccum += dy
    if (lensWheelTimer) {
      clockClearTimeout(lensWheelTimer)
      lensWheelTimer = 0
    }
    lensWheelTimer = clockSetTimeout(() => {
      lensWheelAccum = 0
      lensWheelTimer = 0
    }, 160)
    if (Math.abs(lensWheelAccum) >= 36 && now - lensWheelSwitchAt >= 200) {
      const dir = lensWheelAccum > 0 ? 1 : -1
      lensWheelAccum = 0
      lensWheelSwitchAt = now
      stepLens(dir)
    }
  }

  function onSidebarResizeDown(side, ev) {
    if (ev.button !== undefined && ev.button !== 0) return
    if (sidebarAnims[side]) {
      cancelAnimationFrame(sidebarAnims[side])
      sidebarAnims[side] = 0
    }
    const pt = pointOf(ev)
    sidebarResize = {
      side,
      node: ev.currentTarget,
      pointerId: ev.pointerId,
      startX: pt.x,
      startW: slotPanelW(side)
    }
    setPointerCapture(ev.currentTarget, ev.pointerId)
  }

  function onSidebarResizeMove(ev) {
    if (!sidebarResize) return
    const pt = pointOf(ev)
    const dx = pt.x - sidebarResize.startX
    const raw = sidebarResize.side === 'left' ? sidebarResize.startW + dx : sidebarResize.startW - dx
    const next = clampSidebarWidth(raw, sidebarResize.startW)
    const side = sidebarResize.side
    if (side === primarySlot) {
      if (next === primaryPanelW) return
      primaryPanelW = next
      if (side === 'left') leftW = next + SIDEBAR_GUTTER
      else rightW = next + SIDEBAR_GUTTER
      if (activeLens === 'agent' && companionOpen) {
        if (companionSlot === 'left') leftW = agentFullscreenSlotW
        else rightW = agentFullscreenSlotW
      }
    } else {
      if (next === companionPanelW) return
      companionPanelW = next
      if (side === 'left') leftW = next + SIDEBAR_GUTTER
      else rightW = next + SIDEBAR_GUTTER
    }
    const measure = sidebarMeasures[side]
    if (measure) measure()
  }

  function onSidebarResizeUp() {
    if (!sidebarResize) return
    const { node, pointerId } = sidebarResize
    sidebarResize = null
    releasePointerCapture(node, pointerId)
    const persisted = loadExtraSettings()
    persisted.leftSidebarWidth = primaryPanelW
    persisted.rightSidebarWidth = companionPanelW
    saveExtraSettings(persisted)
    bootExtra.leftSidebarWidth = primaryPanelW
    bootExtra.rightSidebarWidth = companionPanelW
  }

  function activateViewFromNav(viewId) {
    stageApi?.activateView?.(viewId)
  }

  function switchDesk(index, cause = 'pointer') {
    if (activeLens !== 'workbench') selectLens('workbench')
    if (index === activeDesk || index < 0 || index >= desks.length) return
    hapticTick('detent')
    const oldIndex = activeDesk
    const oldConfig = config
    desks[oldIndex] = oldConfig
    activeDesk = index
    config = desks[index]
    ws.beginDeskSwitch({ oldIndex, nextIndex: index, oldConfig })
  }

  function addWorkspace() {
    const index = desks.length
    const cfg = makeDeskConfig(index)
    viewTitles = { ...viewTitles, ...generatedDeskTitles(index) }
    viewIcons = { ...viewIcons, ...generatedDeskIcons(index) }
    desks = [...desks, cfg]
    deskNames = [...deskNames, `Workspace ${index + 1}`]
    deskIcons = [...deskIcons, WS_ICON_CHOICES[index % WS_ICON_CHOICES.length]]
    switchDesk(index, 'pointer')
    ws.focusButton(index)
  }

  $effect(() => {
    activeDesk
    collapseInactiveTabs
    desks.length
    deskNames
    wsRenaming
    mobileShell
    untrack(() => ws.scheduleSync())
  })

  $effect(() => {
    railLenses
    activeLens
    sidebarLens
    primaryOpen
    railHorizontal
    effectiveRailPosition
    untrack(() => rail.sync())
  })

  // Immediately clear live workspace animations when effectiveMotion drops below 'full'.
  // Untrack the body so reduced tab-local animations still run at their clamped duration.
  $effect(() => {
    const eff = effectiveMotion
    const sr = systemReduced
    if (eff !== 'full' || sr) {
      untrack(() => {
        ws.clampReducedMotion()
        rail.snapAll()
      })
    }
  })

  $effect(() => {
    return () => {
      ws.dispose()
      rail.dispose()
      if (sidebarAnims.left) cancelFrame(sidebarAnims.left)
      if (sidebarAnims.right) cancelFrame(sidebarAnims.right)
    }
  })

  // Rolling FPS + frame-time sampler for the top-right debug readout.
  $effect(() => {
    let raf = 0
    let alive = true
    let frames = 0
    let windowStart = Date.now()
    const step = () => {
      if (!alive) return
      const now = Date.now()
      frames += 1
      const elapsed = now - windowStart
      if (elapsed >= 500) {
        const fps = Math.round((frames * 1000) / elapsed)
        const frameMs = Math.round((elapsed / frames) * 10) / 10
        if (fps !== fpsStats.fps || frameMs !== fpsStats.frameMs) {
          fpsStats = { fps, frameMs }
        }
        frames = 0
        windowStart = now
      }
      raf = requestAnimationFrame(step)
    }
    raf = requestAnimationFrame(step)
    return () => {
      alive = false
      cancelAnimationFrame(raf)
    }
  })

  function focusRenameInput() {
    setTimeout(() => {
      if (wsRenameInputEl) focus(wsRenameInputEl)
    }, 0)
  }

  function setWorkspaceName(name) {
    const next = [...deskNames]
    next[activeDesk] = name && name.trim().length > 0 ? name.trim() : `Workspace ${activeDesk + 1}`
    deskNames = next
  }

  function wsLabel(index) {
    const name = deskNames[index]
    return name && name.length > 0 ? name : `Workspace ${index + 1}`
  }

  function beginRenameDesk(index) {
    const di = index ?? activeDesk
    if (di !== activeDesk) switchDesk(di)
    const cur = deskNames[di]
    wsRenameDraft = cur && cur !== `Workspace ${di + 1}` ? cur : ''
    wsRenaming = di
    settingsOpen = false
    focusRenameInput()
  }

  function commitRenameDesk() {
    if (wsRenaming === null) return
    const i = wsRenaming
    const next = [...deskNames]
    const v = wsRenameDraft.trim()
    next[i] = v.length > 0 ? v : `Workspace ${i + 1}`
    deskNames = next
    wsRenaming = null
    wsRenameInputEl = null
    ws.focusButton(i)
  }

  function cancelRenameDesk() {
    if (wsRenaming === null) return
    const i = wsRenaming
    wsRenaming = null
    wsRenameInputEl = null
    ws.focusButton(i)
  }

  function chooseDeskIcon(name) {
    const next = [...deskIcons]
    next[activeDesk] = name
    deskIcons = next
  }

  // ── Pin overlay (modal ↔ dock) ──
  function ensurePinConfig() {
    const group = pinConfig?.root ? findFirstTabGroup(pinConfig.root) : null
    if (!group || group.tabs.length === 0) {
      pinConfig = { root: { id: 'p-pin', tabs: ['v-pin-note'], activeTabIndex: 0 } }
    }
  }

  function finishPendingUnpin() {
    const job = pin.takePendingUnpin()
    if (!job) return false
    pin.cancelPinAnim()
    const prevPinRoot = pinConfig.root
    const nextPin = removeViewFromLayout(pinConfig, job.viewId)
    const dest =
      findPaneById(config.root, job.destPaneId) ??
      findPaneById(config.root, stageApi?.getFocusedPaneId?.()) ??
      (config.root ? findFirstTabGroup(config.root) : null)
    if (dest) {
      stageApi?.captureBefore('pointer')
      const prev = config.root
      dest.tabs.push(job.viewId)
      dest.activeTabIndex = dest.tabs.length - 1
      if (dest.tabs.length > 1 && dest.grouped === false) delete dest.grouped
      ensureTabGroupIds(config.root, prev)
      config = { ...config }
    }
    if (!nextPin.root) {
      pinConfig = { root: null }
    } else {
      ensureTabGroupIds(nextPin.root, prevPinRoot)
      pinConfig = nextPin
    }
    pin.cancelPinEnter()
    pin.clearPinExitTimer()
    pin.snapClosed()
    return true
  }

  function recordPinRestoreSlot(viewId) {
    const slot = capturePinRestoreSlot(viewId, config, groupLayouts, locateView)
    if (!slot) return
    pinRestoreByViewId = { ...pinRestoreByViewId, [viewId]: slot }
  }

  function insertViewAtPinRestore(viewId) {
    const slot = pinRestoreByViewId[viewId]
    if (!slot) return null
    const result = restorePinnedViewAtSlot(slot, viewId, config, groupLayouts, handleGroupConfigChange)
    if (!result) return null
    if (result.config) config = result.config
    return slot
  }

  function handlePinActiveTab(paneId, viewId) {
    if (!viewId) return
    if (pin.pendingUnpin) finishPendingUnpin()
    if (summary.tabs <= 1) {
      stageApi?.triggerShake(paneId)
      return
    }
    recordPinRestoreSlot(viewId)
    const sourceRect = pin.pinSourceRect(paneId, viewId)
    stageApi?.captureBefore('pointer')
    const prevRoot = config.root
    const nextWs = removeViewFromLayout(config, viewId)
    if (!nextWs.root) return
    ensureTabGroupIds(nextWs.root, prevRoot)
    config = nextWs

    const wasOpen = pin.pinOpen
    if (!wasOpen && pin.pinMode === 'dock') stageApi?.captureBefore('pointer')
    ensurePinConfig()
    const nextPin = cloneConfig(pinConfig)
    const group = findFirstTabGroup(nextPin.root)
    group.tabs.push(viewId)
    group.activeTabIndex = group.tabs.length - 1
    if (group.tabs.length > 1 && group.grouped === false) delete group.grouped
    pinConfig = nextPin
    if (!wasOpen) pin.presentPinOpen(sourceRect)
  }

  function commitUnpinPinLayout(viewId) {
    const nextRest = { ...pinRestoreByViewId }
    delete nextRest[viewId]
    pinRestoreByViewId = nextRest
    const prevPinRoot = pinConfig.root
    const nextPin = removeViewFromLayout(pinConfig, viewId)
    if (!nextPin.root) {
      pinConfig = { root: null }
      pin.closePin()
    } else {
      ensureTabGroupIds(nextPin.root, prevPinRoot)
      pinConfig = nextPin
      pin.closePin()
    }
  }

  function handleUnpinActiveTab(paneId, viewId) {
    if (!viewId || !pinConfig?.root) return
    if (pin.pendingUnpin) {
      finishPendingUnpin()
      return
    }
    const dest =
      findPaneById(config.root, stageApi?.getFocusedPaneId?.()) ??
      (config.root ? findFirstTabGroup(config.root) : null)
    const restored = insertViewAtPinRestore(viewId)
    if (restored) {
      const destPane = restored.groupId
        ? findPaneById(groupLayouts[restored.groupId]?.root, restored.paneId)
        : findPaneById(config.root, restored.paneId)
      const destRect = pin.stageRectToChassis(destPane ? stageApi?.getPaneRect?.(destPane.id) : null)
      const canMorph =
        destPane &&
        destRect &&
        motionTier === 'full' &&
        !systemReduced
      if (canMorph) {
        pin.beginTransfer({ viewId, destPaneId: destPane.id })
        pin.animatePinRect(
          destRect,
          {
            toScrim: 0,
            toTint: 0,
            onDone: () => {
              const job = pin.takePendingUnpin()
              if (job) commitUnpinPinLayout(job.viewId)
            },
          },
        )
        return
      }
    } else if (dest) {
      stageApi?.captureBefore('pointer')
      const prev = config.root
      dest.tabs.push(viewId)
      dest.activeTabIndex = dest.tabs.length - 1
      if (dest.tabs.length > 1 && dest.grouped === false) delete dest.grouped
      ensureTabGroupIds(config.root, prev)
      config = { ...config }
    }
    commitUnpinPinLayout(viewId)
  }

  function handlePinAddTab(paneConfig, insertAt) {
    const fromIdx = paneConfig.activeTabIndex
    const newId = nextId('v')
    const at = Number.isInteger(insertAt) ? Math.max(0, Math.min(insertAt, paneConfig.tabs.length)) : paneConfig.tabs.length
    viewTitles = { ...viewTitles, [newId]: `Tab ${seq}` }
    viewIcons = { ...viewIcons, [newId]: 'file' }
    paneConfig.tabs.splice(at, 0, newId)
    paneConfig.activeTabIndex = at
    if (paneConfig.tabs.length > 1 && paneConfig.grouped === false) delete paneConfig.grouped
    pinConfig = { ...pinConfig }
    pinStageApi?.animateNewTab?.(paneConfig.id, fromIdx, at)
    return true
  }

  function handlePinInsertPaneAtGutter(resizerId) {
    const newId = nextId('v')
    const result = insertPaneAtGutter(pinConfig, resizerId, newId)
    if (!result?.newViewId) return false
    viewTitles = { ...viewTitles, [newId]: `Pane ${seq}` }
    viewIcons = { ...viewIcons, [newId]: 'file' }
    pinConfig = result.config
    return true
  }

  function handlePinSplitPane(viewId, direction) {
    const newId = nextId('v')
    viewTitles = { ...viewTitles, [newId]: `Pane ${seq}` }
    viewIcons = { ...viewIcons, [newId]: 'file' }
    const prev = pinConfig.root
    const result = splitNewPaneInLayout(pinConfig, viewId, direction, newId, { maxDepth: 6 })
    if (!result.newViewId) return false
    ensureTabGroupIds(result.config.root, prev)
    pinConfig = result.config
    return true
  }

  function handlePinCloseTab(viewId) {
    const prev = pinConfig.root
    const next = removeViewFromLayout(pinConfig, viewId)
    if (!next.root) {
      pinConfig = { root: null }
      pin.closePin()
      dropGroupLayouts([viewId])
      return
    }
    ensureTabGroupIds(next.root, prev)
    pinConfig = next
    dropGroupLayouts([viewId])
  }

  function applyPinClosePane(tabIds) {
    if (!tabIds || tabIds.length === 0) return
    const prev = pinConfig.root
    let next = pinConfig
    for (let i = 0; i < tabIds.length; i++) {
      const res = removeViewFromLayout(next, tabIds[i])
      if (!res.root) {
        pinConfig = { root: null }
        pin.closePin()
        dropGroupLayouts(tabIds)
        return
      }
      next = res
    }
    ensureTabGroupIds(next.root, prev)
    pinConfig = next
    dropGroupLayouts(tabIds)
  }

  function handlePinDragMove(clientX, clientY, payload) {
    stageApi?.externalDragMove?.(clientX, clientY, payload)
  }

  function handlePinDragCancel() {
    stageApi?.externalDragCancel?.()
  }

  function handlePinDropToWorkspace(clientX, clientY, payload) {
    if (pin.pendingUnpin) finishPendingUnpin()
    if (!payload || !payload.tabIds || payload.tabIds.length === 0) return false
    const drop = stageApi?.externalDragEnd?.(clientX, clientY, payload)
    if (!drop) return false
    const tabIds = [...payload.tabIds]
    const activeTabId = payload.activeTabId

    let nextPin = cloneConfig(pinConfig)
    for (let i = 0; i < tabIds.length; i++) {
      const res = removeViewFromLayout(nextPin, tabIds[i])
      if (!res.root) {
        nextPin = { root: null }
        break
      }
      nextPin = res
    }

    let nextOuter = null
    const nextGroups = { ...groupLayouts }
    if (drop.targetKind === 'group') {
      const gcfg = groupLayouts[drop.targetGroupId]
      if (!gcfg?.root) return false
      const nextT = cloneConfig(gcfg)
      if (!insertTabsIntoConfig(nextT, drop.targetPaneId, drop.hoverKind, drop.side, drop.tabIndex, tabIds, activeTabId)) return false
      ensureTabGroupIds(nextT.root, gcfg.root)
      nextGroups[drop.targetGroupId] = nextT
    } else {
      nextOuter = cloneConfig(config)
      if (!nextOuter.root) return false
      if (!insertTabsIntoConfig(nextOuter, drop.targetPaneId, drop.hoverKind, drop.side, drop.tabIndex, tabIds, activeTabId)) return false
      ensureTabGroupIds(nextOuter.root, config.root)
    }

    stageApi?.captureBefore('pointer')
    if (nextOuter) config = nextOuter
    groupLayouts = nextGroups
    if (nextPin.root) {
      ensureTabGroupIds(nextPin.root, pinConfig.root)
      pinConfig = nextPin
      if (pin.pinMode === 'modal') {
        pin.cancelPinEnter()
        pin.closePin()
      }
    } else {
      pinConfig = { root: null }
      pin.cancelPinEnter()
      pin.closePin()
    }
    return true
  }

  function pinNavView(viewId) {
    const loc = locateView(viewId)
    if (!loc) return
    if (loc.groupId) handleGroupPinView(loc.groupId, loc.paneId, viewId)
    else handlePinActiveTab(loc.paneId, viewId)
  }

  function unpinNavView(viewId) {
    const grp = pinConfig?.root ? findFirstTabGroup(pinConfig.root) : null
    if (grp) handleUnpinActiveTab(grp.id, viewId)
  }

  function unpinFocusedPinTab() {
    const pid = pinStageApi?.getFocusedPaneId?.()
    const pane =
      findPaneById(pinConfig?.root, pid) ?? (pinConfig?.root ? findFirstTabGroup(pinConfig.root) : null)
    const vid = pane?.tabs[pane.activeTabIndex]
    if (vid) handleUnpinActiveTab(pane.id, vid)
  }

  function pinFocusedWorkspaceTab() {
    const pid = stageApi?.getFocusedPaneId?.()
    const group =
      findPaneById(config.root, pid) ?? (config.root ? findFirstTabGroup(config.root) : null)
    if (!group) return
    const vid = group.tabs[group.activeTabIndex]
    if (vid) handlePinActiveTab(group.id, vid)
  }

  $effect(() => {
    const off = onMotionChange(() => {
      systemReduced = prefersReducedMotion()
    })
    return () => off?.()
  })

  $effect(() => {
    if (tabMotion.snap && ws.wsOutgoing) {
      ws.stopSlide()
    }
  })

  $effect(() => {
    if (startGroup && !groupBootstrapped) {
      groupBootstrapped = true
      handleNewGroupTab('p-main')
    }
  })

  $effect(() => {
    const off = onWindowKeyDown((ev) => {
      handleShellWindowKeyDown(ev, {
        pendingPaneClose,
        compactShell,
        leftOpen,
        rightOpen,
        setLeftOpen: (v) => { leftOpen = v },
        setRightOpen: (v) => { rightOpen = v },
        animateSidebar,
        sidebarToggleNodes,
        sidebarNodes,
        focus,
        getActiveNode,
        pinOpen: pin.pinOpen,
        pinMode: pin.pinMode,
        closePin: () => pin.closePin(),
        commandPaletteOpen,
        setCommandPaletteOpen: (v) => { commandPaletteOpen = v },
        problemsOpen,
        setProblemsOpen: (v) => { problemsOpen = v },
        contextMenu,
        setContextMenu: (v) => { contextMenu = v },
        navDrag,
        onNavRowCancel,
        setSkipNextNavClick: (v) => { skipNextNavClick = v },
        stageApi,
        pinStageApi,
        activeDesk,
        switchDesk,
        stepLens,
        handleLeavePaneGroup,
        handleTogglePaneGroup,
        togglePinOpen: () => pin.togglePinOpen(),
        setSettingsOpen: (v) => { settingsOpen = v },
        toggleShellUiZoom: () => { shellUiZoom = shellUiZoom >= 1.25 ? 1 : 1.25 },
        toggleBothSidebars,
        toggleSidebar,
        reopenClosedTab,
        unpinFocusedPinTab,
        pinFocusedWorkspaceTab,
        shortcutOverrides: extraSettings.shortcutOverrides,
        runCommand: stageBus.runCommand
      })
    })
    return () => off?.()
  })

  const summary = $derived.by(() => {
    const solved = computeLayoutRects(config.root, { width: 1024, height: 620 }, HORIZON_METRICS)
    const rootRatio = config.root && config.root.splitPoints ? config.root.splitPoints[0] : 1
    let tabCount = 0
    for (let i = 0; i < solved.paneList.length; i++) {
      tabCount += solved.paneList[i].config.tabs.length
    }
    return {
      count: solved.paneList.length,
      tabs: tabCount,
      rootRatio: Number(rootRatio.toFixed(4))
    }
  })

  const navTree = $derived(buildNavTree(config, groupLayouts, viewTitles, viewIcons, { hideTabBar }))
  const pinnedViewIds = $derived(collectPinnedViewIds(pinConfig))
  const navRows = $derived(flattenNavRows(navTree, { search: navSearch, collapsed: navCollapsed, selectedId: navSelectedId }))
  const pinnedNavRows = $derived(filterPinnedNavRows(pinnedViewIds, viewTitles, viewIcons, navSearch))

  function toggleNav(nodeId) {
    const next = new Set(navCollapsed)
    if (next.has(nodeId)) next.delete(nodeId)
    else next.add(nodeId)
    navCollapsed = next
  }

  // Row actions ride along on hover; keyboard focus reveals them too.
  function navActionsLook(viewId) {
    return navRevealId === viewId ? 'opacity-100' : 'opacity-0 group-hover:opacity-100'
  }

  function navReveal(viewId) {
    navRevealId = viewId
  }

  function navHideReveal(viewId) {
    if (navRevealId === viewId) navRevealId = null
  }

  function navRowMenu(ev, node) {
    if (node.kind === 'group') contextGroupNavMenu(ev, node)
    else contextNavViewMenu(ev, node.viewId)
  }

  // ── Navigator → workspace drag: reuse the external drop-hover path from the pin overlay ──
  const NAV_DRAG_THRESHOLD = 4

  function navDragPayload(viewId) {
    return { active: true, sourceGroup: null, tabIds: [viewId], activeTabId: viewId }
  }

  function onNavRowDown(ev, viewId, source) {
    const pt = pointOf(ev)
    const target = ev.currentTarget
    navDrag = {
      viewId,
      source,
      startX: pt.x,
      startY: pt.y,
      x: pt.x,
      y: pt.y,
      active: false,
      target,
      pointerId: ev.pointerId
    }
    setPointerCapture(target, ev.pointerId)
  }

  function onNavRowMove(ev) {
    if (!navDrag || !stageApi) return
    const pt = pointOf(ev)
    navDrag.x = pt.x
    navDrag.y = pt.y
    if (!navDrag.active) {
      const dx = pt.x - navDrag.startX
      const dy = pt.y - navDrag.startY
      if (Math.sqrt(dx * dx + dy * dy) < NAV_DRAG_THRESHOLD) return
      navDrag.active = true
    }
    stageApi.externalDragMove?.(pt.x, pt.y, navDragPayload(navDrag.viewId))
  }

  function onNavRowUp() {
    if (!navDrag) return
    const { target, pointerId, active, viewId, x, y, source } = navDrag
    releasePointerCapture(target, pointerId)
    navDrag = null
    if (!active) return
    // A drag also produces a click on release; don't activate the row.
    skipNextNavClick = true
    setTimeout(() => { skipNextNavClick = false }, 0)
    if (source === 'pinned') {
      handlePinDropToWorkspace(x, y, navDragPayload(viewId))
      return
    }
    const drop = stageApi?.externalDragEnd?.(x, y, navDragPayload(viewId))
    if (drop) moveNavigatorView(viewId, drop)
    else stageApi?.externalDragCancel?.()
  }

  function onNavRowCancel() {
    if (!navDrag) return
    const { target, pointerId, active } = navDrag
    releasePointerCapture(target, pointerId)
    navDrag = null
    if (active) stageApi?.externalDragCancel?.()
  }

  function moveNavigatorView(viewId, drop) {
    const loc = locateView(viewId)
    if (!loc) return
    handleCrossBoundaryDrop({
      tabIds: [viewId],
      activeTabId: viewId,
      sourceKind: loc.groupId ? 'group' : 'outer',
      sourceGroupId: loc.groupId ?? null,
      sourcePaneId: loc.paneId,
      targetKind: drop.targetKind,
      targetGroupId: drop.targetGroupId,
      targetPaneId: drop.targetPaneId,
      hoverKind: drop.hoverKind,
      side: drop.side,
      tabIndex: drop.tabIndex
    })
  }

  function selectPinnedView(viewId) {
    navSelectedId = viewId
    if (!pin.pinOpen) pin.togglePinOpen()
  }

  function handleAddTab(paneConfig, insertAt) {
    const fromIdx = paneConfig.activeTabIndex
    const newId = nextId('v')
    const at = Number.isInteger(insertAt) ? Math.max(0, Math.min(insertAt, paneConfig.tabs.length)) : paneConfig.tabs.length
    viewTitles = { ...viewTitles, [newId]: `Tab ${seq}` }
    viewIcons = { ...viewIcons, [newId]: 'file' }
    paneConfig.tabs.splice(at, 0, newId)
    paneConfig.activeTabIndex = at
    if (paneConfig.tabs.length > 1 && paneConfig.grouped === false) delete paneConfig.grouped
    config = { ...config }
    stageApi?.animateNewTab?.(paneConfig.id, fromIdx, at)
    return true
  }

  function handleAddGroupTab(groupId, paneId, insertAt) {
    const gcfg = groupLayouts[groupId]
    if (!gcfg?.root) return false
    const newId = nextId('v')
    viewTitles = { ...viewTitles, [newId]: `Tab ${seq}` }
    viewIcons = { ...viewIcons, [newId]: 'file' }
    const next = cloneConfig(gcfg)
    const pane = findPaneById(next.root, paneId)
    if (!pane) return false
    const at = Number.isInteger(insertAt) ? Math.max(0, Math.min(insertAt, pane.tabs.length)) : pane.tabs.length
    pane.tabs.splice(at, 0, newId)
    pane.activeTabIndex = at
    if (pane.tabs.length > 1 && pane.grouped === false) delete pane.grouped
    ensureTabGroupIds(next.root, gcfg.root)
    handleGroupConfigChange(groupId, next)
    return true
  }

  function handleInsertPaneAtGutter(resizerId) {
    const newId = nextId('v')
    const result = insertPaneAtGutter(config, resizerId, newId)
    if (!result?.newViewId) return false
    viewTitles = { ...viewTitles, [newId]: `Pane ${seq}` }
    viewIcons = { ...viewIcons, [newId]: 'file' }
    config = result.config
    return true
  }

  function handleSplitPane(viewId, direction) {
    const newId = nextId('v')
    viewTitles = { ...viewTitles, [newId]: `Pane ${seq}` }
    viewIcons = { ...viewIcons, [newId]: 'file' }
    const prev = config.root
    const result = splitNewPaneInLayout(config, viewId, direction, newId, { maxDepth: 6 })
    if (!result.newViewId) return false
    ensureTabGroupIds(result.config.root, prev)
    config = result.config
    return true
  }

  function dropGroupLayouts(ids) {
    const victims = new Set()
    for (let i = 0; i < ids.length; i++) collectGroupSubtreeIdsBase(ids[i], groupLayouts, victims)
    let changed = false
    const next = { ...groupLayouts }
    for (const id of victims) {
      if (next[id]) {
        delete next[id]
        changed = true
      }
    }
    if (changed) groupLayouts = next
  }

  function pushClosedTabRecord(viewId) {
    const loc = locateView(viewId)
    if (!loc) return
    const pane = loc.groupId
      ? findPaneById(groupLayouts[loc.groupId]?.root, loc.paneId)
      : findPaneById(config.root, loc.paneId)
    const tabIndex = pane ? Math.max(0, pane.tabs.indexOf(viewId)) : 0
    closedTabs.push(activeDesk, {
      viewId,
      restore: { paneId: loc.paneId, groupId: loc.groupId, tabIndex },
    })
  }

  function reopenClosedTab() {
    const entry = closedTabs.pop(activeDesk)
    if (!entry?.viewId || !entry.restore) return
    const { viewId, restore } = entry
    if (restore?.groupId) {
      const gcfg = groupLayouts[restore.groupId]
      if (!gcfg?.root) return
      const next = cloneConfig(gcfg)
      const pane = findPaneById(next.root, restore.paneId)
      if (!pane) return
      const at = Math.min(restore.tabIndex, pane.tabs.length)
      pane.tabs.splice(at, 0, viewId)
      pane.activeTabIndex = at
      handleGroupConfigChange(restore.groupId, next)
      stageApi?.activateView?.(viewId)
      return
    }
    const prev = config.root
    const next = cloneConfig(config)
    const pane = findPaneById(next.root, restore.paneId)
    if (!pane) return
    const at = Math.min(restore.tabIndex, pane.tabs.length)
    pane.tabs.splice(at, 0, viewId)
    pane.activeTabIndex = at
    ensureTabGroupIds(next.root, prev)
    config = next
    stageApi?.activateView?.(viewId)
  }

  function handleCloseTab(viewId) {
    pushClosedTabRecord(viewId)
    const prev = config.root
    const next = removeViewFromLayout(config, viewId)
    if (!next.root) {
      config = { root: null }
      dropGroupLayouts([viewId])
      return
    }
    ensureTabGroupIds(next.root, prev)
    config = next
    dropGroupLayouts([viewId])
  }

  function applyClosePane(tabIds) {
    if (!tabIds || tabIds.length === 0) return
    stageApi?.captureBefore('pointer')
    const prev = config.root
    let next = config
    for (let i = 0; i < tabIds.length; i++) {
      const res = removeViewFromLayout(next, tabIds[i])
      if (!res.root) {
        config = { root: null }
        dropGroupLayouts(tabIds)
        return
      }
      next = res
    }
    ensureTabGroupIds(next.root, prev)
    config = next
    dropGroupLayouts(tabIds)
  }

  function handleClosePane(tabIds) {
    requestClosePane(tabIds, () => applyClosePane(tabIds))
  }

  function handlePinClosePane(tabIds) {
    requestClosePane(tabIds, () => applyPinClosePane(tabIds))
  }

  function handleConfirmClosePane() {
    const pending = pendingPaneClose
    pendingPaneClose = null
    pending?.apply?.()
  }

  // ── Group tabs (nested layout inside a Group view) ──
  function handleNewGroupTab(paneId, parentGroupId = null, directionHint = null) {
    const baseCfg = parentGroupId ? groupLayouts[parentGroupId] : config
    if (!baseCfg?.root) return
    const nextBase = cloneConfig(baseCfg)
    if (!nextBase.root) return
    const pane = findPaneById(nextBase.root, paneId)
    if (!pane) return
    let direction = directionHint
    if (direction !== 'horizontal' && direction !== 'vertical') {
      const solvedBase = computeLayoutRects(baseCfg.root, { width: 1024, height: 620 }, HORIZON_METRICS)
      const target = solvedBase.paneList.find((p) => p.id === paneId)
      direction = target && target.h > target.w ? 'vertical' : 'horizontal'
    }
    groupSeq += 1
    const gid = nextId('g')
    const leftId = nextId('v')
    const rightId = nextId('v')
    viewTitles = {
      ...viewTitles,
      [gid]: 'Group',
      [leftId]: `sub-${groupSeq}.ts`,
      [rightId]: `notes-${groupSeq}.md`
    }
    viewIcons = { ...viewIcons, [gid]: 'layers', [leftId]: 'code', [rightId]: 'file' }
    const childLayout = {
      root: {
        direction,
        splitPoints: [0.5],
        views: [
          { id: `gp-${++seq}`, tabs: [leftId], activeTabIndex: 0 },
          { id: `gp-${++seq}`, tabs: [rightId], activeTabIndex: 0 }
        ]
      }
    }
    ensureTabGroupIds(childLayout.root)
    ensureTabGroupIds(nextBase.root, baseCfg.root)
    pane.tabs.push(gid)
    pane.activeTabIndex = pane.tabs.length - 1
    if (pane.tabs.length > 1 && pane.grouped === false) delete pane.grouped
    if (parentGroupId) {
      groupLayouts = { ...groupLayouts, [gid]: childLayout, [parentGroupId]: nextBase }
    } else {
      groupLayouts = { ...groupLayouts, [gid]: childLayout }
      config = nextBase
    }
  }

  function handlePinNewGroupTab(paneId, parentGroupId = null, directionHint = null) {
    const baseCfg = parentGroupId ? groupLayouts[parentGroupId] : pinConfig
    if (!baseCfg?.root) return
    const nextBase = cloneConfig(baseCfg)
    if (!nextBase.root) return
    const pane = findPaneById(nextBase.root, paneId)
    if (!pane) return
    let direction = directionHint
    if (direction !== 'horizontal' && direction !== 'vertical') {
      const solvedBase = computeLayoutRects(baseCfg.root, { width: 420, height: 320 }, HORIZON_METRICS)
      const target = solvedBase.paneList.find((p) => p.id === paneId)
      direction = target && target.h > target.w ? 'vertical' : 'horizontal'
    }
    groupSeq += 1
    const gid = nextId('g')
    const leftId = nextId('v')
    const rightId = nextId('v')
    viewTitles = { ...viewTitles, [gid]: 'Group', [leftId]: `sub-${groupSeq}.ts`, [rightId]: `notes-${groupSeq}.md` }
    viewIcons = { ...viewIcons, [gid]: 'layers', [leftId]: 'code', [rightId]: 'file' }
    const childLayout = {
      root: {
        direction,
        splitPoints: [0.5],
        views: [
          { id: `gp-${++seq}`, tabs: [leftId], activeTabIndex: 0 },
          { id: `gp-${++seq}`, tabs: [rightId], activeTabIndex: 0 }
        ]
      }
    }
    ensureTabGroupIds(childLayout.root)
    ensureTabGroupIds(nextBase.root, baseCfg.root)
    pane.tabs.push(gid)
    pane.activeTabIndex = pane.tabs.length - 1
    if (pane.tabs.length > 1 && pane.grouped === false) delete pane.grouped
    if (parentGroupId) {
      groupLayouts = { ...groupLayouts, [gid]: childLayout, [parentGroupId]: nextBase }
    } else {
      groupLayouts = { ...groupLayouts, [gid]: childLayout }
      pinConfig = nextBase
    }
  }

  function handleGroupSplitView(groupId, viewId, direction) {
    const gcfg = groupLayouts[groupId]
    if (!gcfg?.root) return false
    const newId = nextId('v')
    viewTitles = { ...viewTitles, [newId]: `Pane ${seq}` }
    viewIcons = { ...viewIcons, [newId]: 'file' }
    const next = cloneConfig(gcfg)
    const res = splitNewPaneInLayout(next, viewId, direction, newId, { maxDepth: 6 })
    if (!res.newViewId) return false
    ensureTabGroupIds(res.config.root, gcfg.root)
    groupLayouts = { ...groupLayouts, [groupId]: res.config }
    return true
  }

  function handleGroupConfigChange(groupId, nextConfig) {
    const prev = groupLayouts[groupId]
    groupLayouts = { ...groupLayouts, [groupId]: nextConfig }
    if (prev?.root) {
      const prevIds = collectTabViewIds(prev)
      const nextIds = new Set(collectTabViewIds(nextConfig))
      const removed = []
      for (let i = 0; i < prevIds.length; i++) {
        const id = prevIds[i]
        if (!nextIds.has(id) && groupLayouts[id]) removed.push(id)
      }
      if (removed.length > 0) dropGroupLayouts(removed)
    }
  }

  function handleGroupAllocateView(groupId, kind) {
    const newId = nextId('v')
    viewTitles = { ...viewTitles, [newId]: kind === 'split' ? `Pane ${seq}` : `Tab ${seq}` }
    viewIcons = { ...viewIcons, [newId]: 'file' }
    return newId
  }

  function removeGroupFromOwner(groupId) {
    if (config.root && findTabGroupForViewId(config.root, groupId)) {
      stageApi?.captureBefore('pointer')
      const prev = config.root
      const next = removeViewFromLayout(config, groupId)
      if (next.root) {
        ensureTabGroupIds(next.root, prev)
        config = next
      }
      return true
    }
    if (pinConfig.root && findTabGroupForViewId(pinConfig.root, groupId)) {
      const next = removeViewFromLayout(pinConfig, groupId)
      if (!next.root) {
        pinConfig = { root: null }
        pin.closePin()
      } else {
        ensureTabGroupIds(next.root, pinConfig.root)
        pinConfig = next
      }
      return true
    }
    // Nested group: remove the group tab from its parent group layout.
    for (const gid of Object.keys(groupLayouts)) {
      if (gid === groupId) continue
      const gcfg = groupLayouts[gid]
      if (!gcfg?.root || !findTabGroupForViewId(gcfg.root, groupId)) continue
      const next = removeViewFromLayout(gcfg, groupId)
      if (!next.root) {
        delete groupLayouts[gid]
        groupLayouts = { ...groupLayouts }
      } else {
        ensureTabGroupIds(next.root, gcfg.root)
        groupLayouts = { ...groupLayouts, [gid]: next }
      }
      return true
    }
    return false
  }

  function handleGroupClose(groupId) {
    const victims = [...collectGroupSubtreeIdsBase(groupId, groupLayouts)]
    removeGroupFromOwner(groupId)
    const next = { ...groupLayouts }
    for (let i = 0; i < victims.length; i++) delete next[victims[i]]
    delete next[groupId]
    groupLayouts = next
  }

  function handleCrossBoundaryDrop(p) {
    if (!p || !p.tabIds || p.tabIds.length === 0) return
    const tabIds = [...p.tabIds]
    const activeTabId = p.activeTabId
    const activeIdx = Math.max(0, tabIds.indexOf(activeTabId))
    const sourceIsGroup = p.sourceKind === 'group'
    const targetIsGroup = p.targetKind === 'group'
    const sourceGroupId = p.sourceGroupId
    const targetGroupId = p.targetGroupId
    if (!sourceIsGroup && targetIsGroup) {
      for (let i = 0; i < tabIds.length; i++) if (groupLayouts[tabIds[i]]) return
    }

    // Same nested pane tabbar reorder.
    if (
      sourceIsGroup &&
      targetIsGroup &&
      sourceGroupId === targetGroupId &&
      p.sourcePaneId === p.targetPaneId &&
      p.hoverKind === 'tabbar'
    ) {
      const gcfg = groupLayouts[sourceGroupId]
      if (!gcfg?.root) return
      const next = cloneConfig(gcfg)
      const dest = findPaneById(next.root, p.targetPaneId)
      if (!dest) return
      const rawInsert = p.tabIndex !== undefined && p.tabIndex !== null ? p.tabIndex : dest.tabs.length
      let removedBefore = 0
      for (let i = 0; i < tabIds.length; i++) {
        const idx = dest.tabs.indexOf(tabIds[i])
        if (idx !== -1 && idx < rawInsert) removedBefore++
      }
      for (let i = dest.tabs.length - 1; i >= 0; i--) {
        if (tabIds.indexOf(dest.tabs[i]) !== -1) dest.tabs.splice(i, 1)
      }
      const insertAt = Math.max(0, Math.min(rawInsert - removedBefore, dest.tabs.length))
      dest.tabs.splice(insertAt, 0, ...tabIds)
      dest.activeTabIndex = insertAt + activeIdx
      ensureTabGroupIds(next.root, gcfg.root)
      groupLayouts = { ...groupLayouts, [sourceGroupId]: next }
      return
    }

    let nextGroups = { ...groupLayouts }
    let nextOuter = null
    let outerTouched = false
    const getOuter = () => {
      if (!nextOuter) nextOuter = cloneConfig(config)
      return nextOuter
    }

    // Remove from source.
    if (!sourceIsGroup) {
      const outer = getOuter()
      for (let i = 0; i < tabIds.length; i++) {
        if (!outer.root) return
        const res = removeViewFromLayout(outer, tabIds[i])
        if (!res.root) return
        nextOuter = res
      }
      outerTouched = true
    } else {
      const gcfg = nextGroups[sourceGroupId]
      if (!gcfg?.root) return
      let nextG = cloneConfig(gcfg)
      let emptied = false
      for (let i = 0; i < tabIds.length; i++) {
        const res = removeViewFromLayout(nextG, tabIds[i])
        if (!res.root) {
          emptied = true
          break
        }
        nextG = res
      }
      if (emptied) {
        delete nextGroups[sourceGroupId]
      } else {
        ensureTabGroupIds(nextG.root, gcfg.root)
        nextGroups[sourceGroupId] = nextG
      }
    }

    // Insert into target.
    if (!targetIsGroup) {
      const outer = getOuter()
      if (!outer.root) return
      if (!insertTabsIntoConfig(outer, p.targetPaneId, p.hoverKind, p.side, p.tabIndex, tabIds, activeTabId)) return
      outerTouched = true
    } else {
      const baseG = nextGroups[targetGroupId]
      if (!baseG?.root) return
      const nextT = cloneConfig(baseG)
      if (!insertTabsIntoConfig(nextT, p.targetPaneId, p.hoverKind, p.side, p.tabIndex, tabIds, activeTabId)) return
      ensureTabGroupIds(nextT.root, baseG.root)
      nextGroups[targetGroupId] = nextT
    }

    // Empty nested group closes its owning Group tab (outer or nested parent).
    if (sourceIsGroup && !nextGroups[sourceGroupId]) {
      const victims = [...collectGroupSubtreeIdsBase(sourceGroupId, nextGroups)]
      for (let i = 0; i < victims.length; i++) delete nextGroups[victims[i]]
      let removed = false
      const outer = getOuter()
      if (outer.root && findTabGroupForViewId(outer.root, sourceGroupId)) {
        const res = removeViewFromLayout(outer, sourceGroupId)
        if (res.root) {
          ensureTabGroupIds(res.root, outer.root)
          nextOuter = res
        } else {
          return
        }
        removed = true
        outerTouched = true
      }
      if (!removed) {
        for (const gid of Object.keys(nextGroups)) {
          const gcfg = nextGroups[gid]
          if (!gcfg?.root || gid === sourceGroupId) continue
          if (!findTabGroupForViewId(gcfg.root, sourceGroupId)) continue
          const res = removeViewFromLayout(gcfg, sourceGroupId)
          if (!res.root) {
            delete nextGroups[gid]
          } else {
            ensureTabGroupIds(res.root, gcfg.root)
            nextGroups[gid] = res
          }
          removed = true
          break
        }
      }
      if (!removed) return
    }

    if (outerTouched && nextOuter?.root) {
      stageApi?.captureBefore('pointer')
      ensureTabGroupIds(nextOuter.root, config.root)
      config = nextOuter
    }
    groupLayouts = nextGroups
  }

  function groupingSizeFor(paneId, api) {
    const rect = api?.getPaneRect?.(paneId)
    if (rect && rect.w > 0 && rect.h > 0) return { paneWidth: rect.w, paneHeight: rect.h }
    return { paneWidth: 1024, paneHeight: 620 }
  }

  function groupingLayoutFor(groupId, pin) {
    if (groupId) return groupLayouts[groupId] ?? null
    return pin ? pinConfig : config
  }

  function applyGroupingLayout(groupId, pin, next) {
    if (groupId) {
      groupLayouts = { ...groupLayouts, [groupId]: next }
      return
    }
    if (pin) pinConfig = next
    else config = next
  }

  function groupingOpts(paneId, api) {
    return {
      ...groupingSizeFor(paneId, api),
      gap: HORIZON_METRICS.gap,
      minPaneW: HORIZON_METRICS.minPaneW,
      minPaneH: HORIZON_METRICS.minPaneH,
    }
  }

  function handleUngroupTabs(paneId, groupId = null) {
    const api = pin.pinOpen && pinStageApi ? pinStageApi : stageApi
    const layout = groupId
      ? groupingLayoutFor(groupId, false)
      : pin.pinOpen && pinStageApi && findPaneById(pinConfig?.root, paneId)
        ? pinConfig
        : config
    if (!layout?.root) return
    const pane = findPaneById(layout.root, paneId)
    const next = togglePaneGrouping(layout, paneId, groupingOpts(paneId, api))
    if (!next) {
      if (pane && pane.tabs.length > 1) api?.triggerShake?.(paneId)
      return
    }
    api?.captureBefore?.('pointer')
    if (groupId) applyGroupingLayout(groupId, false, next)
    else if (layout === pinConfig) applyGroupingLayout(null, true, next)
    else applyGroupingLayout(null, false, next)
  }

  function handleTogglePaneGroup() {
    const api = pin.pinOpen && pinStageApi ? pinStageApi : stageApi
    const target = api?.getFocusedGroupingPane?.() ?? {
      paneId: api?.getFocusedPaneId?.(),
      groupId: null,
    }
    if (!target?.paneId) return
    handleUngroupTabs(target.paneId, target.groupId ?? null)
  }

  function handleLeavePaneGroup() {
    const api = pin.pinOpen && pinStageApi ? pinStageApi : stageApi
    const target = api?.getFocusedGroupingPane?.() ?? {
      paneId: api?.getFocusedPaneId?.(),
      groupId: null,
    }
    if (!target?.paneId) return
    const layout = target.groupId
      ? groupingLayoutFor(target.groupId, false)
      : pin.pinOpen && pinStageApi && findPaneById(pinConfig?.root, target.paneId)
        ? pinConfig
        : config
    if (!layout?.root) return
    const next = leavePaneGroup(layout, target.paneId, groupingOpts(target.paneId, api))
    if (!next) {
      api?.triggerShake?.(target.paneId)
      return
    }
    api?.captureBefore?.('keyboard')
    if (target.groupId) applyGroupingLayout(target.groupId, false, next)
    else if (layout === pinConfig) applyGroupingLayout(null, true, next)
    else applyGroupingLayout(null, false, next)
  }

  function handleGroupPinView(groupId, paneId, viewId) {
    const gc = groupLayouts[groupId]
    if (!gc?.root || !viewId) return
    if (pin.pendingUnpin) finishPendingUnpin()
    recordPinRestoreSlot(viewId)
    const sourceRect = pin.pinSourceRect(paneId, viewId)
    const nextGroup = removeViewFromLayout(gc, viewId)
    if (!nextGroup.root) {
      handleGroupClose(groupId)
    } else {
      ensureTabGroupIds(nextGroup.root, gc.root)
      groupLayouts = { ...groupLayouts, [groupId]: nextGroup }
    }
    const wasOpen = pin.pinOpen
    if (!wasOpen && pin.pinMode === 'dock') stageApi?.captureBefore('pointer')
    ensurePinConfig()
    const nextPin = cloneConfig(pinConfig)
    const grp = findFirstTabGroup(nextPin.root)
    grp.tabs.push(viewId)
    grp.activeTabIndex = grp.tabs.length - 1
    if (grp.tabs.length > 1 && grp.grouped === false) delete grp.grouped
    pinConfig = nextPin
    if (!wasOpen) pin.presentPinOpen(sourceRect)
  }

  function cycleMotion() {
    const i = MOTION_TIERS.indexOf(motionTier)
    motionTier = MOTION_TIERS[(i + 1) % MOTION_TIERS.length]
  }

  function splitRoot() {
    stageApi?.captureBefore('pointer')
    const prev = config.root
    const newViewId = nextId('v')
    viewTitles = { ...viewTitles, [newViewId]: `Pane ${seq}` }
    const newPane = { id: `p-new-${seq}`, tabs: [newViewId], activeTabIndex: 0 }
    config = {
      root: {
        direction: 'horizontal',
        splitPoints: [0.5],
        views: [cloneConfig(config).root, newPane]
      }
    }
    ensureTabGroupIds(config.root, prev)
  }

  function moveMainPane() {
    if (!config.root) return
    stageApi?.captureBefore('pointer')
    const prev = config.root
    const mainGroup = findTabGroupForViewId(config.root, 'v-main')
    if (!mainGroup) return
    const without = removeViewFromLayout(config, 'v-main')
    if (!without.root) return
    // Move just `v-main` (keeping its own pane id) to the right edge so `p-main`'s remaining tabs survive too.
    const movedGroup = { id: 'p-main-moved', tabs: ['v-main'], activeTabIndex: 0 }
    const next = {
      root: {
        direction: 'horizontal',
        splitPoints: [0.65],
        views: [without.root, movedGroup]
      }
    }
    ensureTabGroupIds(next.root, prev)
    config = next
  }

  function closeNeighbor() {
    stageApi?.captureBefore('pointer')
    handleCloseTab('v-bot')
  }

  function loadSeven() {
    stageApi?.captureBefore('pointer')
    config = makeSevenPaneConfig()
  }

  function reset() {
    stageApi?.captureBefore('pointer')
    config = makeDeskConfig(activeDesk)
    const baseTitles = startOverflow ? { ...INITIAL_TITLES, ...OVERFLOW_TITLES } : { ...INITIAL_TITLES }
    const baseIcons = startOverflow ? { ...INITIAL_ICONS, ...OVERFLOW_ICONS } : { ...INITIAL_ICONS }
    for (let i = DESK_COUNT; i < desks.length; i++) {
      Object.assign(baseTitles, generatedDeskTitles(i))
      Object.assign(baseIcons, generatedDeskIcons(i))
    }
    viewTitles = baseTitles
    viewIcons = baseIcons
    viewFavicons = { ...INITIAL_FAVICONS }
  }

  // ── Dynamic system-wide context menu ──
  function contextPoint(ev) {
    ev?.preventDefault?.()
    ev?.stopPropagation?.()
    return { x: ev?.clientX ?? 0, y: ev?.clientY ?? 0 }
  }

  function openContextMenuAt(x, y, title, items, refresh = null) {
    const rows = items.filter(Boolean)
    const hasControls = rows.some((r) => r.kind === 'switch' || r.kind === 'segmented' || r.kind === 'number' || r.kind === 'input')
    const width = hasControls ? 256 : 232
    let height = (title ? 28 : 0) + 10
    for (let i = 0; i < rows.length; i++) {
      const r = rows[i]
      height += r.separator ? 9 : r.kind === 'segmented' || r.kind === 'input' ? 52 : 28
    }
    const maxX = Math.max(6, rootSize.width - width - 6)
    const maxY = Math.max(6, rootSize.height - height - 6)
    contextMenu = {
      x: Math.round(Math.max(6, Math.min(maxX, x))),
      y: Math.round(Math.max(6, Math.min(maxY, y))),
      width,
      height,
      title: title || '',
      items: rows,
      refresh
    }
  }

  function closeContextMenu() {
    contextMenu = null
  }

  function runContextMenuItem(item) {
    if (!item || item.disabled || item.separator) return
    const fn = item.onSelect
    if (item.keepOpen) {
      fn?.()
      contextMenu?.refresh?.()
      return
    }
    contextMenu = null
    fn?.()
  }

  function locateView(viewId) {
    return locateViewBase(viewId, config, groupLayouts)
  }

  function collectGroupSubtreeIds(groupId, out = new Set()) {
    return collectGroupSubtreeIdsBase(groupId, groupLayouts, out)
  }

  function contextAddTab(groupId, pane) {
    if (!pane) return
    if (!groupId) {
      handleAddTab(pane)
      return
    }
    const gcfg = groupLayouts[groupId]
    if (!gcfg?.root) return
    const newId = nextId('v')
    viewTitles = { ...viewTitles, [newId]: `Tab ${seq}` }
    viewIcons = { ...viewIcons, [newId]: 'file' }
    const next = cloneConfig(gcfg)
    const p = findPaneById(next.root, pane.id)
    if (!p) return
    p.tabs.push(newId)
    p.activeTabIndex = p.tabs.length - 1
    if (p.tabs.length > 1 && p.grouped === false) delete p.grouped
    ensureTabGroupIds(next.root, gcfg.root)
    handleGroupConfigChange(groupId, next)
  }

  function contextCloseTab(groupId, tabId) {
    if (!tabId) return
    if (!groupId) {
      handleCloseTab(tabId)
      return
    }
    const gcfg = groupLayouts[groupId]
    if (!gcfg?.root) return
    const next = removeViewFromLayout(gcfg, tabId)
    if (!next.root) {
      handleGroupClose(groupId)
      return
    }
    ensureTabGroupIds(next.root, gcfg.root)
    handleGroupConfigChange(groupId, next)
  }

  function contextClosePane(groupId, tabIds) {
    if (!tabIds || tabIds.length === 0) return
    if (!groupId) {
      handleClosePane(tabIds)
      return
    }
    requestClosePane(tabIds, () => {
      let next = cloneConfig(groupLayouts[groupId])
      if (!next?.root) return
      const prev = next.root
      for (let i = 0; i < tabIds.length; i++) {
        const res = removeViewFromLayout(next, tabIds[i])
        if (!res.root) {
          handleGroupClose(groupId)
          return
        }
        next = res
      }
      ensureTabGroupIds(next.root, prev)
      handleGroupConfigChange(groupId, next)
    })
  }

  function contextCloseOtherTabs(groupId, tabId, pane) {
    if (!pane) return
    const others = pane.tabs.filter((t) => t !== tabId)
    if (others.length === 0) return
    if (!groupId) {
      stageApi?.captureBefore('pointer')
      let next = config
      for (let i = 0; i < others.length; i++) {
        const res = removeViewFromLayout(next, others[i])
        if (!res.root) {
          config = { root: null }
          dropGroupLayouts(others)
          return
        }
        next = res
      }
      ensureTabGroupIds(next.root, config.root)
      config = next
      dropGroupLayouts(others)
      return
    }
    const gcfg = groupLayouts[groupId]
    if (!gcfg?.root) return
    let next = cloneConfig(gcfg)
    for (let i = 0; i < others.length; i++) {
      const res = removeViewFromLayout(next, others[i])
      if (!res.root) {
        handleGroupClose(groupId)
        return
      }
      next = res
    }
    ensureTabGroupIds(next.root, gcfg.root)
    handleGroupConfigChange(groupId, next)
  }

  function reloadHost() {
    stageApi?.reloadHost?.()
  }

  function openContributedMenu(region, pt, ctx) {
    const build = () => menuRegistry.resolve(region, { getSetting: getContextSetting, setSetting: setContextSetting, openSettings, ...ctx })
    const resolved = build()
    if (!resolved.items.length) return
    const refresh = () => {
      if (!contextMenu) return
      const next = build()
      contextMenu = { ...contextMenu, title: next.title || '', items: next.items.filter(Boolean) }
    }
    openContextMenuAt(pt.x, pt.y, resolved.title, resolved.items, refresh)
  }

  function contextWorkspaceMenu(ev) {
    openContributedMenu('workspace', contextPoint(ev), { activeDesk, hasPanes, deskIcons, canReload: Boolean(stageApi?.canReloadHost?.()), wsLabel, reset, beginRenameDesk, reloadHost })
  }

  function contextWorkspaceTabMenu(ev, di) {
    openContributedMenu('workspace.tab', contextPoint(ev), { activeDesk, deskIndex: di, deskIcons, canReload: Boolean(stageApi?.canReloadHost?.()), wsLabel, switchDesk, beginRenameDesk, reset, reloadHost })
  }

  function contextRegionMenu(ev, region) {
    const pt = contextPoint(ev)
    const slotCtx = { primarySlot, companionSlot, primaryOpen, companionOpen, toggleSidebar }
    if (region === 'navigator') { openContributedMenu('shell.navigator', pt, slotCtx); return }
    if (region === 'inspector') { openContributedMenu('shell.inspector', pt, slotCtx); return }
    if (region === 'top') {
      openContributedMenu('shell.top', pt, {
        ...slotCtx, leftOpen, rightOpen, isGlass, rim, collapseInactiveTabs, collapseAllTabs,
        canReload: Boolean(stageApi?.canReloadHost?.()), cycleMaterial, cycleRim,
        toggleCollapseInactiveTabs: () => { collapseInactiveTabs = !collapseInactiveTabs },
        toggleCollapseAllTabs: () => { collapseAllTabs = !collapseAllTabs },
        reloadHost
      })
      return
    }
    openContributedMenu('shell.bottom', pt, { activeDesk, hasPanes, deskIcons, canReload: Boolean(stageApi?.canReloadHost?.()), beginRenameDesk, reset, reloadHost })
  }

  function contextNavViewMenu(ev, viewId) {
    const loc = locateView(viewId)
    openContributedMenu('nav.view', contextPoint(ev), {
      viewId,
      viewTitle: viewTitles[viewId] ?? viewId,
      loc,
      openView: () => activateViewFromNav(viewId),
      pinView: () => pinNavView(viewId),
      closeView: () => {
        if (loc.groupId) contextCloseTab(loc.groupId, viewId)
        else handleCloseTab(viewId)
      }
    })
  }

  function contextGroupNavMenu(ev, node) {
    openContributedMenu('nav.group', contextPoint(ev), {
      node,
      toggleNav: () => toggleNav(node.id),
      showInStage: () => activateViewFromNav(node.viewId)
    })
  }

  function contextPinnedNavMenu(ev, viewId) {
    const grp = pinConfig?.root ? findFirstTabGroup(pinConfig.root) : null
    openContributedMenu('nav.pinned', contextPoint(ev), {
      viewId,
      viewTitle: viewTitles[viewId] ?? viewId,
      hasPinGroup: Boolean(grp),
      openPinned: () => selectPinnedView(viewId),
      unpinView: () => unpinNavView(viewId),
      closePinned: () => handlePinCloseTab(viewId)
    })
  }

  function togglePaneFullscreenInMenu(info, viewId) {
    if (!viewId) return
    if (info.groupId) {
      const gcfg = groupLayouts[info.groupId]
      if (!gcfg?.root) return
      handleGroupConfigChange(info.groupId, toggleMaximizedView(gcfg, viewId, 'pane'))
      return
    }
    if (info.scope === 'pin') {
      if (!pinConfig?.root) return
      pinStageApi?.captureBefore?.('pointer')
      pinConfig = toggleMaximizedView(pinConfig, viewId, 'pane')
      return
    }
    if (!config?.root) return
    stageApi?.captureBefore?.('pointer')
    config = toggleMaximizedView(config, viewId, 'pane')
  }

  function paneFullscreenMenuItem(info, cfg, viewId) {
    if (!viewId) return null
    const active = Boolean(cfg && isMaximizedForView(cfg, viewId, 'pane'))
    return {
      id: 'ctx-pane-fullscreen',
      label: active ? 'Exit pane fullscreen' : 'Pane fullscreen',
      icon: active ? 'minimize' : 'maximize',
      onSelect: () => togglePaneFullscreenInMenu(info, viewId)
    }
  }

  function handleStageContextMenu(info) {
    if (!info) return
    if (info.region === 'workspace') {
      contextWorkspaceMenu(info)
      return
    }
    const pt = { x: info.x, y: info.y }
    if (info.scope === 'pin') {
      const pinMenuCfg = info.groupId ? groupLayouts[info.groupId] : pinConfig
      const pinMenuPane = pinMenuCfg?.root ? findPaneById(pinMenuCfg.root, info.paneId) : null
      const pane = pinConfig?.root ? findPaneById(pinConfig.root, info.paneId) : null
      const activeTabId = pinMenuPane ? pinMenuPane.tabs[pinMenuPane.activeTabIndex] : null
      if (info.region === 'tab' && info.tabId) {
        openContributedMenu('pin.tab', pt, {
          tabId: info.tabId,
          viewTitle: viewTitles[info.tabId] ?? info.tabId,
          pane,
          fullscreenItem: paneFullscreenMenuItem(info, pinMenuCfg, info.tabId),
          unpin: () => handleUnpinActiveTab(info.paneId, info.tabId),
          closeTab: () => handlePinCloseTab(info.tabId),
          newTab: () => handlePinAddTab(pane)
        })
        return
      }
      if (!pane) return
      openContributedMenu('pin.bar', pt, {
        activeTabId,
        fullscreenItem: paneFullscreenMenuItem(info, pinMenuCfg, activeTabId),
        newTab: () => handlePinAddTab(pane),
        unpinActive: () => handleUnpinActiveTab(info.paneId, activeTabId),
        closePane: () => handlePinClosePane([...pane.tabs])
      })
      return
    }

    const cfg = info.groupId ? groupLayouts[info.groupId] : config
    const pane = cfg?.root ? findPaneById(cfg.root, info.paneId) : null
    if (!pane) {
      contextWorkspaceMenu(info)
      return
    }
    const activeTabId = pane.tabs[pane.activeTabIndex]
    const groupActionLabel = isPaneGrouped(pane) ? (pane.tabs.length > 1 ? 'Ungroup Tabs' : 'Ungroup Pane') : 'Group Pane'
    if (info.region === 'tab' && info.tabId) {
      openContributedMenu('pane.tab', pt, {
        tabId: info.tabId,
        viewTitle: viewTitles[info.tabId] ?? info.tabId,
        pane,
        groupActionLabel,
        fullscreenItem: paneFullscreenMenuItem(info, cfg, info.tabId),
        pinTab: () => {
          if (info.groupId) handleGroupPinView(info.groupId, info.paneId, info.tabId)
          else handlePinActiveTab(info.paneId, info.tabId)
        },
        closeTab: () => contextCloseTab(info.groupId, info.tabId),
        closeOtherTabs: () => contextCloseOtherTabs(info.groupId, info.tabId, pane),
        newTab: () => contextAddTab(info.groupId, pane),
        newGroup: () => handleNewGroupTab(info.paneId, info.groupId, null),
        toggleGroup: () => handleUngroupTabs(info.paneId, info.groupId ?? null)
      })
      return
    }

    openContributedMenu('pane.bar', pt, {
      activeTabId,
      groupActionLabel,
      fullscreenItem: paneFullscreenMenuItem(info, cfg, activeTabId),
      newTab: () => contextAddTab(info.groupId, pane),
      toggleGroup: () => handleUngroupTabs(info.paneId, info.groupId ?? null),
      newGroup: () => handleNewGroupTab(info.paneId, info.groupId, null),
      pinActive: () => {
        if (info.groupId) handleGroupPinView(info.groupId, info.paneId, activeTabId)
        else handlePinActiveTab(info.paneId, activeTabId)
      },
      splitRight: () => {
        if (info.groupId) handleGroupSplitView(info.groupId, activeTabId, 'right')
        else handleSplitPane(activeTabId, 'right')
      },
      splitDown: () => {
        if (info.groupId) handleGroupSplitView(info.groupId, activeTabId, 'down')
        else handleSplitPane(activeTabId, 'down')
      },
      closePane: () => contextClosePane(info.groupId, [...pane.tabs])
    })
  }
</script>

<!-- L0 root pane: darkest surface / wallpaper bed; full-width status bar above unified L1 workbench card -->
<box
  {@attach attachRoot}
  objectName="horizon-root"
  class={`relative flex flex-col w-full h-full pt-[6px] pb-[6px] pl-[6px] pr-[6px] gap-[6px] bg-[${HL.layer0}] overflow-hidden`}
  oncontextmenu={(ev) => contextWorkspaceMenu(ev)}>
  <text objectName="formula-probe-snappy" class="absolute w-0 h-0 opacity-0 pointer-events-none">{formulaProbeSnappy.toFixed(6)}</text>
  <text objectName="formula-probe-duration" class="absolute w-0 h-0 opacity-0 pointer-events-none">{String(tabMotion.durationMs)}</text>
  <box
    objectName="formula-cmd"
    tabindex={0}
    class="absolute left-0 top-0 w-px h-px opacity-0"
    onkeydown={onFormulaCmdKey}></box>
  {#if isGlass}
    <image
      objectName="wallpaper"
      src={wallpaperSrc}
      x={0}
      y={0}
      width={rootSize.width}
      height={rootSize.height}
      class="absolute object-cover pointer-events-none" />
  {/if}

  <!-- Full-width L0 top status / workspace bar -->
  <box
    objectName="telemetry-bar"
    class={`relative flex flex-row items-center gap-1 h-6 min-h-[24px] shrink-0 pl-1 pr-[6px] min-w-0 cursor-default ${titlebarBarClass}`}
    oncontextmenu={(ev) => contextRegionMenu(ev, 'bottom')}
    onpointerdown={titlebarPointerDown}
    onpointermove={titlebarPointerMove}
    onpointerup={titlebarPointerUp}
    onpointercancel={titlebarPointerUp}
    ondblclick={titlebarDoubleClick}>
    {#if !inTitlebar}
      <box objectName="turtle-logo" aria-label="Turtle Labs" class="flex items-center justify-center w-6 h-6 shrink-0">
        <image objectName="turtle-logo-image" src={TURTLE_MARK_SRC} class="w-4 h-4 shrink-0" />
      </box>
    {/if}
    <button
      {@attach attachSidebarToggle('left')}
      objectName="btn-sidebar-left"
      aria-label="Toggle navigator sidebar"
      class={`${ghostToggleClass} ${leftOpen ? (isGlass ? 'bg-[var(--hl-fg)]/10' : 'bg-[var(--hl-layer3hover)]') : ''}`}
      onclick={() => toggleSidebar('left')}>
      <icon name="panel-left" class={`w-3 h-3 ${leftOpen ? 'text-[var(--hl-accent)]' : 'text-[var(--hl-muted)]'}`} />
    </button>
    {const wsBtnH = $derived(mobileShell ? 32 : 24)}
    {const wsStripW = $derived(ws.stripWidth != null ? Math.min(Math.max(120, Math.round(rootSize.width * 0.48)), Math.ceil(ws.stripWidth + 4 + wsBtnH)) : undefined)}
    <box
      {@attach ws.attachStrip}
      objectName="workspace-strip"
      width={wsStripW}
      class={`relative flex flex-row items-center gap-1 ${mobileShell ? 'h-8' : 'h-6'} shrink min-w-0 overflow-x-auto scrollbar-none`}>
      {#if ws.wsPillRect}
        <box
          objectName="workspace-active-pill"
          x={ws.wsPillRect.x}
          y={ws.wsPillRect.y}
          width={ws.wsPillRect.w}
          height={ws.wsPillRect.h}
          class={`absolute z-0 pointer-events-none rounded ${isGlass ? `bg-[${HL_GLASS.tabActiveBg}]` : 'bg-[var(--hl-tab-active-bg)]'}`} />
      {/if}
      {#each desks as _desk, di (di)}
        {const activeWs = $derived(activeDesk === di)}
        {const renaming = $derived(wsRenaming === di)}
        {const wsCollapsed = $derived(collapseInactiveTabs && !activeWs && !renaming)}
        {const wsSlot = $derived(ws.getTab(di))}
        {const wsFadePct = $derived(wsSlot ? Math.round((wsSlot.opacity ?? 1) * 100) : 100)}
        {const wsRest = $derived(isGlass
          ? `bg-transparent border-[${HL_GLASS.borderSubtle}] hover:bg-[${HL_GLASS.layer3hover}] hover:border-[${HL_GLASS.borderHover}]`
          : 'bg-transparent border-[var(--hl-frame)]/35 hover:bg-[var(--hl-layer3hover)] hover:border-[var(--hl-frame)]/65')}
        {const wsActiveBorder = $derived(isGlass
          ? (ws.wsPillRect ? `bg-transparent border-[${HL_GLASS.borderHover}]` : activeChromePillLook)
          : (ws.wsPillRect ? 'bg-transparent border-[var(--hl-frame)]/65' : activeChromePillLook))}
        <button
          {@attach ws.attachButton(di)}
          objectName={`ws-btn-${di + 1}`}
          aria-label={wsLabel(di)}
          aria-pressed={activeWs}
          x={wsSlot ? wsSlot.x : undefined}
          y={wsSlot ? 0 : undefined}
          width={wsSlot ? wsSlot.w : undefined}
          height={wsSlot ? wsBtnH : undefined}
          class={`group ${wsSlot ? 'absolute' : 'relative'} z-1 flex flex-row items-center ${mobileShell ? 'h-8 min-w-8' : 'h-6'} shrink-0 rounded border cursor-pointer overflow-hidden pl-[5px] pr-2 gap-[6px] ${activeWs ? wsActiveBorder : wsRest} opacity-${wsFadePct}`}
          onclick={() => { if (!renaming) switchDesk(di) }}
          ondblclick={() => beginRenameDesk(di)}
          oncontextmenu={(ev) => contextWorkspaceTabMenu(ev, di)}>
          <icon name={deskIcons[di]} class="w-3 h-3 shrink-0 text-[var(--hl-accent)]" />
          {#if renaming}
            <Input
              bind:ref={wsRenameInputEl}
              objectName="ws-rename-input"
              bind:value={wsRenameDraft}
              placeholder={`Workspace ${di + 1}`}
              onblur={() => commitRenameDesk()}
              onkeydown={(ev) => {
                if (ev.key === 'Enter') {
                  ev.preventDefault?.()
                  commitRenameDesk()
                } else if (ev.key === 'Escape') {
                  ev.preventDefault?.()
                  cancelRenameDesk()
                }
              }}
              class={`h-6 w-[88px] text-[11px] px-1.5 rounded text-[var(--hl-fg)] placeholder-[var(--hl-muted)] ${isGlass ? `bg-[${HL_GLASS.layer3muted}] border-[${HL_GLASS.borderSubtle}]` : 'bg-[var(--hl-layer3muted)] border-[var(--hl-frame)]/35'}`} />
          {:else}
            <box
              class={`flex flex-row items-center shrink-0 transition-opacity duration-${TAB_CLOSE_REVEAL_MS} ease-out ${wsCollapsed ? 'opacity-0 pointer-events-none' : 'opacity-100'}`}>
              <text {@attach ws.attachLabel(di)} class={`text-[11px] font-medium whitespace-nowrap ${activeWs ? 'text-[var(--hl-fg)]' : 'text-[var(--hl-muted)] group-hover:text-[var(--hl-fg)]'}`}>{wsLabel(di)}</text>
            </box>
          {/if}
        </button>
      {/each}
      <button
        objectName="ws-add"
        aria-label="New workspace"
        x={ws.stripWidth != null ? ws.stripWidth + 4 : undefined}
        y={ws.stripWidth != null ? 0 : undefined}
        class={`group ${ws.stripWidth != null ? 'absolute' : 'relative'} z-1 flex items-center justify-center ${mobileShell ? 'h-8 w-8' : 'h-6 w-6'} shrink-0 rounded border border-transparent bg-transparent ${isGlass ? `hover:bg-[${HL_GLASS.layer3hover}] hover:border-[${HL_GLASS.borderHover}]` : 'hover:bg-[var(--hl-layer3hover)] hover:border-[var(--hl-frame)]/65'}`}
        onclick={(ev) => { ev.stopPropagation?.(); addWorkspace() }}>
        <icon name="plus" class="w-3 h-3 text-[var(--hl-muted)] group-hover:text-[var(--hl-fg)]" />
      </button>
    </box>
    <box objectName="top-bar-fill" class="flex-1 min-w-0 h-full cursor-default" />
    <box objectName="top-stats" class="flex flex-row items-center gap-1 shrink-0" visible={!mobileShell && !hideStats}>
      {#if !mobileShell && !hideStats}
        <box objectName="fps-stats" class="flex flex-row items-center gap-1 shrink-0">
          <box objectName="stat-fps" class={statChipClass}>
            <icon objectName="stat-fps-icon" name="activity" class="w-3 h-3 shrink-0 text-[var(--hl-muted)]" />
            <text class="text-[11px] font-mono text-[var(--hl-muted)]" objectName="fps-value">{`${fpsStats.fps} fps`}</text>
          </box>
          <box objectName="stat-frame-ms" class={statChipClass}>
            <icon objectName="stat-frame-ms-icon" name="timer" class="w-3 h-3 shrink-0 text-[var(--hl-muted)]" />
            <text class="text-[11px] font-mono text-[var(--hl-muted)]" objectName="frame-ms">{`${fpsStats.frameMs.toFixed(1)} ms`}</text>
          </box>
        </box>
        <box objectName="stat-leaf-views" class={statChipClass}>
          <icon objectName="stat-leaf-views-icon" name="layers" class="w-3 h-3 shrink-0 text-[var(--hl-muted)]" />
          <text class="text-[11px] text-[var(--hl-muted)]">{`Leaf views: ${summary.tabs} · Max mount: 1`}</text>
        </box>
        <box objectName="stat-panes" class={statChipClass}>
          <icon objectName="stat-panes-icon" name="panels-top-left" class="w-3 h-3 shrink-0 text-[var(--hl-muted)]" />
          <text class="text-[11px] text-[var(--hl-muted)]" objectName="pane-count">{`${summary.count} panes`}</text>
        </box>
        <box objectName="stat-tabs" class={statChipClass}>
          <icon objectName="stat-tabs-icon" name="file" class="w-3 h-3 shrink-0 text-[var(--hl-muted)]" />
          <text class="text-[11px] text-[var(--hl-muted)]" objectName="tab-count">{`${summary.tabs} tabs`}</text>
        </box>
        <box objectName="stat-root-ratio" class={statChipClass}>
          <icon objectName="stat-root-ratio-icon" name="columns-2" class="w-3 h-3 shrink-0 text-[var(--hl-muted)]" />
          <text class="text-[11px] text-[var(--hl-muted)]" objectName="root-split-ratio">{`${summary.rootRatio}`}</text>
        </box>
      {/if}
    </box>
    {#if problemList.length > 0 || trellisStatus.connected || problemsOpen}
      <button
        objectName="btn-problems"
        aria-label={`Problems (${problemList.length})`}
        class={`${statusBtnClass} ${problemsOpen ? (isGlass ? 'bg-[var(--hl-fg)]/10' : 'bg-[var(--hl-layer3hover)]') : ''}`}
        onclick={() => (problemsOpen = !problemsOpen)}>
        <text class={`text-[11px] font-mono ${problemList.length > 0 ? 'text-destructive' : 'text-[var(--hl-muted)]'}`}>
          {problemList.length > 0 ? `! ${problemList.length}` : 'Trellis'}
        </text>
      </button>
    {/if}
    <button
      objectName="btn-settings"
      aria-label="Settings"
      class={`${ghostToggleClass} ${settingsOpen ? (isGlass ? 'bg-[var(--hl-fg)]/10' : 'bg-[var(--hl-layer3hover)]') : ''}`}
      onclick={() => (settingsOpen = !settingsOpen)}>
      <icon name="settings" class={`w-3 h-3 ${settingsOpen ? 'text-[var(--hl-accent)]' : 'text-[var(--hl-muted)]'}`} />
    </button>
    <button
      {@attach attachSidebarToggle('right')}
      objectName="btn-sidebar-right"
      aria-label="Toggle inspector sidebar"
      class={`${ghostToggleClass} ${rightOpen ? (isGlass ? 'bg-[var(--hl-fg)]/10' : 'bg-[var(--hl-layer3hover)]') : ''}`}
      onclick={() => toggleSidebar('right')}>
      <icon name="panel-right" class={`w-3 h-3 ${rightOpen ? 'text-[var(--hl-accent)]' : 'text-[var(--hl-muted)]'}`} />
    </button>
  </box>

  <!-- Unified L1 workbench card: icon rail (left/bottom/right) + left sidebar + workspace area + right agent sidebar -->
  {#snippet shellRail()}
    {const rSpan = $derived(rail.stripSpan > 0 ? rail.stripSpan : railLenses.length * 36 + 32)}
    <box
      objectName="shell-rail"
      aria-label="Lenses"
      oncontextmenu={(ev) => contextRailBarMenu(ev)}
      class={railHorizontal
        ? 'relative flex flex-row items-center justify-center gap-1 shrink-0 w-full h-8 mt-[6px] px-0.5'
        : `relative flex flex-col items-center gap-1 shrink-0 h-full w-8 ${effectiveRailPosition === 'right' ? 'ml-[6px]' : 'mr-[6px]'} py-0.5`}>
      <box
        objectName="shell-rail-strip"
        width={railHorizontal ? rSpan : 32}
        height={railHorizontal ? 32 : rSpan}
        class="relative shrink-0">
        {#if rail.peekPill}
          <box
            objectName="rail-peek-pill"
            x={rail.peekPill.x}
            y={rail.peekPill.y}
            width={rail.peekPill.w}
            height={rail.peekPill.h}
            class={`absolute z-0 pointer-events-none rounded-[7px] ${isGlass ? `bg-[${HL_GLASS.layer3muted}]` : 'bg-[var(--hl-layer3muted)]'}`} />
        {/if}
        {#if rail.activePill}
          <box
            objectName="rail-active-pill"
            x={rail.activePill.x}
            y={rail.activePill.y}
            width={rail.activePill.w}
            height={rail.activePill.h}
            class={`absolute z-0 pointer-events-none rounded-[7px] ${isGlass ? `bg-[${HL_GLASS.tabActiveBg}]` : 'bg-[var(--hl-tab-active-bg)]'}`} />
        {/if}
        {#each railLenses as lens, li (lens.id)}
          {const isActive = $derived(activeLens === lens.id)}
          {const isSidebarPeek = $derived(sidebarLens === lens.id && primaryOpen && !isActive)}
          {const isDragging = $derived(Boolean(railDrag?.active && railDrag.id === lens.id))}
          {const rSlot = $derived(rail.getItem(lens.id))}
          {const rFadePct = $derived(isDragging ? 70 : Math.round(rail.getOpacity(lens.id) * 100))}
          {const activeRailBorder = $derived(isGlass
            ? (rail.activePill ? `bg-transparent border-[${HL_GLASS.borderHover}]` : activeChromePillLook)
            : (rail.activePill ? 'bg-transparent border-[var(--hl-frame)]/65' : activeChromePillLook))}
          {const peekRailBorder = $derived(isGlass
            ? (rail.peekPill ? `bg-transparent border-[${HL_GLASS.borderSubtle}]` : `border-[${HL_GLASS.borderSubtle}] bg-[${HL_GLASS.layer3muted}]`)
            : (rail.peekPill ? 'bg-transparent border-[var(--hl-frame)]/45' : 'border-[var(--hl-frame)]/45 bg-[var(--hl-layer3muted)]'))}
          <button
            objectName={`rail-${lens.id}`}
            aria-label={`${lens.label} lens`}
            aria-current={isActive ? 'page' : undefined}
            aria-pressed={isActive || isSidebarPeek ? 'true' : undefined}
            x={rSlot ? rSlot.x : undefined}
            y={rSlot ? rSlot.y : undefined}
            width={rSlot ? rSlot.w : undefined}
            height={rSlot ? rSlot.h : undefined}
            class={`${rSlot ? 'absolute' : 'relative'} z-1 flex items-center justify-center w-8 h-8 rounded-[7px] border shrink-0 cursor-pointer overflow-hidden opacity-${rFadePct} ${isActive
              ? activeRailBorder
              : isSidebarPeek
                ? peekRailBorder
                : `border-transparent ${isGlass ? `hover:bg-[${HL_GLASS.layer3hover}]` : 'hover:bg-[var(--hl-layer3hover)]'}`}`}
            onpointerdown={(ev) => onRailPointerDown(ev, lens, li)}
            onpointermove={onRailPointerMove}
            onpointerup={onRailPointerUp}
            onpointercancel={onRailPointerCancel}
            oncontextmenu={(ev) => contextRailLensMenu(ev, lens)}
            onclick={() => {
              if (skipNextRailClick) {
                skipNextRailClick = false
                return
              }
              cancelRailCollapseTimer()
              const t = nowMs()
              if (lastRailClick.id === lens.id && t - lastRailClick.at <= 320) {
                lastRailClick = { id: null, at: 0 }
                expandSidebarLens(lens.id)
                return
              }
              lastRailClick = { id: lens.id, at: t }
              const willCollapse =
                (lens.id === 'workbench' && activeLens === 'workbench' && sidebarLens === 'workbench' && primaryOpen) ||
                (lens.id !== 'agent' && lens.id !== 'workbench' && activeLens !== 'agent' && sidebarLens === lens.id && primaryOpen && activeLens !== lens.id)
              if (willCollapse) {
                railCollapseTimer = clockSetTimeout(() => {
                  railCollapseTimer = 0
                  toggleSidebar(primarySlot)
                }, 240)
              } else {
                selectSidebarLens(lens.id)
              }
            }}>
            <icon
              name={lens.icon}
              class={`w-3.5 h-3.5 shrink-0 ${isActive || isSidebarPeek ? 'text-[var(--hl-fg)]' : 'text-[var(--hl-muted)]'}`} />
          </button>
        {/each}
        <button
          objectName="rail-new-lens"
          aria-label="New lens"
          x={rail.addPos ? rail.addPos.x : undefined}
          y={rail.addPos ? rail.addPos.y : undefined}
          class={`${rail.addPos ? 'absolute' : 'relative'} z-1 flex items-center justify-center w-8 h-8 rounded-[7px] border border-transparent shrink-0 ${isGlass ? `hover:bg-[${HL_GLASS.layer3hover}]` : 'hover:bg-[var(--hl-layer3hover)]'}`}
          onclick={createCustomLens}>
          <icon name="plus" class="w-3.5 h-3.5 shrink-0 text-[var(--hl-muted)]" />
        </button>
      </box>
      {#if !railHorizontal}
        <box class="flex-1 min-h-0" />
      {/if}
    </box>
  {/snippet}

  {#snippet sidebarRoleBody(slot, w)}
    {#if primarySlot === slot}
      <PrimarySidebar
        width={w}
        {sidebarLens}
        {sidebarLensDef}
        stageLens={activeLens}
        onExpandLens={() => expandSidebarLens(sidebarLens)}
        {isGlass}
        {sideHoverLook}
        motion={motionTier}
        {motionOptions}
        bind:navSearch
        {pinnedNavRows}
        {navRows}
        {navSelectedId}
        {navActionsLook}
        getSkipNextNavClick={() => skipNextNavClick}
        {selectPinnedView}
        {onNavRowDown}
        {onNavRowMove}
        {onNavRowUp}
        {onNavRowCancel}
        {contextPinnedNavMenu}
        {navReveal}
        {navHideReveal}
        {toggleNav}
        {activateViewFromNav}
        {navRowMenu}
        {pinNavView} />
    {:else}
      <CompanionSidebar width={w} />
    {/if}
  {/snippet}

  <box
    objectName="workbench-shell"
    class={`relative flex ${railHorizontal ? 'flex-col' : 'flex-row'} flex-1 min-h-0 min-w-0 rounded-[16px] p-[6px] border overflow-hidden ${shellCardLook} ${shellUiZoom !== 1 ? `origin-center scale-[${shellUiZoom.toFixed(3)}]` : ''}`}>
    {#if effectiveRailPosition === 'left'}
      {@render shellRail()}
    {/if}
    <box
      {@attach attachWorkbenchMain}
      objectName="workbench-main"
      class="relative flex flex-row flex-1 min-h-0 min-w-0">
    {#if compactShell && (leftOpen || rightOpen) && !navDrag?.active}
      <box
        objectName="sidebar-overlay-scrim"
        class="absolute inset-0 z-30 bg-black/35"
        onpointerdown={() => { if (leftOpen) toggleSidebar('left'); if (rightOpen) toggleSidebar('right') }} />
    {/if}
    {#if leftOpen || leftW > 0.5}
      <box objectName="sidebar-left-slot" class={`relative shrink-0 h-full ${compactShell ? 'overflow-visible z-50' : 'overflow-hidden'}`} width={compactShell ? 0 : leftW}>
      <box
        {@attach attachSidebar('left')}
        objectName="sidebar-left"
        tabindex={0}
        width={leftSidebarW}
        class={`absolute left-0 top-0 h-full flex flex-col rounded-[10px] overflow-hidden z-40 ${compactShell && navDrag?.active ? 'opacity-0 pointer-events-none' : ''} ${sidebarLook}`}
        oncontextmenu={(ev) => contextRegionMenu(ev, primarySlot === 'left' ? 'navigator' : 'inspector')}>
        {#if isGlass}
          <image
            objectName="sidebar-left-blur"
            src={wallpaperSrc}
            x={-leftRect.x}
            y={-leftRect.y}
            width={rootSize.width}
            height={rootSize.height}
            class="absolute object-cover pointer-events-none blur-2xl saturate-150 contrast-106" />
          <box class={`absolute pointer-events-none rounded-[10px] bg-[${HL_GLASS.layer1}]`} x={0} y={0} width={leftRect.w} height={leftRect.h} />
          <box class={`absolute pointer-events-none rounded-[10px] border border-[${HL_GLASS.borderLayer1}]`} x={0} y={0} width={leftRect.w} height={leftRect.h} />
        {/if}
        {@render sidebarRoleBody('left', leftSidebarW)}
      </box>
      <box
        objectName="sidebar-resize-left"
        x={Math.max(0, leftSidebarW - 4)}
        y={0}
        width={8}
        height={leftRect.h > 0 ? leftRect.h : rootSize.height}
        class="group absolute z-50 flex items-center justify-center cursor-col-resize"
        onpointerdown={(ev) => onSidebarResizeDown('left', ev)}
        onpointermove={onSidebarResizeMove}
        onpointerup={onSidebarResizeUp}
        onpointercancel={onSidebarResizeUp}>
        <Grip direction="horizontal" span={leftRect.h > 0 ? leftRect.h : rootSize.height} active={sidebarResize?.side === 'left'} />
      </box>
      </box>
    {/if}

  <!-- Workspace area: the flat stage sits directly on the L0 bed (no L1 card wrapper). -->
  <box
    {@attach attachWorkspace}
    objectName="workspace-area"
    oncontextmenu={(ev) => contextWorkspaceMenu(ev)}
    class={`relative flex flex-col flex-1 min-h-0 min-w-0 overflow-hidden bg-transparent ${activeLens === 'agent' ? 'hidden' : ''}`}>
    {#if isGlass && hasPanes && activeLens === 'workbench'}
      <!-- Frosted backdrop: blurred, saturated wallpaper aligned 1:1 with the sharp L0 bed. -->
      <image
        objectName="wallpaper-blur"
        src={wallpaperSrc}
        x={-wsRect.x}
        y={-wsRect.y}
        width={rootSize.width}
        height={rootSize.height}
        class="absolute object-cover pointer-events-none blur-2xl saturate-150 contrast-106" />
      <box
        objectName="workspace-glass-tint"
        class={`absolute pointer-events-none bg-[${HL_GLASS.layer1}]`}
        x={0}
        y={0}
        width={wsRect.w}
        height={wsRect.h} />
    {/if}
    {#if lensOutgoing}
      <box
        objectName="lens-outgoing"
        aria-hidden="true"
        class={`absolute left-0 top-0 w-full h-full flex flex-col pointer-events-none ${lensOutgoingPx ? `translate-y-[${lensOutgoingPx}px]` : ''}`}>
        {#if lensOutgoing.workbench && lensOutgoing.config}
          <WorkspaceSnapshot
            config={lensOutgoing.config}
            {viewTitles}
            {material}
            {rim}
            {hideTabBar} />
        {:else}
          <box class={`relative flex flex-col flex-1 rounded-[10px] border overflow-hidden items-center justify-center gap-2 text-center ${lensCardLook}`}>
            <icon name={lensOutgoing.icon} class="w-5 h-5 text-[var(--hl-accent)]" />
            <text class="text-sm font-medium text-[var(--hl-fg)]">{lensOutgoing.label}</text>
            <text class="text-xs text-[var(--hl-muted)]">No views open in this lens yet.</text>
          </box>
        {/if}
      </box>
    {/if}
    <box
      objectName="lens-incoming"
      class={`relative flex flex-col flex-1 min-h-0 min-w-0 w-full ${lensIncomingPx ? `translate-y-[${lensIncomingPx}px]` : ''}`}>
    <!-- Workspace deck: the outgoing workspace slides out and the incoming one
         slides in from the opposite edge, x-translated with ease-out-circ. -->
    <box
      objectName="workspace-deck"
      class={`relative flex flex-col flex-1 min-h-0 min-w-0 w-full overflow-hidden ${activeLens === 'workbench' ? '' : 'hidden'}`}>
      {#if ws.wsOutgoing}
        <box
          objectName="workspace-outgoing"
          aria-hidden="true"
          class={`absolute left-0 top-0 w-full h-full flex flex-col pointer-events-none ${outgoingX ? `translate-x-[${outgoingX}px]` : ''}`}>
          <WorkspaceSnapshot
            config={ws.wsOutgoing.config}
            {viewTitles}
            {material}
            {rim}
            {hideTabBar} />
        </box>
      {/if}
      <box
        objectName="workspace-incoming"
        class={`absolute left-0 top-0 w-full h-full flex flex-col ${incomingX ? `translate-x-[${incomingX}px]` : ''}`}>
        <Stage
          bind:config
          motion={motionTier}
          {motionOptions}
          {clock}
          {material}
          {rim}
          {collapseInactiveTabs}
          {collapseAllTabs}
          tabBarHeight={hideTabBar ? 0 : HORIZON_METRICS.tabBarHeight}
          rightInset={pinDockInset}
          {viewTitles}
          {viewIcons}
          {viewFavicons}
          viewToolbars={VIEW_TOOLBARS}
          viewSidebars={VIEW_SIDEBARS}
          toolbarHeight={hideToolbar ? 0 : toolbarH}
          outerPadding={0}
          benchMode={startupArgs.includes('--bench')}
          onStageReady={(api) => { stageApi = api }}
          onFocusView={(vid) => { navSelectedId = vid }}
          onContextMenu={handleStageContextMenu}
          onSplitPane={handleSplitPane}
          onInsertPaneAtGutter={handleInsertPaneAtGutter}
          onAddTab={handleAddTab}
          onAddGroupTab={handleAddGroupTab}
          onCloseTab={handleCloseTab}
          onClosePane={applyClosePane}
          onRequestClosePane={requestClosePane}
          onPinActiveTab={handlePinActiveTab}
          {groupLayouts}
          onNewGroupTab={handleNewGroupTab}
          onGroupConfigChange={handleGroupConfigChange}
          onGroupAllocateView={handleGroupAllocateView}
          onGroupClose={handleGroupClose}
          onGroupPinView={handleGroupPinView}
          onGroupSplitView={handleGroupSplitView}
          onCrossBoundaryDrop={handleCrossBoundaryDrop}
          onUngroupTabs={(paneId) => handleUngroupTabs(paneId)} />
      </box>
    </box>

    {#if activeLens !== 'workbench'}
      <box
        objectName="lens-main-placeholder"
        class={`relative flex flex-col flex-1 min-h-0 min-w-0 w-full rounded-[10px] border overflow-hidden items-center justify-center gap-2 text-center ${lensCardLook}`}>
        <icon name={activeLensDef.icon} class="w-5 h-5 text-[var(--hl-accent)]" />
        <text
          objectName="lens-main-label"
          class="text-sm font-medium text-[var(--hl-fg)]">{activeLensDef.label}</text>
        <text class="text-xs text-[var(--hl-muted)]">No views open in this lens yet.</text>
      </box>
    {/if}
    </box>

    {#if activeLens === 'workbench'}
    <!-- Pin overlay: scrim (modal) + chassis hosting a full nested layout stage -->
    <box
      objectName="pin-scrim"
      style:opacity={pin.pinOpen ? pin.pinScrim * 2 : 0}
      class={`absolute inset-0 z-20 bg-black/50 ${pin.pinOpen && !pin.pinExiting && pin.pinMode === 'modal' ? '' : 'pointer-events-none'} ${pin.pinOpen && pin.pinScrim > 0.01 ? '' : 'opacity-0'}`}
      onpointerdown={() => { if (pin.pinOpen && pin.pinMode === 'modal') pin.togglePinOpen() }} />
    {#if pin.pinOpen}
      <box
        {@attach attachPinChassis}
        objectName="pin-chassis"
        x={pin.pinRect.x}
        y={pin.pinRect.y + pin.pinOffsetY}
        width={pin.pinRect.w}
        height={pin.pinRect.h}
        style:opacity={pin.pinOpacity}
        class={`absolute z-30 flex flex-col rounded-[10px] overflow-hidden ${pin.pinMode === 'modal' ? 'shadow-xl' : ''} ${pin.pinTransferActive || pin.pinExiting ? 'pointer-events-none' : ''} ${isGlass ? 'bg-transparent' : ''}`}>
        {#if isGlass}
          <GlassPlate
            x={pinGlassRoot.x}
            y={pinGlassRoot.y}
            width={pin.pinRect.w}
            height={pin.pinRect.h}
            rootWidth={rootSize.width}
            rootHeight={rootSize.height}
            radius="rounded-[10px]"
            tint={`bg-[${HL_GLASS.layer1}]/${Math.round(58 + pin.pinTintMix * 12)}`}
            src={wallpaperSrc}
            name="pin-chassis-blur" />
        {/if}
        <Stage
          bind:config={pinConfig}
          motion={motionTier}
          {motionOptions}
          {clock}
          {material}
          {rim}
          {collapseInactiveTabs}
          {collapseAllTabs}
          tabBarHeight={hideTabBar ? 0 : HORIZON_METRICS.tabBarHeight}
          isPinOverlay={true}
          contextScope="pin"
          pinMode={pin.pinMode}
          outerPadding={0}
          {viewTitles}
          {viewIcons}
          {viewFavicons}
          viewToolbars={VIEW_TOOLBARS}
          viewSidebars={VIEW_SIDEBARS}
          toolbarHeight={hideToolbar ? 0 : toolbarH}
          onStageReady={(api) => { pinStageApi = api }}
          onSplitPane={handlePinSplitPane}
          onInsertPaneAtGutter={handlePinInsertPaneAtGutter}
          onAddTab={handlePinAddTab}
          onUngroupTabs={(paneId) => handleUngroupTabs(paneId)}
          onCloseTab={handlePinCloseTab}
          onClosePane={applyPinClosePane}
          onRequestClosePane={requestClosePane}
          onTogglePinMode={pin.togglePinMode}
          onUnpinActive={handleUnpinActiveTab}
          onPinDragMove={handlePinDragMove}
          onPinDragCancel={handlePinDragCancel}
          onPinDragEnd={handlePinDropToWorkspace}
          onContextMenu={handleStageContextMenu}
          {groupLayouts}
          onGroupConfigChange={handleGroupConfigChange}
          onGroupAllocateView={handleGroupAllocateView}
          onGroupClose={handleGroupClose}
          onGroupPinView={handleGroupPinView}
          onGroupSplitView={handleGroupSplitView}
          onNewGroupTab={handlePinNewGroupTab} />
        {#if pin.pinMode === 'dock'}
          <box
            objectName="pin-resizer-left"
            x={-6}
            y={0}
            width={10}
            height={Math.max(0, pin.pinRect.h)}
            class="group absolute z-40 flex items-center justify-center cursor-col-resize"
            onpointerdown={pin.onPinResizeDown}
            onpointermove={pin.onPinResizeMove}
            onpointerup={pin.onPinResizeUp}
            onpointercancel={pin.onPinResizeUp}>
            <box class={`w-0.5 h-8 rounded-full bg-[var(--hl-accent)] transition-opacity duration-100 ${pin.pinResize ? 'opacity-100' : 'opacity-0 group-hover:opacity-100'}`} />
          </box>
        {/if}
      </box>
    {/if}
    {/if}

  </box>

  {#if activeLens === 'agent' && !compactShell}
    <box class="flex-1 min-w-0" />
  {/if}

  {#if rightOpen || rightW > 0.5}
    <box objectName="sidebar-right-slot" class={`relative shrink-0 h-full ${compactShell ? 'overflow-visible z-50' : 'overflow-hidden'}`} width={compactShell ? 0 : rightW}>
    <box
      {@attach attachSidebar('right')}
      objectName="sidebar-right"
      tabindex={0}
      width={rightSidebarW}
      class={`absolute right-0 top-0 h-full flex flex-col rounded-[10px] overflow-hidden z-40 ${compactShell && navDrag?.active ? 'opacity-0 pointer-events-none' : ''} ${sidebarLook}`}
      oncontextmenu={(ev) => contextRegionMenu(ev, primarySlot === 'right' ? 'navigator' : 'inspector')}>
      {#if isGlass}
        <image
          objectName="sidebar-right-blur"
          src={wallpaperSrc}
          x={-rightRect.x}
          y={-rightRect.y}
          width={rootSize.width}
          height={rootSize.height}
          class="absolute object-cover pointer-events-none blur-2xl saturate-150 contrast-106" />
        <box class={`absolute pointer-events-none rounded-[10px] bg-[${HL_GLASS.layer1}]`} x={0} y={0} width={rightRect.w} height={rightRect.h} />
        <box class={`absolute pointer-events-none rounded-[10px] border border-[${HL_GLASS.borderLayer1}]`} x={0} y={0} width={rightRect.w} height={rightRect.h} />
      {/if}
      {@render sidebarRoleBody('right', rightSidebarW)}
    </box>
    <box
      objectName="sidebar-resize-right"
      x={compactShell ? -(rightSidebarW + 4) : Math.max(0, SIDEBAR_GUTTER - 4)}
      y={0}
      width={8}
      height={rightRect.h > 0 ? rightRect.h : rootSize.height}
      class="group absolute z-50 flex items-center justify-center cursor-col-resize"
      onpointerdown={(ev) => onSidebarResizeDown('right', ev)}
      onpointermove={onSidebarResizeMove}
      onpointerup={onSidebarResizeUp}
      onpointercancel={onSidebarResizeUp}>
      <Grip direction="horizontal" span={rightRect.h > 0 ? rightRect.h : rootSize.height} active={sidebarResize?.side === 'right'} />
    </box>
    </box>
  {/if}
    </box>
    {#if effectiveRailPosition !== 'left'}
      {@render shellRail()}
    {/if}
  </box>


  {#if navDrag && navDrag.active}
    <box
      objectName="nav-drag-chip"
      x={Math.max(4, Math.min(rootSize.width - 160, navDrag.x + 10))}
      y={Math.max(4, Math.min(rootSize.height - 32, navDrag.y + 10))}
      class={`absolute z-50 pointer-events-none flex flex-row items-center px-2 py-1 rounded border ${isGlass ? `border-[${HL_GLASS.borderHover}] bg-[var(--hl-popover)]/82` : 'border-[var(--hl-frame)]/65 bg-[var(--hl-popover)]'}`}>
      <text class="text-xs font-medium text-[var(--hl-fg)]">{viewTitles[navDrag.viewId] ?? navDrag.viewId}</text>
    </box>
  {/if}

  {#if contextMenu}
    <PopupMenu
      portal={true}
      catcher={true}
      catcherObjectName="context-menu-catcher"
      objectName="context-menu"
      blurName="context-menu-blur"
      zClass="z-20"
      x={contextMenu.x}
      y={contextMenu.y}
      width={contextMenu.width}
      height={contextMenu.height}
      title={contextMenu.title}
      items={contextMenu.items.map((it) => (it.separator ? it : { ...it, objectName: `context-item-${it.id}` }))}
      glass={isGlass}
      borderClass={isGlass ? `border-[${HL_GLASS.borderHover}]` : 'border-[var(--hl-frame)]/65'}
      hoverClass={isGlass ? `hover:bg-[${HL_GLASS.layer3hover}]` : 'hover:bg-[var(--hl-layer3hover)]'}
      separatorClass={isGlass ? `bg-[${HL_GLASS.borderSubtle}]` : 'bg-[var(--hl-frame)]/35'}
      onClose={closeContextMenu}
      onSelect={runContextMenuItem}
      onRefresh={() => contextMenu?.refresh?.()} />
  {/if}

  {#if pendingPaneClose}
    <ConfirmDialog
      open={true}
      count={pendingPaneClose.count}
      bounds={rootSize}
      {wallpaperSrc}
      confirmLabel={`Close ${pendingPaneClose.count} tabs`}
      onCancel={() => (pendingPaneClose = null)}
      onConfirm={handleConfirmClosePane} />
  {/if}

  {#if commandPaletteOpen}
    <CommandPalette
      commands={paletteCommands}
      keymapEntries={paletteKeymap}
      undoEntry={undoTop}
      {isGlass}
      onRun={(cmd, args) => {
        commandPaletteOpen = false
        stageBus.runCommand(cmd, args, { actor: 'user', origin: 'ui' })
      }}
      onClose={() => (commandPaletteOpen = false)} />
  {/if}

  {#if problemsOpen}
    <ProblemsPanel
      problems={problemList}
      {trellisStatus}
      undoEntry={undoTop}
      {isGlass}
      fixPrompt={trellis.problems.formatFixPrompt()}
      onUndo={() => stageBus.runCommand('stage.undo', {}, { actor: 'user', origin: 'ui' })}
      onSync={() => { void trellis.syncNow('both') }}
      onDismiss={(id) => trellis.problems.clear(id)}
      onClear={() => trellis.problems.clearAll()}
      onClose={() => (problemsOpen = false)} />
  {/if}

  {#if settingsOpen}
    <SettingsDialog
      bind:open={settingsOpen}
      initialSection={settingsSection}
      bounds={rootSize}
      bind:size={settingsSize}
      bind:material
      bind:rim
      bind:motionTier
      bind:collapseInactiveTabs
      bind:collapseAllTabs
      wsName={wsLabel(activeDesk)}
      wsIcon={deskIcons[activeDesk]}
      wsIconChoices={WS_ICON_CHOICES}
      pinLabel={`Pinned${pinTabCount > 0 ? ` ${pinTabCount}` : ''}`}
      onRenameWorkspace={() => beginRenameDesk(activeDesk)}
      onSetWorkspaceName={setWorkspaceName}
      onChooseIcon={chooseDeskIcon}
      onExtraChange={handleExtraChange}
      wallpaperSrc={wallpaperSrc}
      onTogglePin={pin.togglePinOpen}
      onSplitRoot={splitRoot}
      onMoveMain={moveMainPane}
      onCloseNeighbor={closeNeighbor}
      onLoadSeven={loadSeven}
      onReset={reset} />
  {/if}

</box>
